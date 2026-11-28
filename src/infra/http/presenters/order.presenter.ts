import type { Order } from '../../../application/domain/order';

export class OrderPresenter {
  static toHTTP(order: Order) {
    return {
      id: order.id,
      buyer_id: order.buyer_id,
      seller_id: order.seller_id,
      product_ids: order.product_ids,
    };
  }
}
