# ScoreDash — Reference Audit (M0)

**Date:** 2026-12-09
**Reference:** https://scoredash.onrender.com/ + 2 supplied screenshots
**Timezone:** Africa/Nairobi (EAT, UTC+3)
**Currency:** KES

## 1. Observed pages (from live site crawl + spec)

| Route | Purpose | Auth |
|-------|---------|------|
| `/` | Homepage: date tabs (today + 5 past), free/paid cards, packages, testimonials, winning history | Public |
| `/login` | Email or phone + password login | Public |
| `/register` | First/last name, email, phone, password | Public |
| `/checkout?plan=silver|gold|platinum` | Package selected, phone input, Kora M-Pesa/Airtel flow | Requires auth (redirect if not) |
| `/payment/result?ref=...` | Polling payment status, success/fail UI | Requires auth |
| `/account` | Subscription status, expiry, payment history, profile | Requires auth |
| `/admin` | Dashboard KPIs | ADMIN only |
| `/admin/matches` | CRUD matches, publish, WON/LOST, date filter | ADMIN |
| `/admin/plans` | Edit price/duration/active | ADMIN |
| `/admin/users` | Search, suspend, view subs/payments | ADMIN |
| `/admin/payments` | Filter by status/reference | ADMIN |
| `/admin/subscriptions` | Active/expired/history | ADMIN |
| `/admin/testimonials` | CRUD, publish toggle, order | ADMIN |

404 and unauthenticated admin hits redirect to `/login?next=...`.

## 2. Homepage sections (order as built)

1. **Navbar** — logo (ScoreDash + icon), Home / About anchor, VIP Packages anchor, Login/Logout, Account chip (when logged in, shows expiry badge), hamburger on <768px.
2. **Hero / Date selector** — 6 tabs: today minus 5 days → today. Nairobi date, scrollable overflow, active tab emerald fill, inactive dark card. No page reload.
3. **Predictions** — ordered FREE first, then PAID. Card: league pill, kickoff (EAT), home vs away, odds badge (gold), prediction badge (emerald) or LOCKED overlay with "Join VIP To View" + "Unlock VIP Predictions" CTA. Result row when not PENDING: score + WON/LOST/VOID pill.
4. **Subscription packages** — 3 cards: Silver 24h / KSH 200, Gold 7d / KSH 700 (RECOMMENDED ribbon), Platinum 30d / KSH 2000. Price from DB, not hard-coded. CTA "Subscribe Now" → checkout.
5. **Testimonials** — horizontal scroll + prev/next, avatar initial, name, stars, quote. Only `is_published=true`, ordered by `display_order`.
6. **Winning history** — grouped by `match_date` desc, only `result_status=WON` & `is_published=true`, card shows teams, prediction, odds, score, date.
7. **Footer** — logo, About blurb, contact, Terms/Privacy links, responsible-betting disclaimer, © year.

## 3. User journeys mapped

### Visitor (public)
Open `/` → see date tabs (today selected) → scroll predictions (FREE visible, PAID locked) → scroll packages → testimonials → winning history. CTA on locked card or package scrolls to packages or goes to checkout (if anon, saved `plan` in query → login → resume).

### Registration → payment
Register → login (httpOnly session cookie) → click package or Unlock → `/checkout?plan=gold` shows selected price + phone input (07/01/2547/2541 accepted) → submit → POST `/api/payments/initialize` creates `INITIATED` payment → server calls Kora → returns `checkout_url` or STK push instruction → poll `/api/payments/:ref/status` → webhook `POST /api/payments/kora/webhook` verifies signature → `SUCCESSFUL` → subscription `ACTIVE`, `expires_at = starts_at + duration_hours` (extends from existing expiry if still active) → redirect to `/` with VIP unlocked. PENDING never activates.

### Active subscriber
Login → navbar shows "VIP active · expires 12 Dec 14:30 EAT" → `/` shows PAID predictions fully (API strips prediction only when not entitled) → `/account` lists current sub + history + payments.

### Expired subscriber
Same login → banner "VIP expired — renew" → PAID locked again → FREE still visible → renewal follows same checkout, starts from now if expired.

### Admin
Login as ADMIN → `/admin` KPIs from live queries → Matches: create/edit/delete/publish/toggle FREE/PAID/update score & result_status → Plans: edit price/duration/active (snapshot preserved per payment) → Users: search, suspend/reactivate, drill to subs/payments → Payments: filter/search, no direct status spoof (only webhook/manual audit) → Testimonials: CRUD + publish.

## 4. Visual direction distilled (from screenshots)

- Background `#0B1220` (near-black navy), cards `#141E2F`, borders `rgba(255,255,255,0.08)`, text white / muted `#9AA4B2`.
- Accent emerald `#10B981` (CTAs, active tab, success), gold `#F59E0B` for odds.
- Rounded 16–20px cards, pill badges, subtle shadow, Inter / Plus Jakarta Sans type, 16px body, compact cards on mobile single column.
- Green "Subscribe Now" / "Pay KSH ..." CTA is the dominant action.

## 5. Risks & decisions for build

- **Kora docs**: sandbox `https://korahq.atlassian.net` — mobile money via Kora Pay / Checkout. Use checkout init + webhook signature verification + server-side verify call; never trust frontend callback. Credentials in env only.
- **Timezone**: all date logic in `Africa/Nairobi`; store `match_date` as `DATE` (UTC date of Nairobi day), `kickoff_time` as `TIME`.
- **PAID leak prevention**: public `GET /api/matches` omits `prediction` field when `match_type=PAID` and no active sub; never send in HTML either.
- **Retention**: keep rolling 5 days + today on homepage; older WON/Lost kept for winning history; `archived` flag for >90 days rather than delete.
- **Empty repo** → adopt suggested stack: Next.js 14 (App Router) + TS + Tailwind + Prisma + PostgreSQL + jose/bcryptjs + zod.
