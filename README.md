# Khan Dera Restaurant POS

Order taking, 80mm thermal slip printing (cashier receipt + kitchen ticket), purchases, daily expenses, sales reports, and automatic daily PostgreSQL backups for **Khan Dera Restaurant & Fast Food**.
Designed to run locally on a single Windows PC using free, open-source software (Node.js 22 LTS, PostgreSQL 18, Express, React + Vite).

---

## Repository Structure

| Path | Purpose | Owner |
| --- | --- | --- |
| `backend/` | Express API, PostgreSQL queries, print worker, daily `pg_dump` backup scheduler ([backend/README.md](backend/README.md)) | Mehak |
| `frontend/` | React + Vite + Tailwind app (`/pos` cashier & `/admin` panel) ([frontend/README.md](frontend/README.md)) | Rabia (`/pos`), Zeenat (`/admin`) |
| `docs/` | Database schema, seed data, SQL migrations `001`–`004`, Windows deployment & restore guides | Mehak |

---

## Documentation

- **Windows PC Production Setup:** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- **Database Restore Guide:** [docs/RESTORE.md](docs/RESTORE.md)
- **Backend Setup & Env Reference:** [backend/README.md](backend/README.md)
- **Frontend Setup & Mock Mode:** [frontend/README.md](frontend/README.md)

---

## Quick Start (Development)

### 1. Backend (`http://localhost:4000`)
1. Create the database and apply `docs/schema.sql`, `docs/seed_menu.sql`, and all migrations (`001`–`004`) in order (see [backend/README.md](backend/README.md)):
   ```powershell
   createdb -U postgres restaurant_pos
   psql -U postgres -d restaurant_pos -f docs/schema.sql
   psql -U postgres -d restaurant_pos -f docs/seed_menu.sql
   psql -U postgres -d restaurant_pos -f docs/migrations/001_print_jobs_last_attempt.sql
   psql -U postgres -d restaurant_pos -f docs/migrations/002_menu_items_archived.sql
   psql -U postgres -d restaurant_pos -f docs/migrations/003_users_token_version.sql
   psql -U postgres -d restaurant_pos -f docs/migrations/004_orders_amount_received.sql
   ```
2. Configure environment and start the API:
   ```powershell
   cd backend
   cp .env.example .env   # fill in DATABASE_URL and JWT_SECRET (32+ chars in production)
   npm install
   npm run dev
   ```
   Verify `http://localhost:4000/api/health` returns `"ok": true, "db": "connected"`.

### 2. Frontend (`http://localhost:5173`)
```powershell
cd frontend
cp .env.example .env     # set VITE_USE_MOCK=false to use the live backend (mock is ON unless 'false')
npm install
npm run dev
```
Open `http://localhost:5173/pos` (cashier) or `http://localhost:5173/admin` (admin).

---

## Tests & Build (`frontend/`)

```powershell
cd frontend
npm run build      # production Vite + PWA build
npm test           # Vitest unit/component tests
npm run test:e2e   # Playwright end-to-end tests (mock mode)
```

---

## Git Rules
- `main` is always kept working. Never push to `main` directly or force-push.
- Create a feature/docs branch (e.g. `feature/backend`, `feature/cashier`, `feature/admin`, `docs/...`), commit clearly, and open a Pull Request for review before merging.
- Never commit `.env`, `.dump` backups, or generated `print-output/` / `logs/` files.
