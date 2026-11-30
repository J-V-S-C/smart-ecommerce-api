import type { Product } from '@/application/domain/product';
import type {
  ProductChanges,
  ProductRepository,
  ProductSearchQuery,
} from '@/application/repositories/product.repository';
import { filterAndSortProducts } from '@/application/repositories/product-search';
import type { Prisma } from '@/generated/prisma/client';
import { isMissingRecord } from '@/infra/prisma/errors';
import { PrismaProductMapper } from '@/infra/prisma/mappers/product.mapper';

export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: Prisma.TransactionClient) {}

  async create(product: Product): Promise<Product> {
    const row = await this.prisma.product.create({
      data: PrismaProductMapper.toPrisma(product),
    });
    return PrismaProductMapper.toDomain(row);
  }

  async findById(id: string): Promise<Product | null> {
    const row = await this.prisma.product.findUnique({ where: { id } });
    return row ? PrismaProductMapper.toDomain(row) : null;
  }

  async findAll(): Promise<Product[]> {
    return (await this.prisma.product.findMany({ orderBy: { name: 'asc' } })).map(
      PrismaProductMapper.toDomain,
    );
  }

  async searchProducts(options: ProductSearchQuery): Promise<Product[]> {
    const rows = await this.prisma.product.findMany({
      where: { isPublished: true },
    });
    return filterAndSortProducts(rows.map(PrismaProductMapper.toDomain), options);
  }

  async update(id: string, changes: ProductChanges): Promise<Product | null> {
    try {
      const row = await this.prisma.product.update({
        where: { id },
        data: changes,
      });
      return PrismaProductMapper.toDomain(row);
    } catch (error) {
      if (isMissingRecord(error)) return null;
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.product.deleteMany({ where: { id } })).count > 0;
  }
}
