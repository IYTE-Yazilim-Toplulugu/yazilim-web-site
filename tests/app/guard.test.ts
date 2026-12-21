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

import {
  getCurrentUser,
  getUserFlags,
  requireAdmin,
  requireUser,
} from "@/lib/auth/guard";

describe("Senaryo 18: Yetki kontrolu (lib/auth/guard)", () => {
  beforeEach(() => {
    serverAuth.reset();
    service.reset();
  });

  it("oturum yoksa getCurrentUser null doner; requireUser ve requireAdmin UNAUTHENTICATED firlatir", async () => {
    serverAuth.setUser(null);

    await expect(getCurrentUser()).resolves.toBeNull();
    await expect(requireUser()).rejects.toThrow("UNAUTHENTICATED");
    await expect(requireAdmin()).rejects.toThrow("UNAUTHENTICATED");
    expect(service.queries).toHaveLength(0);
  });

  it("auth.getUser hata dondururse getCurrentUser null doner ve requireUser UNAUTHENTICATED firlatir", async () => {
    serverAuth.setUser(null, { message: "Auth session missing" });

    await expect(getCurrentUser()).resolves.toBeNull();
    await expect(requireUser()).rejects.toThrow("UNAUTHENTICATED");
  });

  it("user_infos tablosunda admin olmayan uye user_metadata.isAdmin=true olsa bile requireAdmin FORBIDDEN alir", async () => {
    const spoofedMember = makeUser({
      id: "11111111-1111-1111-1111-111111111111",
      user_metadata: { isAdmin: true, isSpecial: true, isStudent: true },
    });
    serverAuth.setUser(spoofedMember);
    service.setTableResponse("user_infos", {
      data: { is_admin: false, is_special: false, is_student: true },
      error: null,
    });

    await expect(requireUser()).resolves.toMatchObject({ id: spoofedMember.id });
    await expect(requireAdmin()).rejects.toThrow("FORBIDDEN");

    const flags = await getUserFlags(spoofedMember.id);
    expect(flags).toEqual({
      is_admin: false,
      is_special: false,
      is_student: true,
    });
  });

  it("user_infos satiri yoksa veya hata donerse getUserFlags tum bayraklari false doner ve requireAdmin FORBIDDEN firlatir", async () => {
    const member = makeUser({
      id: "33333333-3333-3333-3333-333333333333",
      user_metadata: { isAdmin: true },
    });
    serverAuth.setUser(member);
    service.setTableResponse("user_infos", { data: null, error: null });

    await expect(getUserFlags(member.id)).resolves.toEqual({
      is_admin: false,
      is_special: false,
      is_student: false,
    });
    await expect(requireAdmin()).rejects.toThrow("FORBIDDEN");

    service.setTableResponse("user_infos", {
      data: null,
      error: { message: "x" },
    });

    await expect(getUserFlags(member.id)).resolves.toEqual({
      is_admin: false,
      is_special: false,
      is_student: false,
    });
    await expect(requireAdmin()).rejects.toThrow("FORBIDDEN");
  });

  it("user_infos.is_admin string 'true' veya sayi 1 ise strict boolean kontroluyle FORBIDDEN firlatir", async () => {
    const member = makeUser({
      id: "44444444-4444-4444-4444-444444444444",
      user_metadata: { isAdmin: true },
    });
    serverAuth.setUser(member);

    service.setTableResponse("user_infos", {
      data: { is_admin: "true", is_special: "true", is_student: "true" },
      error: null,
    });
    await expect(getUserFlags(member.id)).resolves.toEqual({
      is_admin: false,
      is_special: false,
      is_student: false,
    });
    await expect(requireAdmin()).rejects.toThrow("FORBIDDEN");

    service.setTableResponse("user_infos", {
      data: { is_admin: 1, is_special: 1, is_student: 1 },
      error: null,
    });
    await expect(getUserFlags(member.id)).resolves.toEqual({
      is_admin: false,
      is_special: false,
      is_student: false,
    });
    await expect(requireAdmin()).rejects.toThrow("FORBIDDEN");
  });

  it("user_infos.is_admin === true olan admin kullanici requireAdmin den gecer", async () => {
    const adminUser = makeUser({
      id: "55555555-5555-5555-5555-555555555555",
      user_metadata: { isAdmin: false },
    });
    serverAuth.setUser(adminUser);
    service.setTableResponse("user_infos", {
      data: { is_admin: true, is_special: false, is_student: false },
      error: null,
    });

    await expect(requireAdmin()).resolves.toMatchObject({ id: adminUser.id });
  });
});
