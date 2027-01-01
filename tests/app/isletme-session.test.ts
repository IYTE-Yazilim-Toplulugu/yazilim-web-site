import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmQrSession, createQrSession, getQrSession } from "@/utils/isletme_client_util";
import { MOCK_SCAN_AFTER_SECONDS, MOCK_SESSION_SECONDS } from "@/utils/isletme_mock_util";

const NOW = new Date("2026-12-20T12:00:00Z");
const wait = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

// API kodu sahte sunucuyla birlikte denenir; yanitlar docs/qr/api-sozlesmesi.md'deki sekilde olmali.
describe("isletme API'si (sahte sunucu)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.stubGlobal("window", { location: { origin: "https://site.test" } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe("createQrSession", () => {
    it("yalnizca sozlesmedeki bes alani doner", async () => {
      const session = await createQrSession(12);
      expect(Object.keys(session).sort()).toEqual(
        ["expires_at", "expires_in", "qr_url", "session_code", "session_id"]
      );
    });

    it("qr_url /orange-tick/qr adresini ve 32 baytlik token'i tasir", async () => {
      const url = new URL((await createQrSession(12)).qr_url);
      expect(url.origin + url.pathname).toBe("https://site.test/orange-tick/qr");
      expect([...url.searchParams.keys()]).toEqual(["t"]);
      expect(url.searchParams.get("t")).toMatch(/^[0-9a-f]{64}$/);
    });

    it("session_code karistirilabilen 0/O/1/I olmadan 4 karakterdir", async () => {
      for (let i = 0; i < 200; i++) {
        expect((await createQrSession(12)).session_code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
      }
    });

    it("sure 60 saniyedir; expires_at ile expires_in ayni ani gosterir", async () => {
      const session = await createQrSession(12);
      expect(MOCK_SESSION_SECONDS).toBe(60);
      expect(session.expires_in).toBe(60);
      expect(session.expires_at).toBe("2026-12-20T12:01:00.000Z");
    });

    it("her cagri yeni bir oturum uretir", async () => {
      const a = await createQrSession(12);
      const b = await createQrSession(12);
      expect(a.session_id).not.toBe(b.session_id);
      expect(a.qr_url).not.toBe(b.qr_url);
    });
  });

  describe("getQrSession", () => {
    it("kimse okutmadiysa pending doner", async () => {
      const { session_id, expires_at } = await createQrSession(12);
      expect(await getQrSession(session_id)).toEqual({ status: "pending", expires_at });
    });

    it("okutulunca musteriyi, indirimi ve kodu doner; e-posta ve telefon yoktur", async () => {
      const { session_id, session_code, expires_at } = await createQrSession(12);
      wait(MOCK_SCAN_AFTER_SECONDS);
      expect(await getQrSession(session_id)).toEqual({
        status: "scanned",
        customer: { name: "Ayşe Y.", school_number_masked: "2021****12" },
        discount: { title: expect.any(String) },
        session_code,
        expires_at,
      });
    });

    it("olmayan oturumda token_not_found hatasi verir", async () => {
      await expect(getQrSession("yok")).rejects.toMatchObject({ code: "token_not_found" });
    });
  });

  describe("confirmQrSession", () => {
    it("okutulan oturumu bir kez onaylar, ikincisi already_used verir", async () => {
      const { session_id } = await createQrSession(12);
      wait(MOCK_SCAN_AFTER_SECONDS);
      expect(await confirmQrSession(session_id)).toEqual({ status: "confirmed" });
      expect(await getQrSession(session_id)).toEqual({ status: "confirmed" });
      await expect(confirmQrSession(session_id)).rejects.toMatchObject({ code: "already_used" });
    });

    it("okutulmamis oturum onaylanamaz", async () => {
      const { session_id } = await createQrSession(12);
      await expect(confirmQrSession(session_id)).rejects.toMatchObject({ code: "invalid_request" });
      expect((await getQrSession(session_id)).status).toBe("pending");
    });
  });
});
