// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Sunucunun yerine gecen, testten yonetilen basit bir sunucu.
const server = vi.hoisted(() => ({
  created: 0,
  confirms: 0,
  polls: 0,
  scanned: false,
  confirmed: false,
  failWith: null as string | null,
}));
vi.mock("@/utils/isletme_mock_util", () => ({
  mockQrFetch: async (path: string, init: RequestInit) => {
    if (path.endsWith("/confirm")) server.confirms++;
    else if (init.method === "GET") server.polls++;
    if (server.failWith === "network_error") throw new TypeError("Failed to fetch");
    if (server.failWith) return Response.json({ detail: server.failWith }, { status: 403 });

    if (path === "/qr/sessions") {
      server.created++;
      server.scanned = server.confirmed = false;
      return Response.json({
        session_id: `s${server.created}`,
        qr_url: `https://site.test/orange-tick/qr?t=${server.created}`,
        session_code: `KOD${server.created}`,
        expires_at: "2026-12-20T12:01:00Z",
        expires_in: 60,
      });
    }
    if (path.endsWith("/confirm")) {
      server.confirmed = true;
      return Response.json({ status: "confirmed" });
    }
    if (server.confirmed) return Response.json({ status: "confirmed" });
    if (!server.scanned) return Response.json({ status: "pending", expires_at: "" });
    return Response.json({
      status: "scanned",
      customer: { name: "Ayşe Y.", school_number_masked: "2021****12" },
      discount: { title: "%10" },
      session_code: `KOD${server.created}`,
      expires_at: "",
    });
  },
}));

import QrSessionScreen from "@/components/isletme/qr-session-screen";
import messages from "@/messages/tr.json";

const text = messages.isletme;

describe("/isletme ekrani", () => {
  let root: Root;
  let page: HTMLElement;

  // Zamani ilerletir ve React'in ekrani guncellemesini bekler.
  const wait = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
  const button = (label: string) =>
    [...page.querySelectorAll("button")].find((b) => b.textContent === label)!;
  const timer = () => page.querySelector("[role=timer]")?.textContent;

  const open = async () => {
    await act(async () =>
      root.render(
        // NextIntlClientProvider'in tipi children'i props icinde istiyor.
        // eslint-disable-next-line react/no-children-prop
        createElement(NextIntlClientProvider, {
          locale: "tr",
          messages,
          timeZone: "Europe/Istanbul",
          children: createElement(QrSessionScreen),
        })
      )
    );
    await wait(0);
  };

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers();
    Object.assign(server, { created: 0, confirms: 0, polls: 0, scanned: false, confirmed: false, failWith: null });
    page = document.body.appendChild(document.createElement("div"));
    root = createRoot(page);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    page.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("sure bitince yeni oturum acar, bunu her 60 saniyede tekrarlar", async () => {
    await open();
    expect(page.textContent).toContain("KOD1");
    expect(timer()).toBe("1:00");

    await wait(59);
    expect(page.textContent).toContain("KOD1");
    expect(timer()).toBe("0:01");

    for (const code of ["KOD2", "KOD3", "KOD4"]) {
      await wait(code === "KOD2" ? 1 : 60);
      expect(page.textContent).toContain(code);
      expect(timer()).toBe("1:00");
    }
    expect(server.created).toBe(4);
  });

  it("cihazin saati yanlis olsa da surekli yeni oturum istemez", async () => {
    vi.setSystemTime(new Date("2031-01-01T00:00:00Z")); // expires_at cok geride
    await open();
    await wait(30);
    expect(server.created).toBe(1);
    expect(timer()).toBe("0:30");
  });

  it("musteri okuttuktan sonra sure bitse de yenilemez; onaydan sonra yeni QR acar", async () => {
    await open();
    await wait(58);
    server.scanned = true;
    await wait(300);
    expect(server.created).toBe(1);
    expect(page.textContent).toContain("Ayşe Y.");
    expect(page.textContent).toContain("2021****12");
    expect(page.textContent).toContain("KOD1");

    await act(async () => button(text.scanned.confirm).click());
    await wait(0);
    expect(page.textContent).toContain(text.confirmed.title);

    await wait(5);
    expect(server.created).toBe(2);
    expect(page.textContent).toContain("KOD2");
  });

  it("son saniyede yapilan okutma kaybolmaz", async () => {
    await open();
    await wait(59);
    server.scanned = true;
    await wait(1);
    expect(server.created).toBe(1);
    expect(page.textContent).toContain("Ayşe Y.");
  });

  it("Onayla'ya ust uste basilsa da tek onay gider", async () => {
    await open();
    server.scanned = true;
    await wait(2);
    await act(async () => {
      const confirm = button(text.scanned.confirm);
      confirm.click();
      confirm.click();
      confirm.click();
    });
    expect(server.confirms).toBe(1);
  });

  it("Iptal onay gondermeden yeni QR acar", async () => {
    await open();
    server.scanned = true;
    await wait(2);
    await act(async () => button(text.scanned.cancel).click());
    await wait(0);
    expect(server.confirms).toBe(0);
    expect(page.textContent).toContain("KOD2");
  });

  it("onay basarisiz olursa nedenini yazar, musteri bilgisi ekranda kalir", async () => {
    await open();
    server.scanned = true;
    await wait(2);
    server.failWith = "daily_limit_reached";
    await act(async () => button(text.scanned.confirm).click());
    expect(page.textContent).toContain(text.scanned.not_confirmed);
    expect(page.textContent).toContain(text.errors.daily_limit_reached);
    expect(page.textContent).toContain("Ayşe Y.");
  });

  it("baglanti yoksa hata gosterir, baglanti gelince kendiliginden toparlar", async () => {
    server.failWith = "network_error";
    await open();
    expect(page.textContent).toContain(text.errors.network_error);
    server.failWith = null;
    await wait(10);
    expect(page.textContent).toContain("KOD1");
  });

  it("kalici hatada kendisi denemez, Tekrar dene ile dener", async () => {
    server.failWith = "not_merchant";
    await open();
    server.failWith = null;
    await wait(60);
    expect(page.textContent).toContain(text.errors.not_merchant);
    expect(server.created).toBe(0);
    await act(async () => button(text.error.retry).click());
    await wait(0);
    expect(page.textContent).toContain("KOD1");
  });

  it("taninmayan hata kodunda genel mesaji gosterir", async () => {
    server.failWith = "yeni_bir_kod";
    await open();
    expect(page.textContent).toContain(text.errors.unknown_error);
  });

  it("sayfadan cikilinca sunucuya sormayi birakir", async () => {
    await open();
    await wait(4);
    expect(server.polls).toBe(2);
    await act(async () => root.render(null));
    await wait(120);
    expect(server.polls).toBe(2);
    expect(server.created).toBe(1);
  });
});
