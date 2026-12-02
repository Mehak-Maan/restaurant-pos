# Frontend (Rabia: cashier screen, Zeenat: admin panel)

React + Vite + Tailwind CSS. One app, two areas:
- `/pos`: cashier screen, code in `src/pages/pos` (Rabia)
- `/admin`: admin panel, code in `src/pages/admin` (Zeenat)
- Shared pieces (buttons, tables, layout) go in `src/components`. Tell each other before changing a shared file.

## Setup
```
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open http://localhost:5173/pos and http://localhost:5173/admin.
To open it on a phone: connect the phone to the same WiFi and use the Network address Vite prints.

## Mock data
`VITE_USE_MOCK=true` in `.env` means the app reads the JSON files in `src/mock` instead of the real backend,
so you can build screens before the backend is ready. Always call the API through `src/api/index.js`.
When Mehak's backend is ready, set `VITE_USE_MOCK=false`. The mock files have the same shape as the real API.
