import type { Product } from '@/application/domain/product';

export class ProductPresenter {
  static toHTTP(product: Product) {
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      category: product.category,
      price: product.price,
      stockQuantity: product.stockQuantity,
      isPublished: product.isPublished,
      imageURLs: product.imageURLs,
      brand: product.brand,
      sellerId: product.sellerId,
    };
  }
}
