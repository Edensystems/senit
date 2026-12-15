# Exchange Rate Management — Architecture & Implementation

**Updated:** 2026-12-16

## 1. Centralized Currency & Exchange Rate Service (`lib/currency.service.ts`)
- `RATE_TTL_MS` (default 6h via `EXCHANGE_RATE_TTL_MS`), in-memory `rateCache` + in-flight `ratePending` deduplication map, and `invalidateRateCache(base?, target?)` called on every admin rate mutation.
- `getAutoSyncEnabled()` / `setAutoSyncEnabled(enabled)` persisted in `system_settings` (`SystemSetting` key `exchange_rate_auto_sync`).
- `getExchangeRate(base, target)` enforces priority:
  1. Active `MANUAL` rate (`isActive: true`, `expiresAt > now`, `effectiveAt <= now`)
  2. Active `AUTOMATIC` rate (`isActive: true`, `expiresAt > now`, `effectiveAt <= now`)
  3. External provider lookup (`fetchExternalExchangeRate`) when `autoSync` is enabled, creating an active `AUTOMATIC` `ExchangeRate` + immutable `ExchangeRateHistory` entry.
- `getLocalizedPlanPrice(plan, countryCode)` enforces pricing precedence:
  1. Active administrator-defined country-specific override (`RegionalPlanPrice`)
  2. Active manually configured exchange rate (`MANUAL`)
  3. Valid automatically retrieved exchange rate (`AUTOMATIC`)
  4. Explicitly configured fallback base pricing.

## 2. Database Structure (`prisma/schema.prisma`)
- `ExchangeRate` (`exchange_rates`): `id`, `baseCurrency`, `targetCurrency`, `rate`, `source` (`MANUAL` | `AUTOMATIC`), `provider`, `effectiveAt`, `retrievedAt`, `expiresAt`, `isActive`, `description`, `updatedBy`, `createdAt`, `updatedAt`.
- `ExchangeRateHistory` (`exchange_rate_history`, immutable): `id`, `exchangeRateId`, `baseCurrency`, `targetCurrency`, `previousRate`, `newRate`, `source`, `provider`, `updatedBy`, `description`, `createdAt`.
- `SystemSetting` (`system_settings`): `key`, `value`, `updatedAt`.

## 3. Admin Dashboard (`app/admin/exchange-rates/page.tsx`)
1. **Exchange Rate Overview (M2):** Summary cards (Base Currency, Supported Currencies, Configured Rates, Last Update, Automatic Conversion status + toggle + sync button) and configured rates table with per-pair `MANUAL`/`AUTOMATIC` source toggle and `Active`/`Inactive` toggle.
2. **Manual Exchange Rate Update Form (M3):** Explicit direction (`1 Base = X Target`), decimal validation (`> 0`, finite), `Preview Conversion`, `Cancel`, and explicit confirmation modal displaying estimated impact on Silver/Gold/Platinum before saving.
3. **Manage Multiple Currencies (M4):** Dynamic bulk rate editor with add/remove rows, row-level + duplicate-pair validation, multi-pair conversion preview, and atomic `prisma.$transaction` save.
4. **Currency Conversion Preview (M6):** Live database plan impact table showing `Manual regional price`, `Manual exchange rate`, `Automatic exchange rate`, or `Fallback base price` badges and material-change warning.
5. **Exchange Rate History (M7):** Immutable audit log filterable by target currency.

## 4. Payment & Snapshot Isolation (M9)
- Exchange-rate updates invalidate `rateCache` immediately so new pricing queries and checkouts use the new rate.
- Existing `Payment` records store immutable snapshots (`originalAmount`, `originalCurrency`, `exchangeRate`, `chargedAmount`, `chargedCurrency`, `pricingSource`, `pricingTimestamp`) and are never recalculated retroactively.
