# Kora Payment Integration — ScoreDash

**Stack:** `lib/kora.ts` + `lib/payment-helpers.ts` + `Payment` + `PaymentWebhookEvent` + `Subscription`  
**Env:** `KORA_SECRET_KEY`, `KORA_PUBLIC_KEY`, `KORA_WEBHOOK_SECRET`, `KORA_BASE_URL` (default `https://api.korapay.com`), `APP_BASE_URL`/`NEXT_PUBLIC_APP_URL`, `KORA_MOCK=true` for local

## 1. Flow

```
User /checkout/[planId] → POST /api/payments/kora/initialize {planId, phoneNumber}
  → DB plan price/currency (never client price) → Payment INITIATED reference SD-ymd-rand
  → koraInitializeCharge → api.korapay.com/merchant/api/v1/charges/mobile-money
       {reference, amount, currency, customer:{email}, mobile_money:{number}, narration, notification_url: APP_BASE_URL/api/payments/kora/webhook}
  → Payment PENDING providerReference/checkoutUrl
  → Kora STK push → user phone → webhook POST /api/payments/kora/webhook
  → verifyKoraWebhookSignature (HMAC sha256 hex/base64, x-kora-signature)
  → PaymentWebhookEvent dedup (sha256 raw+sig) → koraVerifyCharge GET /merchant/api/v1/charges/{ref}
  → handleSuccessfulPayment tx: amount/currency check (±0.01), renewalStartsAt queue, calculateExpiration calendar → Payment SUCCESSFUL paidAt/verifiedAt + Subscription ACTIVE
  → GET /api/payments/[reference]/status polls → /payment/result?ref=
  Callback GET /api/payments/kora/callback?reference= — verifies via koraVerifyCharge, never trusts query alone
```

Mock (`KORA_MOCK true`): `koraInitializeCharge` returns `MOCK-ref`, `checkoutUrl null`, `setTimeout 4s` auto `handleSuccessfulPayment`.

## 2. Webhook Verification

* Header `x-kora-signature` / `x-korapay-signature` / `x-signature` → `HMAC sha256(rawBody, KORA_WEBHOOK_SECRET)` hex + base64 `timingSafeEqual`.
* `whsec_mock` bypass only if `isKoraMock`.
* `PaymentWebhookEvent` `eventReference = sha256(raw+sig).slice(0,32)` unique → `P2002` = duplicate, `processingStatus PENDING→PROCESSED/FAILED/DUPLICATE`.

## 3. Verification Service

`handleSuccessfulPayment` requires: payment exists, not already `SUCCESSFUL`, `currency === payment.currency`, `amount` ±0.01, not duplicate. Kora `GET /charges/{ref}` `status success/successful` before activation.

## 4. Failure / Success

* Fail (`fail|cancel|error|expired`): `Payment FAILED`, subscription stays `INACTIVE`, retry allowed.
* Success: `SUCCESSFUL` + `paidAt/verifiedAt` + `Subscription ACTIVE` (`startsAt = renewalStartsAt(existingActive.expiresAt, now)`, `expiresAt = calculateExpiration(plan)` calendar).

## 5. Security

* Price/currency from DB, `rateLimit 5/min` per user+ip, `reference` `crypto.randomBytes`, webhook HMAC, idempotent `Payment`+`WebhookEvent`, tx activation, `KORA_SECRET_KEY` never in frontend.

## 6. Endpoints

* `POST /api/payments/kora/initialize` (auth, Zod `planId uuid + phone`) → `201 {reference, checkout_url}`
* `POST /api/payments/kora/webhook` (HMAC, dedup)
* `GET /api/payments/kora/callback?reference=` (verifies, redirects to `/payment/result?ref=`)
* `GET /api/payments/[reference]/status` (poll)
