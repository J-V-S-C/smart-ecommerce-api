import { Product } from '../../application/domain/product';
import type { ProductChanges, ProductRepository, ProductSearchQuery } from '../../application/repositories/product.repository';
import { filterAndSortProducts } from '../../application/repositories/product-search';
import type { PrismaClient, Product as ProductRow } from '../../generated/prisma/client';
import { isMissingRecord } from '../db/prisma-errors';

function toProduct(row: ProductRow): Product {
  return new Product(row.id, row.name, row.description, row.category, row.price.toNumber(), row.isPublished, row.imageURLs, row.brand, row.stockQuantity);
}

export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(product: Product): Promise<Product> {
    const row = await this.prisma.product.create({ data: {
      id: product.id,
      name: product.name,
      description: product.description,
      category: product.category,
      price: product.price,
      stockQuantity: product.stockQuantity,
      isPublished: product.isPublished,
      imageURLs: product.imageURLs,
      brand: product.brand,
    } });
    return toProduct(row);
  }

  async findById(id: string): Promise<Product | null> {
    const row = await this.prisma.product.findUnique({ where: { id } });
    return row ? toProduct(row) : null;
  }

  async findAll(): Promise<Product[]> {
    return (await this.prisma.product.findMany({ orderBy: { name: 'asc' } })).map(toProduct);
  }

  async searchProducts(query: ProductSearchQuery): Promise<Product[]> {
    const rows = await this.prisma.product.findMany({ where: { isPublished: true } });
    return filterAndSortProducts(rows.map(toProduct), query);
  }

  async update(id: string, changes: ProductChanges): Promise<Product | null> {
    try {
      const row = await this.prisma.product.update({ where: { id }, data: changes });
      return toProduct(row);
    } catch (error) {
      if (isMissingRecord(error)) return null;
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.product.deleteMany({ where: { id } })).count > 0;
  }
}
