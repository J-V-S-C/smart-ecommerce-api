import type {
  IPurchaseTransaction,
  PurchaseTransactionRepositories,
} from '@/application/ITransactions';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';
import { PrismaBuyerRepository } from './repositories/buyer.repository';
import { PrismaSellerRepository } from './repositories/seller.repository';
import { PrismaProductRepository } from './repositories/product.repository';
import { PrismaOrderRepository } from './repositories/order.repository';

export class PrismaPurchaseTransaction implements IPurchaseTransaction {
  constructor(private readonly prisma: PrismaClient) {}

  async execute(
    operation: (repositories: PurchaseTransactionRepositories) => Promise<void>,
  ): Promise<void> {
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            return operation({
              buyerRepository: new PrismaBuyerRepository(tx),
              sellerRepository: new PrismaSellerRepository(tx),
              productRepository: new PrismaProductRepository(tx),
              orderRepository: new PrismaOrderRepository(tx),
            });
          },
          {
            isolationLevel: 'Serializable',
          },
        );
      } catch (error) {
        const isConflict =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034';

        if (!isConflict || attempt === maxAttempts) {
          throw error;
        }
      }
    }
  }
}
