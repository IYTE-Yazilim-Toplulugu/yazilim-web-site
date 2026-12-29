"use client";
import { useEffect, useState } from "react";

// active: ekran uyanık · unsupported: tarayıcıda bu özellik yok · blocked: cihaz izin vermedi
export type WakeLockStatus = "active" | "unsupported" | "blocked";

// Ekranı uyanık tutar; dönen fonksiyon çağrılınca bırakır.
export function keepScreenAwake(onChange: (status: WakeLockStatus) => void) {
    // HTTPS olmayan sayfalarda da wakeLock tanımlı değildir.
    if (!("wakeLock" in navigator)) {
        onChange("unsupported");
        return () => { };
    }

    let lock: WakeLockSentinel | null = null;
    let stopped = false;

    const requestLock = async () => {
        if (lock || document.visibilityState !== "visible") return;
        try {
            const newLock = await navigator.wakeLock.request("screen");
            // Beklerken sayfadan çıkıldıysa ya da başka bir kilit alındıysa bu fazladır.
            if (stopped || lock) {
                newLock.release();
                return;
            }
            lock = newLock;
            newLock.addEventListener("release", () => {
                lock = null;
                // Sekme gizlenince bırakılması normal; görünürken bırakıldıysa cihaz istemiyordur.
                if (!stopped && document.visibilityState === "visible") onChange("blocked");
            });
            onChange("active");
        } catch {
            if (!stopped) onChange("blocked");
        }
    };

    requestLock();
    // Tarayıcı, gizlenen sekmenin kilidini bırakır; geri dönünce yeniden iste.
    document.addEventListener("visibilitychange", requestLock);

    return () => {
        stopped = true;
        document.removeEventListener("visibilitychange", requestLock);
        lock?.release();
    };
}

// null: sonuç henüz belli değil
export function useWakeLock() {
    const [status, setStatus] = useState<WakeLockStatus | null>(null);
    useEffect(() => keepScreenAwake(setStatus), []);
    return status;
}
