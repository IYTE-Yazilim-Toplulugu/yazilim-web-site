import { afterEach, describe, expect, it, vi } from "vitest";

// Gerçek notFound() da özel bir hata fırlatarak sayfayı durdurur; burada onu taklit ediyoruz.
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

import IsletmePage from "@/app/isletme/page";

describe("/isletme: QR bayragi", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, "", "false", "1"])(
    "NEXT_PUBLIC_QR_ENABLED=%s iken 404 doner",
    async (value) => {
      vi.stubEnv("NEXT_PUBLIC_QR_ENABLED", value);
      await expect(IsletmePage()).rejects.toThrow("NOT_FOUND");
    }
  );

  it("NEXT_PUBLIC_QR_ENABLED=true iken sayfa acilir", async () => {
    vi.stubEnv("NEXT_PUBLIC_QR_ENABLED", "true");
    await expect(IsletmePage()).resolves.toBeTruthy();
  });
});
