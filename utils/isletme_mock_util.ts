import { QrSession, QrSessionStatus } from "@/types/types_qr";

// MOCK: FastAPI'nin yerine geçen sahte sunucu. #35 hazır olunca bu dosya silinecek.

export const MOCK_SESSION_SECONDS = 60;
// Oturum açıldıktan kaç saniye sonra müşteri okutmuş sayılsın?
// Sürenin dolmasını denemek için 60'tan büyük bir değer yaz.
export const MOCK_SCAN_AFTER_SECONDS = 10;

// Müşteri ile işletme kodu gözle karşılaştırır; karışan 0/O ve 1/I yok.
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

type MockSession = { session: QrSession, createdAt: number, confirmed: boolean };
const sessions = new Map<string, MockSession>();

function randomBytes(length: number) {
    return Array.from(crypto.getRandomValues(new Uint8Array(length)));
}

function randomHex(byteLength: number) {
    return randomBytes(byteLength).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function createSession(): QrSession {
    const createdAt = Date.now();
    const session = {
        session_id: `mock-${randomHex(8)}`,
        qr_url: `${window.location.origin}/orange-tick/qr?t=${randomHex(32)}`,
        session_code: randomBytes(4).map((b) => CODE_CHARS[b % CODE_CHARS.length]).join(""),
        expires_at: new Date(createdAt + MOCK_SESSION_SECONDS * 1000).toISOString(),
        expires_in: MOCK_SESSION_SECONDS,
    };
    sessions.set(session.session_id, { session, createdAt, confirmed: false });
    return session;
}

function readStatus({ session, createdAt, confirmed }: MockSession): QrSessionStatus {
    if (confirmed) return { status: "confirmed" };

    const age = (Date.now() - createdAt) / 1000;
    // Süresi dolmadan okutulduysa onay bekler, artık süresi dolmaz.
    if (MOCK_SCAN_AFTER_SECONDS < MOCK_SESSION_SECONDS && age >= MOCK_SCAN_AFTER_SECONDS) {
        return {
            status: "scanned",
            customer: { name: "Ayşe Y.", school_number_masked: "2021****12" },
            discount: { title: "%10 öğrenci indirimi" },
            session_code: session.session_code,
            expires_at: session.expires_at,
        };
    }
    if (age >= MOCK_SESSION_SECONDS) return { status: "expired" };
    return { status: "pending", expires_at: session.expires_at };
}

function fail(httpStatus: number, code: string) {
    return Response.json({ detail: code }, { status: httpStatus });
}

// fetch gibi çağrılır ve fetch gibi Response döner.
export async function mockQrFetch(path: string, init: RequestInit): Promise<Response> {
    if (init.method === "POST" && path === "/qr/sessions") return Response.json(createSession());

    const [, id, action] = path.match(/^\/qr\/sessions\/([^/]+)(\/confirm)?$/) ?? [];
    const found = id && sessions.get(decodeURIComponent(id));
    if (!found) return fail(404, "token_not_found");

    const current = readStatus(found);
    if (!action) return Response.json(current);

    if (current.status === "confirmed") return fail(409, "already_used");
    if (current.status === "expired") return fail(410, "token_expired");
    if (current.status !== "scanned") return fail(409, "invalid_request");
    found.confirmed = true;
    return Response.json({ status: "confirmed" });
}
