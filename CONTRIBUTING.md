# Katkı rehberi

1. Bir issue seç, kendine ata (Assignees). Takılırsan issue'ya yorum yaz; soru sormak normal.
2. `feature/qr` dalından branch aç: `issue-4-kullanici-qr-sayfasi` gibi (issue numarası + kısa ad).
3. Çalışırken **Draft PR** aç (hedef: `feature/qr`). İş bitince "Ready for review" yap, açıklamaya `Closes #4` yaz.
4. Kısa bir demo ekle (ekran görüntüsü veya çıktı). Bir kişi inceler, onaylar, merge edilir.

Kurallar
- Bir issue 1–3 günlük iştir; büyükse böl.
- API anahtarı veya sır commit etme; `.env` kullan, `.env.example` güncelle.
- Migration'ı canlı Supabase'e uygulama; yalnızca dev projesine.
- Her FastAPI ucu JWT doğrular ve rol kontrolü yapar.
- Sözleşme (`docs/qr/api-sozlesmesi.md`) değişecekse önce sahibine yaz.
