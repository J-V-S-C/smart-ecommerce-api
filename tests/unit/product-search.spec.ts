import { describe, expect, it } from 'vitest';
import { Product, type ProductProps } from '@/application/domain/product';
import type { ProductSearchQuery } from '@/application/repositories/product.repository';
import { filterAndSortProducts } from '@/application/repositories/product-search';
import { searchCatalog } from '../fixtures/search-catalog';

function product(id: string, props: Partial<ProductProps> = {}): Product {
  return new Product(
    id,
    props.name ?? 'Generic',
    props.description ?? 'Plain',
    props.category ?? 'Other',
    props.price ?? 100,
    props.isPublished ?? true,
    [],
    props.brand ?? '',
    0,
    'seller-1',
  );
}

function search(products: Product[], options: ProductSearchQuery): string[] {
  return filterAndSortProducts(products, options).map((product) => product.id);
}

describe('product search relevance', () => {
  it('finds the cheapest required brand and feature without admitting a receiver, keyboard, wired mouse or draft', () => {
    expect(
      search(searchCatalog(), {
        name: 'mouse',
        brand: 'Logitech',
        description: 'wireless',
        category: 'peripherals',
        sortBy: 'price',
        limit: 1,
      }),
    ).toEqual(['mouse']);
  });

  it('keeps the requested brand even when another brand mentions it in its description', () => {
    expect(search(searchCatalog(), { brand: 'Logitech' })).toEqual([
      'wired',
      'premium',
      'keyboard',
      'mouse',
    ]);
    expect(search(searchCatalog(), { brand: 'Logi' })).toEqual([]);
  });

  it('does not search descriptions when the caller specifies a product name', () => {
    expect(search(searchCatalog(), { name: 'mouse' })).not.toContain('receiver');
  });

  it('allows connecting words and prefixes within structured fields', () => {
    expect(
      search(searchCatalog(), {
        name: 'the mou',
        description: 'with wirel',
        brand: 'Logitech',
        sortBy: 'price',
      }),
    ).toEqual(['mouse', 'premium']);
  });

  it('requires all meaningful terms of every supplied field', () => {
    expect(search(searchCatalog(), { name: 'mouse', description: 'wireless bluetooth' })).toEqual(
      [],
    );
    expect(search(searchCatalog(), { name: 'mouse', brand: 'MissingBrand' })).toEqual([]);
    expect(
      search(searchCatalog(), { name: 'mouse', description: 'wireless', category: 'Accessories' }),
    ).toEqual([]);
  });

  it.each(['name', 'brand', 'description', 'category'] as const)(
    'does not broaden a connector-only or punctuation-only %s constraint',
    (field) => {
      expect(search(searchCatalog(), { [field]: 'of the' })).toEqual([]);
      expect(search(searchCatalog(), { [field]: '!!!' })).toEqual([]);
    },
  );

  it('does not let the cheap receiver outrank mice when sorting a broad search by price', () => {
    const ids = search(searchCatalog(), { query: 'mouse', sortBy: 'price' });
    expect(ids).toEqual(['wired', 'other-brand', 'mouse', 'premium', 'receiver']);
  });
  it('ranks name above brand, category and description regardless of alphabetical order', () => {
    const products = [
      product('description', { name: 'Alpha', description: 'Aurora' }),
      product('category', { name: 'Beta', category: 'Aurora' }),
      product('brand', { name: 'Gamma', brand: 'Aurora' }),
      product('name', { name: 'Aurora' }),
    ];
    expect(search(products, { query: 'aurora' })).toEqual([
      'name',
      'brand',
      'category',
      'description',
    ]);
  });

  it('combines matches from different fields and retains partial matches', () => {
    const products = [
      product('partial', { name: 'Sunglasses' }),
      product('complete', { name: 'Sunglasses', brand: 'Aurora', description: 'Blue lenses' }),
      product('unrelated', { name: 'Mouse' }),
    ];
    expect(search(products, { query: 'sunglasses aurora blue' })).toEqual(['complete', 'partial']);
  });

  it.each(['a pair of sunglasses', 'sunglasses with protection', 'the sunglasses for summer'])(
    'does not require every word in %s',
    (query) => {
      expect(
        search([product('glasses', { name: 'Sunglasses' }), product('unrelated')], { query }),
      ).toEqual(['glasses']);
    },
  );

  it('does not let connecting words admit or boost unrelated products', () => {
    const products = [
      product('unrelated', { name: 'Table of wood' }),
      product('glasses', { name: 'Sunglasses' }),
    ];
    expect(search(products, { query: 'sunglasses of summer' })).toEqual(['glasses']);
    expect(search(products, { query: 'of the with' })).toEqual([]);
  });

  it('supports case, punctuation and prefixes, with exact words ranked first', () => {
    const products = [
      product('prefix', { name: 'Sunglasses' }),
      product('exact', { name: 'Sung' }),
    ];
    expect(search(products, { query: '  SUNG! ' })).toEqual(['exact', 'prefix']);
    expect(search(products, { query: 'SUNGLASSES' })).toEqual(['prefix']);
  });

  it('preserves foreign brand words instead of treating them as connectors', () => {
    const products = [product('brand', { brand: 'De Café' }), product('unrelated')];
    expect(search(products, { query: 'de' })).toEqual(['brand']);
    expect(search(products, { query: 'CAFE' })).toEqual(['brand']);
  });

  it('excludes interior substrings while retaining weaker prefixes', () => {
    const products = [
      product('interior', { name: 'Unsung' }),
      product('prefix', { name: 'Sunflower' }),
      product('exact', { name: 'Sun' }),
    ];
    expect(search(products, { query: 'sun' })).toEqual(['exact', 'prefix']);
  });

  it('requires exact matches for one- and two-character terms', () => {
    expect(
      search([product('prefix', { name: 'USB' }), product('exact', { name: 'US' })], {
        query: 'us',
      }),
    ).toEqual(['exact']);
  });

  it('does not boost repeated query words or repeated product text', () => {
    const products = [
      product('description', { name: 'Alpha', description: 'mouse '.repeat(30) }),
      product('name', { name: 'Mouse' }),
    ];
    expect(search(products, { query: 'mouse mouse' })).toEqual(['name', 'description']);
  });

  it('preserves non-Latin queries and never turns punctuation into an unrestricted search', () => {
    const products = [product('mouse', { name: 'Mouse' }), product('glasses', { name: '眼鏡' })];
    expect(search(products, { query: '眼鏡' })).toEqual(['glasses']);
    expect(search(products, { query: '!!!' })).toEqual([]);
    expect(search(products, { query: '不存在' })).toEqual([]);
  });

  it('keeps explicit category restrictions even when the name matches', () => {
    const products = [
      product('accessory', { name: 'Sunglasses', category: 'Fashion accessories' }),
      product('costume', { name: 'Sunglasses', category: 'Costumes' }),
    ];
    expect(search(products, { query: 'sung', category: 'fashion' })).toEqual(['accessory']);
    expect(search(products, { category: 'fashion accessories' })).toEqual(['accessory']);
    expect(search(products, { category: '!!!' })).toEqual([]);
  });

  it('excludes drafts regardless of relevance and applies limits after ranking', () => {
    const products = [
      product('description', { name: 'Alpha', description: 'Mouse' }),
      product('draft', { name: 'Mouse', isPublished: false }),
      product('name', { name: 'Mouse' }),
    ];
    expect(search(products, { query: 'mouse', limit: 1 })).toEqual(['name']);
  });

  it('keeps relevance ahead of price and alphabetical order', () => {
    const products = [
      product('mouse', { name: 'Wireless Mouse', price: 200 }),
      product('receiver', { name: 'AAA Receiver', description: 'Works with a mouse', price: 1 }),
    ];
    expect(search(products, { query: 'mouse', sortBy: 'price' })).toEqual(['mouse', 'receiver']);
    expect(search(products, { query: 'mouse', sortBy: 'price', sortOrder: 'desc' })).toEqual([
      'mouse',
      'receiver',
    ]);
    expect(search(products, { query: 'mouse', sortBy: 'name' })).toEqual(['mouse', 'receiver']);
    expect(search(products, { query: 'mouse', sortOrder: 'asc' })).toEqual(['mouse', 'receiver']);
  });

  it('sorts equally relevant products by requested price or name before applying the limit', () => {
    const products = [
      product('expensive', { name: 'Mouse Alpha', price: 200 }),
      product('cheap', { name: 'Mouse Beta', price: 100 }),
    ];
    expect(search(products, { name: 'mouse', sortBy: 'price', limit: 1 })).toEqual(['cheap']);
    expect(search(products, { name: 'mouse', sortBy: 'price', sortOrder: 'desc' })).toEqual([
      'expensive',
      'cheap',
    ]);
    expect(search(products, { name: 'mouse', sortBy: 'name' })).toEqual(['expensive', 'cheap']);
    expect(search(products, { name: 'mouse', sortBy: 'name', sortOrder: 'desc' })).toEqual([
      'cheap',
      'expensive',
    ]);
  });

  it('breaks score ties by name and ID without mutating the input array', () => {
    const products = [
      product('z', { name: 'Beta' }),
      product('b', { name: 'Alpha' }),
      product('a', { name: 'Alpha' }),
    ];
    expect(search(products, {})).toEqual(['a', 'b', 'z']);
    expect(search(products, { query: '   ' })).toEqual(['a', 'b', 'z']);
    expect(products.map((p) => p.id)).toEqual(['z', 'b', 'a']);
  });
});
