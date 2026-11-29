import { PrismaBuyerMapper } from '@/infra/prisma/mappers/buyer.mapper';
import { isMissingRecord } from '@/infra/prisma/errors';
import type { Buyer } from '@/application/domain/buyer';
import type {
  BuyerChanges,
  BuyerRepository,
} from '@/application/repositories/buyer.repository';
import type { Prisma } from '@/generated/prisma/client';

export class PrismaBuyerRepository implements BuyerRepository {
  constructor(private readonly prisma: Prisma.TransactionClient) {}

  async create(buyer: Buyer): Promise<Buyer> {
    return PrismaBuyerMapper.toDomain(
      await this.prisma.buyer.create({
        data: PrismaBuyerMapper.toPrisma(buyer),
      }),
    );
  }

  async findById(id: string): Promise<Buyer | null> {
    const row = await this.prisma.buyer.findUnique({ where: { id } });
    return row ? PrismaBuyerMapper.toDomain(row) : null;
  }

  async findAll(): Promise<Buyer[]> {
    return (await this.prisma.buyer.findMany({ orderBy: { name: 'asc' } })).map(
      PrismaBuyerMapper.toDomain,
    );
  }

  async update(id: string, changes: BuyerChanges): Promise<Buyer | null> {
    try {
      return PrismaBuyerMapper.toDomain(
        await this.prisma.buyer.update({ where: { id }, data: changes }),
      );
    } catch (error) {
      if (isMissingRecord(error)) return null;
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.buyer.deleteMany({ where: { id } })).count > 0;
  }
}
