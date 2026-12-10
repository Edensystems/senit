-- AlterEnum: SubscriptionStatus add REVOKED
ALTER TYPE "SubscriptionStatus" ADD VALUE 'REVOKED';

-- AlterEnum: PaymentStatus add EXPIRED
ALTER TYPE "PaymentStatus" ADD VALUE 'EXPIRED';

-- AlterTable: subscription_plans — add new commercial fields
ALTER TABLE "subscription_plans" ADD COLUMN "code" TEXT;
ALTER TABLE "subscription_plans" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'KES';
ALTER TABLE "subscription_plans" ADD COLUMN "duration_value" INTEGER;
ALTER TABLE "subscription_plans" ADD COLUMN "duration_unit" TEXT;
ALTER TABLE "subscription_plans" ADD COLUMN "benefits" JSONB;
ALTER TABLE "subscription_plans" ADD COLUMN "badge" TEXT;
ALTER TABLE "subscription_plans" ADD COLUMN "is_popular" BOOLEAN NOT NULL DEFAULT false;

-- Backfill code for existing rows (SILVER/GOLD/PLATINUM)
UPDATE "subscription_plans" SET "code" = UPPER("name") WHERE "code" IS NULL;

-- Backfill durationValue/Unit from duration_hours (fallback HOURS), isPopular Gold, benefits JSON
UPDATE "subscription_plans" SET "duration_value" = "duration_hours", "duration_unit" = 'HOURS' WHERE "duration_value" IS NULL;

-- Set proper durationValue/Unit per spec and benefits
UPDATE "subscription_plans" SET "duration_value" = 1, "duration_unit" = 'DAYS', "benefits" = '["Daily VIP predictions","Access to premium matches","Expert football predictions"]'::jsonb, "is_popular" = false WHERE "name" = 'Silver';
UPDATE "subscription_plans" SET "duration_value" = 7, "duration_unit" = 'DAYS', "benefits" = '["Full weekly VIP access","Premium match predictions","Access to all paid predictions during the subscription period"]'::jsonb, "is_popular" = true, "badge" = 'Most Popular' WHERE "name" = 'Gold';
UPDATE "subscription_plans" SET "duration_value" = 1, "duration_unit" = 'MONTHS', "benefits" = '["Monthly VIP access","All premium predictions","Continuous access throughout the subscription period"]'::jsonb, "is_popular" = false WHERE "name" = 'Platinum';

-- Ensure currency for existing is KES (already default)
UPDATE "subscription_plans" SET "currency" = 'KES' WHERE "currency" IS NULL OR "currency" = '';

-- Create unique index for code (Postgres allows multiple NULLs, but now all are filled)
CREATE UNIQUE INDEX "subscription_plans_code_key" ON "subscription_plans"("code");

-- AlterTable: payments — add paidAt
ALTER TABLE "payments" ADD COLUMN "paid_at" TIMESTAMP(3);

-- CreateTable: PaymentWebhookEvent
CREATE TABLE "payment_webhook_events" (
    "id" UUID NOT NULL,
    "provider" "PaymentProvider" NOT NULL DEFAULT 'KORA',
    "event_reference" TEXT NOT NULL,
    "payment_reference" TEXT NOT NULL,
    "event_type" TEXT,
    "processing_status" TEXT NOT NULL DEFAULT 'PENDING',
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),
    "payload" JSONB,

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: PaymentWebhookEvent
CREATE UNIQUE INDEX "payment_webhook_events_event_reference_key" ON "payment_webhook_events"("event_reference");
CREATE INDEX "payment_webhook_events_payment_reference_idx" ON "payment_webhook_events"("payment_reference");
