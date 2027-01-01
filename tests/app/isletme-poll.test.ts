import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getQrSession = vi.hoisted(() => vi.fn());
vi.mock("@/utils/isletme_client_util", () => ({ getQrSession }));

import { POLL_MS, pollSession } from "@/utils/isletme_poll_util";

const PENDING = { status: "pending", expires_at: "" };
const NOW = 1_000_000;
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("pollSession: sunucuya duzenli durum sorma", () => {
  let page: EventTarget & { visibilityState: string };
  let stop: () => void = () => {};

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    page = Object.assign(new EventTarget(), { visibilityState: "visible" });
    vi.stubGlobal("document", page);
    getQrSession.mockReset();
    getQrSession.mockResolvedValue(PENDING);
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("2 saniyede bir sorar ve yaniti iletir", async () => {
    const onStatus = vi.fn();
    stop = pollSession("s1", null, onStatus, vi.fn());
    expect(getQrSession).not.toHaveBeenCalled();
    await advance(POLL_MS * 3);
    expect(POLL_MS).toBe(2000);
    expect(getQrSession.mock.calls).toEqual([["s1"], ["s1"], ["s1"]]);
    expect(onStatus.mock.calls).toEqual([[PENDING], [PENDING], [PENDING]]);
  });

  it("sure bittigi anda, siradaki turu beklemeden sorar", async () => {
    stop = pollSession("s1", NOW + 500, vi.fn(), vi.fn());
    await advance(499);
    expect(getQrSession).toHaveBeenCalledTimes(0);
    await advance(1);
    expect(getQrSession).toHaveBeenCalledTimes(1);
  });

  it("sunucu hata verirse vazgecmez, ama sure bitmis olsa da 2 saniye bekler", async () => {
    const onStatus = vi.fn();
    const onError = vi.fn();
    const error = new Error("network_error");
    getQrSession.mockRejectedValueOnce(error);
    stop = pollSession("s1", NOW + 500, onStatus, onError);
    await advance(500);
    expect(onError.mock.calls).toEqual([[error]]);
    expect(onStatus).not.toHaveBeenCalled();
    await advance(POLL_MS - 1);
    expect(getQrSession).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(onStatus).toHaveBeenCalledTimes(1);
  });

  it("yanit gelmeden ikinci istegi atmaz", async () => {
    getQrSession.mockReturnValue(new Promise(() => {}));
    stop = pollSession("s1", null, vi.fn(), vi.fn());
    await advance(POLL_MS * 5);
    page.dispatchEvent(new Event("visibilitychange"));
    expect(getQrSession).toHaveBeenCalledTimes(1);
  });

  it("sekmeye geri donulunce hemen sorar, sekme gizlenince sormaz", async () => {
    stop = pollSession("s1", null, vi.fn(), vi.fn());
    page.visibilityState = "hidden";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(getQrSession).toHaveBeenCalledTimes(0);
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(getQrSession).toHaveBeenCalledTimes(1);
  });

  it("durdurulunca yoldaki hatayi da iletmez", async () => {
    let fail: (error: Error) => void = () => {};
    getQrSession.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const onError = vi.fn();
    stop = pollSession("s1", null, vi.fn(), onError);
    await advance(POLL_MS);
    stop();
    fail(new Error("network_error"));
    await advance(POLL_MS * 2);
    expect(onError).not.toHaveBeenCalled();
  });

  it("durdurulunca yoldaki yaniti iletmez ve bir daha sormaz", async () => {
    let reply: (value: unknown) => void = () => {};
    getQrSession.mockReturnValue(new Promise((resolve) => (reply = resolve)));
    const onStatus = vi.fn();
    stop = pollSession("s1", null, onStatus, vi.fn());
    await advance(POLL_MS);
    stop();
    reply(PENDING);
    await advance(POLL_MS * 5);
    page.dispatchEvent(new Event("visibilitychange"));
    expect(onStatus).not.toHaveBeenCalled();
    expect(getQrSession).toHaveBeenCalledTimes(1);
  });
});
