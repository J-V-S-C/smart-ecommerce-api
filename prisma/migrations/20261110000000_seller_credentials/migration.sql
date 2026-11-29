-- Existing sellers have no credentials. Keep them without login credentials until onboarded.
ALTER TABLE "Seller" ADD COLUMN "email" TEXT;
ALTER TABLE "Seller" ADD COLUMN "password_hash" TEXT;
CREATE UNIQUE INDEX "Seller_email_key" ON "Seller"("email");
