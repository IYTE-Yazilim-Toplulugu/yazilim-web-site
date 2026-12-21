import type { User } from "@supabase/supabase-js";

export type ChainCall = {
  method: string;
  args: unknown[];
};

export type RecordedQuery = {
  table: string;
  calls: ChainCall[];
};

export type RecordedStorageCall = {
  bucket: string;
  op: "upload" | "remove";
  path?: string;
  file?: unknown;
  options?: unknown;
  paths?: string[];
};

export type RecordedAuthAdminCall = {
  op: "deleteUser";
  id: string;
  shouldSoftDelete?: boolean;
};

export type QueryResult = {
  data: unknown;
  error: unknown;
  count?: number | null;
};

export type TableResponder =
  | QueryResult
  | ((query: RecordedQuery) => QueryResult);

export function makeUser(
  overrides: Partial<User> & { id: string; user_metadata?: Record<string, unknown> }
): User {
  return {
    app_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00.000Z",
    email: `${overrides.id}@example.test`,
    user_metadata: {},
    ...overrides,
  } as User;
}

export function createMockServiceSupabase() {
  const queries: RecordedQuery[] = [];
  const storageCalls: RecordedStorageCall[] = [];
  const authAdminCalls: RecordedAuthAdminCall[] = [];
  const tableResponders = new Map<string, TableResponder>();
  let defaultResult: QueryResult = { data: [], error: null, count: 0 };
  let storageUploadResult: { data: unknown; error: unknown } = {
    data: { path: "uploaded.png" },
    error: null,
  };
  let storageRemoveResult: { data: unknown; error: unknown } = {
    data: [],
    error: null,
  };

  function resolveQuery(recorded: RecordedQuery): QueryResult {
    const responder = tableResponders.get(recorded.table);
    if (typeof responder === "function") {
      return responder(recorded);
    }
    if (responder) {
      return responder;
    }
    return defaultResult;
  }

  const CHAIN_METHODS = [
    "select",
    "insert",
    "update",
    "delete",
    "eq",
    "neq",
    "gt",
    "gte",
    "lt",
    "lte",
    "or",
    "not",
    "in",
    "ilike",
    "like",
    "is",
    "filter",
    "order",
    "range",
    "limit",
    "maybeSingle",
    "single",
  ] as const;

  function buildChain(table: string) {
    const recorded: RecordedQuery = { table, calls: [] };
    queries.push(recorded);

    const builder: Record<string, unknown> = {};
    for (const method of CHAIN_METHODS) {
      builder[method] = (...args: unknown[]) => {
        recorded.calls.push({ method, args });
        return builder;
      };
    }

    builder.then = (
      onFulfilled?: (value: QueryResult) => unknown,
      onRejected?: (reason: unknown) => unknown
    ) => Promise.resolve(resolveQuery(recorded)).then(onFulfilled, onRejected);

    builder.catch = (onRejected?: (reason: unknown) => unknown) =>
      Promise.resolve(resolveQuery(recorded)).catch(onRejected);

    builder.finally = (onFinally?: () => void) =>
      Promise.resolve(resolveQuery(recorded)).finally(onFinally);

    return builder;
  }

  const client = {
    from(table: string) {
      return buildChain(table);
    },
    storage: {
      from(bucket: string) {
        return {
          upload: async (path: string, file: unknown, options?: unknown) => {
            storageCalls.push({ bucket, op: "upload", path, file, options });
            return storageUploadResult;
          },
          remove: async (paths: string[]) => {
            storageCalls.push({ bucket, op: "remove", paths });
            return storageRemoveResult;
          },
        };
      },
    },
    auth: {
      admin: {
        deleteUser: async (id: string, shouldSoftDelete?: boolean) => {
          authAdminCalls.push({ op: "deleteUser", id, shouldSoftDelete });
          return { data: { user: null }, error: null };
        },
      },
    },
  };

  function isGuardFlagLookup(q: RecordedQuery): boolean {
    if (q.table !== "user_infos") return false;
    const methods = q.calls.map((c) => c.method);
    const hasWrite = methods.some((m) =>
      ["insert", "update", "delete"].includes(m)
    );
    if (hasWrite) return false;
    const selectCall = q.calls.find((c) => c.method === "select");
    const cols = typeof selectCall?.args[0] === "string" ? selectCall.args[0] : "";
    return (
      methods.includes("maybeSingle") &&
      cols.includes("is_admin") &&
      !cols.includes("*")
    );
  }

  return {
    client,
    queries,
    storageCalls,
    authAdminCalls,
    setTableResponse(table: string, responder: TableResponder) {
      tableResponders.set(table, responder);
    },
    setDefaultResult(res: QueryResult) {
      defaultResult = res;
    },
    setStorageUploadResult(res: { data: unknown; error: unknown }) {
      storageUploadResult = res;
    },
    setStorageRemoveResult(res: { data: unknown; error: unknown }) {
      storageRemoveResult = res;
    },
    getActionQueries() {
      return queries.filter((q) => !isGuardFlagLookup(q));
    },
    reset() {
      queries.length = 0;
      storageCalls.length = 0;
      authAdminCalls.length = 0;
      tableResponders.clear();
      defaultResult = { data: [], error: null, count: 0 };
      storageUploadResult = { data: { path: "uploaded.png" }, error: null };
      storageRemoveResult = { data: [], error: null };
    },
  };
}

export function createMockServerAuth() {
  let currentUser: User | null = null;
  let authError: unknown = null;

  const createServer = async () => ({
    auth: {
      getUser: async () => ({
        data: { user: authError ? null : currentUser },
        error: authError,
      }),
    },
  });

  return {
    createServer,
    setUser(user: User | null, error: unknown = null) {
      currentUser = user;
      authError = error;
    },
    reset() {
      currentUser = null;
      authError = null;
    },
  };
}
