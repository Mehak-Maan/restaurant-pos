# Restoring a Database Backup (Khan Dera POS)

Backups are stored in custom PostgreSQL format (`.dump`) inside `D:\restaurant-pos-backups` (or your configured `BACKUP_DIR`).

## 1. Prerequisites on the new Windows PC
1. Install **PostgreSQL 18** (remember the `postgres` password and port, e.g. `5432` or `55432`).
2. Copy your latest `.dump` file (for example `restaurant_pos_2026-12-03_0300.dump`) from your USB drive or `D:\restaurant-pos-backups\`.

## 2. Create a fresh empty database
Open **Command Prompt** or **PowerShell** and run (replace `5432` with your PostgreSQL port if different):

```powershell
set PGPASSWORD=YOUR_POSTGRES_PASSWORD
"C:\Program Files\PostgreSQL\18\bin\createdb.exe" -U postgres -h 127.0.0.1 -p 5432 restaurant_pos
```

## 3. Restore the `.dump` file into the database
Run `pg_restore`:

```powershell
"C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" -U postgres -h 127.0.0.1 -p 5432 -d restaurant_pos --no-owner --no-privileges "D:\restaurant-pos-backups\restaurant_pos_2026-12-03_0300.dump"
```

> **Note:** If you are restoring into an **already existing** database and want to replace its tables and data, add `--clean --if-exists` before the `.dump` file path.

## 4. Verify the restored data
Check row counts in `psql`:

```powershell
"C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h 127.0.0.1 -p 5432 -d restaurant_pos -c "SELECT COUNT(*) AS categories FROM categories; SELECT COUNT(*) AS menu_items FROM menu_items; SELECT COUNT(*) AS orders FROM orders; SELECT COUNT(*) AS users FROM users;"
```

## 5. Start the POS server
1. Make sure `backend\.env` points `DATABASE_URL` to the restored database.
2. Start the backend (`npm start` or `scripts\start-prod.bat`) and open `http://localhost:4000/api/health` to confirm `db: "connected"`.
