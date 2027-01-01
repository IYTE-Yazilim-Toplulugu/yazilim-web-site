import { beforeEach, describe, expect, it, vi } from "vitest";

// Burada sunucunun yerine gecip istedigimiz yaniti verdiriyoruz.
const serverFetch = vi.hoisted(() => vi.fn());
vi.mock("@/utils/isletme_mock_util", () => ({ mockQrFetch: serverFetch }));

import en from "@/messages/en.json";
import tr from "@/messages/tr.json";
import { confirmQrSession, createQrSession, errorCode, getQrSession, QrApiError } from "@/utils/isletme_client_util";

describe("isletme API'si: istekler ve hatalar", () => {
  // Suslu parantez sart: donen fonksiyonu vitest temizlik sanip test sonunda cagirir.
  beforeEach(() => {
    serverFetch.mockReset();
  });

  it("istekleri sozlesmedeki yol ve govdeyle gonderir", async () => {
    serverFetch.mockImplementation(async () => Response.json({}));
    await createQrSession(12);
    await getQrSession("a/b");
    await confirmQrSession("a/b");

    const calls = serverFetch.mock.calls.map(([path, init]) => [init.method, path, init.body]);
    expect(calls).toEqual([
      ["POST", "/qr/sessions", JSON.stringify({ discount_id: 12 })],
      ["GET", "/qr/sessions/a%2Fb", undefined],
      ["POST", "/qr/sessions/a%2Fb/confirm", undefined],
    ]);
  });

  it("sunucunun hata kodunu QrApiError olarak iletir", async () => {
    serverFetch.mockResolvedValue(Response.json({ detail: "not_merchant" }, { status: 403 }));
    const error = await createQrSession(12).catch((e) => e);
    expect(error).toBeInstanceOf(QrApiError);
    expect(error.code).toBe("not_merchant");
  });

  it("cevap vermeyen istegi sonsuza kadar beklemez (zaman asimi sinyali gonderir)", async () => {
    serverFetch.mockImplementation(async () => Response.json({}));
    await createQrSession(12);
    expect(serverFetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("errorCode her hatadan bir kod cikarir", () => {
    expect(errorCode(new QrApiError("already_used"))).toBe("already_used");
    expect(errorCode(new TypeError("x"))).toBe("unknown_error");
  });

  it("hata mesajlari iki dilde de var ve bos degil", () => {
    expect(Object.keys(tr.isletme.errors).sort()).toEqual(Object.keys(en.isletme.errors).sort());
    expect(Object.keys(tr.isletme.errors)).toEqual(expect.arrayContaining(["network_error", "unknown_error"]));
    for (const text of [...Object.values(tr.isletme.errors), ...Object.values(en.isletme.errors)]) {
      expect(text).not.toBe("");
    }
  });

  it("sunucuya ulasilamazsa network_error verir", async () => {
    serverFetch.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(createQrSession(12)).rejects.toMatchObject({ code: "network_error" });
  });

  it.each([
    ["JSON olmayan hata", () => new Response("<html>502</html>", { status: 502 })],
    ["kod yerine liste donen hata (FastAPI 422)", () => Response.json({ detail: [{ msg: "x" }] }, { status: 422 })],
    ["JSON olmayan basarili yanit", () => new Response("tamam")],
  ])("%s: unknown_error verir", async (_, response) => {
    serverFetch.mockResolvedValue(response());
    await expect(createQrSession(12)).rejects.toMatchObject({ code: "unknown_error" });
  });
});
