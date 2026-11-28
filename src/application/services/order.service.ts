import { Order } from '@/application/domain/order';
import { NotFoundError } from '@/application/errors/error';
import type { BuyerRepository } from '@/application/repositories/buyer.repository';
import type {
  OrderChanges,
  OrderRepository,
} from '@/application/repositories/order.repository';
import type { ProductRepository } from '@/application/repositories/product.repository';
import type { SellerRepository } from '@/application/repositories/seller.repository';

export interface CreateOrderInput {
  buyer_id: string;
  seller_id: string;
  product_ids: string[];
}

export class OrderService {
  constructor(
    private orderRepository: OrderRepository,
    private buyerRepository: BuyerRepository,
    private sellerRepository: SellerRepository,
    private productRepository: ProductRepository,
  ) {}

  async createOrder({
    buyer_id,
    seller_id,
    product_ids,
  }: CreateOrderInput): Promise<Order> {
    const buyer = await this.buyerRepository.findById(buyer_id);
    if (!buyer) {
      throw new NotFoundError();
    }
    const seller = await this.sellerRepository.findById(seller_id);
    if (!seller) {
      throw new NotFoundError();
    }

    for (const product_id of product_ids) {
      const product = await this.productRepository.findById(product_id);
      if (!product) {
        throw new NotFoundError();
      }
      buyer.decreaseBalance(product.price);
      seller.increaseBalance(product.price);
      product.decreaseQuantity(1);
    }
    const order = Order.create(buyer_id, product_ids, seller_id);

    await this.orderRepository.create(order);
    return order;
  }

  findOrderById(id: string): Promise<Order | null> {
    return this.orderRepository.findById(id);
  }

  listOrders(): Promise<Order[]> {
    return this.orderRepository.findAll();
  }

  updateOrder(id: string, changes: OrderChanges): Promise<Order | null> {
    return this.orderRepository.update(id, changes);
  }

  deleteOrder(id: string): Promise<boolean> {
    return this.orderRepository.delete(id);
  }
}
