import type { Seller } from '../../../application/domain/seller';

export class SellerPresenter {
  static toHTTP(seller: Seller) {
    return {
      id: seller.id,
      name: seller.name,
      email: seller.email,
      product_ids: seller.productIds,
    };
  }
}
