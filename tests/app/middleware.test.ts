import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeUser } from "./_mocks";

const { mockState } = vi.hoisted(() => ({
  mockState: {
    user: null as ReturnType<typeof makeUser> | null,
    userInfoData: [] as { is_admin?: boolean | null }[],
    userInfoError: null as unknown,
  },
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({
        data: { user: mockState.user },
        error: null,
      }),
    },
    from: (_table: string) => ({
      select: (_cols: string) => ({
        filter: async (_col: string, _op: string, _val: unknown) => ({
          data: mockState.userInfoData,
          error: mockState.userInfoError,
        }),
        eq: async (_col: string, _val: unknown) => ({
          data: mockState.userInfoData,
          error: mockState.userInfoError,
        }),
      }),
    }),
  }),
}));

import { updateSession } from "@/lib/supabase/middleware";

describe("Senaryo 23: Admin sayfasi kapisi (lib/supabase/middleware)", () => {
  beforeEach(() => {
    mockState.user = null;
    mockState.userInfoData = [];
    mockState.userInfoError = null;
  });

  it("oturumsuz kullaniciyi /login sayfasina yonlendirir", async () => {
    mockState.user = null;
    const req = new NextRequest("https://example.test/admin/users");

    const res = await updateSession(req);

    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location");
    expect(location).toBeTruthy();
    expect(new URL(location!).pathname).toBe("/login");
  });

  it("admin olmayan uyeyi hata yaniti yerine / anasayfasina yonlendirir", async () => {
    mockState.user = makeUser({
      id: "11111111-1111-1111-1111-111111111111",
      user_metadata: { isAdmin: true },
    });
    mockState.userInfoData = [{ is_admin: false }];

    const req = new NextRequest("https://example.test/admin/users");
    const res = await updateSession(req);

    expect(res.type).not.toBe("error");
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location");
    expect(location).toBeTruthy();
    expect(new URL(location!).pathname).toBe("/");
  });

  it("admin kullaniciyi gecirir", async () => {
    mockState.user = makeUser({
      id: "55555555-5555-5555-5555-555555555555",
      user_metadata: { isAdmin: true },
    });
    mockState.userInfoData = [{ is_admin: true }];

    const req = new NextRequest("https://example.test/admin/users");
    const res = await updateSession(req);

    expect(res.type).not.toBe("error");
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });
});
