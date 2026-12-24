# qr-api

QR özelliğinin sunucu tarafı (FastAPI). Şimdilik yalnızca `/health` ucu var.

> JWT doğrulama ve DB erişimi issue #3'ten (FastAPI modül tasarımı) sonra eklenir.

## Kurulum
```bash
cd qr-api
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # değerleri doldur; .env commit edilmez
```

## Komutlar
```bash
uvicorn app.main:app --reload   # http://localhost:8000/health
pytest
ruff check .
```

Service-role anahtarı yalnızca bu servisin ortamında durur; Next.js'e ve tarayıcıya girmez. Sözleşme: `../docs/qr/api-sozlesmesi.md`.
