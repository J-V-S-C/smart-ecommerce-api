import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryProductRepository } from '@/application/repositories/in-memory/in-memory.product.repository';
import { ProductService } from '@/application/services/product.service';

describe('ProductService', () => {
  let repository: InMemoryProductRepository;
  let service: ProductService;

  beforeEach(() => {
    repository = new InMemoryProductRepository();
    service = new ProductService(repository);
  });

  it('creates and persists a product', async () => {
    const id = await service.createProduct({ sellerId: 'seller-1',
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
    const id = await service.createProduct({ sellerId: 'seller-1', name: 'Mouse', description: 'Wireless mouse', category: 'peripherals', price: 90 });

    await expect(service.findProductById(id)).resolves.toMatchObject({ name: 'Mouse' });
    await expect(service.findProductById('unknown')).resolves.toBeNull();
  });

  it('lists all products', async () => {
    await service.createProduct({ sellerId: 'seller-1', name: 'Mouse', description: 'Wireless mouse', category: 'peripherals', price: 90 });
    await service.createProduct({ sellerId: 'seller-1', name: 'Monitor', description: '27 inch monitor', category: 'displays', price: 1200 });

    await expect(service.listProducts()).resolves.toEqual([
      expect.objectContaining({ name: 'Mouse' }),
      expect.objectContaining({ name: 'Monitor' }),
    ]);
  });

  it('matches normalized product terms and filters by category', async () => {
    const first = await service.createProduct({ sellerId: 'seller-1',
      name: 'Óculos de Sol',
      description: 'Lentes polarizadas e proteção UV400',
      category: 'acessorios',
      price: 14990,
    });
    const second = await service.createProduct({ sellerId: 'seller-1',
      name: 'Óculos de Sol',
      description: 'Outro tipo de produto',
      category: 'fantasias',
      price: 5990,
    });
    await service.publishProduct(first);
    await service.publishProduct(second);

    await expect(
      service.searchProducts({ name: 'oculos de sol', category: 'acessorios' }),
    ).resolves.toEqual([
      expect.objectContaining({ name: 'Óculos de Sol', category: 'acessorios', price: 14990 }),
    ]);
  });

  it('sorts by price and applies the limit after filtering', async () => {
    const b = await service.createProduct({ sellerId: 'seller-1', name: 'Mouse B', description: 'Wireless', category: 'peripherals', price: 90 });
    const a = await service.createProduct({ sellerId: 'seller-1', name: 'Mouse A', description: 'Wired', category: 'peripherals', price: 20 });
    const c = await service.createProduct({ sellerId: 'seller-1', name: 'Mouse C', description: 'Gaming', category: 'peripherals', price: 50 });
    await service.publishProduct(a);
    await service.publishProduct(b);
    await service.publishProduct(c);
    await expect(service.searchProducts({ name: 'mouse', sortBy: 'price', sortOrder: 'desc', limit: 2 }))
      .resolves.toMatchObject([{ name: 'Mouse B' }, { name: 'Mouse C' }]);
  });

  it('updates an existing product and returns null for an unknown id', async () => {
    const id = await service.createProduct({ sellerId: 'seller-1', name: 'Monitor', description: 'Full HD', category: 'displays', price: 900 });

    await expect(service.updateProduct(id, { description: '4K', price: 1500 })).resolves.toMatchObject({
      id,
      name: 'Monitor',
      description: '4K',
      price: 1500,
    });
    await expect(service.updateProduct('unknown', { price: 1 })).resolves.toBeNull();
  });

  it('deletes an existing product and returns false for an unknown id', async () => {
    const id = await service.createProduct({ sellerId: 'seller-1', name: 'Headset', description: 'USB headset', category: 'peripherals', price: 180 });

    await expect(service.deleteProduct(id)).resolves.toBe(true);
    await expect(service.findProductById(id)).resolves.toBeNull();
    await expect(service.deleteProduct('unknown')).resolves.toBe(false);
  });

  it('keeps drafts out of search and preserves media through publication changes', async () => {
    const imageURLs = ['https://example.com/notebook.jpg'];
    const id = await service.createProduct({ sellerId: 'seller-1', name: 'Notebook', description: '16 GB RAM', category: 'notebooks', price: 3000, brand: 'Aurora', imageURLs });
    await expect(service.findProductById(id)).resolves.toMatchObject({ isPublished: false, brand: 'Aurora', imageURLs });
    await expect(service.searchProducts({})).resolves.toEqual([]);
    await service.publishProduct(id);
    await expect(service.searchProducts({ limit: 1 })).resolves.toMatchObject([{ id, isPublished: true, brand: 'Aurora', imageURLs }]);
    await service.unpublishProduct(id);
    await expect(service.searchProducts({})).resolves.toEqual([]);
    await expect(service.listProducts()).resolves.toMatchObject([{ id }]);
    await expect(service.publishProduct('unknown')).resolves.toBeNull();
    await expect(service.unpublishProduct('unknown')).resolves.toBeNull();
  });
});
