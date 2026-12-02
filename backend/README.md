# Backend (owner: Mehak)

Node.js + Express + PostgreSQL.

## Setup
1. Install Node.js LTS and PostgreSQL (both free).
2. Create the database and load the data:
   ```
   createdb -U postgres restaurant_pos
   psql -U postgres -d restaurant_pos -f ../docs/schema.sql
   psql -U postgres -d restaurant_pos -f ../docs/seed_menu.sql
   ```
3. `cp .env.example .env` and fill in `DATABASE_URL` and `JWT_SECRET`.
4. `npm install` then `npm run dev`.
5. Open http://localhost:4000/api/health. It should say `db: connected`.

## What is already here
- `src/routes/*.js`: every endpoint from the plan doc, returning 501 until implemented.
- `src/db.js`: `query()` and `withTransaction()` (use the transaction for orders).
- `src/printing/printers.js`: `printSlip()`, `file` mode works, `windows` and `network` are TODO.
- `src/printing/templates/`: slip layouts, owned by Zeenat.

## Order of work
1. `POST /api/auth/login`, `GET /api/menu`, `POST /api/orders` (the frontend needs these first).
2. Print jobs: save 2 `print_jobs` rows in the same transaction as the order, then a worker prints them and retries failures.
3. Everything else in the API table.
