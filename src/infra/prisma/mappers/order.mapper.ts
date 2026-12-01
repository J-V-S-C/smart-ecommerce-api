import { Order } from '@/application/domain/order';
import type { Prisma } from '@/generated/prisma/client';

export const orderInclude = {
  products: { orderBy: { position: 'asc' } },
} satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export const PrismaOrderMapper = {
  toDomain(row: OrderRow): Order {
    return new Order(
      row.id,
      row.buyerId,
      row.products.map((product) => product.productId),
      row.sellerId,
    );
  },

  toPrisma(order: Order): Prisma.OrderUncheckedCreateInput {
    return {
      id: order.id,
      buyerId: order.buyer_id,
      sellerId: order.seller_id,
      products: {
        create: order.product_ids.map((productId, position) => ({ productId, position })),
      },
    };
  },
};
