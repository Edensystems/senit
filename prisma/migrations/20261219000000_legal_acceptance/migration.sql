-- Legal acceptance and privacy request records (non-destructive)
CREATE TABLE IF NOT EXISTS "legal_acceptances" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "document_type" TEXT NOT NULL,
  "document_version" TEXT NOT NULL,
  "effective_date" TIMESTAMP(3) NOT NULL,
  "accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "source" TEXT NOT NULL,
  "session_reference" TEXT,
  CONSTRAINT "legal_acceptances_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "legal_acceptances_user_id_idx" ON "legal_acceptances"("user_id");
CREATE INDEX IF NOT EXISTS "legal_acceptances_doc_idx" ON "legal_acceptances"("document_type", "document_version");

CREATE TABLE IF NOT EXISTS "privacy_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "type" TEXT NOT NULL,
  "details" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "privacy_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "privacy_requests_user_id_idx" ON "privacy_requests"("user_id");
