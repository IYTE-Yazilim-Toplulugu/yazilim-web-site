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

import surveysGet from "@/app/form/(server)/surveys_get";

const callSurveysGet = surveysGet as unknown as (
  ...args: unknown[]
) => Promise<{ data: unknown[]; error: unknown }>;

function getSurveyQuery() {
  const qs = service.queries.filter((q) => q.table === "surveys");
  expect(qs).toHaveLength(1);
  return qs[0];
}

function getOrParts(q: ReturnType<typeof getSurveyQuery>): string[] {
  const orCall = q.calls.find((c) => c.method === "or");
  expect(orCall).toBeDefined();
  return String(orCall!.args[0])
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

describe("Senaryo 21: Anket listesi (app/form/(server)/surveys_get)", () => {
  beforeEach(() => {
    serverAuth.reset();
    service.reset();
    service.setTableResponse("surveys", { data: [], error: null });
  });

  it("istemci is_active=false gonderse bile her zaman yalniz aktif anketler istenir", async () => {
    serverAuth.setUser(null);

    await callSurveysGet([], false, {
      id: "attacker",
      user_metadata: { isAdmin: true },
    });

    const q = getSurveyQuery();
    const activeEq = q.calls.find(
      (c) =>
        c.method === "eq" && c.args[0] === "is_active" && c.args[1] === true
    );
    expect(activeEq).toBeDefined();
  });

  it("giris yapmamis kullaniciya yalniz herkese acik (type.is.null) anketler gelir", async () => {
    serverAuth.setUser(null);

    await callSurveysGet([], false, {
      id: "spoof",
      user_metadata: { isAdmin: true, isSpecial: true, isStudent: true },
    });

    const q = getSurveyQuery();
    const parts = getOrParts(q);
    expect(parts).toEqual(["requirements->>type.is.null"]);
  });

  it("user_metadata da admin yazan ama user_infos tablosunda admin olmayan uye admin/ozel/ogrenci anketlerini goremez", async () => {
    const spoofedUser = makeUser({
      id: "11111111-1111-1111-1111-111111111111",
      user_metadata: { isAdmin: true, isSpecial: true, isStudent: true },
    });
    serverAuth.setUser(spoofedUser);
    service.setTableResponse("user_infos", {
      data: { is_admin: false, is_special: false, is_student: false },
      error: null,
    });

    await callSurveysGet([], false, spoofedUser);

    const q = getSurveyQuery();
    const parts = getOrParts(q);
    expect(parts).toContain("requirements->>type.is.null");
    expect(parts).toContain("requirements->>type.eq.0");
    expect(parts).not.toContain("requirements->>type.eq.1");
    expect(parts).not.toContain("requirements->>type.eq.2");
    expect(parts).not.toContain("requirements->>type.eq.3");
    expect(parts).not.toContain("requirements->>type.eq.4");
  });

  it("tabloda admin olan kullanici tum gereksinim tiplerindeki aktif anketleri gorur", async () => {
    const adminUser = makeUser({
      id: "55555555-5555-5555-5555-555555555555",
      user_metadata: {},
    });
    serverAuth.setUser(adminUser);
    service.setTableResponse("user_infos", {
      data: { is_admin: true, is_special: false, is_student: false },
      error: null,
    });

    await callSurveysGet([]);

    const q = getSurveyQuery();
    const parts = getOrParts(q);
    expect(parts).toEqual(
      expect.arrayContaining([
        "requirements->>type.is.null",
        "requirements->>type.eq.0",
        "requirements->>type.eq.1",
        "requirements->>type.eq.2",
        "requirements->>type.eq.3",
        "requirements->>type.eq.4",
      ])
    );
  });

  it("tabloda ozel uye olan kullanici ozel anketleri gorur ama admin anketlerini gormez", async () => {
    const specialUser = makeUser({
      id: "22222222-2222-2222-2222-222222222222",
      user_metadata: {},
    });
    serverAuth.setUser(specialUser);
    service.setTableResponse("user_infos", {
      data: { is_admin: false, is_special: true, is_student: false },
      error: null,
    });

    await callSurveysGet([]);

    const q = getSurveyQuery();
    const parts = getOrParts(q);
    expect(parts).toEqual(
      expect.arrayContaining([
        "requirements->>type.is.null",
        "requirements->>type.eq.0",
        "requirements->>type.eq.2",
        "requirements->>type.eq.3",
      ])
    );
    expect(parts).not.toContain("requirements->>type.eq.1");
    expect(parts).not.toContain("requirements->>type.eq.4");
  });

  it("sayi olmayan cevaplanmis anket id leri filtreye girmez; gecerli id ler dislama filtresine ulasir", async () => {
    serverAuth.setUser(null);

    await callSurveysGet([
      1,
      "1),id.gt.(0",
      -3,
      1.5,
      "abc",
      0,
      Number.NaN,
      42,
    ]);

    const q = getSurveyQuery();
    const filterCalls = q.calls.filter((c) => c.method !== "select");
    const serializedFilters = JSON.stringify(filterCalls);

    expect(serializedFilters).not.toContain("1),id.gt.(0");
    expect(serializedFilters).not.toContain("id.gt.");
    expect(serializedFilters).not.toContain("-3");
    expect(serializedFilters).not.toContain("1.5");
    expect(serializedFilters).not.toContain("abc");

    const exclusionCall = filterCalls.find(
      (c) =>
        (c.method === "not" && c.args[0] === "id" && c.args[1] === "in") ||
        (c.method === "filter" &&
          c.args[0] === "id" &&
          String(c.args[1]).includes("not.in"))
    );
    expect(exclusionCall).toBeDefined();

    const rawVal = exclusionCall!.args[2];
    const extracted = Array.isArray(rawVal)
      ? rawVal.map((v) => String(v))
      : String(rawVal)
          .replace(/^[(\[]|[)\]]$/g, "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
    expect(extracted.sort()).toEqual(["1", "42"]);

    service.reset();
    service.setTableResponse("surveys", { data: [], error: null });
    await callSurveysGet(["1),id.gt.(0", -3, 1.5, "abc", { survey_id: "1),id.gt.(0" }]);
    const q2 = getSurveyQuery();
    const filterCalls2 = q2.calls.filter((c) => c.method !== "select");
    expect(
      filterCalls2.find(
        (c) =>
          (c.method === "not" && c.args[0] === "id") ||
          (c.method === "filter" && c.args[0] === "id")
      )
    ).toBeUndefined();
    expect(JSON.stringify(filterCalls2)).not.toContain("id.gt.");
    expect(JSON.stringify(filterCalls2)).not.toContain("abc");
  });
});
