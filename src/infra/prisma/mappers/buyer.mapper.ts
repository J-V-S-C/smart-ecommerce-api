import { Buyer } from '@/application/domain/buyer';
import type { Prisma, Buyer as PrismaBuyer } from '@/generated/prisma/client';

export const PrismaBuyerMapper = {
  toDomain(row: PrismaBuyer): Buyer {
    return Buyer.restore(row.id, row.name, row.email, row.passwordHash, row.balance);
  },

  toPrisma(buyer: Buyer): Prisma.BuyerUncheckedCreateInput {
    return {
      id: buyer.id,
      name: buyer.name,
      email: buyer.email,
      passwordHash: buyer.passwordHash,
      balance: buyer.balance,
    };
  },
};
