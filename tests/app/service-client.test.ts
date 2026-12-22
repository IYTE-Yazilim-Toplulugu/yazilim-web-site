import { describe, it, expect, vi } from "vitest";

describe("Grup 4: Service key", () => {
  it("G4-09 iki anahtar da tanimliyken sunucu istemcisi SUPABASE_SERVICE_ROLE_KEY degerini kullanir, eskisini kullanmaz", async () => {
    const calls: Array<[unknown, unknown]> = [];

    vi.resetModules();
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: (url: unknown, key: unknown) => {
        calls.push([url, key]);
        return { mockedClient: true };
      },
    }));
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://sb.example.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fake-new-service-role-key");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_SERVICE_KEY", "fake-old-service-key");

    try {
      const mod = await import("@/lib/supabase/supabase");
      expect(mod.default).toEqual({ mockedClient: true });
      expect(calls).toEqual([
        ["https://sb.example.test", "fake-new-service-role-key"],
      ]);
      expect(JSON.stringify(calls)).not.toContain("fake-old-service-key");
    } finally {
      vi.doUnmock("@supabase/supabase-js");
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});
