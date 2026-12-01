import { Product } from '@/application/domain/product';
import type { Prisma, Product as PrismaProduct } from '@/generated/prisma/client';

export const PrismaProductMapper = {
  toDomain(row: PrismaProduct): Product {
    return Product.restore(
      row.id,
      row.name,
      row.description,
      row.category,
      row.price,
      row.isPublished,
      row.imageURLs,
      row.brand,
      row.stockQuantity,
      row.sellerId,
    );
  },

  toPrisma(product: Product): Prisma.ProductUncheckedCreateInput {
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      category: product.category,
      price: product.price,
      stockQuantity: product.stockQuantity,
      isPublished: product.isPublished,
      imageURLs: product.imageURLs,
      brand: product.brand,
      sellerId: product.sellerId,
    };
  },
};
