# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**PDV Lavanderia** — a Point-of-Sale system for laundry service businesses. Node.js/Express backend with a vanilla JavaScript ES Modules frontend, backed by SQLite.

## Commands

```bash
npm install       # Install dependencies
npm start         # Start server on http://localhost:3000

# Optional: seed initial data
node database/seedcustomers.js
node database/seedproducts.js
```

There are no build, test, or lint commands — no bundler, test suite, or linter is configured.

## Architecture

### Backend (MVC-style)

`server.js` → `src/routes/` → `src/controllers/` → `src/services/` → `database/database.js`

- **Routes**: declare Express endpoints and delegate to controllers
- **Controllers**: parse/validate request params, call service methods, send responses
- **Services**: all business logic — `orderService`, `customerService`, `productService`, `ledgerService`
- **Validation**: Joi schemas in `src/utils/validationSchemas.js` are applied in controllers

### Database

SQLite file: `database/lavanderia_ledger.db`. Schema is auto-applied from `database/schema.sql` on first run via `database/database.js`.

Key tables:
- `orders` / `order_items` / `order_payments` — order lifecycle
- `ledger_transactions` — **immutable** transaction log per customer (balances are computed by summing this table)
- `customer_prices` — per-customer price overrides for products

All multi-step DB writes use `db.transaction()` for atomicity (especially in `orderService`).

Order statuses:
- Execution: `AGUARDANDO_EXECUCAO` → `EM_EXECUCAO` → `AGUARDANDO_RETIRADA` / `AGUARDANDO_ENTREGA` → `CONCLUIDO`
- Payment: `AGUARDANDO_PAGAMENTO` → `PAGO` / `PAGO_PARCIALMENTE`

Payment methods: `SALDO` (customer balance), `DINHEIRO`, `PIX`, `DEBITO`, `CREDITO`

### Ledger Design

`ledgerService.js` computes balances by aggregating `ledger_transactions`. Supported types: `SALE`, `PAYMENT_RECEIVED`, `BONUS_ADDED`, `DISCOUNT_APPLIED`, `BALANCE_CORRECTION_CREDIT`, `BALANCE_CORRECTION_DEBIT`. Customers have a main balance and a separate bonus balance. `syncSaleTransactionForOrder()` is idempotent.

### Frontend

No build step — vanilla JS ES Modules served statically from `public/`.

Three pages: `index.html` (main PDV), `planning.html` (production scheduling), `receipt.html`.

Frontend modules:
- `public/js/main.js` — app state (`state` object) and event wiring
- `public/js/api.js` — all `fetch` calls to `/api/v1/*`
- `public/js/ui.js` — DOM rendering (renderOrder, renderProducts, renderCustomerInfo, etc.)
- `public/js/planning.js` — scheduling view logic

Typical flow: load products → search customer → load customer details + custom prices → build order → save atomically.

### API

All endpoints under `/api/v1/`. Key ones:
- `POST /orders/save` — create or update an order (atomic: items + payments + ledger)
- `GET /customers/:id/details` — customer info + computed balance
- `GET /customers/:id/products` — products with this customer's custom prices applied
- `GET /planning/daily-orders` — orders filtered by date range for scheduling view
