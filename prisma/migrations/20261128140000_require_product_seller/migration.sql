BEGIN;

ALTER TABLE "Product" ALTER COLUMN "seller_id" SET NOT NULL;
CREATE INDEX "Product_seller_id_idx" ON "Product"("seller_id");
ALTER TABLE "Product" ADD CONSTRAINT "Product_seller_id_fkey"
  FOREIGN KEY ("seller_id") REFERENCES "Seller"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
