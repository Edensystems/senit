-- AlterTable: users add regional preference fields
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "country_code" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "currency" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "timezone" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "country_source" TEXT;
