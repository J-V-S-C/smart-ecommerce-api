import type { Buyer } from '../../../application/domain/buyer';

export class BuyerPresenter {
  static toHTTP(buyer: Buyer) {
    return {
      id: buyer.id,
      name: buyer.name,
      balance: buyer.balance,
    };
  }
}
