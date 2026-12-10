# ScoreDash — Subscription Architecture (M0)

**Date:** 2026-12-10  
**Stack:** Next.js 14.2.15 App Router, React 18.3, TypeScript 5.5, Tailwind 3.4, Prisma 5.22, PostgreSQL (Railway proxy `iriguchi.proxy.rlwy.net:40482`), `jose` 5.9 + `bcryptjs` 2.4, Zod 3.23, `decimal.js`, Vitest 2 / Playwright 1.46  
**Brand:** Dark navy `#0B1220` / card `#141E2F` / emerald `#10B981` / gold `#F59E0B` — see `app/globals.css`

---

## 1. Current Architecture (as built M0–M9, auth + predictions)

### 1.1 High-level

```
Browser (mobile-first) 
  ├─ Next.js RSC (app/page.tsx, app/layout.tsx) + Client islands (HomeClient, DateSelector, SubscriptionPackages)
  ├─ API Routes (Route Handlers) under app/api/*
  ├─ lib/* (auth, prisma, subscription, phone, kora, payment-helpers, api-client, utils)
  ├─ Prisma → PostgreSQL (Railway) — Decimal for odds/price, @map snake_case
  └─ Kora HQ (charges/mobile-money → webhook → verify)
```

### 1.2 Frontend

* `app/layout.tsx` + `components/Navbar`, `Footer` (session via `getSession`+`isVipActive`, resilient to `P1001`)
* `app/page.tsx` (RSC, `force-dynamic`, `nairobiDateRange` 6 days, `getMatchesForDate` with PAID stripping, `SubscriptionPackages`, `TestimonialsCarousel`, `WinningHistory`)
* `components/SubscriptionPackages.tsx` — reads `plans: Plan[]` from `prisma.subscriptionPlan.findMany`, sorted by price, Gold `RECOMMENDED`, `Subscribe Now → /checkout?plan=id`
* `app/checkout/page.tsx`, `app/payment/result/page.tsx`, `app/account/page.tsx`, `app/admin/*` (plans, payments, subscriptions, matches, users, testimonials)

### 1.3 Backend — API

| Route | Method | Auth | Purpose |
|-------|--------|------|---------|
| `/api/auth/register` | POST | — (rate 10/min) | Zod `registerSchema` (lower email), `normalizeKePhone`, `findFirst lower|norm` → `409`, `P2002→409`, `hash(12)` → `create USER` → `setSessionCookie` → `201 {success,user}`; top-level JSON catch `500 {code:DB_UNAVAILABLE}` |
| `/api/auth/login` | POST | — (20/min) | `identifier` trim lower / phone norm → `findUnique` → `verify` → `setSessionCookie` → `200 {success,user}`; generic `401 INVALID_CREDENTIALS`, `500 JSON` |
| `/api/auth/me, /logout` | GET/POST | cookie | `getSession` `jwtVerify+isActive` |
| `/api/subscription-plans` | GET | — | `findMany isActive order displayOrder` |
| `/api/subscriptions/current`, `/history` | GET | user | `isVipActive` / `findMany` by `userId` |
| `/api/payments/initialize` | POST | user | `planId, phoneNumber` → `findUnique plan isActive` → `generateReference SD-ymd-rand` → `create PENDING` → `koraInitializeCharge` (mock or fetch `api.korapay.com/merchant/api/v1/charges/mobile-money`) → `checkoutUrl` |
| `/api/payments/kora/webhook` | POST | HMAC `x-kora-signature` | `verifyKoraWebhookSignature` hex `sha256`, idempotent `SUCCESSFUL` check, amount/currency verify, `koraVerifyCharge` → `handleSuccessfulPayment` tx |
| `/api/payments/[reference]/status`, `/history` | GET | user | poll payment |
| `/api/admin/plans`, `/[id]` | GET/PATCH | ADMIN | list/update `price, durationHours, isActive, description` (snapshot preserved per payment) |
| `/api/admin/dashboard`, `/payments`, `/subscriptions`, `/users`, `/matches` | GET | ADMIN | KPIs, lists |

### 1.4 Database — current `prisma/schema.prisma`

* `User(id UUID PK, firstName→first_name, lastName, email @unique, phoneNumber @unique→phone_number, passwordHash, role USER|ADMIN, isActive, timestamps, Subscription[], Payment[], Match@CreatedBy)`
* `Match(id UUID, homeTeam, awayTeam, leagueName?, matchDate @db.Date, kickoffTime?, prediction, odds Decimal(6,2), matchType FREE|PAID, resultStatus PENDING|WON|LOST|VOID, homeTeamScore?, awayTeamScore?, isPublished, isArchived, createdById→User, indexes matchDate/isPublished/matchType/resultStatus)`
* `SubscriptionPlan(id UUID, name @unique, description?, price Decimal(10,2), durationHours Int, isActive, displayOrder, createdAt, updatedAt)` — **3 seeded**: Silver 24h 200, Gold 168h 700, Platinum 720h 2000
* `Subscription(id UUID, userId→User CASCADE, planId→Plan, paymentId @unique→Payment, startsAt, expiresAt, status PENDING|ACTIVE|EXPIRED|CANCELLED, indexes userId/status/expiresAt)`
* `Payment(id UUID, userId→User, planId→Plan, subscriptionId? @unique, provider KORA, reference @unique, providerReference?, amount Decimal, currency KES, paymentMethod?, phoneNumber?, status INITIATED|PENDING|SUCCESSFUL|FAILED|CANCELLED|REFUNDED, checkoutUrl?, providerResponse Json?, verifiedAt, indexes userId/status, subscription 1:1)`
* `Testimonial` simple

No `PaymentWebhookEvent` yet — `handleSuccessfulPayment` is idempotent via `payment.status SUCCESSFUL` + `subscription.paymentId unique`.

### 1.5 Auth & RBAC

* `lib/auth.ts` `jose SignJWT {role} sub=userId 7d` → `sd_session` `httpOnly lax secure==prod`, `verifySession`, `getSession` `jwtVerify+exp+findUnique isActive/role` (now DB-down safe → returns token role), `hashPassword` 12, `verifyPassword` `compare`, `sessionCookieName`.
* `lib/phone.ts` `normalizeKePhone 07/01/2547/+254 → 2547/2541`.
* `lib/rate-limit.ts` in-memory bucket.
* `middleware.ts` presence gate for `/admin/*, /account/*, /checkout/*, /payment/*` (role in layout/API).

### 1.6 Kora Payment (existing)

* `lib/kora.ts` `isKoraMock()` (`KORA_MOCK true` or `KORA_SECRET_KEY mock`) → `koraInitializeCharge` returns `MOCK-reference`, `koraVerifyCharge` mock success, `verifyKoraWebhookSignature` `sha256 hex timingSafeEqual` (allows `whsec_mock` when `isKoraMock`), `generateReference` `SD-ymd-rand`.
* `lib/payment-helpers.ts` `handleSuccessfulPayment(reference, providerReference, currency, amountStr, raw)` — validates `amount/currency`, `renewalStartsAt(existingExpiresAt, now)`, `calculateExpiry`, `tx: payment SUCCESSFUL + verifiedAt + subscription create (or existing), audit log`.
* `lib/subscription.ts` `addHours, getActiveSubscription (updateMany EXPIRED lazy + findFirst ACTIVE>now), isVipActive, calculateExpiry, renewalStartsAt` — `startsAt <= now < expiresAt` is ACTIVE (checked on read + cron optional).

### 1.7 Admin Dashboard

* `app/admin/layout.tsx` guards `getSession`+`ADMIN`, `app/admin/page.tsx` KPIs (`totalUsers, activeSubs, revenue, todayPublished, free/paid`), `app/admin/plans/page.tsx` (edit price/hours/isActive via `PATCH /api/admin/plans/[id]`), `app/admin/payments`, `app/admin/subscriptions` (filter `status`), `app/admin/matches` CRUD.

### 1.8 Env & Deploy

* `.env` `DATABASE_URL` Railway proxy `iriguchi...:40482/railway`, `SESSION_SECRET` 64, `ADMIN_EMAIL=lemisocarlos1930@gmail.com` / `ADMIN_PASSWORD=Arsenal2026$`, `NEXT_PUBLIC_APP_URL`, `KORA_SECRET_KEY sk_live_…`, `KORA_PUBLIC_KEY pk_live_…`, `KORA_WEBHOOK_SECRET whsec_mock`, `KORA_MOCK true`
* `package.json` `build: prisma generate && next build`, `postinstall: prisma generate`, `db:deploy` `migrate deploy`, `db:seed` `tsx prisma/seed.ts`, `test: vitest`, `e2e: playwright`
* `next.config.js` security headers, `middleware.ts` matcher

### 1.9 Docs from earlier phases

`docs/ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `KORA_PAYMENT_FLOW.md`, `AUTHENTICATION_ROOT_CAUSE.md`, `REGISTRATION_ROOT_CAUSE.md` (+ repairs/tests).

---

## 2. Gaps vs Spec (PHASE M1–M14)

| Spec | Current | Gap |
|------|---------|-----|
| **Plan fields** code, currency, durationValue+Unit, benefits[], isPopular, badge, history | `name, price, durationHours, description, isActive, displayOrder` only | Need `code @unique, currency, durationValue+Unit, benefits Json?, isPopular, badge` — migrate |
| **PaymentWebhookEvent** + `processingStatus` | Not present (idempotency via `payment.status`) | Add table for audit + duplicate guard per spec |
| **Admin `/admin/subscriptions` cards + `/admin/payments` revoke/audit** | `plans` page only price/hours/active, `subscriptions` simple filter, `payments` list | Need `Create New Plan` form (all 12 fields), code/durationUnit, benefits editor, isPopular, displayOrder drag, preview, delete-safe (block if referenced), activate/deactivate, `PaymentWebhookEvent` view, revoke with reason |
| **Public pricing** hero `PRICING Get VIP Membership`, dark green/stadium, cards with benefits + popular badge, dynamic from DB (no hardcode), testimonials+winning | `SubscriptionPackages` exists but uses `durationLabel` hardcoded `Silver:24h` not `durationValue+Unit`, no hero, no stadium bg, no benefits array | Enhance `SubscriptionPackages` + `app/page.tsx` hero, benefits rendering, `durationUnit` label, `isPopular` ring |
| **Checkout** `/checkout/[planId]` with plan benefits, price DB truth, Kora flow | `/checkout?plan=id` exists but not `[planId]` param route, benefits not shown | New `app/checkout/[planId]/page.tsx` (or keep query but add benefits) |
| **Kora** `POST /api/payments/kora/initialize` + `/callback` + `/webhook` verification per docs | Have `/initialize` + `/webhook` (`initialize`, `kora/webhook`, `[reference]/status`) but not `callback`, not `BASE_URL`/`isPopular` variant | Reuse `lib/kora.ts` — verify payload exact per official docs, add `/callback` if needed (often redirect, not webhook) |
| **Subscription service** `create, activate, getActive, hasActive, calculateExpiration (calendar month), expire, cancel, revoke` | `lib/subscription` covers `getActive, isVipActive, calculateExpiry, renewalStartsAt` (hours only) | Add `durationUnit` → month/year handling (calendar month), queue vs extend policy, `revokeSubscription` + audit |
| **Match access** FREE public, PAID only `ACTIVE` (`startsAt<=now<expiresAt`), idempotent, no leak in HTML/JSON | `app/page.tsx` `getMatchesForDate` strips `prediction null` when locked, API `GET /api/matches?date=` does same; no leak | Keep, add `hasActiveSubscription` check on `app/api/matches/*` + `winning-history` + SSR pages if needed |
| **User dashboard** `/dashboard/subscription` vs `/account` | `/account` shows `current` + `history` but not required `Subscription history` + countdown + `PENDING/CANCELLED/REVOKED` + `PaymentWebhookEvent` status | Enhance `/account` or create `/dashboard/subscription` alias |
| **Endpoints** `GET /api/subscriptions/plans`, `POST /api/payments/kora/initialize`, `GET /api/payments/[reference]/status`, `GET /api/subscriptions/me` etc. | Have `/api/subscription-plans`, `/api/subscriptions/current|history`, `/api/payments/initialize|history|[reference]/status`, `/api/admin/*` | Adapt to spec names (keep existing + add aliases) |
| **Security** server pricing, HMAC, idempotency, `startsAt<=now<expiresAt` in-memory not just cron, rate limit | Pricing from DB in `initialize`, HMAC `sha256`, `handleSuccessfulPayment` idempotent, expiry checked on read | Add webhook `processingStatus`, `isVipActive` already in-memory safe, keep |

---

## 3. Proposed Schema (extends current, no duplication)

```prisma
model SubscriptionPlan {
  id           String @id @default(uuid()) @db.Uuid
  name         String @unique // Silver/Gold/Platinum
  code         String @unique // SILVER, GOLD, PLATINUM (new)
  description  String?
  price        Decimal @db.Decimal(10,2)
  currency     String @default("KES") // new
  durationValue Int // new (e.g. 1,7,1)
  durationUnit  String @default("HOURS") // HOURS|DAYS|WEEKS|MONTHS|YEARS — keep durationHours for compat: durationHours = calc(value*unit)
  durationHours Int @map("duration_hours") // keep (computed) for existing logic
  benefits     Json? // new String[] e.g. ["Daily VIP…","Premium…"]
  badge        String? // e.g. "Most Popular"
  isActive     Boolean @default(true) @map("is_active")
  isPopular    Boolean @default(false) @map("is_popular") // new
  displayOrder Int @default(0) @map("display_order")
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt @map("updated_at")
  subscriptions Subscription[]
  payments      Payment[]
  @@map("subscription_plans")
}

model Subscription {
  // keep id,userId,planId,paymentId,status,startsAt,expiresAt
  // add REVOKED to enum: PENDING|ACTIVE|EXPIRED|CANCELLED|REVOKED
  // keep indexes; no overwrite history (queue after existing expiresAt per renewalStartsAt)
}

model Payment {
  // add paidAt DateTime?, keep verifiedAt, status add EXPIRED (keep INITIATED|PENDING|SUCCESSFUL|FAILED|CANCELLED|REFUNDED)
  // providerReference @unique? keep reference @unique
}

model PaymentWebhookEvent {
  id               String @id @default(uuid()) @db.Uuid
  provider         PaymentProvider @default(KORA)
  eventReference   String @unique @map("event_reference") // x-kora-signature or body id
  paymentReference String @map("payment_reference")
  eventType        String? @map("event_type")
  processingStatus String @default("PENDING") @map("processing_status") // PENDING|PROCESSED|FAILED|DUPLICATE
  receivedAt       DateTime @default(now()) @map("received_at")
  processedAt      DateTime? @map("processed_at")
  payload          Json? @map("payload")
  @@map("payment_webhook_events")
  @@index([paymentReference])
}
```

Migration: `durationValue/Unit`, `code`, `currency`, `benefits`, `isPopular`, `badge`, `PaymentWebhookEvent`, enum `REVOKED/EXPIRED` — safe (`prisma migrate dev --name subscription-enhance`), preserve `durationHours` computed via `durationValue*unitHours` trigger or app logic (keep both for compat, app calculates).

---

## 4. Implementation Order (M1→M14, reuse existing)

1. **M1 DB** — add fields/tables above, `prisma migrate dev`, `generate`, `seed` update benefits/code, keep `durationHours` calc.
2. **M2 Admin** — `/admin/subscriptions` dashboard cards, `Create New Plan` form (12 fields, Zod `planSchema`), `PATCH/POST/DELETE` with safe delete (block if `Subscription`/`Payment` refs), `isPopular` + `displayOrder`; extend `app/api/admin/plans` + `[id]`.
3. **M3 Public pricing** — enhance `SubscriptionPackages` to render `benefits[]`, `code`, `currency`, `durationValue+Unit` label, `isPopular` badge, hero `PRICING Get VIP Membership` inside `app/page.tsx` (stadium bg, emerald, responsive), keep `formatKes` with `currency`.
4. **M4 Checkout** — keep `/checkout?plan=id` (add `app/checkout/[planId]` alias) with plan benefits + `Confirm and Pay` → `POST /api/payments/kora/initialize`.
5. **M5 Kora** — reuse `lib/kora.ts` (verify `notification_url` → `/api/payments/kora/webhook`, handle `callback` as redirect, not trust), `KORA_SECRET_KEY/PUBLIC_KEY/BASE_URL/WEBHOOK_SECRET/APP_BASE_URL` per existing env (add `KORA_BASE_URL` if needed).
6. **M6 Subscription logic** — extend `lib/subscription.ts` with `durationHoursFromUnit`, `calculateExpiration` calendar-month (via `addMonths` preserving EOM), `createSubscription`/`activate`/`expireSubscriptions` (cron stub) + queue policy `startsAt = renewalStartsAt(existingExpiresAt, now)` (no destroy).
7. **M7 Match access** — keep `getMatchesForDate` `isPaidLocked && !hasVip` + API `GET /api/matches?date=` same; add check on `GET /api/matches/winning-history` + detail if added.
8. **M8 User dashboard** — `/account` already has `current` + `history`; add `status` pills `PENDING|ACTIVE|EXPIRED|CANCELLED|REVOKED`, countdown, `PaymentWebhookEvent` status via `payment.providerResponse`.
9. **M9 Admin payments** — enhance `app/admin/payments` already filters; add webhook `processingStatus`, search reference, revoke `POST /api/admin/subscriptions/[id]/revoke` with audit.
10. **M10 API** — keep existing routes, add aliases `GET /api/subscriptions/plans` → `subscription-plans`, `POST /api/payments/kora/initialize` → `payments/initialize`, `GET /api/payments/kora/callback` stub.
11. **M11 Security** — pricing from DB, auth `requireAdmin`, `KORA_WEBHOOK_SECRET` HMAC, idempotent `PaymentWebhookEvent` + `payment.status`, `expiresAt` in-memory check `startsAt<=now<expiresAt`, `handleSuccessfulPayment` tx.
12. **M12 Tests** — extend `lib/subscription.test.ts`, `tests/registration.test.ts` + new `tests/subscription.test.ts` for plans/payments/match access matrix.
13. **M13 UI QA** — mobile/tablet/desktop, subscription cards, checkout, admin forms.
14. **M14 Docs+Deploy** — `docs/SUBSCRIPTION_ARCHITECTURE.md` (this), `docs/KORA_PAYMENT_INTEGRATION.md` (reuse), `docs/SUBSCRIPTION_TEST_REPORT.md`, `docs/PRODUCTION_DEPLOYMENT_CHECKLIST.md`, `typecheck`, `lint`, `vitest`, `next build`, `migrate deploy`, Railway env `KORA_*`, webhook URL `APP_BASE_URL/api/payments/kora/webhook`.

Reuse: `lib/subscription`, `lib/kora`, `lib/payment-helpers`, `lib/auth`, `lib/rate-limit`, `components/SubscriptionPackages`, `app/api/*`, `prisma/schema`.

