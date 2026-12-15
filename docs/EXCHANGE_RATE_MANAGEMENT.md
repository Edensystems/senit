# Exchange Rate Management — M0 Audit

**Date:** 2026-12-16

## 1. Existing Service (`lib/currency.service.ts`)

* `RATE_TTL_MS` 6h (`EXCHANGE_RATE_TTL_MS` env), `rateCache` Map + `ratePending` dedup Map
* `getCountryCurrency(code)`, `getSupportedPaymentMethods(country)`, `getExchangeRate(base,target)` → check `rateCache` → `prisma.exchangeRate.findFirst expiresAt>now` → `fetchKoraOrFallbackRate` → cache + `prisma.exchangeRate.create` with `expiresAt = now+TTL`
* `fetchKoraOrFallbackRate` — if `KORA_MOCK true` returns null (manual/DB), else `exchangerate.host/convert?from=&to=`
* `convertPrice`, `roundCurrency` (XAF/XOF 0 decimals else 2, half-up), `formatCurrency`, `getLocalizedPlanPrice` (1. manual `RegionalPlanPrice` isActive, 2. `KES→target` via `getExchangeRate`, 3. fallback base), `detectCountry` (cookie `sd_country` > `x-user-country` > IP `x-vercel-ip-country`/`cf-ipcountry` > locale > `KE`)

## 2. ExchangeRate Model (`prisma/schema.prisma`)

```prisma
model ExchangeRate {
  id baseCurrency targetCurrency rate Decimal(12,6) provider retrievedAt expiresAt createdAt updatedAt
  @@index([baseCurrency, targetCurrency]) @@index([expiresAt])
}
```
* Fields: `baseCurrency`, `targetCurrency`, `rate`, `provider` default `kora`, `retrievedAt`, `expiresAt`, `createdAt/updatedAt`
* Missing per M7 spec: `source` (MANUAL/AUTOMATIC), `effectiveAt`, `updatedBy`, `description`, `isActive`, `previous rate` history. Currently only latest valid `expiresAt>now` used.

## 3. Regional Pricing Overrides

* `RegionalPlanPrice` (`planId+countryCode` unique, `localizedPrice`, `pricingSource manual`, `isActive`, `currencyCode`) — manual overrides take precedence in `getLocalizedPlanPrice`.
* `CountryCurrency` (8: KE/NG/GH/ZA/TZ/EG/CM/CI) — `isEnabled`.

## 4. Subscription Plan Pricing

* `SubscriptionPlan` `price` KES master, `durationValue/Unit`, `benefits`, `isPopular` — `seed` Silver 200 `1 DAYS`, Gold 700 `7 DAYS` `isPopular`, Platinum 2000 `1 MONTHS`.
* `getLocalizedPlanPrice` uses `plan.price` as base, converts via rate.

## 5. Country Config

* `lib/country.ts` + `lib/geo/country-config.ts` (8 + 12 GLOBAL unsupported) — `getRegionalConfig`, `getAllRegionalConfigs`.

## 6. Kora Integration (`lib/kora.ts`, `app/api/payments/kora/*`)

* `koraInitializeCharge` uses `amount`/`currency` from `getLocalizedPlanPrice` snapshot (`chargedAmount/chargedCurrency`), not browser. `isKoraMock` bypass.

## 7. Admin Dashboard

* `app/admin/regional-pricing/page.tsx` — matrix `Silver|Gold|Platinum` per country, `Set Price`, `Refresh Rates` (`POST /api/admin/exchange-rates/refresh`), `Remove`.
* `app/admin/regional-settings/page.tsx` — `CountryCurrency` enable toggle.
* No dedicated `/admin/exchange-rates` page yet — this M will add.

## 8. Audit Logging

* `console.info("[audit] …")` for `regional_price_set`, `exchange_rates_refresh`, `plan_create` etc. No `ExchangeRateHistory` table — history must be added.

## Reuse

* Reuse `ExchangeRate` (extend, not replace), `getExchangeRate` cache/dedup/expiry logic, `RegionalPlanPrice` precedence, `COUNTRY_CURRENCIES` dataset, `kora` verification, admin layout/auth `requireAdmin`.

## Gap

* Need `source`/`effectiveAt`/`isActive`/`updatedBy`/`description` + `ExchangeRateHistory` immutable, bulk tx, preview, sync toggle, per-pair source control.
