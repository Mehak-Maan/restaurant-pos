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

## Create the first admin
Run this once directly on the restaurant PC after loading `schema.sql`, installing `backend` dependencies (`npm install`), and setting `DATABASE_URL` in `backend/.env`:

```
node backend/scripts/create-user.js "Zeenat" admin StrongPass123 admin
```

Password must be at least 8 characters for `admin` (6 for `cashier`) and role must be `admin` or `cashier`. Once signed in as the first admin, create a second admin account (and cashier accounts) from the Admin Panel's **Users** page so you have a backup admin.

## Forgot the admin password
If the admin password is forgotten or all admin accounts are locked/deactivated, someone trusted with physical access to the restaurant PC can reset it locally using the recovery script:

1. Open Command Prompt on the restaurant PC in the project root (or `backend/`).
2. Make sure `backend/.env` is configured with `DATABASE_URL` and `npm install` has been run inside `backend/`.
3. Run:
   ```
   node backend/scripts/reset-admin-password.js <username> <new_password>
   ```
   For example:
   ```
   node backend/scripts/reset-admin-password.js admin NewPass123
   ```
4. The password must be at least 8 characters. The script hashes the new password with `bcryptjs`, updates `users.password_hash`, bumps `token_version` so old logins stop working, and re-activates the account (`is_active = true`).
5. **Security note:** Run this script only directly on the restaurant PC by a trusted owner/administrator — never expose it over the network.
