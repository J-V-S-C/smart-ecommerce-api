import type { Product } from '../../../application/domain/product';

export class AIPresenter {
  static toHTTP(product: Product) {
    return {
      name: product.name,
      price: `$ ${product.price}`,
    };
  }
}
