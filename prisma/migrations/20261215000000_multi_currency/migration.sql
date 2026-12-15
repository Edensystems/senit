-- CreateTable: country_currencies
CREATE TABLE IF NOT EXISTS "country_currencies" (
    "id" UUID NOT NULL,
    "country_code" TEXT NOT NULL,
    "country_name" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "currency_symbol" TEXT NOT NULL,
    "currency_name" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "country_currencies_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "country_currencies_country_code_key" ON "country_currencies"("country_code");

-- CreateTable: regional_plan_prices
CREATE TABLE IF NOT EXISTS "regional_plan_prices" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "country_code" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "localized_price" DECIMAL(10,2) NOT NULL,
    "pricing_source" TEXT NOT NULL DEFAULT 'manual',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "regional_plan_prices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "regional_plan_prices_plan_id_country_code_key" ON "regional_plan_prices"("plan_id", "country_code");
CREATE INDEX IF NOT EXISTS "regional_plan_prices_country_code_idx" ON "regional_plan_prices"("country_code");
CREATE INDEX IF NOT EXISTS "regional_plan_prices_currency_code_idx" ON "regional_plan_prices"("currency_code");

-- CreateTable: exchange_rates
CREATE TABLE IF NOT EXISTS "exchange_rates" (
    "id" UUID NOT NULL,
    "base_currency" TEXT NOT NULL,
    "target_currency" TEXT NOT NULL,
    "rate" DECIMAL(12,6) NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'kora',
    "retrieved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "exchange_rates_base_currency_target_currency_idx" ON "exchange_rates"("base_currency", "target_currency");
CREATE INDEX IF NOT EXISTS "exchange_rates_expires_at_idx" ON "exchange_rates"("expires_at");

-- AlterTable: payments add multi-currency snapshot
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "country_code" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "original_amount" DECIMAL(10,2);
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "original_currency" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "exchange_rate" DECIMAL(12,6);
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "charged_amount" DECIMAL(10,2);
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "charged_currency" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "pricing_source" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "pricing_timestamp" TIMESTAMP(3);

-- Seed CountryCurrency (8 from lib/country.ts)
INSERT INTO "country_currencies" ("id", "country_code", "country_name", "currency_code", "currency_symbol", "currency_name", "is_enabled") VALUES
  (gen_random_uuid(), 'KE', 'Kenya', 'KES', 'KSh', 'Kenyan Shilling', true),
  (gen_random_uuid(), 'NG', 'Nigeria', 'NGN', '₦', 'Nigerian Naira', true),
  (gen_random_uuid(), 'GH', 'Ghana', 'GHS', 'GH₵', 'Ghanaian Cedi', true),
  (gen_random_uuid(), 'ZA', 'South Africa', 'ZAR', 'R', 'South African Rand', true),
  (gen_random_uuid(), 'TZ', 'Tanzania', 'TZS', 'TSh', 'Tanzanian Shilling', true),
  (gen_random_uuid(), 'EG', 'Egypt', 'EGP', 'E£', 'Egyptian Pound', true),
  (gen_random_uuid(), 'CM', 'Cameroon', 'XAF', 'FCFA', 'Central African CFA', true),
  (gen_random_uuid(), 'CI', 'Ivory Coast', 'XOF', 'CFA', 'West African CFA', true)
ON CONFLICT ("country_code") DO NOTHING;

-- Backfill RegionalPlanPrice for Nigeria Silver example NGN 2326 (manual)
-- Will be inserted via seed or admin; migration leaves empty for conversion fallback

-- AddForeignKey: regional_plan_prices -> subscription_plans
ALTER TABLE "regional_plan_prices" ADD CONSTRAINT "regional_plan_prices_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
