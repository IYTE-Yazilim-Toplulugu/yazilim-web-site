import { QrConfirmation, QrSession, QrSessionStatus } from "@/types/types_qr";
import { mockQrFetch } from "@/utils/isletme_mock_util";

// MOCK: #35 hazır olunca sahte sunucu yerine gerçek fetch (adres ve Bearer ile) buraya gelecek.
const qrFetch: (path: string, init: RequestInit) => Promise<Response> = mockQrFetch;

// Sunucu bu sürede cevap vermezse vazgeç; yoksa ekran sonsuza kadar bekler.
const TIMEOUT_MS = 10_000;

// code: sözleşmedeki hata kodlarından biri ya da
// network_error (sunucuya ulaşılamadı), unknown_error (yanıt anlaşılamadı)
export class QrApiError extends Error {
    constructor(public code: string) {
        super(code);
        this.name = "QrApiError";
    }
}

export function errorCode(error: unknown) {
    return error instanceof QrApiError ? error.code : "unknown_error";
}

async function request<T>(method: "GET" | "POST", path: string, body?: object): Promise<T> {
    let response: Response;
    try {
        response = await qrFetch(path, {
            method,
            headers: { "Content-Type": "application/json" },
            body: body && JSON.stringify(body),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
    } catch {
        throw new QrApiError("network_error");
    }

    const data = await response.json().catch(() => null);
    if (response.ok && data) return data;

    // Hata gövdesinin şekli sözleşmede yok; FastAPI'nin varsayılanı { "detail": "..." }.
    throw new QrApiError(typeof data?.detail === "string" ? data.detail : "unknown_error");
}

export function createQrSession(discountId: number) {
    return request<QrSession>("POST", "/qr/sessions", { discount_id: discountId });
}

export function getQrSession(sessionId: string) {
    return request<QrSessionStatus>("GET", `/qr/sessions/${encodeURIComponent(sessionId)}`);
}

export function confirmQrSession(sessionId: string) {
    return request<QrConfirmation>("POST", `/qr/sessions/${encodeURIComponent(sessionId)}/confirm`);
}
