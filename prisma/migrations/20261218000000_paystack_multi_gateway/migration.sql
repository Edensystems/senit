-- Non-destructive migration: Add Paystack payment gateway & country payment configuration
-- Preserves all historical Kora payments, webhooks, and subscriptions.

-- 1. Extend PaymentProvider enum
ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'PAYSTACK';

-- 2. Extend PaymentStatus enum
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'PROCESSING';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'ABANDONED';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'REVERSED';

-- 3. Extend payments table with nullable multi-gateway & snapshot columns
ALTER TABLE "payments"
  ADD COLUMN IF NOT EXISTS "amount_in_subunits" INTEGER,
  ADD COLUMN IF NOT EXISTS "payment_channel" TEXT,
  ADD COLUMN IF NOT EXISTS "verification_status" TEXT,
  ADD COLUMN IF NOT EXISTS "pricing_snapshot" JSONB;

-- 4. Indexes and composite provider-reference uniqueness (NULLs allowed in PostgreSQL)
CREATE UNIQUE INDEX IF NOT EXISTS "payments_provider_provider_reference_key"
  ON "payments"("provider", "provider_reference");

CREATE INDEX IF NOT EXISTS "payments_provider_idx" ON "payments"("provider");
CREATE INDEX IF NOT EXISTS "payments_country_code_idx" ON "payments"("country_code");
CREATE INDEX IF NOT EXISTS "payments_currency_idx" ON "payments"("currency");
CREATE INDEX IF NOT EXISTS "payments_created_at_idx" ON "payments"("created_at");

-- 5. Create country_payment_configs table for per-country gateway & channel administration
CREATE TABLE IF NOT EXISTS "country_payment_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "country_code" TEXT NOT NULL,
  "country_name" TEXT NOT NULL,
  "kora_enabled" BOOLEAN NOT NULL DEFAULT true,
  "paystack_enabled" BOOLEAN NOT NULL DEFAULT false,
  "default_provider" "PaymentProvider",
  "kora_channels" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "paystack_channels" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "supported_currencies" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "restrictions" JSONB,
  "updated_by" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "country_payment_configs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "country_payment_configs_country_code_key"
  ON "country_payment_configs"("country_code");
