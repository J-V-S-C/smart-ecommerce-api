-- Existing products become drafts; no products or relationships are removed.
ALTER TABLE "Product"
ADD COLUMN "isPublished" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "imageURLs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "brand" TEXT NOT NULL DEFAULT '';
