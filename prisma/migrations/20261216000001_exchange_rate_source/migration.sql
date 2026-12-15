-- AlterTable: exchange_rates add source/isActive/effectiveAt/updatedBy/description
ALTER TABLE "exchange_rates" ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "exchange_rates" ADD COLUMN IF NOT EXISTS "effective_at" TIMESTAMP(3);
ALTER TABLE "exchange_rates" ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "exchange_rates" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "exchange_rates" ADD COLUMN IF NOT EXISTS "updated_by" UUID;
CREATE INDEX IF NOT EXISTS "exchange_rates_is_active_idx" ON "exchange_rates"("is_active");

-- CreateTable: exchange_rate_history (immutable)
CREATE TABLE IF NOT EXISTS "exchange_rate_history" (
    "id" UUID NOT NULL,
    "exchange_rate_id" UUID,
    "base_currency" TEXT NOT NULL,
    "target_currency" TEXT NOT NULL,
    "previous_rate" DECIMAL(12,6),
    "new_rate" DECIMAL(12,6) NOT NULL,
    "source" TEXT NOT NULL,
    "provider" TEXT,
    "updated_by" UUID,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "exchange_rate_history_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "exchange_rate_history_base_target_idx" ON "exchange_rate_history"("base_currency", "target_currency");
CREATE INDEX IF NOT EXISTS "exchange_rate_history_created_at_idx" ON "exchange_rate_history"("created_at");
