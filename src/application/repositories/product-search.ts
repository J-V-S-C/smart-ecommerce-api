import type { Product } from '@/application/domain/product';
import type { ProductSearchQuery } from '@/application/repositories/product.repository';

const normalize = (value: string): string => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

export function filterAndSortProducts(products: Product[], query: ProductSearchQuery): Product[] {
  const name = normalize(query.name ?? '');
  const category = normalize(query.category ?? '');
  const nameTerms = name.split(' ').filter(Boolean);
  const filtered = products.filter((product) => {
    if (!product.isPublished) return false;
    const productText = normalize(`${product.name} ${product.description}`);
    return nameTerms.every((term) => productText.includes(term)) &&
      (!category || normalize(product.category).includes(category));
  });

  const direction = query.sortOrder === 'desc' ? -1 : 1;
  filtered.sort((a, b) => {
    const comparison = query.sortBy === 'price'
      ? a.price - b.price
      : a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    return comparison * direction || a.id.localeCompare(b.id);
  });
  return query.limit === undefined ? filtered : filtered.slice(0, query.limit);
}
