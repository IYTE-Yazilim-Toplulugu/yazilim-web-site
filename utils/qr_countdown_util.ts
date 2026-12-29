// "now" parametre olarak gelir; böylece testte istediğimiz anı verebiliriz.
export function remainingSeconds(expiresAt: string, now: number) {
    const ms = new Date(expiresAt).getTime() - now;
    return Math.max(0, Math.ceil(ms / 1000));
}

// 42 -> "0:42"
export function formatSeconds(seconds: number) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
