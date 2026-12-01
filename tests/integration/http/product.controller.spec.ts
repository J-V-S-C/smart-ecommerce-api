import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import { Seller } from '@/application/domain/seller';
import { InMemoryProductRepository } from '@/application/repositories/in-memory/in-memory.product.repository';
import { InMemorySellerRepository } from '@/application/repositories/in-memory/in-memory.seller.repository';
import { ProductService } from '@/application/services/product.service';
import { ProductController } from '@/infra/http/controllers/product.controller';
import { searchCatalog } from '../../fixtures/search-catalog';

function response() {
  const result = { statusCode: 200, body: undefined as unknown };
  const res = {
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.body = body;
      return this;
    },
    sendStatus(code: number) {
      result.statusCode = code;
      return this;
    },
  } as Response;
  return { res, result };
}

function request(body: unknown = {}, id?: string): Request {
  return { body, params: id ? { id } : {}, query: {} } as Request;
}

const input = {
  sellerId: 'a1b2c3d4-3333-4333-8333-333333333333',
  name: 'Keyboard',
  description: 'Mechanical',
  category: 'peripherals',
  price: 250,
};

describe('ProductController stock quantity', () => {
  let controller: ProductController;
  beforeEach(async () => {
    const sellers = new InMemorySellerRepository();
    await sellers.create(
      Seller.restore(input.sellerId, 'Store', 'store@example.com', 'test-hash', 0, []),
    );
    controller = new ProductController(
      new ProductService(new InMemoryProductRepository(), sellers),
    );
  });

  it('preserves sellerId through creation, reads, listing, search and partial updates', async () => {
    const sellerId = 'a1b2c3d4-3333-4333-8333-333333333333';
    const created = response();
    await controller.createProduct(request({ ...input, sellerId }), created.res);
    expect(created.result.statusCode).toBe(201);
    const { id } = created.result.body as { id: string };
    const found = response();
    await controller.getProductById(request({}, id), found.res);
    expect(found.result.body).toMatchObject({ id, sellerId });
    const updated = response();
    await controller.updateProduct(request({ isPublished: true }, id), updated.res);
    expect(updated.result.body).toMatchObject({ sellerId });
    for (const method of ['listProducts', 'searchProducts'] as const) {
      const result = response();
      await controller[method](request(), result.res);
      expect(result.result.body).toMatchObject([{ id, sellerId }]);
    }
    const replacement = 'a1b2c3d4-4444-4444-8444-444444444444';
    const reassigned = response();
    await controller.updateProduct(request({ sellerId: replacement }, id), reassigned.res);
    expect(reassigned.result.statusCode).toBe(400);
    const cleared = response();
    await controller.updateProduct(request({ sellerId: null }, id), cleared.res);
    expect(cleared.result.statusCode).toBe(400);
    const preserved = response();
    await controller.getProductById(request({}, id), preserved.res);
    expect(preserved.result.body).toMatchObject({ sellerId });
  });

  it('rejects creation without sellerId', async () => {
    const { sellerId, ...withoutSeller } = input;
    const result = response();
    await controller.createProduct(request(withoutSeller), result.res);
    expect(result.result.statusCode).toBe(400);
  });

  it('accepts structured brand search and optional price ordering', async () => {
    const created = response();
    await controller.createProduct(request({ ...input, brand: 'Aurora' }), created.res);
    const { id } = created.result.body as { id: string };
    await controller.updateProduct(request({ isPublished: true }, id), response().res);
    const req = request();
    req.query = { brand: 'Aurora', sortBy: 'price', limit: '1' };
    const found = response();
    await controller.searchProducts(req, found.res);
    expect(found.result.statusCode).toBe(200);
    expect(found.result.body).toMatchObject([{ id, brand: 'Aurora' }]);
    req.query = { sortBy: 'unknown' };
    const invalid = response();
    await controller.searchProducts(req, invalid.res);
    expect(invalid.result.statusCode).toBe(400);
  });

  it('combines all structured fields and applies a string limit to eligible results', async () => {
    const repository = new InMemoryProductRepository();
    for (const product of searchCatalog()) await repository.create(product);
    const searchController = new ProductController(
      new ProductService(repository, new InMemorySellerRepository()),
    );
    const req = request();
    req.query = {
      name: 'mouse',
      brand: 'Logitech',
      description: 'wireless',
      category: 'peripherals',
      sortBy: 'price',
      limit: '1',
    };
    const found = response();
    await searchController.searchProducts(req, found.res);
    expect(found.result.statusCode).toBe(200);
    expect(found.result.body).toEqual([
      expect.objectContaining({ id: 'mouse', brand: 'Logitech' }),
    ]);
  });

  it.each(['name', 'brand', 'description', 'category', 'query'])(
    'rejects repeated or structured %s values',
    async (field) => {
      const req = request();
      req.query = { [field]: ['mouse', 'keyboard'] };
      const invalid = response();
      await controller.searchProducts(req, invalid.res);
      expect(invalid.result.statusCode).toBe(400);
    },
  );

  it.each(['0', '101', '1.5', 'invalid', ['1', '2']])(
    'rejects invalid search limit %s',
    async (limit) => {
      const req = request();
      req.query = { name: 'mouse', limit };
      const invalid = response();
      await controller.searchProducts(req, invalid.res);
      expect(invalid.result.statusCode).toBe(400);
    },
  );

  it('rejects unsupported search parameters instead of ignoring them', async () => {
    const req = request();
    req.query = { manufacturer: 'mouse' };
    const invalid = response();
    await controller.searchProducts(req, invalid.res);
    expect(invalid.result.statusCode).toBe(400);
  });

  it.each(['invalid', 123, true, null])(
    'rejects invalid sellerId %s on creation and update',
    async (sellerId) => {
      const created = response();
      await controller.createProduct(request(input), created.res);
      const { id } = created.result.body as { id: string };
      const invalidCreate = response();
      await controller.createProduct(request({ ...input, sellerId }), invalidCreate.res);
      expect(invalidCreate.result.statusCode).toBe(400);
      const invalidUpdate = response();
      await controller.updateProduct(request({ sellerId }, id), invalidUpdate.res);
      expect(invalidUpdate.result.statusCode).toBe(400);
      const found = response();
      await controller.getProductById(request({}, id), found.res);
      expect(found.result.body).toMatchObject({ sellerId: input.sellerId });
    },
  );

  it.each([undefined, 0, 12, 2_147_483_647])(
    'creates and returns stock quantity %s',
    async (stockQuantity) => {
      const created = response();
      await controller.createProduct(
        request({
          ...input,
          ...(stockQuantity !== undefined && { stockQuantity }),
        }),
        created.res,
      );
      expect(created.result.statusCode).toBe(201);
      const { id } = created.result.body as { id: string };
      const found = response();
      await controller.getProductById(request({}, id), found.res);
      expect(found.result.body).toMatchObject({
        ...input,
        stockQuantity: stockQuantity ?? 0,
      });
    },
  );

  it.each([-1, 1.5, 2_147_483_648, '12', null, true])(
    'rejects invalid quantity %s on creation and update',
    async (stockQuantity) => {
      const created = response();
      await controller.createProduct(request(input), created.res);
      const { id } = created.result.body as { id: string };
      const invalidCreate = response();
      await controller.createProduct(request({ ...input, stockQuantity }), invalidCreate.res);
      expect(invalidCreate.result.statusCode).toBe(400);
      const invalidUpdate = response();
      await controller.updateProduct(request({ stockQuantity }, id), invalidUpdate.res);
      expect(invalidUpdate.result.statusCode).toBe(400);
      const found = response();
      await controller.getProductById(request({}, id), found.res);
      expect(found.result.body).toMatchObject({ stockQuantity: 0 });
    },
  );

  it('updates stock, preserves it in other patches, and returns it in listing and search', async () => {
    const created = response();
    await controller.createProduct(request({ ...input, stockQuantity: 12 }), created.res);
    const { id } = created.result.body as { id: string };
    const patched = response();
    await controller.updateProduct(request({ stockQuantity: 5 }, id), patched.res);
    expect(patched.result.body).toMatchObject({ stockQuantity: 5 });
    const published = response();
    await controller.updateProduct(
      request({ isPublished: true, name: 'Updated keyboard' }, id),
      published.res,
    );
    expect(published.result.body).toMatchObject({ stockQuantity: 5 });
    const searched = response();
    await controller.searchProducts(request(), searched.res);
    expect(searched.result.body).toMatchObject([{ id, stockQuantity: 5 }]);
    const listed = response();
    await controller.listProducts(request(), listed.res);
    expect(listed.result.body).toMatchObject([{ id, stockQuantity: 5 }]);
    const depleted = response();
    await controller.updateProduct(request({ stockQuantity: 0 }, id), depleted.res);
    expect(depleted.result.body).toMatchObject({ stockQuantity: 0 });
  });
});
