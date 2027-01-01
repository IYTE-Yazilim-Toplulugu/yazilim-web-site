// "now" parametre olarak gelir; böylece testte istediğimiz anı verebiliriz.
export function remainingSeconds(endsAt: number, now: number) {
    return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

// 42 -> "0:42"
export function formatSeconds(seconds: number) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
