import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmQrSession, createQrSession, getQrSession } from "@/utils/isletme_client_util";
import { MOCK_SCAN_AFTER_SECONDS } from "@/utils/isletme_mock_util";
import { initialState, isTransient, nextState, ScreenState } from "@/utils/isletme_state_util";
import { QrSession, QrSessionStatus } from "@/types/types_qr";

const NOW = 1_000_000;
const TIME_UP = NOW + 60_000;

const SESSION: QrSession = {
  session_id: "s1",
  qr_url: "https://site.test/orange-tick/qr?t=abc",
  session_code: "K7P2",
  expires_at: "2026-12-20T12:01:00Z",
  expires_in: 60,
};
const PENDING: QrSessionStatus = { status: "pending", expires_at: SESSION.expires_at };
const SCANNED: QrSessionStatus = {
  status: "scanned",
  customer: { name: "Ayşe Y.", school_number_masked: "2021****12" },
  discount: { title: "%10" },
  session_code: "K7P2",
  expires_at: SESSION.expires_at,
};

const answer = (state: ScreenState, status: QrSessionStatus, now = NOW, sessionId = "s1") =>
  nextState(state, { type: "status", sessionId, status, now });

const waiting = nextState(initialState, { type: "created", session: SESSION, now: NOW });
const scanned = answer(waiting, SCANNED);
const confirmed = answer(scanned, { status: "confirmed" });

describe("isletme ekraninin durum kurallari", () => {
  it("normal akis: loading, waiting, scanned, confirmed, yeniden loading", () => {
    expect(initialState).toEqual({ name: "loading" });
    expect(waiting).toEqual({ name: "waiting", session: SESSION, endsAt: TIME_UP });
    expect(scanned).toEqual({
      name: "scanned",
      session: SESSION,
      customer: { name: "Ayşe Y.", school_number_masked: "2021****12" },
      discount: { title: "%10" },
    });
    expect(confirmed.name).toBe("confirmed");
    expect(nextState(confirmed, { type: "restart" })).toEqual({ name: "loading" });
  });

  describe("QR beklerken", () => {
    it("sure bitmediyse pending yaniti hicbir seyi degistirmez", () => {
      expect(answer(waiting, PENDING, TIME_UP - 1)).toBe(waiting);
    });

    it("sure bittiyse ve kimse okutmadiysa yeni QR istenir", () => {
      expect(answer(waiting, PENDING, TIME_UP).name).toBe("loading");
    });

    it("son anda okutulduysa sure bitmis olsa bile QR yenilenmez", () => {
      expect(answer(waiting, SCANNED, TIME_UP + 1000).name).toBe("scanned");
    });
  });

  describe("musteri okuttuktan sonra", () => {
    it("sure coktan bitse bile ekran degismez", () => {
      expect(answer(scanned, SCANNED, TIME_UP + 600_000)).toBe(scanned);
    });

    it("gec gelen eski pending yaniti ekrani geri almaz", () => {
      expect(answer(scanned, PENDING, TIME_UP)).toBe(scanned);
    });

    it("isletme iptal ederse yeni QR istenir", () => {
      expect(nextState(scanned, { type: "restart" }).name).toBe("loading");
    });
  });

  it.each(["expired", "cancelled"] as const)("sunucu %s derse yeni QR istenir", (status) => {
    expect(answer(waiting, { status }).name).toBe("loading");
    expect(answer(scanned, { status }).name).toBe("loading");
  });

  it("onaylandiktan sonra gelen yanitlar sonucu silmez", () => {
    for (const status of [PENDING, SCANNED, { status: "expired" } as const]) {
      expect(answer(confirmed, status, TIME_UP)).toBe(confirmed);
    }
  });

  it("baska (eski) oturumun yaniti yok sayilir", () => {
    expect(answer(waiting, SCANNED, NOW, "eski")).toBe(waiting);
    expect(answer(scanned, { status: "confirmed" }, NOW, "eski")).toBe(scanned);
    expect(answer(initialState, SCANNED)).toBe(initialState);
  });

  it("ekranda oturum varken gelen ikinci oturum yok sayilir", () => {
    const second = { ...SESSION, session_id: "s2" };
    expect(nextState(waiting, { type: "created", session: second, now: NOW })).toBe(waiting);
  });
});

describe("sunucu hata verince", () => {
  const pollFailed = (state: ScreenState, code: string, now = NOW, sessionId = "s1") =>
    nextState(state, { type: "pollFailed", sessionId, code, now });

  it("yeni QR alinamazsa hata gosterilir, tekrar denenince yeniden istenir", () => {
    const error = nextState(initialState, { type: "createFailed", code: "network_error" });
    expect(error).toEqual({ name: "error", code: "network_error" });
    expect(nextState(error, { type: "restart" })).toEqual(initialState);
  });

  it("ekranda QR varken gelen eski 'alinamadi' haberi yok sayilir", () => {
    expect(nextState(waiting, { type: "createFailed", code: "network_error" })).toBe(waiting);
  });

  it.each(["network_error", "unknown_error"])("%s gecicidir: sure bitmediyse QR kalir", (code) => {
    expect(isTransient(code)).toBe(true);
    expect(pollFailed(waiting, code, TIME_UP - 1)).toBe(waiting);
  });

  it("sure bitti ve sunucuya ulasilamiyorsa gecersiz QR ekranda birakilmaz", () => {
    expect(pollFailed(waiting, "network_error", TIME_UP)).toEqual({ name: "error", code: "network_error" });
  });

  it("musteri okuttuysa gecici hata musteri bilgisini silmez", () => {
    expect(pollFailed(scanned, "network_error", TIME_UP + 600_000)).toBe(scanned);
  });

  it.each(["not_authenticated", "not_merchant", "token_not_found"])("%s kalicidir: hemen hata gosterilir", (code) => {
    expect(isTransient(code)).toBe(false);
    expect(pollFailed(waiting, code)).toEqual({ name: "error", code });
    expect(pollFailed(scanned, code)).toEqual({ name: "error", code });
  });

  it("baska oturumun hatasi ve onaydan sonra gelen hata yok sayilir", () => {
    expect(pollFailed(waiting, "token_not_found", NOW, "eski")).toBe(waiting);
    expect(pollFailed(confirmed, "token_not_found")).toBe(confirmed);
  });
});

describe("kurallar sahte sunucuyla birlikte", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.stubGlobal("window", { location: { origin: "https://site.test" } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("okutulan oturum sure bitince yenilenmez, onaylanir, sonra yeni QR'a donulur", async () => {
    const session = await createQrSession(12);
    const id = session.session_id;
    let state = nextState(initialState, { type: "created", session, now: Date.now() });
    const poll = async () => answer(state, await getQrSession(id), Date.now(), id);

    state = await poll();
    expect(state.name).toBe("waiting");

    vi.setSystemTime(NOW + MOCK_SCAN_AFTER_SECONDS * 1000);
    state = await poll();
    expect(state.name).toBe("scanned");

    vi.setSystemTime(NOW + 120_000);
    state = await poll();
    expect(state.name).toBe("scanned");

    state = answer(state, await confirmQrSession(id), Date.now(), id);
    expect(state.name).toBe("confirmed");
    expect(nextState(state, { type: "restart" })).toEqual(initialState);
  });
});
