# ScoreDash — Database Schema (M0)

**DB:** PostgreSQL 15+ · **ORM:** Prisma 5 · **Currency/odds:** `Decimal` (never float)

## ER Diagram

```
┌──────────────┐       ┌───────────────────┐       ┌──────────────────┐
│    users     │       │ subscription_plans│       │    payments      │
├──────────────┤       ├───────────────────┤       ├──────────────────┤
│ id PK UUID   │◄──┐   │ id PK UUID        │◄──┐   │ id PK UUID       │
│ first_name   │   └───┤ name UNIQUE       │   └───┤ user_id FK ──────┼──► users.id
│ last_name    │       │ description       │       │ plan_id FK ──────┼──► plans.id
│ email UNIQUE │       │ price Decimal     │       │ subscription_id  │──► subscriptions.id (nullable)
│ phone UNIQUE │       │ duration_hours Int│       │ provider KORA    │
│ password_hash│       │ is_active Bool    │       │ reference UNIQUE │
│ role USER/ADM│       │ display_order Int │       │ provider_ref     │
│ is_active    │       │ created_at        │       │ amount Decimal   │
│ created_at   │       │ updated_at        │       │ currency KES     │
│ updated_at   │       └───────────────────┘       │ payment_method   │
└──────┬───────┘                                   │ phone_number     │
       │                                           │ status enum      │
       │  ┌────────────────┐                       │ checkout_url     │
       │  │  subscriptions │                       │ provider_response│ Json?
       │  ├────────────────┤                       │ verified_at      │
       └──┤ id PK UUID     │◄──────────────────────┤ created_at       │
          │ user_id FK ────┼──► users.id           │ updated_at       │
          │ plan_id FK ────┼──► plans.id           └──────────────────┘
          │ payment_id FK U│──► payments.id
          │ starts_at      │              ┌──────────────┐
          │ expires_at     │              │   matches    │
          │ status enum    │              ├──────────────┤
          │ created_at     │              │ id PK UUID   │
          │ updated_at     │              │ home_team    │
          └────────────────┘              │ away_team    │
                                           │ league_name? │
┌────────────────┐                         │ match_date DATE       @index
│  testimonials  │                         │ kickoff_time TIME?    │
├────────────────┤                         │ prediction TEXT       │
│ id PK UUID     │                         │ odds Decimal          │
│ user_name      │                         │ match_type FREE/PAID @index
│ testimonial TXT│                         │ result_status @index  │
│ rating 1-5     │                         │ home_score Int?       │
│ is_published   │                         │ away_score Int?       │
│ display_order  │                         │ actual_result TEXT?   │
│ created_at     │                         │ is_published Bool @index
│ updated_at     │                         │ is_archived Bool      │
└────────────────┘                         │ created_by FK? ──► users.id (ADMIN)
                                           │ created_at            │
                                           │ updated_at            │
                                           └───────────────────────┘

Relationships: users 1—N subscriptions, users 1—N payments, plans 1—N subscriptions, plans 1—N payments, payments 1—0/1 subscriptions (payment.subscription_id), users 1—N matches (created_by).
```

## Prisma Schema (prisma/schema.prisma — canonical)

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

enum Role { USER ADMIN }
enum MatchType { FREE PAID }
enum ResultStatus { PENDING WON LOST VOID }
enum SubscriptionStatus { PENDING ACTIVE EXPIRED CANCELLED }
enum PaymentStatus { INITIATED PENDING SUCCESSFUL FAILED CANCELLED REFUNDED }
enum PaymentProvider { KORA }

model User {
  id           String   @id @default(uuid()) @db.Uuid
  firstName    String   @map("first_name")
  lastName     String   @map("last_name")
  email        String   @unique
  phoneNumber  String   @unique @map("phone_number")
  passwordHash String   @map("password_hash")
  role         Role     @default(USER)
  isActive     Boolean  @default(true) @map("is_active")
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt @map("updated_at")
  subscriptions Subscription[]
  payments     Payment[]
  matches      Match[]  @relation("CreatedBy")
  @@map("users")
}

model Match {
  id            String       @id @default(uuid()) @db.Uuid
  homeTeam      String       @map("home_team")
  awayTeam      String       @map("away_team")
  leagueName    String?      @map("league_name")
  matchDate     DateTime     @map("match_date") @db.Date
  kickoffTime   DateTime?    @map("kickoff_time") @db.Time
  kickoffTimeRaw String?     @ignore // store "14:30" if preferred
  prediction    String
  odds          Decimal      @db.Decimal(6, 2)
  matchType     MatchType    @map("match_type")
  resultStatus  ResultStatus @default(PENDING) @map("result_status")
  homeTeamScore Int?         @map("home_team_score")
  awayTeamScore Int?         @map("away_team_score")
  actualResult  String?      @map("actual_result")
  isPublished   Boolean      @default(false) @map("is_published")
  isArchived    Boolean      @default(false) @map("is_archived")
  createdById   String?      @map("created_by") @db.Uuid
  createdBy     User?        @relation("CreatedBy", fields: [createdById], references: [id])
  createdAt     DateTime     @default(now()) @map("created_at")
  updatedAt     DateTime     @updatedAt @map("updated_at")
  @@index([matchDate])
  @@index([isPublished])
  @@index([matchType])
  @@index([resultStatus])
  @@map("matches")
}

model SubscriptionPlan {
  id            String   @id @default(uuid()) @db.Uuid
  name          String   @unique
  description   String?
  price         Decimal  @db.Decimal(10, 2)
  durationHours Int      @map("duration_hours")
  isActive      Boolean  @default(true) @map("is_active")
  displayOrder  Int      @default(0) @map("display_order")
  createdAt     DateTime @default(now()) @map("created_at")
  updatedAt     DateTime @updatedAt @map("updated_at")
  subscriptions Subscription[]
  payments     Payment[]
  @@map("subscription_plans")
}

model Subscription {
  id        String             @id @default(uuid()) @db.Uuid
  userId    String             @map("user_id") @db.Uuid
  user      User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  planId    String             @map("plan_id") @db.Uuid
  plan      SubscriptionPlan   @relation(fields: [planId], references: [id])
  paymentId String             @unique @map("payment_id") @db.Uuid
  payment   Payment            @relation(fields: [paymentId], references: [id])
  startsAt  DateTime           @map("starts_at")
  expiresAt DateTime           @map("expires_at")
  status    SubscriptionStatus @default(PENDING)
  createdAt DateTime           @default(now()) @map("created_at")
  updatedAt DateTime           @updatedAt @map("updated_at")
  @@index([userId])
  @@index([status])
  @@index([expiresAt])
  @@map("subscriptions")
}

model Payment {
  id               String        @id @default(uuid()) @db.Uuid
  userId           String        @map("user_id") @db.Uuid
  user             User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  planId           String        @map("plan_id") @db.Uuid
  plan             SubscriptionPlan @relation(fields: [planId], references: [id])
  subscriptionId   String?       @unique @map("subscription_id") @db.Uuid
  subscription     Subscription? @relation(fields: [subscriptionId], references: [id])
  provider         PaymentProvider @default(KORA)
  reference        String        @unique
  providerReference String?      @map("provider_reference")
  amount           Decimal       @db.Decimal(10, 2)
  currency         String        @default("KES")
  paymentMethod    String?       @map("payment_method")
  phoneNumber      String?       @map("phone_number")
  status           PaymentStatus @default(INITIATED)
  checkoutUrl      String?       @map("checkout_url")
  providerResponse Json?         @map("provider_response")
  verifiedAt       DateTime?     @map("verified_at")
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")
  @@index([reference])
  @@index([userId])
  @@index([status])
  @@map("payments")
}

model Testimonial {
  id           String   @id @default(uuid()) @db.Uuid
  userName     String   @map("user_name")
  testimonial  String   @db.Text
  rating       Int      @default(5)
  isPublished  Boolean  @default(false) @map("is_published")
  displayOrder Int      @default(0) @map("display_order")
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt @map("updated_at")
  @@map("testimonials")
}
```

Note: `Match.kickoffTime` stored as `String` "HH:mm" on some installs to avoid Date/Time pitfalls; above shows TIME — app normalizes to "HH:mm EAT" for display. Use `matchDate` (Date only, Nairobi) + `kickoffTime` (time string) rather than a single UTC timestamp to keep the 6-day tab logic simple.

## Indexes (as required)

- `matches.match_date`, `matches.is_published`, `matches.match_type` (+ composite `[matchDate, isPublished]` for homepage query)
- `matches.result_status` for winning history
- `subscriptions.user_id`, `subscriptions.status`, `subscriptions.expires_at`
- `payments.reference` unique, `payments.user_id`, `payments.status`

## Seed data

- 3 `subscription_plans`: Silver 24h 200, Gold 168h (7d) 700, Platinum 720h (30d) 2000, `display_order` 1/2/3, Gold flagged recommended in UI.
- Admin user from env `ADMIN_EMAIL`/`ADMIN_PASSWORD` (bcrypt, role ADMIN).
- Sample testimonials (3–5 unpublished examples).
- Sample matches: today + past 5 days mix of FREE/PAID, PENDING/WON.

## Retention policy

- Homepage query: `matchDate in [today-5..today]` AND `isPublished=true` AND `isArchived=false`.
- Nightly job (optional cron): set `isArchived=true` where `matchDate < now-90d` (never DELETE future matches). Winning history reads non-archived WON only.
- Subscriptions: nightly mark `EXPIRED` where `status=ACTIVE AND expiresAt < now()` (also checked lazily on read).

## Migrations

- `prisma/migrations/…/migration.sql` generated via `prisma migrate dev --name init` / `prisma migrate deploy` in prod. Commit migrations.
