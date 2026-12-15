# Multi-Currency Architecture — ScoreDash M0 Audit

Date: 2026-12-15

## 1. Current Models (prisma/schema.prisma)

**SubscriptionPlan**
- id (UUID), name @unique, code String? @unique, description, price Decimal(10,2), currency String default "KES", durationHours Int, durationValue Int?, durationUnit String?, benefits Json?, badge String?, isActive, isPopular Boolean, displayOrder
- Seed: Silver 200 KES 24h (1 DAYS), Gold 700 KES 168h (7 DAYS, isPopular true, badge Most Popular), Platinum 2000 KES 720h (1 MONTHS)
- Price stored as Decimal, durationHours is source of truth for expiry via `calculateExpiration` (falls back to durationValue/Unit)

**Payment**
- id, userId, planId, subscriptionId?, provider KORA, reference @unique, providerReference?, amount Decimal, currency String default "KES", paymentMethod?, phoneNumber?, status INITIATED|PENDING|SUCCESSFUL|FAILED|CANCELLED|REFUNDED|EXPIRED, checkoutUrl?, providerResponse Json?, paidAt?, verifiedAt?, createdAt, updatedAt
- Stores snapshot `amount`+`currency` at creation, but no `originalAmount`/`exchangeRate`/`countryCode` fields. No `pricingSource`/`pricingTimestamp`.

**Subscription**
- id, userId, planId, paymentId @unique, startsAt, expiresAt, status PENDING|ACTIVE|EXPIRED|CANCELLED|REVOKED
- Entitlement via `canViewPaidPrediction` → `hasActiveSubscription` (`startsAt <= now < expiresAt`). Duration via `calculateExpiration` calendar-aware for MONTHS/YEARS.

**Missing for multi-currency:**
- No `CountryCurrency`, `RegionalPlanPrice`, `ExchangeRate` tables.
- No `Payment.countryCode`/`originalAmount`/`exchangeRate`/`chargedCurrency` snapshot.
- All prices assumed KES; frontend `formatPrice` and `SubscriptionPackages` hardcode `KSH`/`KES`, no conversion.

## 2. Services

**lib/subscription.ts / lib/subscription.service.ts**
- `durationHoursFromUnit`, `calculateExpiryCalendar` (UTC setUTCMonth/FullYear), `calculateExpiration(plan)`, `renewalStartsAt`, `getActiveSubscription` (lazy EXPIRED), `hasActiveSubscription`, `canViewPaidPrediction` (ADMIN bypass), `createSubscription` (queue), `expireSubscriptions` cron.
- No currency handling; `calculateExpiration` uses `plan.durationHours` or `durationValue/Unit`, not currency.

**lib/kora.ts**
- `koraBaseUrl()` env `KORA_BASE_URL` or `https://api.korapay.com`, `appBaseUrl()` from `APP_BASE_URL`/`NEXT_PUBLIC_APP_URL`
- `koraInitializeCharge({reference, amount, currency, phoneNumber, email, narration})` → `POST /merchant/api/v1/charges/mobile-money` with `notification_url: APP_BASE_URL/api/payments/kora/webhook`
- `koraVerifyCharge(reference)` → `GET /merchant/api/v1/charges/{ref}`
- `verifyKoraWebhookSignature(rawBody, sig)` HMAC sha256 hex/base64 timing-safe, header `x-kora-signature` etc.
- `isKoraMock()` when `KORA_MOCK=true` or `KORA_SECRET_KEY=mock` → returns MOCK ref, no network.
- Currently always uses `currency` passed from caller; caller in `app/api/payments/kora/initialize` uses `plan.currency || "KES"` → single currency.

**lib/payment-helpers.ts**
- `handleSuccessfulPayment(reference, providerReference, currency, amountStr, raw)` validates `currency === payment.currency` and `amount` ±0.01, queues via `renewalStartsAt`, `calculateExpiration`, tx `Payment SUCCESSFUL` + `paidAt/verifiedAt` + `Subscription ACTIVE`.
- No country validation.

## 3. Pricing UI

**app/page.tsx / components/SubscriptionPackages.tsx**
- `getPlansSafe()` → `prisma.subscriptionPlan.findMany isActive order displayOrder` → maps to `plansPlain` with `price, currency, durationValue/Unit, benefits, badge, isPopular`.
- `SubscriptionPackages` sorts by `displayOrder`, renders hero `PRICING — Get VIP Membership`, cards with `formatPrice(price, currency)` and `durationShort`/`durationLabel`, benefits list, Popular badge. Falls back to KES if currency null.
- Currently displays whatever `plan.currency` is (default KES); no IP detection, no conversion, no country selector. Never hardcodes Nigeria `₦2,326` — good, but also never shows non-KES.

**app/checkout/[planId]/page.tsx + CheckoutClient**
- Server loads `plan` via `findUnique`, shows `formatPrice(plan.price, currency)`, benefits, duration. Client `confirmPay` POSTs `/api/payments/kora/initialize` with `{planId, phoneNumber}` — backend determines final amount from DB price, not browser.

**app/admin/plans/page.tsx + app/admin/subscriptions/page.tsx**
- Full 12-field CRUD: name, code, description, price, currency, durationValue/Unit, benefits, badge, isPopular, displayOrder, isActive. Safe delete blocked if `Subscription`/`Payment` refs. No regional pricing.

## 4. Kora Integration

- Init: `POST /api/payments/kora/initialize` (auth, Zod `planId uuid`, `phone` normalizeKePhone, rateLimit 5/min, DB price as truth, `generateReference SD-ymd-rand`, `Payment INITIATED` → `koraInitializeCharge` → `PENDING`)
- Webhook: `POST /api/payments/kora/webhook` (rateLimit 100/min, HMAC, `PaymentWebhookEvent` dedup `sha256(raw+sig)`, `koraVerifyCharge` unless mock, `handleSuccessfulPayment`)
- Callback: `GET/POST /api/payments/kora/callback?reference=` (rateLimit 60/min, must verify via `koraVerifyCharge` before redirect)
- Status: `GET /api/payments/[reference]/status` polls.
- Uses `KORA_SECRET_KEY`, `KORA_PUBLIC_KEY`, `KORA_WEBHOOK_SECRET` (`whsec_mock`), `KORA_MOCK=true`, `KORA_BASE_URL` optional. No per-country channel logic.

## 5. Environment

- `.env` Railway: `DATABASE_URL=postgresql://.../railway`, `SESSION_SECRET` 64, `ADMIN_EMAIL=lemisocarlos1930@gmail.com` / `ADMIN_PASSWORD=Arsenal2026$`, `NEXT_PUBLIC_APP_URL=http://localhost:3000`, `APP_BASE_URL` (fallback), `KORA_SECRET_KEY=sk_live_...`, `KORA_PUBLIC_KEY=pk_live_...`, `KORA_WEBHOOK_SECRET=whsec_mock`, `KORA_MOCK=true`, no `KORA_BASE_URL` set (defaults), no exchange-rate provider keys.
- Prisma migrate `20261210100000_subscription_enhance` adds `code/currency/durationValue/Unit/benefits/badge/isPopular` + `PaymentWebhookEvent` + `paidAt` + `REVOKED/EXPIRED` enums.

## 6. Assumptions to Remove (KES-only)

- Every `SubscriptionPlan.price` assumed `KES 200/700/2000` — no `RegionalPlanPrice`.
- Every `Payment.amount/currency` assumed `KES` — no `countryCode/originalAmount/exchangeRate` snapshot.
- `formatPrice`/`SubscriptionPackages` assumed `KES` — no `getLocalizedPlanPrice`/`convertPrice`.
- Kora `currency` always `KES` — no `SupportedPaymentMethods` per country.

## 7. Minimal Extension Plan (M1-M9)

- Keep `SubscriptionPlan.price` as **base master** (KES). Add `CountryCurrency` (KE/NG/GH/ZA/TZ/EG/CM/CI...), `RegionalPlanPrice` (planId+countryCode unique, localizedPrice, pricingSource manual/converted, isActive), `ExchangeRate` (KES->target, rate Decimal, provider, retrievedAt/expiresAt), extend `Payment` with `countryCode, originalAmount/Currency, exchangeRate, chargedCurrency, pricingSource, pricingTimestamp` — preserve existing columns, snapshot immutably.
- Service `currency.service.ts` with `detectCountry` (IP > saved pref > profile > browser locale > KES), `getSupportedPaymentMethods`, `getExchangeRate` (cached, server-side, manual override precedence), `convertPrice` Decimal, `formatCurrency`/`roundCurrency`.
- Admin `Regional Pricing` searchable table + `CountryCurrency` enable, manual refresh.
- Pricing UI country pill `🇰🇪 Kenya | KES` → selector, `getLocalizedPlanPrice` per plan, no hardcode, no full reload.
- Kora: `initialize` detects country → `getLocalizedPlanPrice` → validate channel → `Payment` snapshot → `currency` param per Kora docs (KES/NGN/GHS/ZAR...), `webhook`/`verify` match `chargedAmount/Currency` against snapshot.
- Entitlement unchanged: duration from `plan.durationHours/Value/Unit`, not currency.
- Exchange-rate cache server-side, `ExchangeRate` retrieval timestamp, configurable TTL, manual override.

No duplicate services; reuse `SubscriptionPlan`/`Payment`/`lib/kora`/`lib/subscription`.
