import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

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

const CONFIRM_FAILED = {
  ok: false,
  code: "confirm_failed",
  error: "The confirmation link is invalid or has expired.",
} as const;

describe("E-posta onayi ve cikis", () => {
  beforeEach(() => {
    serverAuth.reset();
    service.reset();
  });

  it("S14: gecerli token ve email turuyle onay Supabase'e verifyOtp gonderir ve home doner", async () => {
    const { default: ConfirmEmail } = await import(
      "@/app/server/confirm-email"
    );
    serverAuth.setAuthResponse("verifyOtp", {
      data: { user: { id: "u1" }, session: { access_token: "token" } },
      error: null,
    });

    const result = await ConfirmEmail({
      token_hash: "abc123-token",
      type: "email",
    });

    expect(result).toEqual({ ok: true, next: "home" });
    expect(serverAuth.authCalls).toHaveLength(1);
    expect(serverAuth.authCalls[0].method).toBe("verifyOtp");
    expect(serverAuth.authCalls[0].args).toHaveLength(1);
    expect(serverAuth.authCalls[0].args[0]).toEqual({
      type: "email",
      token_hash: "abc123-token",
    });
  });

  it("S15: bos token veya email disi turde Supabase cagrilmaz ve confirm_failed doner", async () => {
    const { default: ConfirmEmail } = await import(
      "@/app/server/confirm-email"
    );
    const badInputs: unknown[] = [
      { token_hash: "", type: "email" },
      { type: "email" },
      { token_hash: "abc123", type: "recovery" },
      { token_hash: "abc123" },
      "abc123",
      null,
    ];

    for (const input of badInputs) {
      serverAuth.reset();
      const result = await ConfirmEmail(input);
      expect(result).toEqual(CONFIRM_FAILED);
      expect(serverAuth.authCalls).toHaveLength(0);
    }
  });

  it("S16: Supabase tokeni reddederse sabit confirm_failed doner, ham metin sizmaz; hiz sinirinda rate_limited doner", async () => {
    const { default: ConfirmEmail } = await import(
      "@/app/server/confirm-email"
    );
    serverAuth.setAuthResponse("verifyOtp", {
      data: { user: null, session: null },
      error: {
        code: "otp_expired",
        message: "Token has expired RAW_SUPABASE",
      },
    });

    const result = await ConfirmEmail({
      token_hash: "abc123-token",
      type: "email",
    });

    expect(result).toEqual(CONFIRM_FAILED);
    expect(JSON.stringify(result)).not.toContain("RAW_SUPABASE");

    serverAuth.reset();
    serverAuth.setAuthResponse("verifyOtp", {
      data: { user: null, session: null },
      error: {
        code: "over_request_rate_limit",
        message: "Rate limit RAW_RATE",
      },
    });
    const limited = await ConfirmEmail({
      token_hash: "abc123-token",
      type: "email",
    });
    expect(limited).toEqual({
      ok: false,
      code: "rate_limited",
      error: "Too many attempts. Please wait a few minutes and try again.",
    });
    expect(JSON.stringify(limited)).not.toContain("RAW_RATE");
  });

  it("S17: POST /logout signOut cagirir ve sitenin kendi origininde /login?reload=true adresine yonlendirir; hata verse de yonlendirir", async () => {
    const { POST } = await import("@/app/logout/route");
    const requestUrl = "https://www.yazilimiyte.com/logout";
    const expectedLocation =
      "https://www.yazilimiyte.com/login?reload=true";

    const response = await POST(new NextRequest(requestUrl, { method: "POST" }));
    expect(serverAuth.authCalls.some((c) => c.method === "signOut")).toBe(
      true
    );
    expect(response.headers.get("location")).toBe(expectedLocation);
    expect(new URL(response.headers.get("location")!).origin).toBe(
      "https://www.yazilimiyte.com"
    );
    // 303: the browser must follow with GET; 307 would POST to /login.
    expect(response.status).toBe(303);

    serverAuth.reset();
    serverAuth.setAuthResponse("signOut", {
      data: {},
      error: { code: "x", message: "signout failed RAW" },
    });
    const errorResponse = await POST(new NextRequest(requestUrl, { method: "POST" }));
    expect(
      serverAuth.authCalls.some((c) => c.method === "signOut")
    ).toBe(true);
    expect(errorResponse.headers.get("location")).toBe(expectedLocation);

    serverAuth.reset();
    const localResponse = await POST(
      new NextRequest("http://localhost:3000/logout", { method: "POST" })
    );
    expect(localResponse.headers.get("location")).toBe(
      "http://localhost:3000/login?reload=true"
    );

    serverAuth.reset();
    serverAuth.setAuthThrow("signOut", new Error("network RAW"));
    const throwResponse = await POST(new NextRequest(requestUrl, { method: "POST" }));
    expect(throwResponse.headers.get("location")).toBe(expectedLocation);
  });

  it("S17b: /logout GET ile cikis yapmaz (Next.js link on yuklemesi oturumu kapatmamali)", async () => {
    const route = await import("@/app/logout/route");
    expect(Object.keys(route)).not.toContain("GET");
    expect(Object.keys(route)).toContain("POST");
  });
});
