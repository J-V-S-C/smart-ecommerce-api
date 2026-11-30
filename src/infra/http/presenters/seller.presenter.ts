import type { Seller } from '@/application/domain/seller';

export const SellerPresenter = {
  toHTTP(seller: Seller) {
    return {
      id: seller.id,
      name: seller.name,
      email: seller.email,
      product_ids: seller.productIds,
    };
  },
};
