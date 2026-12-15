# Production Deployment Checklist — Multi-Currency (M10)

## Pre-flight
- [ ] `npx tsc --noEmit` (no secrets in logs)
- [ ] `npm run lint`
- [ ] `npx vitest run` (all 40+ including `multi-currency.test.ts`)
- [ ] `npm run build` (`prisma generate && next build`) passes
- [ ] `prisma/migrations` reviewed: `20261215000000_multi_currency` (country_currencies, regional_plan_prices, exchange_rates, payments snapshot)
- [ ] `npx prisma migrate deploy` (Railway) — never `migrate reset`
- [ ] `npx prisma generate` + `npx prisma db seed` (country 8 + SILVER/GOLD/PLATINUM)

## Env (Railway → Variables, never commit)
- [ ] `DATABASE_URL` (Postgres public proxy)
- [ ] `SESSION_SECRET` ≥32, `ADMIN_EMAIL`/`ADMIN_PASSWORD`
- [ ] `APP_BASE_URL` + `NEXT_PUBLIC_APP_URL` = `https://<railway>.up.railway.app` (HTTPS)
- [ ] `KORA_SECRET_KEY` `sk_live_…`, `KORA_PUBLIC_KEY`, `KORA_WEBHOOK_SECRET`, `KORA_BASE_URL=https://api.korapay.com`, `KORA_MOCK=false` in prod
- [ ] Exchange-rate: `EXCHANGE_RATE_TTL_MS` (default 6h) or leave mock fallback
- [ ] `CRON_SECRET` for `POST /api/cron/expire-subscriptions`

## Kora
- [ ] Dashboard → Webhook URL = `APP_BASE_URL/api/payments/kora/webhook` (POST, HMAC sha256)
- [ ] Checkout/callback = `APP_BASE_URL/api/payments/kora/callback?reference=`
- [ ] Verify `currency` list `KES,NGN,GHS,ZAR,TZS,EGP,XAF,XOF` enabled for merchant; `koraChannels` per country matches account

## Deploy
- [ ] `git push` → Railway auto build (postinstall `prisma generate`)
- [ ] `GET /api/subscriptions/plans?country=NG` → `₦` `pricingSource` manual/converted
- [ ] `GET /api/subscriptions/plans` without `?country` → detects `KE` default
- [ ] Pricing UI `🇰🇪 Kenya|KES` pill → change to `NG` → cards `₦2,326` without reload
- [ ] `POST /api/payments/kora/initialize` `{planId, phoneNumber, countryCode:"NG"}` → `PENDING` `chargedCurrency NGN` snapshot `countryCode/ originalAmount`
- [ ] Webhook `POST /api/payments/kora/webhook` with bad sig → `401`; duplicate `sha256` → `already:true`; amount mismatch `200 vs 199` → `400`
- [ ] `GET /api/payments/[ref]/status` polls → `SUCCESSFUL` after mock 4s
- [ ] No `KORA_SECRET_KEY` in frontend bundle, no secrets in `docs/`
