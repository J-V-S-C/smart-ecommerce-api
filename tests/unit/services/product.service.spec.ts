import { beforeEach, describe, expect, it } from 'vitest';
import { Seller } from '@/application/domain/seller';
import { NotFoundError, ValidationError } from '@/application/errors/error';
import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';
import { InMemoryProductRepository } from '@/application/repositories/in-memory/in-memory.product.repository';
import { InMemorySellerRepository } from '@/application/repositories/in-memory/in-memory.seller.repository';
import { ProductService } from '@/application/services/product.service';

describe('ProductService', () => {
  let repository: InMemoryProductRepository;
  let service: ProductService;

  beforeEach(async () => {
    repository = new InMemoryProductRepository();
    const sellers = new InMemorySellerRepository();
    await sellers.create(
      Seller.restore('seller-1', 'Store', 'store@example.com', 'test-hash', 0, []),
    );
    service = new ProductService(repository, sellers);
  });

  it('creates and persists a product', async () => {
    const id = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Keyboard',
      description: 'Mechanical keyboard',
      category: 'peripherals',
      price: 250,
    });

    expect(id).toEqual(expect.any(String));
    await expect(service.findProductById(id)).resolves.toMatchObject({
      id,
      name: 'Keyboard',
      description: 'Mechanical keyboard',
      price: 250,
    });
  });

  it('finds an existing product and returns null for an unknown id', async () => {
    const id = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Mouse',
      description: 'Wireless mouse',
      category: 'peripherals',
      price: 90,
    });

    await expect(service.findProductById(id)).resolves.toMatchObject({ name: 'Mouse' });
    await expect(service.findProductById('unknown')).resolves.toBeNull();
  });

  it('lists all products', async () => {
    await service.createProduct({
      sellerId: 'seller-1',
      name: 'Mouse',
      description: 'Wireless mouse',
      category: 'peripherals',
      price: 90,
    });
    await service.createProduct({
      sellerId: 'seller-1',
      name: 'Monitor',
      description: '27 inch monitor',
      category: 'displays',
      price: 1200,
    });

    await expect(service.listProducts()).resolves.toEqual([
      expect.objectContaining({ name: 'Mouse' }),
      expect.objectContaining({ name: 'Monitor' }),
    ]);
  });

  it('matches normalized product terms and filters by category', async () => {
    const first = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Café Grinder',
      description: 'Grinds coffee beans',
      category: 'kitchen',
      price: 14990,
    });
    const second = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Café Grinder',
      description: 'Toy grinder',
      category: 'toys',
      price: 5990,
    });
    await service.publishProduct(first);
    await service.publishProduct(second);

    await expect(
      service.searchProducts({ query: 'cafe grinder', category: 'kitchen' }),
    ).resolves.toEqual([
      expect.objectContaining({ name: 'Café Grinder', category: 'kitchen', price: 14990 }),
    ]);
  });

  it('sorts by price and applies the limit after filtering', async () => {
    const b = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Mouse B',
      description: 'Wireless',
      category: 'peripherals',
      price: 90,
    });
    const a = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Mouse A',
      description: 'Wired',
      category: 'peripherals',
      price: 20,
    });
    const c = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Mouse C',
      description: 'Gaming',
      category: 'peripherals',
      price: 50,
    });
    await service.publishProduct(a);
    await service.publishProduct(b);
    await service.publishProduct(c);
    await expect(
      service.searchProducts({ query: 'mouse', sortBy: 'price', sortOrder: 'desc', limit: 2 }),
    ).resolves.toMatchObject([{ name: 'Mouse B' }, { name: 'Mouse C' }]);
  });

  it('updates an existing product and rejects an unknown id', async () => {
    const id = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Monitor',
      description: 'Full HD',
      category: 'displays',
      price: 900,
    });

    await expect(
      service.updateProduct(id, { description: '4K', price: 1500 }),
    ).resolves.toMatchObject({
      id,
      name: 'Monitor',
      description: '4K',
      price: 1500,
    });
    await expect(service.updateProduct('unknown', { price: 1 })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('accepts the maximum price in cents and rejects fractional or overflowing updates', async () => {
    const id = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Monitor',
      description: '',
      category: 'displays',
      price: MAX_MONEY_CENTS,
    });
    for (const price of [1.5, MAX_MONEY_CENTS + 1]) {
      await expect(service.updateProduct(id, { price })).rejects.toBeInstanceOf(ValidationError);
    }
    await expect(service.findProductById(id)).resolves.toMatchObject({ price: MAX_MONEY_CENTS });
  });

  it('rejects creation for a missing seller without persisting a product', async () => {
    await expect(
      service.createProduct({
        sellerId: 'missing',
        name: 'Monitor',
        description: '',
        category: 'displays',
        price: 900,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.listProducts()).resolves.toEqual([]);
  });

  it.each([{ category: '   ' }, { price: 0 }, { stockQuantity: 1.5 }])(
    'rejects invalid product creation without storing a product (%j)',
    async (changes) => {
      await expect(
        service.createProduct({
          sellerId: 'seller-1',
          name: 'Monitor',
          description: '',
          category: 'displays',
          price: 900,
          ...changes,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(service.listProducts()).resolves.toEqual([]);
    },
  );

  it('rejects a mixed valid and invalid patch without saving either field', async () => {
    const id = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Monitor',
      description: '',
      category: 'displays',
      price: 900,
      stockQuantity: 2,
    });
    await expect(
      service.updateProduct(id, { name: ' New name ', stockQuantity: -1 }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(service.findProductById(id)).resolves.toMatchObject({
      name: 'Monitor',
      stockQuantity: 2,
    });
  });

  it('clears text, images, and stock while preserving omitted fields', async () => {
    const id = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Monitor',
      description: 'Full HD',
      category: 'displays',
      price: 900,
      stockQuantity: 2,
      imageURLs: ['https://example.com/monitor.jpg'],
    });
    await service.publishProduct(id);
    const changes = {
      description: '',
      imageURLs: [],
      stockQuantity: 0,
      isPublished: false,
      sellerId: 'another-seller',
    };
    await expect(service.updateProduct(id, changes)).resolves.toMatchObject({
      description: '',
      imageURLs: [],
      stockQuantity: 0,
      isPublished: false,
      price: 900,
      sellerId: 'seller-1',
    });
  });

  it('deletes an existing product and returns false for an unknown id', async () => {
    const id = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Headset',
      description: 'USB headset',
      category: 'peripherals',
      price: 180,
    });

    await expect(service.deleteProduct(id)).resolves.toBe(true);
    await expect(service.findProductById(id)).resolves.toBeNull();
    await expect(service.deleteProduct('unknown')).resolves.toBe(false);
  });

  it('keeps drafts out of search and preserves media through publication changes', async () => {
    const imageURLs = ['https://example.com/notebook.jpg'];
    const id = await service.createProduct({
      sellerId: 'seller-1',
      name: 'Notebook',
      description: '16 GB RAM',
      category: 'notebooks',
      price: 3000,
      brand: 'Aurora',
      imageURLs,
    });
    await expect(service.findProductById(id)).resolves.toMatchObject({
      isPublished: false,
      brand: 'Aurora',
      imageURLs,
    });
    await expect(service.searchProducts({})).resolves.toEqual([]);
    await service.publishProduct(id);
    await expect(service.searchProducts({ limit: 1 })).resolves.toMatchObject([
      { id, isPublished: true, brand: 'Aurora', imageURLs },
    ]);
    await service.unpublishProduct(id);
    await expect(service.searchProducts({})).resolves.toEqual([]);
    await expect(service.listProducts()).resolves.toMatchObject([{ id }]);
    await expect(service.publishProduct('unknown')).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.unpublishProduct('unknown')).rejects.toBeInstanceOf(NotFoundError);
  });
});
