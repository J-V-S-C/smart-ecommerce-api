-- Credentials cannot be inferred for legacy users. Backfill them before applying
-- this migration; no accounts or relationships are deleted or fabricated.
BEGIN;

ALTER TABLE "Buyer" ADD COLUMN IF NOT EXISTS "email" TEXT;
ALTER TABLE "Buyer" ADD COLUMN IF NOT EXISTS "password_hash" TEXT;
ALTER TABLE "Buyer" ALTER COLUMN "balance" SET DEFAULT 0;
ALTER TABLE "Seller" ADD COLUMN "balance" DECIMAL(12,2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Buyer" WHERE "email" IS NULL OR "password_hash" IS NULL)
     OR EXISTS (SELECT 1 FROM "Seller" WHERE "email" IS NULL OR "password_hash" IS NULL) THEN
    RAISE EXCEPTION 'Backfill Buyer and Seller email/password_hash with real credentials before applying align_user_domain';
  END IF;
END $$;

ALTER TABLE "Buyer" ALTER COLUMN "email" SET NOT NULL;
ALTER TABLE "Buyer" ALTER COLUMN "password_hash" SET NOT NULL;
CREATE UNIQUE INDEX "Buyer_email_key" ON "Buyer"("email");
ALTER TABLE "Seller" ALTER COLUMN "email" SET NOT NULL;
ALTER TABLE "Seller" ALTER COLUMN "password_hash" SET NOT NULL;

COMMIT;
