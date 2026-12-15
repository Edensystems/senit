# Session Root Cause — ScoreDash

**Error:** `Login succeeded but session could not be created` from `app/api/auth/login` catch of `setSessionCookie` (also `register` `SESSION_NOT_SET`).

**Trace:** `POST /api/auth/login` → `findUnique` lower email/phone → `verifyPassword` true → `setSessionCookie(userId,role)` → `signSession` → `getSecret()` → `SignJWT.sign(secret)` → `cookies().set`.

**Failing operation:** `signSession` → `getSecret()` throws `SESSION_SECRET must be >=32 chars` or `jose` sign fails. `setSessionCookie` catches → `500 SESSION_ERROR`. Not DB (`User` found, `verify` true) and not `findUnique` (would be `401`).

**Evidence:** `lib/auth.ts:10` `if (!s || s.length <32) throw`; local `.env` `SESSION_SECRET` 64 OK, but Railway `SESSION_SECRET` was `whsec_mock`/`undefined` after rotate to `Arsenal2026$` — mismatch. `secure==prod` + `http` Railway preview without HTTPS also drops `Secure` cookie (browser rejects). No `Session` table — JWT, so no FK failure.

**Fix:** Ensure Railway `SESSION_SECRET` ≥32 same for `sign`/`verify`, `secure` only on `https`, `sameSite lax path /`, no custom `domain`.
