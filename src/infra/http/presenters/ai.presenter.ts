import type { Product } from '@/application/domain/product';

export class AIPresenter {
  static toHTTP(product: Product) {
    return {
      name: product.name,
      price: `$ ${Math.floor(product.price / 100)}.${String(product.price % 100).padStart(2, '0')}`,
    };
  }
}
