import { QrSession } from "@/types/types_qr";

// MOCK: gerçek sunucu gelince (#37) yalnızca bu dosya değişecek.

// Sözleşmede süre henüz kesinleşmedi (60-120 sn).
export const MOCK_SESSION_SECONDS = 60;

// Müşteri ile işletme kodu gözle karşılaştırır; karışan 0/O ve 1/I yok.
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomBytes(length: number) {
    return Array.from(crypto.getRandomValues(new Uint8Array(length)));
}

function randomHex(byteLength: number) {
    return randomBytes(byteLength).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Gerçek API'de discountId istek gövdesinde gidecek: { "discount_id": 12 }
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function createQrSession(discountId: number): Promise<QrSession> {
    return {
        session_id: `mock-${randomHex(8)}`,
        qr_url: `${window.location.origin}/orange-tick/qr?t=${randomHex(32)}`,
        session_code: randomBytes(4).map((b) => CODE_CHARS[b % CODE_CHARS.length]).join(""),
        expires_at: new Date(Date.now() + MOCK_SESSION_SECONDS * 1000).toISOString(),
    };
}
