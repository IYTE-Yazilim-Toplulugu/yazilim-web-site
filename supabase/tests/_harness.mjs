import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const FIXTURE_PATH = join(__dirname, 'fixture.sql');
export const MIGRATIONS_DIR = resolve(__dirname, '../migrations');

export const USER_A = '11111111-1111-1111-1111-111111111111';
export const USER_B = '22222222-2222-2222-2222-222222222222';
export const USER_C = '33333333-3333-3333-3333-333333333333';
export const USER_D = '44444444-4444-4444-4444-444444444444';
export const ADMIN_USER = '55555555-5555-5555-5555-555555555555';

const ALLOWED_ROLES = new Set(['anon', 'authenticated', 'service_role', 'postgres']);

export function listMigrations() {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => join(MIGRATIONS_DIR, name));
}

function dollarQuote(str, tag) {
  const delim = `$${tag}$`;
  if (str.includes(delim)) {
    throw new Error(`SQL contains dollar-quote delimiter ${delim}`);
  }
  return `${delim}${str}${delim}`;
}

function sqlLiteral(str) {
  return `'${String(str).replace(/'/g, "''")}'`;
}

export function assertOk(res, label) {
  assert.equal(
    res.ok,
    true,
    `${label}: beklenmeyen hata (${res.sqlstate ?? 'unknown'}): ${res.message ?? ''}`
  );
}

export function assertBlocked(res, label) {
  if (!res.ok) {
    assert.equal(
      res.sqlstate,
      '42501',
      `${label}: yetki hatasi (42501) bekleniyordu, gelen (${res.sqlstate}): ${res.message}`
    );
    return;
  }
  assert.equal(
    res.rowCount,
    0,
    `${label}: islem engellenmeliydi ancak ${res.rowCount} satir etkilendi/dondu`
  );
}

export function createTestCluster(prefix = 'pg-test-') {
  const pgRoot = mkdtempSync(join(tmpdir(), prefix));
  const dataDir = join(pgRoot, 'data');
  const sockDir = join(pgRoot, 'sock');
  const logFile = join(pgRoot, 'pg.log');
  let cleaned = false;

  mkdirSync(sockDir);

  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    try {
      execFileSync('pg_ctl', ['-D', dataDir, '-m', 'immediate', '-w', 'stop'], {
        stdio: 'pipe',
      });
    } catch {
      // Cluster may already be stopped or never started.
    }
    try {
      rmSync(pgRoot, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup of temp directory.
    }
  }

  const onSignal = () => {
    cleanup();
    process.exit(1);
  };
  process.on('exit', cleanup);
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  function psqlFile(filePath) {
    execFileSync(
      'psql',
      ['-h', sockDir, '-U', 'postgres', '-d', 'postgres', '-X', '-v', 'ON_ERROR_STOP=1', '-f', filePath],
      { stdio: 'pipe', encoding: 'utf8' }
    );
  }

  function applyAllMigrations() {
    for (const migrationPath of listMigrations()) {
      psqlFile(migrationPath);
    }
  }

  function runTx(steps) {
    const blocks = steps.map((step, i) => {
      const role = step.role ?? 'postgres';
      if (!ALLOWED_ROLES.has(role)) {
        throw new Error(`Unsupported role: ${role}`);
      }
      const sub = step.sub ?? '';
      const returnsRows =
        step.returnsRows ?? (/^\s*select\b/i.test(step.sql) || /\breturning\b/i.test(step.sql));

      const setRoleSql = role === 'postgres' ? '' : `SET LOCAL ROLE ${role};`;
      const setSubSql = `PERFORM set_config('request.jwt.claim.sub', ${sqlLiteral(sub)}, true);`;
      const resetSql = `RESET ROLE; PERFORM set_config('request.jwt.claim.sub', '', true);`;

      const querySql = returnsRows
        ? `WITH t AS (${step.sql}) SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM t`
        : step.sql;

      const execBlock = returnsRows
        ? `EXECUTE ${dollarQuote(querySql, `s${i}`)} INTO v_rows;
      v_count := jsonb_array_length(v_rows);`
        : `EXECUTE ${dollarQuote(querySql, `s${i}`)};
      GET DIAGNOSTICS v_count = ROW_COUNT;
      v_rows := '[]'::jsonb;`;

      return `
    BEGIN
      ${setRoleSql}
      ${setSubSql}
      ${execBlock}
      ${resetSql}
      INSERT INTO _tx_res VALUES (${i}, jsonb_build_object('ok', true, 'rowCount', v_count, 'rows', v_rows));
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO _tx_res VALUES (${i}, jsonb_build_object('ok', false, 'sqlstate', SQLSTATE, 'message', SQLERRM));
    END;`;
    });

    const script = `
BEGIN;
CREATE TEMP TABLE _tx_res (seq int, payload jsonb);
DO $tx$
DECLARE
  v_rows jsonb;
  v_count int;
BEGIN
${blocks.join('\n')}
END
$tx$;
SELECT coalesce(jsonb_agg(payload ORDER BY seq), '[]'::jsonb) FROM _tx_res;
ROLLBACK;
`;

    const out = execFileSync(
      'psql',
      ['-h', sockDir, '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'],
      { input: script, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    ).trim();

    return JSON.parse(out);
  }

  function snapshotSecurityState() {
    const [policies, tablePrivs, colPrivs] = runTx([
      {
        role: 'postgres',
        sql: `
          SELECT tablename, policyname, permissive, roles, cmd, qual, with_check
          FROM pg_policies
          WHERE schemaname = 'public'
          ORDER BY tablename, policyname
        `,
      },
      {
        role: 'postgres',
        sql: `
          SELECT r.role_name,
                 ('public.' || c.relname) AS obj_name,
                 p.priv,
                 has_table_privilege(r.role_name, c.oid, p.priv) AS granted
          FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS r(role_name)
          CROSS JOIN pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) AS p(priv)
          WHERE n.nspname = 'public'
            AND c.relkind IN ('r', 'v')
          ORDER BY r.role_name, c.relname, p.priv
        `,
      },
      {
        role: 'postgres',
        sql: `
          SELECT a.attname AS col_name,
                 has_column_privilege('authenticated', 'public.user_infos', a.attname, 'UPDATE') AS can_update
          FROM pg_attribute a
          WHERE a.attrelid = 'public.user_infos'::regclass
            AND a.attnum > 0
            AND NOT a.attisdropped
          ORDER BY a.attname
        `,
      },
    ]);

    assertOk(policies, 'snapshot policies');
    assertOk(tablePrivs, 'snapshot tablePrivs');
    assertOk(colPrivs, 'snapshot colPrivs');

    return {
      policies: policies.rows,
      tablePrivs: tablePrivs.rows,
      colPrivs: colPrivs.rows,
    };
  }

  try {
    execFileSync(
      'initdb',
      ['-D', dataDir, '-U', 'postgres', '--auth=trust', '--no-sync', '-E', 'UTF8', '--locale=C'],
      { stdio: 'pipe' }
    );

    execFileSync(
      'pg_ctl',
      ['-D', dataDir, '-l', logFile, '-o', `-c listen_addresses='' -k ${sockDir}`, '-w', 'start'],
      { stdio: 'pipe' }
    );

    psqlFile(FIXTURE_PATH);
    applyAllMigrations();
  } catch (err) {
    cleanup();
    throw err;
  }

  return {
    sockDir,
    psqlFile,
    applyAllMigrations,
    runTx,
    snapshotSecurityState,
    cleanup() {
      process.off('exit', cleanup);
      process.off('SIGINT', onSignal);
      process.off('SIGTERM', onSignal);
      cleanup();
    },
  };
}
