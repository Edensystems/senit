# Production Deployment Checklist — ScoreDash

## Pre-deploy
- [ ] `npx tsc --noEmit`
- [ ] `npm run lint`
- [ ] `npx vitest run`
- [ ] `npx playwright test` (if e2e)
- [ ] `npm run build` (`prisma generate && next build`) passes
- [ ] `prisma/migrations` reviewed: `20261210100000_subscription_enhance`
- [ ] `npx prisma migrate deploy` (Railway) — never `migrate reset`
- [ ] `npx prisma generate`

## Env (Railway → Variables)
- [ ] `DATABASE_URL` (Postgres public proxy)
- [ ] `SESSION_SECRET` ≥32
- [ ] `ADMIN_EMAIL` / `ADMIN_PASSWORD` (seed)
- [ ] `APP_BASE_URL` + `NEXT_PUBLIC_APP_URL` = `https://www.sportstips.space` (set `APP_BASE_URL` on the server before deployment)
- [ ] `KORA_SECRET_KEY` `sk_live_…` / `KORA_PUBLIC_KEY` / `KORA_WEBHOOK_SECRET`
- [ ] `KORA_BASE_URL`=`https://api.korapay.com` / `KORA_MOCK=false` in prod
- [ ] `CRON_SECRET` for `POST /api/cron/expire-subscriptions`

## Kora
- [ ] Dashboard → Webhook URL = `APP_BASE_URL/api/payments/kora/webhook`
- [ ] Callback URL = `APP_BASE_URL/api/payments/kora/callback`
- [ ] HTTPS verified, `notification_url` in `koraInitializeCharge` matches above

## Paystack
- [ ] Paystack callback URL is generated per payment as `APP_BASE_URL/payment/result?ref=<reference>&provider=PAYSTACK`
- [ ] Complete a test-mode transaction and confirm the result page verifies it through the server-side Paystack API before showing success

## Deploy
- [ ] `git push` → Railway auto build
- [ ] `npx prisma db seed` (once, sets SILVER/GOLD/PLATINUM + ADMIN)

## Verify prod
- [ ] `GET /api/subscriptions/plans` → 3 active, `isPopular` Gold
- [ ] `POST /api/payments/kora/initialize` (auth, test phone `2547…` + valid plan) → `PENDING` + `reference` (use `KORA_MOCK true` first)
- [ ] Mock: `POST /api/payments/kora/webhook` `{"data":{"reference":"SD-…","status":"success"}}` → `SUCCESSFUL` + `Subscription ACTIVE`
- [ ] `GET /api/matches?date=YYYY-MM-DD` (guest → PAID locked; active → visible)
- [ ] `GET /dashboard/subscription` → countdown + history

No live `sk_live` in automated tests unless authorized.
