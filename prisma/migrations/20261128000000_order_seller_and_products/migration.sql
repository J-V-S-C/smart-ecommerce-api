BEGIN;

-- A legacy order can only be attributed when its product has exactly one seller.
-- Stop without changing data if an operator must resolve missing/ambiguous sellers.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "Order" o
    LEFT JOIN (
      SELECT "A" AS product_id, "B" AS seller_id FROM "_SellerProducts"
      UNION
      SELECT product_id, seller_id FROM "AISeller"
    ) sellers ON sellers.product_id = o.product_id
    GROUP BY o.id
    HAVING COUNT(DISTINCT sellers.seller_id) <> 1
  ) THEN
    RAISE EXCEPTION 'Order migration requires exactly one seller per legacy ordered product. Resolve missing or ambiguous seller associations before retrying; no order data has been changed.';
  END IF;
END $$;

ALTER TABLE "Order" ADD COLUMN "seller_id" UUID;
UPDATE "Order" o SET seller_id = sellers.seller_id
FROM (
  SELECT "A" AS product_id, "B" AS seller_id FROM "_SellerProducts"
  UNION
  SELECT product_id, seller_id FROM "AISeller"
) sellers WHERE sellers.product_id = o.product_id;
ALTER TABLE "Order" ALTER COLUMN "seller_id" SET NOT NULL;
ALTER TABLE "Order" ADD CONSTRAINT "Order_seller_id_fkey"
  FOREIGN KEY ("seller_id") REFERENCES "Seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Order_seller_id_idx" ON "Order"("seller_id");

CREATE TABLE "OrderProduct" (
  "order_id" UUID NOT NULL,
  "position" INTEGER NOT NULL,
  "product_id" UUID NOT NULL,
  CONSTRAINT "OrderProduct_pkey" PRIMARY KEY ("order_id", "position"),
  CONSTRAINT "OrderProduct_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OrderProduct_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "OrderProduct_product_id_idx" ON "OrderProduct"("product_id");
INSERT INTO "OrderProduct" (order_id, position, product_id)
SELECT id, 0, product_id FROM "Order";
-- All original product references are now preserved in OrderProduct.
ALTER TABLE "Order" DROP COLUMN "product_id";

COMMIT;
