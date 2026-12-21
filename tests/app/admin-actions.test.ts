import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { makeUser } from "./_mocks";

const { serverAuth, service } = await vi.hoisted(async () => {
  const mocks = await import("./_mocks");
  return {
    serverAuth: mocks.createMockServerAuth(),
    service: mocks.createMockServiceSupabase(),
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServer: () => serverAuth.createServer(),
}));

vi.mock("@/lib/supabase/supabase", () => ({
  default: service.client,
}));

const ROOT = process.cwd();
const ADMIN_DIR = path.join(ROOT, "app", "admin");

function findAdminServerActionFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findAdminServerActionFiles(full));
    } else if (
      entry.isFile() &&
      entry.name.endsWith(".tsx") &&
      full.split(path.sep).includes("(server)")
    ) {
      results.push(full);
    }
  }
  return results.sort();
}

function makePngFile(name = "sample.png"): File {
  return new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, {
    type: "image/png",
  });
}

function buildSampleArgs(relPath: string, exportName: string): unknown[] {
  const base = path.basename(relPath);

  if (exportName === "SurveyAnswersAll") {
    return [[{ id: 1 }]];
  }
  if (base === "counts_get.tsx") return [];
  if (base.endsWith("_image_upload.tsx")) return [makePngFile()];
  if (base === "gallery_upload.tsx") {
    return [
      {
        file: makePngFile(),
        title: "Test Foto",
        description: "Aciklama",
        uploaderId: "55555555-5555-5555-5555-555555555555",
      },
    ];
  }
  if (base === "user_detail_update.tsx") {
    return [{ id: "11111111-1111-1111-1111-111111111111", full_name: "Test" }];
  }
  if (base === "user_delete.tsx" || base === "user_detail.tsx") {
    return ["11111111-1111-1111-1111-111111111111"];
  }
  if (base.endsWith("_create.tsx") || base.endsWith("_update.tsx")) {
    return [{ id: 1, title: "Test", key: "k", name: "n", value: {} }];
  }
  if (
    base.endsWith("_delete.tsx") ||
    base.endsWith("_get.tsx") ||
    base.endsWith("_all.tsx")
  ) {
    return [1];
  }
  return [1];
}

const ACTION_FILES = findAdminServerActionFiles(ADMIN_DIR);

describe("Senaryo 19: Admin paneli sunucu actionlari", () => {
  const memberUser = makeUser({
    id: "11111111-1111-1111-1111-111111111111",
    user_metadata: { isAdmin: true },
  });
  const adminUser = makeUser({
    id: "55555555-5555-5555-5555-555555555555",
    user_metadata: { isAdmin: true },
  });

  beforeEach(() => {
    serverAuth.reset();
    service.reset();
  });

  it("app/admin altinda en az 36 sunucu action dosyasi bulunur", () => {
    expect(ACTION_FILES.length).toBeGreaterThanOrEqual(36);
  });

  it("her admin action i oturumsuz ve admin olmayan uyeye hata verir ve veritabanina dokunmaz; adminde calisir", async () => {
    const failures: string[] = [];

    for (const absPath of ACTION_FILES) {
      const relPath = path.relative(ROOT, absPath);
      const mod = await import(pathToFileURL(absPath).href);
      const exportedFns = Object.entries(mod).filter(
        ([, value]) => typeof value === "function"
      ) as [string, (...args: unknown[]) => Promise<unknown>][];

      if (exportedFns.length === 0) {
        failures.push(`${relPath}: export edilmis fonksiyon yok`);
        continue;
      }

      for (const [exportName, fn] of exportedFns) {
        const label = `${relPath}#${exportName}`;

        // 1. Unauthenticated -> UNAUTHENTICATED, zero DB/storage/auth.admin touches
        serverAuth.reset();
        service.reset();
        serverAuth.setUser(null);
        try {
          await fn(...buildSampleArgs(relPath, exportName));
          failures.push(`${label} (oturumsuz): hata firlatmadi`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg !== "UNAUTHENTICATED") {
            failures.push(
              `${label} (oturumsuz): UNAUTHENTICATED bekleniyordu, gelen "${msg}"`
            );
          }
        }
        const unauthTouches =
          service.queries.length +
          service.storageCalls.length +
          service.authAdminCalls.length;
        if (unauthTouches > 0) {
          failures.push(
            `${label} (oturumsuz): veritabani/depolamaya dokundu (${unauthTouches} cagri)`
          );
        }

        // 2. Non-admin member (even with user_metadata.isAdmin=true) -> FORBIDDEN, zero action touches
        serverAuth.reset();
        service.reset();
        serverAuth.setUser(memberUser);
        service.setTableResponse("user_infos", (q) => {
          if (q.calls.some((c) => c.method === "maybeSingle")) {
            return {
              data: { is_admin: false, is_special: false, is_student: true },
              error: null,
            };
          }
          return { data: [], error: null, count: 0 };
        });
        try {
          await fn(...buildSampleArgs(relPath, exportName));
          failures.push(`${label} (uye): hata firlatmadi`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg !== "FORBIDDEN") {
            failures.push(
              `${label} (uye): FORBIDDEN bekleniyordu, gelen "${msg}"`
            );
          }
        }
        const memberActionTouches =
          service.getActionQueries().length +
          service.storageCalls.length +
          service.authAdminCalls.length;
        if (memberActionTouches > 0) {
          failures.push(
            `${label} (uye): islem veritabani/depolamaya dokundu (${memberActionTouches} cagri)`
          );
        }

        // 3. Admin -> succeeds and invokes underlying DB/storage/auth.admin function
        serverAuth.reset();
        service.reset();
        serverAuth.setUser(adminUser);
        service.setTableResponse("user_infos", (q) => {
          if (q.calls.some((c) => c.method === "maybeSingle")) {
            return {
              data: { is_admin: true, is_special: true, is_student: false },
              error: null,
            };
          }
          return { data: [{ id: 1 }], error: null, count: 1 };
        });
        service.setDefaultResult({
          data: [{ id: 1, file_path: "gallery/a.png" }],
          error: null,
          count: 1,
        });
        try {
          await fn(...buildSampleArgs(relPath, exportName));
          const adminTouches =
            service.getActionQueries().length +
            service.storageCalls.length +
            service.authAdminCalls.length;
          if (adminTouches === 0) {
            failures.push(`${label} (admin): alttaki fonksiyonu cagirmadi`);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          failures.push(`${label} (admin): beklenmeyen hata "${msg}"`);
        }
      }
    }

    expect(failures).toEqual([]);
  });
});
