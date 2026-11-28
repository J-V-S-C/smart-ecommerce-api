import type { Order } from '@/application/domain/order';
import type { CrudRepository } from '@/application/repositories/crud.repository';

export type OrderChanges = Partial<Pick<Order, 'buyer_id' | 'seller_id' | 'product_ids'>>;

export interface OrderRepository extends CrudRepository<Order, OrderChanges> {}
