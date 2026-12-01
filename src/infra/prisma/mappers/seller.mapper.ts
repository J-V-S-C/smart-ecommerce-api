import { Seller } from '@/application/domain/seller';
import type { Prisma } from '@/generated/prisma/client';

export const sellerInclude = { products: { select: { id: true } } } satisfies Prisma.SellerInclude;
type SellerRow = Prisma.SellerGetPayload<{ include: typeof sellerInclude }>;

export const PrismaSellerMapper = {
  toDomain(row: SellerRow): Seller {
    return Seller.restore(
      row.id,
      row.name,
      row.email,
      row.passwordHash,
      row.balance,
      row.products.map((product) => product.id),
    );
  },

  toPrisma(seller: Seller): Prisma.SellerCreateInput {
    return {
      id: seller.id,
      name: seller.name,
      email: seller.email,
      passwordHash: seller.passwordHash,
      balance: seller.balance,
      products: { connect: seller.productIds.map((id) => ({ id })) },
    };
  },
};
