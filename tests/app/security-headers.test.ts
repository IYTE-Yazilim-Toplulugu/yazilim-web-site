import { describe, it, expect, vi } from "vitest";

const SUPABASE_URL = "https://sb.example.test";
const LOCAL_SUPABASE_URL = "http://127.0.0.1:54321";

function parseCsp(csp: string): Record<string, string[]> {
  const directives: Record<string, string[]> = {};
  for (const part of csp.split(";")) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    directives[tokens[0]] = tokens.slice(1);
  }
  return directives;
}

function toHeaderMap(headers: { key: string; value: string }[]) {
  const map: Record<string, string> = {};
  for (const header of headers) map[header.key] = header.value;
  return map;
}

function expectedCsp(
  supabaseUrl: string,
  supabaseWsUrl: string,
  isDev = false
): Record<string, string[]> {
  return {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'", "data:"],
    "connect-src": [
      "'self'",
      supabaseUrl,
      supabaseWsUrl,
      "https://api.ipify.org",
      "https://www.gstatic.com",
      "blob:",
      ...(isDev ? ["ws:", "wss:"] : []),
    ],
    "worker-src": ["'self'", "blob:"],
    "frame-src": [
      "https://www.openstreetmap.org",
      "https://www.youtube.com",
    ],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
}

async function loadSecurityHeaders() {
  return await import("@/lib/security-headers");
}

describe("Grup 4: Guvenlik basliklari", () => {
  it("G4-01 her yol icin bes guvenlik basligi tablodaki degerlerle doner; X-Powered-By kapali ve next.config tum yollara uygular", async () => {
    const { securityHeaders } = await loadSecurityHeaders();
    expect(typeof securityHeaders).toBe("function");

    const headers = securityHeaders({
      supabaseUrl: SUPABASE_URL,
      isDev: false,
    });

    expect(headers).toHaveLength(5);
    expect(headers.map((h: { key: string }) => h.key).sort()).toEqual(
      [
        "Content-Security-Policy",
        "X-Frame-Options",
        "X-Content-Type-Options",
        "Referrer-Policy",
        "Permissions-Policy",
      ].sort()
    );

    const map = toHeaderMap(headers);
    expect(parseCsp(map["Content-Security-Policy"])).toEqual(
      expectedCsp(SUPABASE_URL, "wss://sb.example.test")
    );
    expect(map["X-Frame-Options"]).toBe("DENY");
    expect(map["X-Content-Type-Options"]).toBe("nosniff");
    expect(map["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(map["Permissions-Policy"]).toBe(
      "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)"
    );

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL);
    try {
      const { default: config } = await import("../../next.config");
      expect(config.poweredByHeader).toBe(false);
      expect(typeof config.headers).toBe("function");
      const entries = await config.headers!();
      expect(entries).toHaveLength(1);
      expect(entries[0].source).toBe("/:path*");
      expect(entries[0].headers).toEqual(headers);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("G4-02 site hicbir sayfa cerceve icine alinamaz: CSP frame-ancestors none ve X-Frame-Options DENY", async () => {
    const { securityHeaders } = await loadSecurityHeaders();
    const map = toHeaderMap(
      securityHeaders({ supabaseUrl: SUPABASE_URL, isDev: false })
    );

    expect(map["X-Frame-Options"]).toBe("DENY");
    const csp = parseCsp(map["Content-Security-Policy"]);
    expect(csp["frame-ancestors"]).toEqual(["'none'"]);
  });

  it("G4-03 kullanilan dis adreslere izin var; disaridan script yuklemeye ve formu dis adrese gondermeye izin yok", async () => {
    const { securityHeaders } = await loadSecurityHeaders();
    const map = toHeaderMap(
      securityHeaders({ supabaseUrl: SUPABASE_URL, isDev: false })
    );
    const csp = parseCsp(map["Content-Security-Policy"]);

    expect(csp["connect-src"]).toEqual(
      expect.arrayContaining([
        "'self'",
        SUPABASE_URL,
        "wss://sb.example.test",
        "https://api.ipify.org",
        "https://www.gstatic.com",
        "blob:",
      ])
    );
    expect(csp["frame-src"]).toEqual(
      expect.arrayContaining([
        "https://www.openstreetmap.org",
        "https://www.youtube.com",
      ])
    );
    expect(csp["script-src"]).toEqual([
      "'self'",
      "'unsafe-inline'",
      "'unsafe-eval'",
    ]);
    expect(csp["script-src"].some((v) => /https?:|\*/.test(v))).toBe(false);
    expect(csp["form-action"]).toEqual(["'self'"]);
  });

  it("G4-04 iPhone fotograf donusumu icin unsafe-eval ve blob worker izinleri yerinde", async () => {
    const { securityHeaders } = await loadSecurityHeaders();
    const map = toHeaderMap(
      securityHeaders({ supabaseUrl: SUPABASE_URL, isDev: false })
    );
    const csp = parseCsp(map["Content-Security-Policy"]);

    expect(csp["script-src"]).toContain("'unsafe-eval'");
    expect(csp["worker-src"]).toContain("blob:");
  });

  it("G4-05 etkinlik sayfasi konum isteyebilir; kamera ve mikrofon kapali", async () => {
    const { securityHeaders } = await loadSecurityHeaders();
    const map = toHeaderMap(
      securityHeaders({ supabaseUrl: SUPABASE_URL, isDev: false })
    );
    const policy = map["Permissions-Policy"];
    const parts = policy.split(",").map((s: string) => s.trim());

    expect(parts).toEqual(
      expect.arrayContaining([
        "geolocation=(self)",
        "camera=()",
        "microphone=()",
      ])
    );
    expect(parts).not.toContain("geolocation=()");
  });

  it("G4-06 gelistirme modunda hot reload baglantisina izin var, canlida yok", async () => {
    const { securityHeaders } = await loadSecurityHeaders();

    const prodCsp = parseCsp(
      toHeaderMap(
        securityHeaders({ supabaseUrl: SUPABASE_URL, isDev: false })
      )["Content-Security-Policy"]
    );
    const devCsp = parseCsp(
      toHeaderMap(
        securityHeaders({ supabaseUrl: SUPABASE_URL, isDev: true })
      )["Content-Security-Policy"]
    );

    expect(prodCsp["connect-src"]).not.toContain("ws:");
    expect(prodCsp["connect-src"]).not.toContain("wss:");
    expect(devCsp["connect-src"]).toEqual([
      ...prodCsp["connect-src"],
      "ws:",
      "wss:",
    ]);
  });

  it("G4-07 Supabase adresi tanimli degilse acik hata cikar, eksik baslik uretmez", async () => {
    const { securityHeaders } = await loadSecurityHeaders();

    expect(() =>
      securityHeaders({ supabaseUrl: undefined, isDev: false })
    ).toThrowError("NEXT_PUBLIC_SUPABASE_URL is not set");
    expect(() =>
      securityHeaders({ supabaseUrl: "", isDev: false })
    ).toThrowError("NEXT_PUBLIC_SUPABASE_URL is not set");
  });

  it("G4-08 yerel Supabase adresinde adres ve port korunur, canli baglanti ws:// olur", async () => {
    const { securityHeaders } = await loadSecurityHeaders();
    const map = toHeaderMap(
      securityHeaders({ supabaseUrl: LOCAL_SUPABASE_URL, isDev: false })
    );
    const csp = parseCsp(map["Content-Security-Policy"]);

    expect(csp["connect-src"]).toContain("http://127.0.0.1:54321");
    expect(csp["connect-src"]).toContain("ws://127.0.0.1:54321");
    expect(csp["connect-src"]).not.toContain("https://127.0.0.1:54321");
    expect(csp["connect-src"]).not.toContain("wss://127.0.0.1:54321");
  });
});
