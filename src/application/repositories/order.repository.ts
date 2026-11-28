import type { Order } from '../domain/order';
import type { CrudRepository } from './crud.repository';

export type OrderChanges = Partial<Pick<Order, 'buyer_id' | 'seller_id' | 'product_ids'>>;

export interface OrderRepository extends CrudRepository<Order, OrderChanges> {}
