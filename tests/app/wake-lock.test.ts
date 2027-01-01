import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepScreenAwake } from "@/hooks/use-wake-lock";

class FakeLock extends EventTarget {
  release = vi.fn(async () => {
    this.dispatchEvent(new Event("release"));
  });
}
class FakeDocument extends EventTarget {
  visibilityState = "visible";
  setVisibility(state: "visible" | "hidden") {
    this.visibilityState = state;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("keepScreenAwake", () => {
  let doc: FakeDocument;
  let locks: FakeLock[];
  let request: ReturnType<typeof vi.fn>;
  let onChange: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    doc = new FakeDocument();
    locks = [];
    request = vi.fn(async () => {
      const lock = new FakeLock();
      locks.push(lock);
      return lock;
    });
    onChange = vi.fn();
    vi.stubGlobal("document", doc);
    vi.stubGlobal("navigator", { wakeLock: { request } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("desteklenmiyorsa 'unsupported' bildirir", () => {
    vi.stubGlobal("navigator", {});
    keepScreenAwake(onChange)();
    expect(onChange.mock.calls).toEqual([["unsupported"]]);
  });

  it("kilit alininca 'active' bildirir", async () => {
    keepScreenAwake(onChange);
    await flush();
    expect(request).toHaveBeenCalledWith("screen");
    expect(onChange.mock.calls).toEqual([["active"]]);
  });

  it("cihaz reddederse 'blocked' bildirir", async () => {
    request.mockRejectedValue(new Error("NotAllowedError"));
    keepScreenAwake(onChange);
    await flush();
    expect(onChange.mock.calls).toEqual([["blocked"]]);
  });

  it("sekme gizlenip geri gelince uyari vermeden kilidi yeniden alir", async () => {
    keepScreenAwake(onChange);
    await flush();
    doc.setVisibility("hidden");
    await locks[0].release(); // tarayici gizlenen sekmede kilidi birakir
    doc.setVisibility("visible");
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
    expect(onChange.mock.calls).toEqual([["active"], ["active"]]);
  });

  it("ekran gorunurken cihaz kilidi birakirsa 'blocked' bildirir", async () => {
    keepScreenAwake(onChange);
    await flush();
    await locks[0].release();
    expect(onChange).toHaveBeenLastCalledWith("blocked");
  });

  it("sayfadan cikinca kilidi birakir ve bir daha istemez", async () => {
    const stop = keepScreenAwake(onChange);
    await flush();
    stop();
    doc.setVisibility("visible");
    await flush();
    expect(locks[0].release).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledOnce();
    expect(onChange.mock.calls).toEqual([["active"]]);
  });

  it("kilit gelmeden sayfadan cikilirsa gelen kilidi hemen birakir", async () => {
    keepScreenAwake(onChange)();
    await flush();
    expect(locks[0].release).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });
});
