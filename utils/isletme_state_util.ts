import { QrSession, QrSessionStatus } from "@/types/types_qr";

// /isletme ekranının kuralları: hangi durumdan hangisine ne zaman geçilir.
// Saf fonksiyon: saat okumaz, istek atmaz; bu yüzden ekran olmadan test edilebilir.

type ScannedStatus = Extract<QrSessionStatus, { status: "scanned" }>;

export type ScreenState =
    | { name: "loading" } // oturum yok, yenisi isteniyor
    // endsAt: bitiş anı, bu cihazın saatine göre (Date.now() gibi milisaniye)
    | { name: "waiting", session: QrSession, endsAt: number }
    | {
        name: "scanned",
        session: QrSession,
        customer: ScannedStatus["customer"],
        discount: ScannedStatus["discount"],
    }
    | { name: "confirmed", session: QrSession }
    | { name: "error", code: string } // QR gösterilemiyor

export type ScreenEvent =
    | { type: "created", session: QrSession, now: number }
    // Sunucunun durum yanıtı; onaylama yanıtı da ({ status: "confirmed" }) böyle gelir.
    | { type: "status", sessionId: string, status: QrSessionStatus, now: number }
    | { type: "createFailed", code: string }
    | { type: "pollFailed", sessionId: string, code: string, now: number }
    | { type: "restart" } // işletme iptal etti, sonuç ekranı bitti ya da yeniden deneniyor

export const initialState: ScreenState = { name: "loading" };

// Kendiliğinden düzelebilecek hatalar; diğerlerini beklemek çözmez.
export function isTransient(code: string) {
    return code === "network_error" || code === "unknown_error";
}

export function nextState(state: ScreenState, event: ScreenEvent): ScreenState {
    switch (event.type) {
        case "created":
            if (state.name !== "loading") return state;
            return {
                name: "waiting",
                session: event.session,
                // Sunucunun saatiyle (expires_at) karşılaştırmıyoruz: cihazın saati yanlış olabilir.
                endsAt: event.now + event.session.expires_in * 1000,
            };
        case "status":
            return applyStatus(state, event);
        case "createFailed":
            return state.name === "loading" ? { name: "error", code: event.code } : state;
        case "pollFailed":
            return applyPollError(state, event);
        case "restart":
            return initialState;
    }
}

type ActiveState = Extract<ScreenState, { name: "waiting" | "scanned" }>;

// Yanıt ekrandaki oturuma mı ait? Önceki oturumdan geç gelenler yok sayılır;
// sonuç ve hata ekranları da yalnızca "restart" ile kapanır.
function isCurrent(state: ScreenState, sessionId: string): state is ActiveState {
    return (state.name === "waiting" || state.name === "scanned") && state.session.session_id === sessionId;
}

function applyPollError(
    state: ScreenState,
    { sessionId, code, now }: Extract<ScreenEvent, { type: "pollFailed" }>
): ScreenState {
    if (!isCurrent(state, sessionId)) return state;
    // Geçici hatada bekle; ama süresi dolmuş QR'ı ekranda bırakma.
    const canWait = state.name === "scanned" || now < state.endsAt;
    return isTransient(code) && canWait ? state : { name: "error", code };
}

function applyStatus(
    state: ScreenState,
    { sessionId, status, now }: Extract<ScreenEvent, { type: "status" }>
): ScreenState {
    if (!isCurrent(state, sessionId)) return state;

    switch (status.status) {
        case "pending":
            // Süre bitince QR'ı sayaç değil, bu yanıt yeniler: müşteri son saniyede
            // okuttuysa yanıt "scanned" olur ve okutma kaybolmaz.
            return state.name === "waiting" && now >= state.endsAt ? initialState : state;
        case "scanned":
            if (state.name === "scanned") return state;
            return {
                name: "scanned",
                session: state.session,
                customer: status.customer,
                discount: status.discount,
            };
        case "confirmed":
            return { name: "confirmed", session: state.session };
        case "expired":
        case "cancelled":
            return initialState;
    }
}
