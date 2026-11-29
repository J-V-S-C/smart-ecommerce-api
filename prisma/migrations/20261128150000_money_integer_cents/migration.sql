-- Existing whole values are already cents. Do not multiply them again.
-- Legacy amounts in major currency units require explicit conversion first.
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Product" WHERE "price" <> trunc("price") OR "price" <= 0 OR "price" > 2147483647)
     OR EXISTS (SELECT 1 FROM "Buyer" WHERE "balance" <> trunc("balance") OR "balance" < 0 OR "balance" > 2147483647)
     OR EXISTS (SELECT 1 FROM "Seller" WHERE "balance" <> trunc("balance") OR "balance" < 0 OR "balance" > 2147483647) THEN
    RAISE EXCEPTION 'Monetary values must be integer cents in the supported range before applying money_integer_cents';
  END IF;
END $$;

ALTER TABLE "Product" ALTER COLUMN "price" TYPE INTEGER USING "price"::INTEGER;
ALTER TABLE "Buyer" ALTER COLUMN "balance" TYPE INTEGER USING "balance"::INTEGER;
ALTER TABLE "Seller" ALTER COLUMN "balance" TYPE INTEGER USING "balance"::INTEGER;

ALTER TABLE "Product" ADD CONSTRAINT "Product_price_positive" CHECK ("price" > 0);
ALTER TABLE "Buyer" ADD CONSTRAINT "Buyer_balance_nonnegative" CHECK ("balance" >= 0);
ALTER TABLE "Seller" ADD CONSTRAINT "Seller_balance_nonnegative" CHECK ("balance" >= 0);

COMMIT;
