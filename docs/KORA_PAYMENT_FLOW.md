# ScoreDash — Kora Payment Flow (M4)

**Gateway:** Kora (KoraHQ) · **Currency:** KES · **Channels:** M-Pesa / Airtel Money via mobile-money / checkout · **Mode:** sandbox then production

## 1. Sequence

```
User                      Next.js (server)                 Kora API               DB
 |  POST /api/payments/initialize {planId, phone}            |                  |
 |─────────────────────────────────►|  validate plan active, phone KE normalize |
 |                                  |  amount = plan.price (DB, not client)     |
 |                                  |  reference = SD-YYYYMMDD-<ulid>          |
 |                                  |  create payments{INITIATED}                |──► payments
 |                                  |  POST /v1/charges/mobile-money             |
 |                                  |  { amount, currency:KES, reference,       |
 |                                  |    customer:{phone}, merchant... }  ──────►|
 |                                  |◄─ { status, reference, checkout_url } ────|
 |                                  |  update payments{PENDING, providerRef,    |
 |                                  |           checkoutUrl, providerResponse}   |──► payments
 |◄─ { reference, checkout_url, status:PENDING } ────────────|                   |
 |  (user completes STK push / checkout)                      |                  |
 |                                  |◄─ POST /api/payments/kora/webhook ────────|
 |                                  |  verify x-kora-signature HMAC(KORA_WEBHOOK_SECRET)
 |                                  |  lookup payments by reference (idempotency)|
 |                                  |  if already SUCCESSFUL → 200 (no-op)       |
 |                                  |  verify amount/currency/reference match DB |
 |                                  |  server-side GET /v1/charges/:providerRef  |──► Kora verify
 |                                  |  if SUCCESS → tx: payments→SUCCESSFUL,    |
 |                                  |          verifiedAt=now,                   |
 |                                  |          subscriptions create (renewal)    |──► subscriptions
 |  GET /api/payments/:ref/status ◄─┘                                            |
 |◄─ { status:SUCCESSFUL, subscription:{expiresAt} }                             |
 |  redirect to / with VIP unlocked                                              |
```

## 2. Endpoints implemented

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `POST /api/payments/initialize` | user | Create + init Kora charge, returns `reference` + `checkout_url` |
| `POST /api/payments/kora/webhook` | HMAC | Kora notification, idempotent |
| `GET /api/payments/:reference/status` | user (owner or admin) | Polling for result page |
| `GET /api/payments/history` | user | Own history |
| `GET /api/admin/payments` | admin | All, filter/search |

## 3. Request / response shapes

**Initialize request**
```json
{ "planId": "uuid", "phoneNumber": "0712345678" }
```
Phone accepted: `07XXXXXXXX`, `01XXXXXXXX`, `2547XXXXXXXX`, `2541XXXXXXXX` → normalized to `2547XXXXXXXX` before Kora.

**Initialize response**
```json
{ "reference": "SD-20261209-01H...", "status": "PENDING", "checkout_url": "https://checkout.kora...", "amount": "700.00" }
```
On Kora error → `{ error: "Payment initiation failed", details }` with 502, payment set `FAILED`.

**Webhook payload (Kora)**
```json
{ "event": "charge.success", "data": { "reference": "SD-...", "amount": 700, "currency": "KES", "status": "success", "provider_reference": "KORA-..." } }
```
Verified via `HMAC-SHA256(rawBody, KORA_WEBHOOK_SECRET)` equals `x-kora-signature`. Raw body must be read before JSON parse (Next.js `request.text()`).

**Verify call**
`GET https://api.korapay.com/merchant/api/v1/charges/:reference` with `Authorization: Bearer KORA_SECRET_KEY`. Confirm `status=success` and `amount`/`currency` match before activating.

## 4. Security guarantees

- Secrets (`KORA_SECRET_KEY`, `KORA_WEBHOOK_SECRET`) only in server env, never in `NEXT_PUBLIC_*`.
- Amount/currency/reference validated against DB — rejects spoofed webhook with mismatched amount.
- Idempotency: `(reference)` unique; webhook re-delivery returns 200 without creating duplicate subscription.
- No frontend callback trusted — only webhook + server verify activates.
- PENDING never grants VIP (`isVipActive` checks `subscriptions.status=ACTIVE && expiresAt > now()`).
- Transactional: payment + subscription updated in `prisma.$transaction`.
- Refresh-safe: `GET /status` is read-only; re-POST with same reference is blocked; retry creates new reference.
- Mock mode: if `KORA_SECRET_KEY` is `mock` or `KORA_MOCK=true`, init simulates success after 3s and webhook can be triggered via `POST /api/payments/mock/confirm` (dev only, 403 in production).

## 5. Phone normalization (lib/phone.ts)

```
input: "0712345678" | "712345678" | "254712345678" | "+254712345678" | "0112345678"
→ strip spaces/dashes, strip leading +, if startsWith "0" → "254"+rest.slice(1), if startsWith "7"/"1" and len 9 → "254"+input
→ validate /^254(7\d{8}|1\d{8})$/ else 400 "Invalid Kenyan mobile number"
```

## 6. Renewal policy (lib/subscription.ts)

```ts
existing = await getActiveSubscription(userId)
if (existing && existing.expiresAt > now) {
  startsAt = existing.expiresAt
} else {
  startsAt = now
}
expiresAt = addHours(startsAt, plan.durationHours)
```
Snapshot `amount`/`durationHours` stored on `payments` so future admin price edits don't affect history.

## 7. Env vars

```
KORA_SECRET_KEY=sk_test_...   # or mock for dev
KORA_PUBLIC_KEY=pk_test_...
KORA_WEBHOOK_SECRET=whsec_...
KORA_MOCK=false               # true in dev without creds
NEXT_PUBLIC_APP_URL=http://localhost:3000  # for checkout redirect
```

Webhook URL to set in Kora dashboard: `${NEXT_PUBLIC_APP_URL}/api/payments/kora/webhook`.

## 8. Test scenarios

- Success: init → webhook success → polling returns SUCCESSFUL → VIP unlocked → second webhook same ref → no duplicate sub.
- Failure: init → webhook failed → status FAILED → no sub → retry creates new ref.
- Spoof: POST webhook with wrong signature → 401. Wrong amount → 400, payment stays PENDING/FAILED, no activation.
- Frontend spoof: user calls `GET /status` claim? No — only webhook+verify activates.
- Duplicate: two concurrent webhooks → transaction + unique constraint prevents double subscription.
