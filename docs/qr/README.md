# QR özelliği

Restoran paneli kısa ömürlü QR gösterir; Turuncu Tik'li kullanıcı okutur; restoran onaylar.

- Geliştirme dalı: `feature/qr`
- Bayrak: `NEXT_PUBLIC_QR_ENABLED=true` olmadan yeni sayfalar kapalı (404)
- Sunucu: `qr-api/` (FastAPI). Service-role anahtarı yalnızca orada; Next.js ve tarayıcıya girmez.
- **Migration'ları yalnızca dev Supabase projesine uygula.** Canlı veritabanına doğrudan gitmesin.
- Sözleşme: `api-sozlesmesi.md` · kararlar: `../kararlar/`
- FastAPI her istekte JWT'yi doğrular ve rol/restoran kontrolünü kendi yapar; sayfa koruması tek başına yetmez.
