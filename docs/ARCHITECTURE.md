# ScoreDash — Architecture (M0)

**Stack:** Next.js 14 App Router · TypeScript · Tailwind CSS · Prisma · PostgreSQL · jose + bcryptjs · Zod · Vitest/Playwright

## 1. High-level diagram

```
Browser (mobile-first, CSR for date switching)
  │
  ├─ Next.js App Router (RSC + Route Handlers)
  │    ├─ / (RSC) + client islands: DateSelector, PredictionList
  │    ├─ /checkout , /account , /admin/* (route groups)
  │    └─ /api/* (Route Handlers)
  │
  ├─ lib/ (auth, kora, phone, subscription, validation, rate-limit)
  │
  ├─ Prisma → PostgreSQL (Neon/Supabase/Render)
  │
  └─ Kora HQ (checkout init → STK/MO push → webhook → verify)
```

## 2. Layering

| Layer | Location | Responsibility |
|-------|----------|----------------|
| Presentation | `app/**`, `components/**`, `app/globals.css` | RSC rendering, client islands, Tailwind dark theme |
| Auth & RBAC | `lib/auth.ts`, `lib/rate-limit.ts`, `middleware.ts` | httpOnly session cookie (jose JWT, 7d), `getSession()`, `requireUser()`, `requireAdmin()`, bcrypt 12, rate limit login/register/webhook |
| Business logic | `lib/subscription.ts`, `lib/phone.ts`, `lib/kora.ts` | Expiry `expires_at = starts_at + duration_hours`, renewal extend-or-restart, KE phone normalize/validate, Kora init/verify/webhook |
| DB access | `lib/prisma.ts`, `prisma/schema.prisma` | Prisma singleton, Decimal for odds/amount, indexes |
| Subscription + payments | `app/api/payments/**`, `app/api/subscriptions/**` | INITIATED→PENDING→SUCCESSFUL flow, idempotent webhook, no frontend-trust activation |
| Admin | `app/admin/**`, `app/api/admin/**` | Server-guarded CRUD, audit log (console + DB if needed) |
| Validation & security | `lib/validation.ts` (zod), `next.config` headers, env | Zod on every handler, SQL via Prisma, CSP/headers, secrets in env |

## 3. Auth model

- **Session:** `iron`-less JWT via `jose` `SignJWT`/`jwtVerify`, payload `{ sub, role, exp }`, 7-day expiry, refresh on activity. Stored in `httpOnly`, `Secure` (prod), `SameSite=Lax`, `Path=/` cookie `sd_session`.
- **Password:** `bcryptjs` hash (12 rounds). Reset via token table or out-of-scope stub (spec allows future).
- **RBAC:** `role` enum `USER | ADMIN`. Admin guard on every `/api/admin/*` handler + `app/admin` layout (redirect to `/login` if not admin). Never rely on hidden buttons.
- **Rate limit:** in-memory token bucket (per IP) on `POST /api/auth/login`, `/register`, `/payments/initialize`, webhook — replace with Redis in prod if needed.

## 4. Data flow — predictions

`GET /api/matches?date=YYYY-MM-DD` (Nairobi date)
- Validates date, fetches `is_published=true` & `match_date=date`.
- Sorts FREE first, then PAID.
- If caller has `hasActiveSub = exists subscriptions where user_id && status=ACTIVE && expires_at > now()` → return full rows.
- Else: for `match_type=PAID` strip `prediction` (-> `null`), add `isLocked:true`; keep `odds`, `kickoff_time`, `league_name` (spec allows safe fields). Same stripping in RSC `app/page.tsx` fallback.

## 5. Data flow — payments (see docs/KORA_PAYMENT_FLOW.md)

`POST /api/payments/initialize` (auth required)
→ validate `planId` active, phone normalize, amount from DB (not client) → create `payment{INITIATED, reference=SD-...}` → call Kora `POST /api/v1/charges/mobile-money` or checkout init → store `provider_reference`/`checkout_url` → set `PENDING` → return `{ reference, checkout_url }`.
`POST /api/payments/kora/webhook` (no auth, HMAC verify `x-kora-signature` with `KORA_WEBHOOK_SECRET`) → lookup by `reference` → idempotency guard (if already SUCCESSFUL return 200) → verify amount/currency/reference against DB → server-side `GET /v1/charges/:ref` verify → if success: transactionally create/update `subscription` (renewal policy) + set payment `SUCCESSFUL`, `verified_at`.
`GET /api/payments/:reference/status` — polling endpoint for result page.

## 6. Subscription lifecycle

```
INITIATED → PENDING → SUCCESSFUL → subscription ACTIVE
                      FAILED/CANCELLED → no subscription
ACTIVE --(now >= expires_at)--> EXPIRED (checked on read + cron)
Renewal: if hasActiveSub  → new.starts_at = old.expires_at, new.expires_at = old.expires_at + duration
         else             → starts_at = now, expires_at = now + duration
Amount/duration snapshotted in payment row so later admin price edits don't mutate history.
```

`lib/subscription.ts` exposes `getActiveSubscription(userId)`, `isVipActive(userId)`, `calculateExpiry(...)`.

## 7. Security checklist

- Passwords never logged, bcrypt only.
- Session httpOnly, no localStorage.
- Zod on every input, Prisma parameterized (no raw SQL).
- Rate limit + secure headers (HSTS, X-Frame-Options, CSP frame-ancestors none).
- Kora secrets in `KORA_SECRET_KEY` / `KORA_WEBHOOK_SECRET` / `KORA_PUBLIC_KEY` env only.
- Idempotent webhook, amount/currency/reference checks, no PENDING→ACTIVE without verify.
- PAID prediction stripped server-side.
- Admin audit via `console.info('[audit]', ...)` + optional `audit_logs` future table.

## 8. Deployment

- **Env:** `DATABASE_URL`, `SESSION_SECRET` (32+ chars), `KORA_SECRET_KEY`, `KORA_PUBLIC_KEY`, `KORA_WEBHOOK_SECRET`, `NEXT_PUBLIC_APP_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (seed).
- **Migrations:** `prisma migrate deploy` on Render build.
- **Webhook URL:** `${NEXT_PUBLIC_APP_URL}/api/payments/kora/webhook` set in Kora dashboard.
- **Build:** `next build` (standalone output optional), Node 20.
- **DB:** PostgreSQL (Supabase/Neon/Render). Decimal fields use `Decimal`.
- **Cron (optional):** nightly job to mark `subscriptions` EXPIRED where `expires_at < now()` and archive matches >90d (set `is_archived`).

## 9. Testing

- **Vitest:** `lib/phone.test.ts`, `lib/subscription.test.ts`, `lib/validation.test.ts`, auth helpers, webhook idempotency.
- **Playwright:** homepage date tabs, locked vs unlocked card, register→login→checkout (mock Kora), admin CRUD.

## 10. File map (created in M1–M4)

`prisma/schema.prisma`, `lib/*`, `app/**`, `components/**`, `docs/*`, `.env.example`, `middleware.ts`, `next.config.js`, `tailwind.config.ts`
