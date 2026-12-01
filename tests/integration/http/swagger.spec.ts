import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@/generated/prisma/client';
import { createApp } from '@/infra/composition/create-app';
import { openApiDocument } from '@/infra/http/openapi';

let server: Server | undefined;
afterEach(async () => {
  const activeServer = server;
  if (activeServer?.listening)
    await new Promise<void>((resolve, reject) =>
      activeServer.close((error) => (error ? reject(error) : resolve())),
    );
  server = undefined;
});

async function start(prisma = {}): Promise<string> {
  const activeServer = createApp(prisma as PrismaClient).listen(0, '127.0.0.1');
  server = activeServer;
  await new Promise<void>((resolve, reject) => {
    activeServer.once('listening', resolve);
    activeServer.once('error', reject);
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('Swagger', () => {
  it('serves the UI, local assets and OpenAPI document without accessing the database', async () => {
    const base = await start();
    const ui = await fetch(`${base}/docs/`);
    expect(ui.status).toBe(200);
    expect(await ui.text()).toContain('swagger-ui');
    for (const asset of ['swagger-ui.css', 'swagger-ui-bundle.js', 'swagger-ui-init.js']) {
      const response = await fetch(`${base}/docs/${asset}`);
      expect(response.status).toBe(200);
      expect((await response.text()).length).toBeGreaterThan(100);
    }
    const spec = await fetch(`${base}/openapi.json`);
    expect(spec.status).toBe(200);
    expect(await spec.json()).toEqual(openApiDocument);
  });

  it('accepts the documented creation examples through the real routes and controllers', async () => {
    const productCreate = vi.fn(async ({ data }) => ({ ...data, price: data.price }));
    const buyerCreate = vi.fn(async ({ data }) => ({ ...data, balance: data.balance }));
    const sellerCreate = vi.fn(async ({ data }) => ({
      ...data,
      balance: data.balance,
      products: [],
    }));
    const orderCreate = vi.fn(async ({ data }) => ({ ...data, products: data.products.create }));
    const product = { create: productCreate, findUnique: vi.fn(), update: vi.fn() };
    const buyer = { create: buyerCreate, findUnique: vi.fn(), update: vi.fn() };
    const seller = { create: sellerCreate, findUnique: vi.fn(), update: vi.fn() };
    const tables = { product, buyer, seller, order: { create: orderCreate } };
    const base = await start({
      ...tables,
      $transaction: (operation: (tx: typeof tables) => Promise<void>) => operation(tables),
    });
    const document = (await (await fetch(`${base}/openapi.json`)).json()) as {
      paths: Record<
        string,
        { post: { requestBody: { content: { 'application/json': { example: object } } } } }
      >;
    };
    const create = async (
      path: '/products' | '/buyers' | '/sellers' | '/orders',
      overrides = {},
    ) => {
      const example = document.paths[path].post.requestBody.content['application/json'].example;
      const response = await fetch(`${base}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...(example as object), ...overrides }),
      });
      expect(response.status).toBe(201);
      const { id } = (await response.json()) as { id: string };
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
      return id;
    };
    const sellerId = await create('/sellers');
    const sellerRow = await sellerCreate.mock.results[0].value;
    seller.findUnique.mockResolvedValue(sellerRow);
    const productId = await create('/products', { sellerId });
    expect(productCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ stockQuantity: 10 }),
    });
    const buyerId = await create('/buyers');
    // Model the state after publishing the product and funding the account.
    const productRow = { ...(await productCreate.mock.results[0].value), isPublished: true };
    const buyerRow = { ...(await buyerCreate.mock.results[0].value), balance: productRow.price };
    product.findUnique.mockResolvedValue(productRow);
    buyer.findUnique.mockResolvedValue(buyerRow);
    product.update.mockResolvedValue({ ...productRow, stockQuantity: 9 });
    buyer.update.mockResolvedValue({ ...buyerRow, balance: 0 });
    seller.update.mockResolvedValue({ ...sellerRow, balance: productRow.price });
    await create('/orders', { product_ids: [productId], buyer_id: buyerId, seller_id: sellerId });
    expect(orderCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        buyerId,
        sellerId,
        products: { create: [{ productId, position: 0 }] },
      }),
      include: expect.any(Object),
    });
    expect(sellerCreate.mock.calls[0][0].data.passwordHash).toContain('$argon2id$');
  });

  it('routes publication actions to the existing controller', async () => {
    const id = 'a1b2c3d4-1111-4111-8111-111111111111';
    const row = {
      id,
      name: 'Notebook Aurora 14',
      description: '',
      category: 'Notebooks',
      price: 349990,
      isPublished: false,
      imageURLs: [],
      brand: '',
      stockQuantity: 10,
      sellerId: 'a1b2c3d4-3333-4333-8333-333333333333',
    };
    const update = vi.fn(async ({ data }) => ({ ...row, ...data }));
    const base = await start({ product: { update, findUnique: vi.fn().mockResolvedValue(row) } });
    for (const [action, isPublished] of [
      ['publish', true],
      ['unpublish', false],
    ] as const) {
      const response = await fetch(`${base}/products/${id}/${action}`, { method: 'PATCH' });
      expect(response.status).toBe(200);
      expect(update).toHaveBeenLastCalledWith({ where: { id }, data: { isPublished } });
    }
  });
});
