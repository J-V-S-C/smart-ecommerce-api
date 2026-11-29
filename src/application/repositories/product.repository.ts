import type { Product, ProductProps } from '@/application/domain/product';
import type { CrudRepository } from '@/application/repositories/crud.repository';

export type ProductChanges = Partial<ProductProps>;

export interface ProductSearchQuery {
  name?: string;
  category?: string;
  sortBy?: 'name' | 'price';
  sortOrder?: 'asc' | 'desc';
  limit?: number;
}

export interface ProductRepository extends CrudRepository<
  Product,
  ProductChanges
> {
  searchProducts(query: ProductSearchQuery): Promise<Product[]>;
}
