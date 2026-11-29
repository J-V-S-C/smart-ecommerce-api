import {
  PrismaOrderMapper,
  orderInclude,
} from '@/infra/prisma/mappers/order.mapper';
import type { Order } from '@/application/domain/order';
import type {
  OrderRepository,
} from '@/application/repositories/order.repository';
import type { Prisma } from '@/generated/prisma/client';

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: Prisma.TransactionClient) {}

  async create(order: Order): Promise<Order> {
    return PrismaOrderMapper.toDomain(
      await this.prisma.order.create({
        data: PrismaOrderMapper.toPrisma(order),
        include: orderInclude,
      }),
    );
  }

  async findById(id: string): Promise<Order | null> {
    const row = await this.prisma.order.findUnique({
      where: { id },
      include: orderInclude,
    });
    return row ? PrismaOrderMapper.toDomain(row) : null;
  }

  async findAll(): Promise<Order[]> {
    return (
      await this.prisma.order.findMany({
        orderBy: { id: 'asc' },
        include: orderInclude,
      })
    ).map(PrismaOrderMapper.toDomain);
  }

}
