# Exchange Rate API — ScoreDash

**Admin Auth:** `ADMIN` session via `sd_session` (`requireExchangeAdmin` returns `401` if unauthenticated, `403` if non-admin).

## Admin Endpoints

### `GET /api/admin/exchange-rates`
Returns overview (`baseCurrency`, `supportedCurrencies`, `configuredRates`, `lastUpdate`, `autoSync`, `currencies[]`) and active/latest configured `rates[]`.

### `POST /api/admin/exchange-rates`
Creates a manual or automatic exchange rate inside a transaction:
- Validates `baseCurrency` and `targetCurrency` are supported and distinct.
- Validates `rate` is a finite positive `Decimal` (`> 0`).
- Validates `effectiveAt`.
- Protects against duplicate active rate submissions for the same pair/date/rate (`409 DUPLICATE_RATE`).
- Deactivates prior active rate for the pair, inserts new `ExchangeRate` + immutable `ExchangeRateHistory`, and calls `invalidateRateCache`.

### `PATCH /api/admin/exchange-rates/[id]`
Updates `isActive`, `source` (`MANUAL` | `AUTOMATIC`), `rate`, or `description` inside a transaction, appends an immutable `ExchangeRateHistory` record, and invalidates `rateCache`.

### `GET /api/admin/exchange-rates/history`
Supports optional `?base=`, `?target=`, and `?source=` filters. Returns immutable `ExchangeRateHistory` entries (`previousRate` → `newRate`, `source`, `provider`, `updatedBy`, `description`, `createdAt`).

### `POST /api/admin/exchange-rates/bulk-update`
Accepts `{ rates: [...] }` (max 20 rows). Validates all rows and checks for duplicate `base->target` pairs before executing an atomic `prisma.$transaction` that updates `ExchangeRate`, appends `ExchangeRateHistory`, and invalidates `rateCache`.

### `POST /api/admin/exchange-rates/sync`
Accepts `{ autoSync?: boolean, runSync?: boolean, targets?: string[] }`.
- Updates global `exchange_rate_auto_sync` when `autoSync` boolean is provided.
- Syncs `AUTOMATIC` pairs from the external provider while strictly skipping any currency pair with an active `MANUAL` rate.

### `GET /api/admin/exchange-rates/preview?base=KES&target=NGN&rate=11.63`
Calculates localized subscription prices across all active DB plans (`Silver`, `Gold`, `Platinum`, etc.) with `RegionalPlanPrice` override precedence, pricing source tags (`manual_regional`, `manual_rate`, `auto_rate`, `fallback`), and `materialWarning`.

### `POST /api/admin/exchange-rates/refresh`
Refreshes automatic rates for target currencies while skipping active `MANUAL` rates and logging `ExchangeRateHistory`.

## Public Endpoint

### `GET /api/currency/rates`
Returns active exchange rates (`{ base, target, rate, symbol, retrievedAt }`) without exposing internal administrative fields (`updatedBy`, `description`, IDs).
