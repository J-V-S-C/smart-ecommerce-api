import { Product } from '@/application/domain/product';
import { ValidationError } from '@/application/errors/error';
import type {
  ProductChanges,
  ProductRepository,
  ProductSearchQuery,
} from '@/application/repositories/product.repository';
import { filterAndSortProducts } from '@/application/repositories/product-search';

export class InMemoryProductRepository implements ProductRepository {
  private readonly products = new Map<string, Product>();

  async create(product: Product): Promise<Product> {
    if (this.products.has(product.id)) {
      throw new ValidationError('Product id already exists.');
    }
    const stored = this.copy(product);
    this.products.set(stored.id, stored);
    return this.copy(stored);
  }

  async findById(id: string): Promise<Product | null> {
    const product = this.products.get(id);
    return product ? this.copy(product) : null;
  }

  async findAll(): Promise<Product[]> {
    return Array.from(this.products.values(), (product) => this.copy(product));
  }

  async searchProducts(query: ProductSearchQuery): Promise<Product[]> {
    return filterAndSortProducts([...this.products.values()], query)
      .map((product) => this.copy(product));
  }

  async update(id: string, changes: ProductChanges): Promise<Product | null> {
    const product = this.products.get(id);
    if (!product) return null;

    const updated = this.copy(product, changes);
    this.products.set(id, updated);
    return this.copy(updated);
  }

  async delete(id: string): Promise<boolean> {
    return this.products.delete(id);
  }

  // Compatibilidade com o contrato usado antes da expansão do CRUD.
  async save(product: Product): Promise<void> {
    await this.create(product);
  }

  async getByID(id: string): Promise<Product | null> {
    return this.findById(id);
  }

  private copy(product: Product, changes: ProductChanges = {}): Product {
    return Product.restore(
      product.id,
      changes.name ?? product.name,
      changes.description ?? product.description,
      changes.category ?? product.category,
      changes.price ?? product.price,
      changes.isPublished ?? product.isPublished,
      changes.imageURLs ?? product.imageURLs,
      changes.brand ?? product.brand,
      changes.stockQuantity ?? product.stockQuantity,
      changes.sellerId ?? product.sellerId,
    );
  }
}
