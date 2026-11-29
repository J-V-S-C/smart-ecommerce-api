import {
  PrismaSellerMapper,
  sellerInclude,
} from '@/infra/prisma/mappers/seller.mapper';
import type { Seller } from '@/application/domain/seller';
import type {
  SellerChanges,
  SellerRepository,
} from '@/application/repositories/seller.repository';
import type { Prisma } from '@/generated/prisma/client';
import { isMissingRecord } from '@/infra/prisma/errors';

export class PrismaSellerRepository implements SellerRepository {
  constructor(private readonly prisma: Prisma.TransactionClient) {}

  async create(seller: Seller): Promise<Seller> {
    return PrismaSellerMapper.toDomain(
      await this.prisma.seller.create({
        data: PrismaSellerMapper.toPrisma(seller),
        include: sellerInclude,
      }),
    );
  }

  async findById(id: string): Promise<Seller | null> {
    const row = await this.prisma.seller.findUnique({
      where: { id },
      include: sellerInclude,
    });
    return row ? PrismaSellerMapper.toDomain(row) : null;
  }

  async findAll(): Promise<Seller[]> {
    return (
      await this.prisma.seller.findMany({
        include: sellerInclude,
        orderBy: { name: 'asc' },
      })
    ).map(PrismaSellerMapper.toDomain);
  }

  async update(id: string, changes: SellerChanges): Promise<Seller | null> {
    try {
      return PrismaSellerMapper.toDomain(
        await this.prisma.seller.update({
          where: { id },
          data: {
            name: changes.name,
            email: changes.email,
            passwordHash: changes.passwordHash,
            balance: changes.balance,
            products:
              changes.productIds === undefined
                ? undefined
                : {
                    set: changes.productIds.map((productId) => ({
                      id: productId,
                    })),
                  },
          },
          include: sellerInclude,
        }),
      );
    } catch (error) {
      if (isMissingRecord(error)) return null;
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.seller.deleteMany({ where: { id } })).count > 0;
  }
}
