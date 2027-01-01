import { QrSessionStatus } from "@/types/types_qr";
import { getQrSession } from "@/utils/isletme_client_util";

export const POLL_MS = 2000;

// Oturumun durumunu düzenli sorar; dönen fonksiyon sormayı durdurur.
// endsAt verilirse süre bittiği anda da sorar: QR'ın yenilenmesine o yanıt karar verir.
export function pollSession(
    sessionId: string,
    endsAt: number | null,
    onStatus: (status: QrSessionStatus) => void,
    onError: (error: unknown) => void
) {
    let stopped = false;
    let asking = false;
    let timer: ReturnType<typeof setTimeout>;

    const scheduleNext = () => {
        const untilEnd = endsAt === null ? POLL_MS : endsAt - Date.now();
        timer = setTimeout(ask, untilEnd > 0 ? Math.min(POLL_MS, untilEnd) : POLL_MS);
    };

    const ask = async () => {
        if (asking) return;
        asking = true;
        clearTimeout(timer);
        try {
            const status = await getQrSession(sessionId);
            if (!stopped) onStatus(status);
        } catch (error) {
            // Hatada da sormaya devam eder; ekranın değişip değişmeyeceğine kurallar karar verir.
            if (!stopped) onError(error);
        }
        asking = false;
        if (!stopped) scheduleNext();
    };

    // Arka plandaki sekmede zamanlayıcılar yavaşlar; geri dönünce beklemeden sor.
    const askWhenVisible = () => {
        if (document.visibilityState === "visible") ask();
    };

    scheduleNext();
    document.addEventListener("visibilitychange", askWhenVisible);

    return () => {
        stopped = true;
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", askWhenVisible);
    };
}
