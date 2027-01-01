// Yanıt şekilleri: docs/qr/api-sozlesmesi.md

// POST /qr/sessions (bölüm 1)
export type QrSession = {
    session_id: string,
    qr_url: string,
    session_code: string,
    expires_at: string,
    expires_in: number, // kalan saniye; geri sayım bununla yapılır
}

// GET /qr/sessions/{session_id} (bölüm 2)
export type QrSessionStatus =
    | { status: "pending", expires_at: string }
    | {
        status: "scanned",
        customer: { name: string, school_number_masked: string },
        discount: { title: string },
        session_code: string,
        expires_at: string,
    }
    | { status: "confirmed" | "expired" | "cancelled" }

// POST /qr/sessions/{session_id}/confirm (bölüm 4)
export type QrConfirmation = { status: "confirmed" }
