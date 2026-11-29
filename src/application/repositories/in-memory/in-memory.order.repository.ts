import { Order } from '@/application/domain/order';
import { ValidationError } from '@/application/errors/error';
import type {
  OrderRepository,
} from '@/application/repositories/order.repository';

export class InMemoryOrderRepository implements OrderRepository {
  private readonly orders = new Map<string, Order>();

  async create(order: Order): Promise<Order> {
    if (this.orders.has(order.id)) {
      throw new ValidationError('Order id already exists.');
    }
    const stored = this.copy(order);
    this.orders.set(stored.id, stored);
    return this.copy(stored);
  }

  async findById(id: string): Promise<Order | null> {
    const order = this.orders.get(id);
    return order ? this.copy(order) : null;
  }

  async findAll(): Promise<Order[]> {
    return Array.from(this.orders.values(), (order) => this.copy(order));
  }

  private copy(order: Order): Order {
    return new Order(
      order.id,
      order.buyer_id,
      order.product_ids,
      order.seller_id,
    );
  }
}
