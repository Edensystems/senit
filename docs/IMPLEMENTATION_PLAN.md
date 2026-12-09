# ScoreDash — Implementation Plan (M0)

**Milestones:** M0→M6, incremental, gate before next.

## M0 — Recon & docs (done in this batch)
- Audit reference site + screenshots → `docs/REFERENCE_AUDIT.md`
- Finalize architecture → `docs/ARCHITECTURE.md`
- Schema + ER → `docs/DATABASE_SCHEMA.md` + `prisma/schema.prisma`
- Kora flow → `docs/KORA_PAYMENT_FLOW.md`
- This plan

Gate: docs reviewed; stack approved (Next.js 14 + Prisma + PostgreSQL). Pass — repo was empty, suggested stack adopted.

## M1 — Database & Auth
Files: `prisma/schema.prisma`, `prisma/seed.ts`, `lib/prisma.ts`, `lib/auth.ts`, `lib/validation.ts`, `lib/phone.ts`, `lib/rate-limit.ts`, `app/api/auth/*`, `middleware.ts`, `app/login`, `app/register`
Seed: 3 plans + admin from env + sample matches/testimonials.
Gate: register → login → me → logout works; duplicate email/phone rejected; ADMIN guard blocks non-admin on every `/api/admin/*`; `pnpm db:deploy && db:seed` passes.

## M2 — Public site + visual
Files: `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `components/Navbar`, `Footer`, `DateSelector`, `PredictionCard`, `SubscriptionPackages`, `TestimonialsCarousel`, `WinningHistory`, `lib/utils.ts`
Key rule: `GET /api/matches?date=` strips PAID prediction when no active sub; homepage date tabs are `Africa/Nairobi` rolling 6 days, no full reload.
Gate: mobile single-column cards, scrollable dates, FREE visible, PAID locked with CTA, packages from DB, testimonials/win history filtered correctly.

## M3 — Admin dashboard
Files: `app/admin/layout.tsx`, `app/admin/*` (dashboard, matches, plans, users, payments, subscriptions, testimonials), `app/api/admin/*`
CRUD: matches (manual, odds Decimal, publish toggle, WON/LOST), plans price/duration/active, users suspend, payments/subscriptions read-only filters, testimonials CRUD.
Gate: admin can complete full prediction lifecycle + price edit is audited and non-retroactive; no admin action reachable without `requireAdmin()` server check.

## M4 — Subscriptions & Kora
Files: `lib/kora.ts`, `lib/payment-helpers.ts`, `lib/subscription.ts`, `app/checkout`, `app/payment/result`, `app/api/payments/*`, `app/api/subscriptions/*`
Flow: init → INITIATED → PENDING (Kora) → webhook HMAC + verify → SUCCESSFUL → `handleSuccessfulPayment` tx with renewal `extend-or-restart`. Mock mode auto-confirms for dev.
Gate: `POST /initialize` + mock webhook → ACTIVE sub + `expires_at` correct; duplicate webhook is idempotent; spoofed sig/amount rejected; PENDING never unlocks; renewal extends correctly.

## M5 — Security & QA
Hardening: bcrypt 12, httpOnly lax cookies, Zod everywhere, Prisma (no SQL concat), rate limit, headers, no secret in client.
Tests: `lib/phone.test.ts`, `lib/subscription.test.ts` (Vitest); Playwright specs for homepage, auth, admin, checkout mock.
Manual scenarios: A–G from spec (new visitor, active/expired sub, admin, payment failure/security/duplicate webhook).

## M6 — Production deploy
Env: `DATABASE_URL`, `SESSION_SECRET`, `KORA_*`, `NEXT_PUBLIC_APP_URL`, `ADMIN_EMAIL/PASSWORD`.
Steps: `prisma migrate deploy` → `prisma db seed` → `next build && next start` on Render/Neon/Supabase; set webhook URL in Kora dashboard; verify homepage + VIP unlock in prod.
Deliverables: `.env.example`, `README.md`, migrations committed, `docs/*`.

## Risks & mitigations
- Kora mobile-money capability varies by merchant → verify in dashboard, fallback to checkout link, mock for dev.
- Nairobi date math → use `Intl.DateTimeFormat` with `Africa/Nairobi`, store `matchDate` as DATE.
- PAID leak → server-side strip, never include in RSC payload for anon.
- Retention → `isArchived` flag, never delete future matches.

## File map (this repo)
```
prisma/{schema.prisma,seed.ts}
lib/{prisma,auth,subscription,phone,validation,kora,payment-helpers,rate-limit,utils}.ts
app/{layout,page,globals.css,login,register,checkout,payment/result,account,admin/**,api/**}
components/{Navbar,Footer,DateSelector,PredictionCard,SubscriptionPackages,TestimonialsCarousel,WinningHistory,HomeClient}.tsx
docs/{REFERENCE_AUDIT,ARCHITECTURE,DATABASE_SCHEMA,KORA_PAYMENT_FLOW}.md
```
