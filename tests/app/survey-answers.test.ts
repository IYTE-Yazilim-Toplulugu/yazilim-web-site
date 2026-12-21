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

import answeredSurveysGet from "@/app/form/(server)/answers_get";

const callAnsweredSurveysGet = answeredSurveysGet as unknown as (
  cookieId: string | null
) => Promise<{ data: Record<string, unknown>[]; error: unknown }>;

const SESSION_USER_ID = "11111111-1111-1111-1111-111111111111";
const VICTIM_USER_ID = "22222222-2222-2222-2222-222222222222";
const VALID_COOKIE = "survey-1700000000000-abc123";

function setupSurveyAnswersResponder() {
  service.setTableResponse("survey_answers", (q) => {
    const selectCall = q.calls.find((c) => c.method === "select");
    const cols = typeof selectCall?.args[0] === "string" ? selectCall.args[0] : "*";
    const fullRow = {
      id: 99,
      survey_id: 7,
      user_id: SESSION_USER_ID,
      user_name: "Uye A",
      answers: { secret: "gizli cevap" },
      cookie_id: VALID_COOKIE,
    };
    if (cols.trim() === "survey_id") {
      return { data: [{ survey_id: fullRow.survey_id }], error: null };
    }
    return { data: [fullRow], error: null };
  });
}

function getFilterCalls(q: { calls: { method: string; args: unknown[] }[] }) {
  return q.calls.filter((c) => c.method !== "select");
}

describe("Senaryo 20: Anket cevap listesi (app/form/(server)/answers_get)", () => {
  beforeEach(() => {
    serverAuth.reset();
    service.reset();
    setupSurveyAnswersResponder();
  });

  it("girissiz ve cookiesiz cagri bos doner ve veritabanina sorgu yapmaz", async () => {
    serverAuth.setUser(null);

    const res = await callAnsweredSurveysGet(null);

    expect(res).toEqual({ data: [], error: null });
    expect(service.queries).toHaveLength(0);
  });

  it("PostgREST enjeksiyon degeri (x,survey_id.gt.0) sorguya hic ulasmaz", async () => {
    serverAuth.setUser(null);
    const payload = "x,survey_id.gt.0";

    const res = await callAnsweredSurveysGet(payload);

    expect(res).toEqual({ data: [], error: null });
    expect(service.queries).toHaveLength(0);

    serverAuth.setUser(makeUser({ id: SESSION_USER_ID }));
    await callAnsweredSurveysGet(payload);

    const serialized = JSON.stringify(service.queries);
    expect(serialized).not.toContain(payload);
    expect(serialized).not.toContain("survey_id.gt.0");
  });

  it("ilk parametre olarak baska birinin user_id si verilse bile kullanilmaz; girisli kullanicida oturumdaki id kullanilir", async () => {
    serverAuth.setUser(null);
    const anonRes = await callAnsweredSurveysGet(VICTIM_USER_ID);
    expect(anonRes).toEqual({ data: [], error: null });
    expect(service.queries).toHaveLength(0);

    serverAuth.setUser(makeUser({ id: SESSION_USER_ID }));
    await callAnsweredSurveysGet(VICTIM_USER_ID);

    const answerQueries = service.queries.filter(
      (q) => q.table === "survey_answers"
    );
    expect(answerQueries).toHaveLength(1);
    const filterCalls = getFilterCalls(answerQueries[0]);
    expect(filterCalls.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(filterCalls);
    expect(serialized).toContain(SESSION_USER_ID);
    expect(serialized).not.toContain(VICTIM_USER_ID);
  });

  it("gecerli cookie veya oturumda yalniz survey_id secilir, filtrede cookie/user_id gecer ve donen satirlarda yalniz survey_id vardir", async () => {
    // 1. Girissiz + gecerli cookie -> filtre argumanlarinda cookie degeri gecmeli
    serverAuth.setUser(null);
    const anonRes = await callAnsweredSurveysGet(VALID_COOKIE);

    const anonQueries = service.queries.filter(
      (q) => q.table === "survey_answers"
    );
    expect(anonQueries).toHaveLength(1);
    const anonSelect = anonQueries[0].calls.find((c) => c.method === "select");
    expect(anonSelect?.args[0]).toBe("survey_id");
    const anonFilters = getFilterCalls(anonQueries[0]);
    expect(anonFilters.length).toBeGreaterThan(0);
    expect(JSON.stringify(anonFilters)).toContain(VALID_COOKIE);

    expect(anonRes.error).toBeNull();
    expect(anonRes.data).toHaveLength(1);
    expect(Object.keys(anonRes.data[0])).toEqual(["survey_id"]);
    expect(anonRes.data[0].survey_id).toBe(7);

    // 2. Girisli kullanici -> filtre argumanlarinda oturumdaki user_id gecmeli
    service.reset();
    setupSurveyAnswersResponder();
    serverAuth.setUser(makeUser({ id: SESSION_USER_ID }));
    const authRes = await callAnsweredSurveysGet(null);

    const authQueries = service.queries.filter(
      (q) => q.table === "survey_answers"
    );
    expect(authQueries).toHaveLength(1);
    const authSelect = authQueries[0].calls.find((c) => c.method === "select");
    expect(authSelect?.args[0]).toBe("survey_id");
    const authFilters = getFilterCalls(authQueries[0]);
    expect(authFilters.length).toBeGreaterThan(0);
    expect(JSON.stringify(authFilters)).toContain(SESSION_USER_ID);

    expect(authRes.error).toBeNull();
    expect(authRes.data).toHaveLength(1);
    expect(Object.keys(authRes.data[0])).toEqual(["survey_id"]);
    expect(authRes.data[0].survey_id).toBe(7);
  });
});
