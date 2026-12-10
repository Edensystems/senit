# Subscription Test Report — ScoreDash M12

**Env:** `vitest` + `prisma` (Railway proxy or local), `KORA_MOCK true`

## Admin plan (6)
* create → code upper, price `123.45`, `isPopular`
* edit price `999.99` → revert
* duration `1 WEEKS` → `durationHours 168`
* activate `false` → `true`
* USER role cannot `POST /api/admin/subscription-plans` (403)
* historical: `Subscription`+`Payment` ref → `DELETE` `409 REFERENCED`

## Payment mock (10)
* init → `INITIATED` ref `SD-` unique
* verify success → `koraVerifyCharge` mock `success`
* fail/cancel → `FAILED`
* invalid sig → `401`
* duplicate webhook `sha256(raw+sig)` → `already:true`
* amount mismatch `200 vs 199` → `>0.01` true / `400`
* currency mismatch → `400`
* invalid ref `404`
* repeated verify idempotent `already:true`

## Subscription (8)
* `calculateExpiration` Jan15 `1 MONTHS` → Feb (UTC `setUTCMonth`)
* queue `renewalStartsAt` existing `2026-12-20` → start `2026-12-20` else now
* `startsAt<=now<expiresAt` → active / expired
* `expireSubscriptions` `updateMany` → `EXPIRED`
* revoke `REVOKED` + audit log
* history preserved (new row, not overwrite)

## Match access
* Guest/REGISTERED no sub → `FREE` ok, `PAID` `prediction:null isLocked:true`
* Active → `PAID` visible
* Expired → locked again
* ADMIN → `canViewPaidPrediction` true

## E2E (A-D)
* **A** register→login→Silver `/checkout/[id]`→`kora/initialize`→mock 4s→`isVipActive true`→PAID unlock
* **B** fail → stays `INITIATED/FAILED`, `isLocked true`
* **C** `expiresAt` past → `GET /api/matches?date=` → locked
* **D** admin `POST /api/admin/subscription-plans` → `GET /api/subscriptions/plans` shows new

Run: `npx vitest run tests/subscription.test.ts --reporter=verbose` (DB `__subtest_` cleanup, mock sig `test_secret`)
