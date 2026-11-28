import type { Buyer as PrismaBuyer, Prisma } from '@/generated/prisma/client';
import { Buyer } from '@/application/domain/buyer';

export class PrismaBuyerMapper {
  static toDomain(row: PrismaBuyer): Buyer {
    return Buyer.restore(
      row.id,
      row.name,
      row.email,
      row.passwordHash,
      row.balance.toNumber(),
    );
  }

  static toPrisma(buyer: Buyer): Prisma.BuyerUncheckedCreateInput {
    return {
      id: buyer.id,
      name: buyer.name,
      email: buyer.email,
      passwordHash: buyer.passwordHash,
      balance: buyer.balance,
    };
  }
}
