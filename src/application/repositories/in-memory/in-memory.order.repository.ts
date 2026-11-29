import type { Order } from '@/application/domain/order';
import type { OrderRepository } from '@/application/repositories/order.repository';

export class InMemoryOrderRepository implements OrderRepository {
  public orders: Order[] = [];

  async create(order: Order): Promise<Order> {
    this.orders.push(order);
    return order;
  }

  async findById(id: string): Promise<Order | null> {
    return this.orders.find((order) => order.id === id) ?? null;
  }

  async findAll(): Promise<Order[]> {
    return [...this.orders];
  }

}
