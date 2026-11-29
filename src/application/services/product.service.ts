import { Product, type ProductProps } from '@/application/domain/product';
import type {
  ProductChanges,
  ProductRepository,
  ProductSearchQuery,
} from '@/application/repositories/product.repository';

export type CreateProductInput = Omit<ProductProps, 'isPublished'>;
export type UpdateProductInput = ProductChanges;
export class ProductService {
  constructor(private productRepository: ProductRepository) {}

  async createProduct({
    name,
    description,
    category,
    price,
    brand,
    imageURLs,
    stockQuantity,
    sellerId,
  }: CreateProductInput): Promise<string> {
    const product = Product.create({
      name,
      description,
      category,
      price,
      brand,
      imageURLs,
      stockQuantity,
      sellerId,
    });
    await this.productRepository.create(product);
    return product.id;
  }

  findProductById(id: string): Promise<Product | null> {
    return this.productRepository.findById(id);
  }

  listProducts(): Promise<Product[]> {
    return this.productRepository.findAll();
  }

  searchProducts(query: ProductSearchQuery): Promise<Product[]> {
    return this.productRepository.searchProducts(query);
  }

  updateProduct(
    id: string,
    changes: UpdateProductInput,
  ): Promise<Product | null> {
    return this.productRepository.update(id, changes);
  }

  publishProduct(id: string): Promise<Product | null> {
    return this.productRepository.update(id, {
      isPublished: true,
    });
  }

  unpublishProduct(id: string): Promise<Product | null> {
    return this.productRepository.update(id, {
      isPublished: false,
    });
  }

  deleteProduct(id: string): Promise<boolean> {
    return this.productRepository.delete(id);
  }
}
