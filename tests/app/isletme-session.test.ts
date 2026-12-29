import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQrSession, MOCK_SESSION_SECONDS } from "@/utils/isletme_client_util";

const NOW = new Date("2026-12-20T12:00:00Z");

describe("createQrSession (mock): sozlesmedeki POST /qr/sessions yaniti", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.stubGlobal("window", { location: { origin: "https://site.test" } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("yalnizca sozlesmedeki dort alani doner", async () => {
    const session = await createQrSession(12);
    expect(Object.keys(session).sort()).toEqual(
      ["expires_at", "qr_url", "session_code", "session_id"]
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

  it("expires_at simdiden MOCK_SESSION_SECONDS sonrasidir (ISO, UTC)", async () => {
    const { expires_at } = await createQrSession(12);
    expect(expires_at).toBe(new Date(NOW.getTime() + MOCK_SESSION_SECONDS * 1000).toISOString());
  });

  it("her cagri yeni bir oturum uretir", async () => {
    const a = await createQrSession(12);
    const b = await createQrSession(12);
    expect(a.session_id).not.toBe(b.session_id);
    expect(a.qr_url).not.toBe(b.qr_url);
  });
});
