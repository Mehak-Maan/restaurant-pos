# Khan Dera Restaurant POS — Windows PC Deployment Guide

This guide explains how to set up the Khan Dera Restaurant POS system on the restaurant's single Windows PC so the cashier screen, admin panel, printers, and daily backups run automatically.

---

## 1. Install Node.js & PostgreSQL and Create the Database

1. **Install Node.js LTS** (version 22 or newer):
   - Download the **LTS** Windows installer from https://nodejs.org and click Next through the installer.
2. **Install PostgreSQL 18**:
   - Download from https://www.postgresql.org/download/windows/.
   - During setup, write down the **password** you choose for the `postgres` user and the **port** (normally `5432`, or `55432` if changed).
3. **Create the database and load the schema, menu, and migrations**:
   Open **PowerShell** and run (replace `5432` with your port if different, and replace `YOUR_PASSWORD`):

   ```powershell
   $env:PGPASSWORD = "YOUR_PASSWORD"   # PowerShell. In Command Prompt use: set PGPASSWORD=YOUR_PASSWORD
   & "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -U postgres -h 127.0.0.1 -p 5432 restaurant_pos
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h 127.0.0.1 -p 5432 -d restaurant_pos -f "C:\restaurant-pos\docs\schema.sql"
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h 127.0.0.1 -p 5432 -d restaurant_pos -f "C:\restaurant-pos\docs\seed_menu.sql"
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h 127.0.0.1 -p 5432 -d restaurant_pos -f "C:\restaurant-pos\docs\migrations\001_print_jobs_last_attempt.sql"
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h 127.0.0.1 -p 5432 -d restaurant_pos -f "C:\restaurant-pos\docs\migrations\002_menu_items_archived.sql"
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h 127.0.0.1 -p 5432 -d restaurant_pos -f "C:\restaurant-pos\docs\migrations\003_users_token_version.sql"
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h 127.0.0.1 -p 5432 -d restaurant_pos -f "C:\restaurant-pos\docs\migrations\004_orders_amount_received.sql"
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h 127.0.0.1 -p 5432 -d restaurant_pos -f "C:\restaurant-pos\docs\migrations\005_print_jobs_cancelled.sql"
   Remove-Item Env:PGPASSWORD   # clear the password when done
   ```

---

## 2. Copy the App, Configure `backend\.env`, and Build the Frontend

1. Copy the `restaurant-pos` project folder to a permanent location, e.g. `C:\restaurant-pos\`.
2. In `C:\restaurant-pos\backend\`, copy `.env.example` to `.env` and fill in your real values:

   ```env
   PORT=4000
   NODE_ENV=production
   DATABASE_URL=postgres://postgres:YOUR_PASSWORD@127.0.0.1:5432/restaurant_pos
   JWT_SECRET=PUT_A_LONG_RANDOM_32_PLUS_CHARACTER_SECRET_HERE
   PRINT_MODE=file
   CASHIER_PRINT_MODE=windows
   KITCHEN_PRINT_MODE=network
   CASHIER_PRINTER=BIXOLON SRP-350plusIII
   KITCHEN_PRINTER_IP=192.168.1.50
   KITCHEN_PRINTER_PORT=9100
   OPEN_DRAWER=true
   PG_BIN=C:\Program Files\PostgreSQL\18\bin
   BACKUP_DIR=D:\restaurant-pos-backups
   BACKUP_HOUR=3
   ```

   > **Important:** In production (`NODE_ENV=production`), `JWT_SECRET` **must** be at least 32 characters long and not the default value, or the server will refuse to start. You can generate one with:
   > `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

3. Install backend dependencies:
   ```powershell
   cd C:\restaurant-pos\backend
   npm install
   ```

4. Build the frontend so the backend serves `/pos` and `/admin` directly on port `4000`:
   ```powershell
   cd C:\restaurant-pos\frontend
   npm install
   $env:VITE_USE_MOCK="false"
   npm run build
   ```
   Confirm `C:\restaurant-pos\frontend\dist\index.html` was created.

---

## 3. Create Users and Secure Default Settings

1. Create the first **admin** user and a **cashier** user from `C:\restaurant-pos\backend\`:
   ```powershell
   cd C:\restaurant-pos\backend
   npm run create-user -- "Owner Name" owner STRONG_PASSWORD admin
   npm run create-user -- "Cashier Name" cashier1 STRONG_PASSWORD cashier
   ```
2. Start the server once (`scripts\start-prod.bat`) and open `http://localhost:4000/api/health` in a browser. It should show `{"ok":true,"db":"connected",...}`.
3. Log in to the Admin Panel (`http://localhost:4000/admin`) with your admin account and update restaurant name, phone, tax %, service charge %, and printer settings if needed. Change any temporary passwords before going live.

---

## 4. Set Up the Printers (Bixolon SRP-350plusIII)

### A. Choose a Printer Setup (`backend\.env`)

Choose **one** of the three setups below and add its lines to `backend\.env`:

1. **ONE Bixolon printer** (for both cashier and kitchen slips):
   ```env
   CASHIER_PRINT_MODE=windows
   KITCHEN_PRINT_MODE=windows
   CASHIER_PRINTER=BIXOLON SRP-350plusIII
   OPEN_DRAWER=true
   ```
   *(Kitchen slips automatically use the same `CASHIER_PRINTER` by default, and the cash drawer opens only on cashier slips.)*

2. **TWO USB Bixolon printers** (Windows mode):
   Add `KITCHEN_PRINTER` with the exact Windows name of the second printer:
   ```env
   CASHIER_PRINT_MODE=windows
   KITCHEN_PRINT_MODE=windows
   CASHIER_PRINTER=BIXOLON SRP-350plusIII
   KITCHEN_PRINTER=<exact Windows name of the second printer>
   OPEN_DRAWER=true
   ```

3. **Kitchen Bixolon on Ethernet** (Network mode):
   Create a **DHCP Reservation (Static IP)** for the kitchen printer's MAC address in your router (e.g. `192.168.1.50`), then set:
   ```env
   KITCHEN_PRINT_MODE=network
   KITCHEN_PRINTER_IP=192.168.1.50
   KITCHEN_PRINTER_PORT=9100
   ```

### B. Bixolon SRP-350plusIII notes
- Install the official Windows driver from **bixolon.com**.
- Find the exact Windows printer name by running `Get-Printer | Select-Object Name` in PowerShell (or Control Panel -> Devices and Printers).
- Printing uses raw ESC/POS bytes, so setting a Windows default printer is not required.
- Plug the cash drawer cable into the printer's **RJ11 port** (`OPEN_DRAWER=true` opens it for cashier slips only, never kitchen slips).
- Print a self-test page (hold the **Feed** button while powering on the printer) to check USB, Ethernet IP/MAC, or serial details.
- Slips are **42 characters wide**; check line wrapping on the first real print, and test the cash drawer once.

### C. Test Both Printers
Log in as admin and call `POST /api/printers/test` (or use the Admin Panel printer test button):
```powershell
$tok = (Invoke-RestMethod -Method Post -Uri "http://localhost:4000/api/auth/login" -ContentType "application/json" -Body '{"username":"owner","password":"STRONG_PASSWORD"}').token
Invoke-RestMethod -Method Post -Uri "http://localhost:4000/api/printers/test" -Headers @{ Authorization="Bearer $tok" } -ContentType "application/json" -Body '{"printer":"cashier"}'
Invoke-RestMethod -Method Post -Uri "http://localhost:4000/api/printers/test" -Headers @{ Authorization="Bearer $tok" } -ContentType "application/json" -Body '{"printer":"kitchen"}'
```

---

## 5. Auto-Start on Windows Boot (NSSM Recommended)

Use **NSSM (Non-Sucking Service Manager)** so the POS server starts automatically when Windows boots and restarts automatically if it ever crashes.

1. Download **NSSM** (free) from https://nssm.cc/download and extract `nssm.exe` (64-bit) to `C:\tools\nssm.exe`.
2. Open **Command Prompt as Administrator** and run:
   ```bat
   C:\tools\nssm.exe install KhanDeraPOS "C:\restaurant-pos\backend\scripts\start-prod.bat"
   C:\tools\nssm.exe set KhanDeraPOS AppDirectory "C:\restaurant-pos\backend"
   C:\tools\nssm.exe set KhanDeraPOS DisplayName "Khan Dera POS Server"
   C:\tools\nssm.exe set KhanDeraPOS Start SERVICE_AUTO_START
   C:\tools\nssm.exe set KhanDeraPOS AppStdout "C:\restaurant-pos\backend\logs\service-out.log"
   C:\tools\nssm.exe set KhanDeraPOS AppStderr "C:\restaurant-pos\backend\logs\service-err.log"
   C:\tools\nssm.exe start KhanDeraPOS
   ```
   To restart later after updates: `C:\tools\nssm.exe restart KhanDeraPOS`.

**Alternative (Windows Task Scheduler):**
Open **Task Scheduler -> Create Task** -> Trigger: *At startup* -> Action: *Start a program* -> `C:\restaurant-pos\backend\scripts\start-prod.bat`, Start in: `C:\restaurant-pos\backend`, and check *Run whether user is logged on or not*.

---

## 6. Windows Firewall & Database Security

1. **Allow port 4000 on Private WiFi only** (so tablets/phones on the restaurant WiFi can open `http://<PC-IP>:4000/pos`, while public networks stay blocked):
   Open **PowerShell as Administrator**:
   ```powershell
   New-NetFirewallRule -DisplayName "Khan Dera POS (Port 4000)" -Direction Inbound -Protocol TCP -LocalPort 4000 -Profile Private -Action Allow
   ```
2. **Keep PostgreSQL local only**:
   Check `C:\Program Files\PostgreSQL\18\data\postgresql.conf` and verify `listen_addresses = 'localhost'` (never `'*'`). Do **not** open port `5432`/`55432` in the firewall.

---

## 7. Power Settings & Backups

1. **Prevent Windows from sleeping** (otherwise tablets lose connection and 3:00 AM backups won't run):
   Open **Settings -> System -> Power & sleep** (or Control Panel -> Power Options) and set **Sleep: Never** when plugged in.
2. **Automatic Daily Backups** (no Task Scheduler needed for backups):
   - The server backs up the database by itself every night after `BACKUP_HOUR` (`3` = 3:00 AM), and on startup if today's backup is missing. It only runs while the server is running, so make sure the server starts with Windows (section above).
   - No password prompt: the server takes the password from `DATABASE_URL` in `backend\.env`. Never write the password in any script or chat.
   - Backups are saved as `restaurant_pos_YYYY-MM-DD_HHmm.dump` in `BACKUP_DIR` (last 30 kept). The folder is created automatically, but the **drive must exist**: if the PC has no `D:` drive, use e.g. `BACKUP_DIR=C:\restaurant-pos-backups`.
   - Check once after setup: restart the server, then confirm a new `.dump` file appears in `BACKUP_DIR`.
3. **Copy Off the PC** (if the PC dies, local backups die with it):
   - Best: install **Google Drive for desktop**, sign in with the restaurant's account, and set `BACKUP_DIR` to a folder inside it, e.g. `BACKUP_DIR=G:\My Drive\restaurant-pos-backups`. Every backup then uploads automatically. Restart the server after changing `.env`.
   - Also, once a week, copy the newest `.dump` file onto a **USB drive** kept outside the restaurant.
   - Running a manual backup or restore in PowerShell: set the password with `$env:PGPASSWORD = "..."` (not `set`), only on that PC, and clear it afterwards with `Remove-Item Env:PGPASSWORD`.
   - To restore a backup on a new PC, see [RESTORE.md](RESTORE.md).

---

## 8. Troubleshooting

| Problem | What to check / fix |
| --- | --- |
| **Printer not printing** | 1. Check power, paper, and USB/LAN cable.<br>2. Open **Admin -> Print Jobs** (or `GET /api/print-jobs?status=failed`) to read `last_error`.<br>3. For cashier USB, check `Get-Printer` matches `CASHIER_PRINTER`. For kitchen LAN, run `ping 192.168.1.50` and test port `9100`.<br>4. Fix the issue and click **Retry** on the failed job. |
| **`"db": "not connected"` on `/api/health`** | 1. Open **Services (`services.msc`)** and make sure `postgresql-x64-18` is **Running**.<br>2. Verify `DATABASE_URL` port and password in `backend\.env`. |
| **Tablet/phone cannot open `http://<PC-IP>:4000/pos`** | 1. Confirm the PC and tablet are on the **same WiFi** and the Windows network profile is set to **Private** (not Public).<br>2. Run `ipconfig` on the PC to confirm `<PC-IP>` hasn't changed.<br>3. Re-check the Windows Firewall rule for TCP `4000`. |
| **Order numbers (`order_no`)** | `order_no` starts at `1` every day (`Asia/Karachi` midnight) via `next_order_no(CURRENT_DATE)` and never repeats within the same day. |
| **Where are logs & failed jobs?** | Request logs: `C:\restaurant-pos\backend\logs\YYYY-MM-DD.log`. Service logs (NSSM): `backend\logs\service-out.log` and `service-err.log`. Failed print jobs: `GET /api/print-jobs?status=failed`. |
