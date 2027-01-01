// POST /qr/sessions yanıtı (docs/qr/api-sozlesmesi.md, bölüm 1)
export type QrSession = {
    session_id: string,
    qr_url: string,
    session_code: string,
    expires_at: string,
}
