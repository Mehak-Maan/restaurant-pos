# Khan Dera Restaurant POS

Order taking, kitchen and cashier slips, purchase and sales history for Khan Dera Restaurant & Fast Food.
One Windows PC runs everything, 2 receipt printers (cashier, kitchen). Everything is free software.

## Who works where
| Person | Folder | Work |
| --- | --- | --- |
| Mehak | `backend/`, `docs/` | API, database, print service, deployment guide |
| Rabia | `frontend/src/pages/pos` | Cashier screen |
| Zeenat | `frontend/src/pages/admin`, `backend/src/printing/templates` | Admin panel, reports, slip templates |

## Git rules
- `main` is always working. Never push to it directly.
- Make your own branch: `feature/backend`, `feature/cashier`, `feature/admin`.
- Commit often, then open a Pull Request. Someone else looks at it before merging.

## Start
1. Mehak: see `backend/README.md`.
2. Rabia and Zeenat: see `frontend/README.md` (works with mock data, no backend needed).
