import type { z } from 'zod';
import type { Product, ProductProps } from '@/application/domain/product';
import type { CrudRepository } from '@/application/repositories/crud.repository';
import type { productSearchSchema } from '@/application/repositories/product-search.schema';

export type ProductChanges = Partial<ProductProps>;

export type ProductSearchQuery = z.infer<typeof productSearchSchema>;

export interface ProductRepository extends CrudRepository<Product, ProductChanges> {
  searchProducts(options: ProductSearchQuery): Promise<Product[]>;
}
