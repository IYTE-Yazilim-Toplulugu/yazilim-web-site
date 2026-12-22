export function securityHeaders(opts: {
    supabaseUrl: string | undefined;
    isDev: boolean;
}): { key: string; value: string }[] {
    if (!opts.supabaseUrl) {
        throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
    }

    const supabase = new URL(opts.supabaseUrl);
    const supabaseOrigin = supabase.origin;
    const supabaseWsOrigin = `${supabase.protocol === "https:" ? "wss:" : "ws:"}//${supabase.host}`;

    const connectSrc = [
        "'self'",
        supabaseOrigin,
        supabaseWsOrigin,
        "https://api.ipify.org",
        // Ana sayfadaki 3B logo Draco çözücüsünü buradan indiriyor; engellenince ana sayfa istisna veriyor.
        "https://www.gstatic.com",
        "blob:",
    ];
    if (opts.isDev) {
        // Geliştirme sunucusunun hot reload bağlantıları için.
        connectSrc.push("ws:", "wss:");
    }

    const csp = [
        "default-src 'self'",
        // 'unsafe-eval': iPhone HEIC dönüştürücüsü (heic2any) bu izin olmadan çalışmıyor; site içi geçişlerde ilk sayfanın CSP'si geçerli kaldığı için yalnız yükleme sayfalarına verilemez.
        "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https:",
        "font-src 'self' data:",
        `connect-src ${connectSrc.join(" ")}`,
        "worker-src 'self' blob:",
        "frame-src https://www.openstreetmap.org https://www.youtube.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ].join("; ");

    return [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
            key: "Permissions-Policy",
            // geolocation=(self): etkinlik detay sayfası kullanıcının konumunu isteyebilsin diye; kamera, mikrofon vb. kapalı.
            value: "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)",
        },
    ];
}
