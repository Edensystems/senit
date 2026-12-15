# Exchange Rate API — ScoreDash

**Auth:** `ADMIN` via `sd_session` (`requireAdmin`), `USER` 403, anon 401

## Admin

### GET /api/admin/exchange-rates
List overview: `baseCurrency`, `supportedCurrencies`, `rates[]` (`targetCurrency`, `rate`, `source` `MANUAL|AUTOMATIC`, `isActive`, `retrievedAt`), `lastUpdate`, `autoSync`

### POST /api/admin/exchange-rates
Create single: `{baseCurrency:"KES", targetCurrency:"NGN", rate:"11.63", effectiveAt:"2026-12-16", description, isActive}` → validates `base≠target`, `rate>0` Decimal, `isFinite`, `source` manual, creates `ExchangeRate` + `ExchangeRateHistory` (previous/new, `updatedBy`), invalidates `rateCache`

### PATCH /api/admin/exchange-rates/[id]
Update `rate/isActive/description` → new `ExchangeRateHistory`, `isActive false` keeps manual row but `getExchangeRate` skips it

### GET /api/admin/exchange-rates/history
`?base=KES&target=NGN` → `history[]` immutable `previousRate→newRate`, `updatedBy`, `createdAt`

### POST /api/admin/exchange-rates/bulk-update
`{rates:[{baseCurrency,targetCurrency,rate,effectiveAt,description,isActive}]}` → validates all, checks duplicate `base->target` in payload, `prisma.$transaction` (all or none), creates `ExchangeRate`+`History` per row, `P2002` → `409`

### POST /api/admin/exchange-rates/sync
`{targets:["NGN","GHS"]}` → for each `AUTOMATIC`+`isActive` fetches `exchangerate.host` (or Kora), validates, creates new `ExchangeRate` (`source AUTOMATIC`), skips `MANUAL` rows, never overwrites manual

### GET /api/admin/exchange-rates/preview?base=KES&target=NGN&rate=11.63
Returns `plans[{name,basePrice,localizedPrice,source}]` for Silver `200→2326`, Gold `700→8141`, Platinum `2000→23260` using live `RegionalPlanPrice` manual check first

## Public

### GET /api/currency/rates
`{rates:[{base, target, rate, symbol}]}` — only `isActive` `AUTOMATIC|MANUAL` rates, no `updatedBy`/`description`

All responses `{success, code}` on error, `Decimal` for `rate`, never trust frontend `rate` without `>0` check.
