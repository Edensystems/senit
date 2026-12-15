# Session Authentication Audit — ScoreDash M0

**Stack:** Next 14.2.15 App Router, custom `jose` HS256 JWT + `bcryptjs`, httpOnly `sd_session`, no `next-auth`

**Endpoints:** `POST /api/auth/register` (201 + warning `SESSION_NOT_SET` on cookie fail), `POST /api/auth/login` (200 or `500 SESSION_ERROR` “Login succeeded but session could not be created”), `POST /api/auth/logout`, `GET /api/auth/me`, `middleware` presence gate

**DB:** `User` (`id UUID`, `email @unique`, `phone @unique`, `passwordHash`, `role USER|ADMIN`, `isActive`) — no `Session` table, stateless JWT

**Auth lib `lib/auth.ts`:** `getSecret()` → `SESSION_SECRET ≥32` → `SignJWT {role} sub=userId 7d` → `cookies().set sd_session httpOnly sameSite lax secure==prod path / maxAge 7d`; `verifySession jwtVerify`, `getSession` `jwtVerify+exp+findUnique isActive/role` (DB-down safe → token role fallback), `hashPassword 12`, `verifyPassword`

**Middleware:** `sd_session` presence for `/admin|/account|/dashboard|/checkout|/payment` → `302 /login?next=fullPath`; `JWT verify` only in `getSession`

**Env:** `.env` `SESSION_SECRET` 64 `R13yx…ABg`, `ADMIN_EMAIL=lemisocarlos1930@gmail.com` / `ADMIN_PASSWORD=Arsenal2026$`, `DATABASE_URL` Railway `iriguchi.proxy.rlwy.net:40482` (intermittent `P1001`), `NEXT_PUBLIC_APP_URL`

**Architecture:** JWT stateless — no DB session table, no adapter, hybrid not needed. Existing is not defective; `SESSION_ERROR` implies `getSecret()<32` or `signSession` throw, not DB.

**Shared deps:** `lib/prisma` singleton, `lib/auth` JWT, `middleware` cookie, `prisma` not session-related.
