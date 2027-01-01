# QR API sözleşmesi — v0.1 (taslak)

Durum: öneri. Değişiklik için bu dosyayı güncelleyen PR aç; ekranlar mock'u buna göre yazar.
Sunucu: FastAPI modülü (`qr-api/`). Kimlik: her istekte `Authorization: Bearer <Supabase access_token>`; FastAPI JWT'yi doğrular (doğrulama yolu issue "FastAPI modül tasarımı"nda belirlenir). Uç yolları öneridir, sahibi değiştirebilir.

## Durumlar
`pending → scanned → confirmed` · `expired` · `cancelled`
- `pending`: restoran QR'ı oluşturdu, kimse okutmadı.
- `scanned`: giriş yapmış, `is_special` olan kullanıcı okuttu; restoran onayı bekleniyor.
- `confirmed`: restoran onayladı, kullanım kaydedildi.

## Genel kurallar
- QR içeriği yalnızca `…/orange-tick/qr?t=<token>`; kullanıcı bilgisi yok.
- Token 32 bayt rastgele; veritabanında yalnızca hash'i.
- Her çağrıda FastAPI JWT'yi doğrular (algoritma, `iss`, `aud=authenticated`), ardından rol/restoran eşleşmesini kontrol eder. Bearer yok/geçersiz → `401 not_authenticated`; yanlış rol/restoran → `403`.
- Süre: 60 sn. `expires_at` sunucu saatiyle; istemci geri sayımı `expires_in` (kalan saniye) ile yapar, cihaz saatini `expires_at` ile karşılaştırmaz.

## 1. Oturum oluştur (işletme)
`POST /qr/sessions`
İstek: `{ "discount_id": 12 }`
Yanıt:
```json
{ "session_id": "…", "qr_url": "https://…/orange-tick/qr?t=…", "session_code": "K7P2", "expires_at": "2026-12-20T12:01:00Z", "expires_in": 60 }
```

## 2. Oturum durumu (işletme, polling)
`GET /qr/sessions/{session_id}`
Yanıt (taranmamış):
```json
{ "status": "pending", "expires_at": "…" }
```
Yanıt (taranmış):
```json
{ "status": "scanned", "customer": { "name": "Ayşe Y.", "school_number_masked": "2021****12" }, "discount": { "title": "…" }, "session_code": "K7P2", "expires_at": "…" }
```

## 3. Tara (kullanıcı)
`POST /qr/scan`
İstek: `{ "token": "…" }`
Yanıt: `{ "status": "scanned", "restaurant": "…", "discount": "…", "session_code": "K7P2" }`

## 4. Onayla (işletme)
`POST /qr/sessions/{session_id}/confirm`
İstek: gövde yok; yoldaki `session_id` yeter.
Yanıt: `{ "status": "confirmed" }`
Atomik olmalı: durum güncelleme + `redemptions` kaydı tek transaction'da.

## 5. Kullanıcı durumu (polling)
`GET /qr/scan/status?t=<token>`
Yanıt: `{ "status": "scanned" | "confirmed" | "expired" }`

## Hata kodları
`not_authenticated` (401), `not_special`, `not_merchant`, `wrong_restaurant`, `token_not_found`, `token_expired`, `already_used`, `daily_limit_reached`, `invalid_request`

## Açık sorular
1. Giriş yönlendirmesi süreyi tüketirse ilk taramada token kullanıcıya bağlanıp uzatılsın mı?
2. Günlük limit gün sınırı `Europe/Istanbul`'a göre mi hesaplanacak? (öneri: evet)
3. Reddetme (`cancelled`) bu sürümde var mı?
