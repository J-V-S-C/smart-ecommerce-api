import { describe, expect, it, vi } from 'vitest';
import { InMemoryProductRepository } from '@/application/repositories/in-memory/in-memory.product.repository';
import type { ProductSearchQuery } from '@/application/repositories/product.repository';
import type { Prisma } from '@/generated/prisma/client';
import { PrismaProductRepository } from '@/infra/prisma/repositories/product.repository';
import { searchCatalog } from '../fixtures/search-catalog';

const scenarios: { label: string; options: ProductSearchQuery; expected: string[] }[] = [
  {
    label: 'cheapest wireless Logitech mouse excludes receivers, wrong brands and drafts',
    options: {
      name: 'mouse',
      brand: 'Logitech',
      description: 'wireless',
      category: 'peripherals',
      sortBy: 'price',
      limit: 1,
    },
    expected: ['mouse'],
  },
  {
    label: 'most expensive matching mouse respects the same field restrictions',
    options: {
      name: 'mouse',
      brand: 'Logitech',
      description: 'wireless',
      sortBy: 'price',
      sortOrder: 'desc',
      limit: 1,
    },
    expected: ['premium'],
  },
  {
    label: 'cheap accessories do not outrank product-name matches',
    options: { query: 'mouse', sortBy: 'price' },
    expected: ['wired', 'other-brand', 'mouse', 'premium', 'receiver'],
  },
  {
    label: 'a missing required feature produces no invented fallback',
    options: { name: 'mouse', description: 'bluetooth' },
    expected: [],
  },
];

describe.each(['memory', 'prisma'] as const)('%s search repository behavior', (adapter) => {
  it.each(scenarios)('$label', async ({ options, expected }) => {
    const catalog = searchCatalog();
    const findMany = vi.fn().mockResolvedValue(
      catalog.map((p) => ({
        id: p.id,
        name: p.name,
        brand: p.brand,
        description: p.description,
        category: p.category,
        price: p.price,
        stockQuantity: p.stockQuantity,
        isPublished: p.isPublished,
        imageURLs: p.imageURLs,
        sellerId: p.sellerId,
      })),
    );
    const repository =
      adapter === 'memory'
        ? new InMemoryProductRepository()
        : new PrismaProductRepository({
            product: { findMany },
          } as unknown as Prisma.TransactionClient);
    if (adapter === 'memory') for (const product of catalog) await repository.create(product);
    expect((await repository.searchProducts(options)).map((p) => p.id)).toEqual(expected);
    if (adapter === 'prisma')
      expect(findMany).toHaveBeenCalledWith({ where: { isPublished: true } });
  });
});
