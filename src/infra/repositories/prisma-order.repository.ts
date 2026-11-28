import { Order } from '../../application/domain/order';
import type { OrderChanges, OrderRepository } from '../../application/repositories/order.repository';
import type { PrismaClient } from '../../generated/prisma/client';
import { isMissingRecord } from '../db/prisma-errors';

const includeProducts = { products: { orderBy: { position: 'asc' as const } } };

function toOrder(row: { id: string; buyerId: string; sellerId: string; products: { productId: string }[] }): Order {
  return new Order(row.id, row.buyerId, row.products.map((product) => product.productId), row.sellerId);
}

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(order: Order): Promise<Order> {
    return toOrder(await this.prisma.order.create({ data: {
      id: order.id,
      buyerId: order.buyer_id,
      sellerId: order.seller_id,
      products: { create: order.product_ids.map((productId, position) => ({ productId, position })) },
    }, include: includeProducts }));
  }

  async findById(id: string): Promise<Order | null> {
    const row = await this.prisma.order.findUnique({ where: { id }, include: includeProducts });
    return row ? toOrder(row) : null;
  }

  async findAll(): Promise<Order[]> {
    return (await this.prisma.order.findMany({ orderBy: { id: 'asc' }, include: includeProducts })).map(toOrder);
  }

  async update(id: string, changes: OrderChanges): Promise<Order | null> {
    try {
      return toOrder(await this.prisma.order.update({
        where: { id },
        data: {
          buyerId: changes.buyer_id,
          sellerId: changes.seller_id,
          products: changes.product_ids === undefined ? undefined : {
            deleteMany: {},
            create: changes.product_ids.map((productId, position) => ({ productId, position })),
          },
        },
        include: includeProducts,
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
