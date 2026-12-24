CREATE TYPE "TrustSealType" AS ENUM (
  'SECURITY_INDICATOR',
  'PAYMENT_PROVIDER',
  'VERIFIED_CERTIFICATION',
  'OTHER'
);

CREATE TYPE "TestimonialSocialPlatform" AS ENUM (
  'FACEBOOK',
  'INSTAGRAM',
  'TIKTOK',
  'X',
  'YOUTUBE',
  'OTHER'
);

ALTER TABLE "testimonials"
  ADD COLUMN "avatar_url" TEXT,
  ADD COLUMN "social_handle" TEXT,
  ADD COLUMN "social_platform" "TestimonialSocialPlatform",
  ADD COLUMN "profile_url" TEXT,
  ADD COLUMN "location" TEXT,
  ADD COLUMN "submitted_at" TIMESTAMP(3),
  ADD COLUMN "is_featured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "consent_confirmed" BOOLEAN NOT NULL DEFAULT false;

UPDATE "testimonials" SET "is_published" = false WHERE "is_published" = true;

CREATE INDEX "testimonials_public_order_idx"
  ON "testimonials"("is_published", "consent_confirmed", "is_featured", "display_order");

CREATE TABLE "trust_seals" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "icon_url" TEXT,
  "verification_url" TEXT,
  "seal_type" "TrustSealType" NOT NULL DEFAULT 'OTHER',
  "is_verified" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT false,
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "trust_seals_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "trust_seals_is_active_display_order_idx" ON "trust_seals"("is_active", "display_order");

CREATE TABLE "partners" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "logo_url" TEXT,
  "website_url" TEXT,
  "is_authorized" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT false,
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "partners_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "partners_name_key" ON "partners"("name");
CREATE INDEX "partners_is_active_display_order_idx" ON "partners"("is_active", "display_order");

CREATE TABLE "payment_method_display_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL,
  "icon_url" TEXT,
  "is_authorized" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT false,
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payment_method_display_items_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payment_method_display_items_name_key" ON "payment_method_display_items"("name");
CREATE INDEX "payment_method_display_items_is_active_display_order_idx"
  ON "payment_method_display_items"("is_active", "display_order");

CREATE TABLE "website_assets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "mime_type" TEXT NOT NULL,
  "data" BYTEA NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "website_assets_pkey" PRIMARY KEY ("id")
);

INSERT INTO "payment_method_display_items" (
  "name", "icon_url", "is_active", "display_order", "updated_at"
) VALUES
  ('Visa', NULL, false, 10, CURRENT_TIMESTAMP),
  ('Mastercard', NULL, false, 20, CURRENT_TIMESTAMP),
  ('Maestro', NULL, false, 30, CURRENT_TIMESTAMP),
  ('Google Pay', NULL, false, 40, CURRENT_TIMESTAMP),
  ('Apple Pay', NULL, false, 50, CURRENT_TIMESTAMP),
  ('M-Pesa', NULL, false, 60, CURRENT_TIMESTAMP),
  ('Airtel Money', NULL, false, 70, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
