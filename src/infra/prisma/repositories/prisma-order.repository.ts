import { PrismaOrderMapper, orderInclude } from '@/infra/prisma/mappers/order.mapper';
import type { Order } from '@/application/domain/order';
import type { OrderChanges, OrderRepository } from '@/application/repositories/order.repository';
import type { PrismaClient } from '@/generated/prisma/client';
import { isMissingRecord } from '@/infra/prisma/prisma-errors';

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(order: Order): Promise<Order> {
    return PrismaOrderMapper.toDomain(await this.prisma.order.create({ data: PrismaOrderMapper.toPrisma(order), include: orderInclude }));
  }

  async findById(id: string): Promise<Order | null> {
    const row = await this.prisma.order.findUnique({ where: { id }, include: orderInclude });
    return row ? PrismaOrderMapper.toDomain(row) : null;
  }

  async findAll(): Promise<Order[]> {
    return (await this.prisma.order.findMany({ orderBy: { id: 'asc' }, include: orderInclude })).map(PrismaOrderMapper.toDomain);
  }

  async update(id: string, changes: OrderChanges): Promise<Order | null> {
    try {
      return PrismaOrderMapper.toDomain(await this.prisma.order.update({
        where: { id },
        data: {
          buyerId: changes.buyer_id,
          sellerId: changes.seller_id,
          products: changes.product_ids === undefined ? undefined : {
            deleteMany: {},
            create: changes.product_ids.map((productId, position) => ({ productId, position })),
          },
        },
        include: orderInclude,
      }));
    } catch (error) {
      if (isMissingRecord(error)) return null;
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.order.deleteMany({ where: { id } })).count > 0;
  }
}
