# Keepsake — Collaborative Digital Memory Book Platform

Production-ready multi-service architecture configured for **Vercel Services** deployment with **Supabase** (Auth, Storage, PostgreSQL) and **Razorpay** payments.

## Architecture (`vercel.json`)
- **`frontend/` (`frontend`, React + Vite + TypeScript):** Static SPA served on `/(.*)` with React Router fallback in `frontend/vercel.json`. Calls relative `/api/...` on the same origin.
- **`backend/` (`backend`, FastAPI + SQLAlchemy Async):** Public API on `/api/(.*)` (`app.main:app`). Owns auth, book/page CRUD, server-side watermarking (Pillow), entitlements, Razorpay verification, signed media/PDF proxying, and analytics.
- **`pdf_service/` (`pdf`, FastAPI + Playwright):** **Internal-only** stateless HTML-to-PDF renderer (`main:app`, `POST /render`). Bound to `backend` via Vercel's `PDF_SERVICE_URL` service binding.

## Production Environment Variables

### `backend` (Vercel Project Settings)
- `ENVIRONMENT=production`
- `DATABASE_URL` — Cloud PostgreSQL connection string (Supabase/Neon/RDS). `postgres://` and `postgresql://` are automatically converted to `postgresql+asyncpg://`, SSL is enabled for cloud hosts, and PgBouncer transaction pooler (`6543` / `pooler.supabase.com`) disables prepared statement caching automatically.
- `AUTH_PROVIDER=supabase`
- `STORAGE_PROVIDER=supabase`
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL` *(legacy `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_JWT_SECRET` also supported)*
- `SUPABASE_ORIGINALS_BUCKET=book-originals` (single private bucket — one compressed JPEG per photo; watermarked previews and PDFs are generated on-the-fly without extra storage)
- `MEDIA_SIGNING_SECRET` (strong random secret, min 32 chars)
- `PAYMENTS_PROVIDER=razorpay`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `PDF_SERVICE_SECRET` (optional shared secret matching `pdf_service`)
- **Do NOT set `PDF_SERVICE_URL` manually on Vercel** — Vercel injects it from the binding in `vercel.json`.

### `pdf_service` (Vercel Project Settings)
- `PDF_SERVICE_SECRET` (optional, must match `backend`)

### `frontend` (Vercel Project Settings)
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` *(legacy `VITE_SUPABASE_ANON_KEY` also supported)*

> Keep frontend `VITE_SUPABASE_*` and backend `AUTH_PROVIDER=supabase` in sync.

## Deployment & Local Multi-Service Testing
```bash
npm i -g vercel
vercel dev        # runs frontend, backend, and internal pdf service together
vercel --prod     # deploy all three services as one project
```

## Tests & Build Verification
```bash
TEST_DATABASE_URL=postgresql+asyncpg://.../<db>_test backend/.venv/bin/pytest -v backend/tests
cd frontend && npm run build
```
