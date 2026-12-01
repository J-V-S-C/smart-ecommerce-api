import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PrismaPg } from '@prisma/adapter-pg';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '@/application/domain/auth';
import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';
import { BuyerService } from '@/application/services/buyer.service';
import { PrismaClient } from '@/generated/prisma/client';
import { createApp } from '@/infra/composition/create-app';
import { PrismaBuyerRepository } from '@/infra/prisma/repositories/buyer.repository';
import { PrismaSellerRepository } from '@/infra/prisma/repositories/seller.repository';
import { PrismaPurchaseTransaction } from '@/infra/prisma/transactions';

// Only an explicitly supplied test database is used, in a private temporary schema.
const connectionString = process.env.TEST_DATABASE_URL;
if (process.env.INTEGRATION_TEST_REQUIRED === 'true' && !connectionString) {
  throw new Error('TEST_DATABASE_URL is required for integration validation');
}
describe.skipIf(!connectionString)('PostgreSQL migrations and product API', () => {
  const schema = `product_test_${randomUUID().replaceAll('-', '')}`;
  const legacyProductId = randomUUID();
  const legacySellerId = randomUUID();
  const legacyBuyerId = randomUUID();
  const legacyOrderId = randomUUID();
  let client: Client;
  let prisma: PrismaClient;
  let server: Server;
  let base: string;

  const migrate = async (name: string) => {
    await client.query(await readFile(`prisma/migrations/${name}/migration.sql`, 'utf8'));
  };

  beforeAll(async () => {
    client = new Client({ connectionString });
    await client.connect();
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    await migrate('20261017000000_init');
    await migrate('20261024000000_add_product_category');
    await client.query(
      'INSERT INTO "Product" (id, name, description, category, price) VALUES ($1, $2, $3, $4, $5)',
      [legacyProductId, 'Legacy notebook', 'Existing product', 'Notebooks', 1000],
    );
    await client.query('INSERT INTO "Seller" (id, name) VALUES ($1, $2)', [
      legacySellerId,
      'Legacy seller',
    ]);
    await client.query('INSERT INTO "AISeller" (id, seller_id, product_id) VALUES ($1, $2, $3)', [
      randomUUID(),
      legacySellerId,
      legacyProductId,
    ]);
    await client.query('INSERT INTO "Buyer" (id, name, balance) VALUES ($1, $2, $3)', [
      legacyBuyerId,
      'Legacy buyer',
      1000,
    ]);
    await client.query('INSERT INTO "Order" (id, buyer_id, product_id) VALUES ($1, $2, $3)', [
      legacyOrderId,
      legacyBuyerId,
      legacyProductId,
    ]);
    await migrate('20261110000000_seller_credentials');
    await migrate('20261125000000_product_publication_and_media');
    await migrate('20261126000000_product_stock_quantity');
    await migrate('20261128000000_order_seller_and_products');
    await expect(migrate('20261128120000_align_user_domain')).rejects.toThrow(
      'Backfill Buyer and Seller',
    );
    await client.query('ROLLBACK');
    // Explicit fixture onboarding, never synthetic credentials in production migrations.
    const passwordHash = await hashPassword('legacy-test-password');
    await client.query(
      'ALTER TABLE "Buyer" ADD COLUMN "email" TEXT, ADD COLUMN "password_hash" TEXT',
    );
    await client.query('UPDATE "Buyer" SET "email" = $1, "password_hash" = $2', [
      'legacy-buyer@example.com',
      passwordHash,
    ]);
    await client.query('UPDATE "Seller" SET "email" = $1, "password_hash" = $2', [
      'legacy-seller@example.com',
      passwordHash,
    ]);
    await migrate('20261128120000_align_user_domain');
    await migrate('20261128130000_product_seller_id');
    await client.query('UPDATE "Product" SET "seller_id" = $1', [legacySellerId]);
    await migrate('20261128140000_require_product_seller');
    await migrate('20261128150000_money_integer_cents');
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }, { schema }) });
    await prisma.$connect();
    server = createApp(prisma).listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    if (server?.listening)
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    if (prisma) await prisma.$disconnect();
    if (client) {
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await client.end();
    }
  });

  async function request(path: string, method = 'GET', body?: object) {
    return fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    });
  }

  async function publishedProduct(name: string, stockQuantity: number, price = 500) {
    const response = await request('/products', 'POST', {
      sellerId: legacySellerId,
      name,
      description: 'Wireless USB connection',
      category: 'Peripherals',
      brand: 'TestBrand',
      price,
      stockQuantity,
    });
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    expect((await request(`/products/${id}/publish`, 'PATCH')).status).toBe(200);
    return id;
  }

  it('filters structured searches and ranks matching products ahead of cheap accessories in PostgreSQL', async () => {
    const mouseId = await publishedProduct('Search Wireless Mouse', 2);
    const accessoryId = await publishedProduct('AAA USB Receiver', 2, 1);
    await prisma.product.update({
      where: { id: accessoryId },
      data: { brand: 'PartsCo', description: 'For a TestBrand wireless mouse' },
    });
    const response = await request(
      '/products/search?name=search+mouse&brand=TestBrand&description=wireless&sortBy=price&limit=1',
    );
    expect(response.status).toBe(200);
    expect((await response.json()).map((p: { id: string }) => p.id)).toEqual([mouseId]);
    const broad = await request('/products/search?query=mouse&sortBy=price');
    expect((await broad.json()).map((p: { id: string }) => p.id)).toEqual([mouseId, accessoryId]);
  });

  it('rolls back stock and balances when a later item cannot be purchased', async () => {
    const [available, unavailable] = [
      await publishedProduct('Rollback item A', 1),
      await publishedProduct('Rollback item B', 1),
    ].sort();
    await prisma.product.update({ where: { id: unavailable }, data: { stockQuantity: 0 } });
    await prisma.buyer.update({ where: { id: legacyBuyerId }, data: { balance: 3000 } });
    const sellerBefore = await prisma.seller.findUniqueOrThrow({ where: { id: legacySellerId } });
    const ordersBefore = await prisma.order.count();
    const response = await request('/orders', 'POST', {
      buyer_id: legacyBuyerId,
      seller_id: legacySellerId,
      product_ids: [available, unavailable],
    });
    expect(response.status).toBe(400);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: available } })).stockQuantity,
    ).toBe(1);
    expect((await prisma.buyer.findUniqueOrThrow({ where: { id: legacyBuyerId } })).balance).toBe(
      3000,
    );
    expect((await prisma.seller.findUniqueOrThrow({ where: { id: legacySellerId } })).balance).toBe(
      sellerBefore.balance,
    );
    expect(await prisma.order.count()).toBe(ordersBefore);
  });

  it('allows only one concurrent purchase of the last unit without double charging', async () => {
    const productId = await publishedProduct('Last unit', 1);
    await prisma.buyer.update({ where: { id: legacyBuyerId }, data: { balance: 3000 } });
    const sellerBefore = await prisma.seller.findUniqueOrThrow({ where: { id: legacySellerId } });
    const order = { buyer_id: legacyBuyerId, seller_id: legacySellerId, product_ids: [productId] };
    const responses = await Promise.all([
      request('/orders', 'POST', order),
      request('/orders', 'POST', order),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQuantity,
    ).toBe(0);
    expect((await prisma.buyer.findUniqueOrThrow({ where: { id: legacyBuyerId } })).balance).toBe(
      2500,
    );
    expect((await prisma.seller.findUniqueOrThrow({ where: { id: legacySellerId } })).balance).toBe(
      sellerBefore.balance + 500,
    );
    expect(await prisma.orderProduct.count({ where: { productId } })).toBe(1);
  });

  it('rejects a purchase under the wrong seller without changing money, stock or orders', async () => {
    const createdSeller = await request('/sellers', 'POST', {
      name: 'Other Store',
      email: 'other-store@example.com',
      password: 'test-password',
    });
    expect(createdSeller.status).toBe(201);
    const { id: otherSellerId } = (await createdSeller.json()) as { id: string };
    const productId = await publishedProduct('Ownership check item', 1);
    await prisma.buyer.update({ where: { id: legacyBuyerId }, data: { balance: 3000 } });
    const ordersBefore = await prisma.order.count();
    const response = await request('/orders', 'POST', {
      buyer_id: legacyBuyerId,
      seller_id: otherSellerId,
      product_ids: [productId],
    });
    expect(response.status).toBe(400);
    expect((await prisma.buyer.findUniqueOrThrow({ where: { id: legacyBuyerId } })).balance).toBe(
      3000,
    );
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQuantity,
    ).toBe(1);
    expect((await prisma.seller.findUniqueOrThrow({ where: { id: otherSellerId } })).balance).toBe(
      0,
    );
    expect(await prisma.order.count()).toBe(ordersBefore);
  });

  it('upgrades existing products and sellers without losing legacy relationships', async () => {
    expect(await prisma.product.findUnique({ where: { id: legacyProductId } })).toMatchObject({
      name: 'Legacy notebook',
      stockQuantity: 0,
      isPublished: false,
      imageURLs: [],
      brand: '',
    });
    expect(await prisma.seller.findUnique({ where: { id: legacySellerId } })).toMatchObject({
      email: 'legacy-seller@example.com',
      passwordHash: expect.stringContaining('$argon2id$'),
    });
    const legacyRelationships = await client.query('SELECT COUNT(*)::int AS count FROM "AISeller"');
    expect(legacyRelationships.rows[0].count).toBe(1);
  });

  it('preserves legacy orders and persists immutable orders with all identifiers', async () => {
    expect(await (await request(`/orders/${legacyOrderId}`)).json()).toEqual({
      id: legacyOrderId,
      buyer_id: legacyBuyerId,
      seller_id: legacySellerId,
      product_ids: [legacyProductId],
    });
    await prisma.buyer.update({ where: { id: legacyBuyerId }, data: { balance: 5000 } });
    await prisma.product.update({
      where: { id: legacyProductId },
      data: { isPublished: true, stockQuantity: 2 },
    });
    const createdProduct = await request('/products', 'POST', {
      sellerId: legacySellerId,
      name: 'Second product',
      description: '',
      category: 'Tests',
      price: 1,
      stockQuantity: 2,
    });
    expect(createdProduct.status).toBe(201);
    const { id: productId } = (await createdProduct.json()) as { id: string };
    expect((await request(`/products/${productId}/publish`, 'PATCH')).status).toBe(200);
    const input = {
      buyer_id: legacyBuyerId,
      seller_id: legacySellerId,
      product_ids: [productId, legacyProductId, productId],
    };
    const created = await request('/orders', 'POST', input);
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    expect(await (await request(`/orders/${id}`)).json()).toEqual({ id, ...input });
    expect(await (await request('/orders')).json()).toEqual(
      expect.arrayContaining([{ id, ...input }]),
    );
    expect((await request(`/orders/${id}`, 'PATCH', { product_ids: [randomUUID()] })).status).toBe(
      404,
    );
    expect((await request(`/orders/${id}`, 'DELETE')).status).toBe(404);
    expect(await (await request(`/orders/${id}`)).json()).toEqual({ id, ...input });
    expect(await prisma.orderProduct.count({ where: { orderId: id } })).toBe(3);
  });

  it('persists product fields, publication and search visibility through the real API', async () => {
    const input = {
      sellerId: legacySellerId,
      name: 'Aurora sunglasses',
      description: 'Polarized lenses',
      category: 'Accessories',
      price: 14990,
      stockQuantity: 12,
      brand: 'Aurora',
      imageURLs: ['https://example.com/sunglasses.jpg'],
    };
    const created = await request('/products', 'POST', input);
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    const expected = { id, ...input, isPublished: false };
    expect(await (await request(`/products/${id}`)).json()).toEqual(expected);
    expect(await (await request('/products/search?query=sunglasses')).json()).toEqual([]);

    const published = await request(`/products/${id}/publish`, 'PATCH');
    expect(published.status).toBe(200);
    expect(await published.json()).toEqual({ ...expected, isPublished: true });
    expect(
      await (
        await request('/products/search?query=sunglasses&category=accessories&sortBy=price&limit=1')
      ).json(),
    ).toEqual([{ ...expected, isPublished: true }]);

    const updated = await request(`/products/${id}`, 'PATCH', {
      brand: 'Aurora Pro',
      imageURLs: [],
      price: 12990,
      stockQuantity: 0,
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toEqual({
      ...expected,
      isPublished: true,
      brand: 'Aurora Pro',
      imageURLs: [],
      price: 12990,
      stockQuantity: 0,
    });
    expect(await prisma.product.findUnique({ where: { id } })).toMatchObject({
      isPublished: true,
      brand: 'Aurora Pro',
      imageURLs: [],
      stockQuantity: 0,
    });
    expect((await request(`/products/${id}`, 'PATCH', { imageURLs: ['invalid'] })).status).toBe(
      400,
    );
    const unpublished = await request(`/products/${id}/unpublish`, 'PATCH');
    expect(unpublished.status).toBe(200);
    expect(await (await request('/products/search?query=sunglasses')).json()).toEqual([]);
    expect(await (await request('/products')).json()).toEqual(
      expect.arrayContaining([expect.objectContaining({ id, isPublished: false })]),
    );
    expect((await request(`/products/${randomUUID()}/publish`, 'PATCH')).status).toBe(404);
    expect((await request(`/products/${id}`, 'DELETE')).status).toBe(204);
    expect((await request(`/products/${id}`)).status).toBe(404);
  });

  it('defaults omitted stock to zero and enforces nonnegative stock in PostgreSQL', async () => {
    const created = await request('/products', 'POST', {
      sellerId: legacySellerId,
      name: 'Stock test',
      description: '',
      category: 'Tests',
      price: 1,
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    expect(await (await request(`/products/${id}`)).json()).toMatchObject({ stockQuantity: 0 });
    await expect(
      prisma.product.update({ where: { id }, data: { stockQuantity: -1 } }),
    ).rejects.toThrow();
    expect(await prisma.product.findUnique({ where: { id } })).toMatchObject({ stockQuantity: 0 });
    expect((await request(`/products/${id}`, 'DELETE')).status).toBe(204);
  });

  it('persists seller credentials and product associations without returning hashes', async () => {
    const response = await request('/sellers', 'POST', {
      name: 'Aurora Store',
      email: 'STORE@EXAMPLE.COM',
      password: 'test-password-only',
    });
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    const stored = await prisma.seller.findUniqueOrThrow({ where: { id } });
    expect(stored.passwordHash).toContain('$argon2id$');
    expect(await (await request(`/sellers/${id}`)).json()).toEqual({
      id,
      name: 'Aurora Store',
      email: 'store@example.com',
      product_ids: [],
    });
    const updated = await request(`/sellers/${id}`, 'PATCH', {
      password: 'updated-test-password',
      oldPassword: 'test-password-only',
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toEqual({
      id,
      name: 'Aurora Store',
      email: 'store@example.com',
      product_ids: [],
    });
    expect((await prisma.seller.findUniqueOrThrow({ where: { id } })).passwordHash).not.toBe(
      stored.passwordHash,
    );
  });

  it.each(['/buyers', '/sellers', '/products', '/orders'])(
    'validates invalid and absent IDs over HTTP for %s',
    async (path) => {
      expect((await request(`${path}/not-a-uuid`)).status).toBe(400);
      expect((await request(`${path}/${randomUUID()}`)).status).toBe(404);
      expect((await request(path)).status).toBe(200);
    },
  );

  it('persists buyer profiles and rejects public balance/password changes', async () => {
    const created = await request('/buyers', 'POST', {
      name: 'New buyer',
      email: `buyer-${randomUUID()}@example.com`,
      password: 'password1',
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    const row = await prisma.buyer.findUniqueOrThrow({ where: { id } });
    expect(row.passwordHash).toContain('$argon2id$');
    expect(row.balance).toBe(0);
    for (const body of [
      {},
      { balance: 1000 },
      { password: 'new-password' },
      { name: ' ' },
      { email: 'bad' },
    ]) {
      expect((await request(`/buyers/${id}`, 'PATCH', body)).status).toBe(400);
    }
    const updated = await request(`/buyers/${id}`, 'PATCH', {
      name: ' Updated buyer ',
      email: `new-${id}@example.com`,
    });
    expect(updated.status).toBe(200);
    expect((await request(`/buyers/${id}`)).status).toBe(200);
    const profile = await updated.json();
    expect(profile.name).toBe('Updated buyer');
    expect(profile.passwordHash).toBeUndefined();
    expect(profile.password).toBeUndefined();
    expect((await request(`/buyers/${id}`, 'DELETE')).status).toBe(204);
    expect((await request(`/buyers/${id}`, 'DELETE')).status).toBe(404);
    expect((await request(`/buyers/${id}`, 'PATCH', { name: 'Missing' })).status).toBe(404);
  });

  it('updates seller credentials only with the correct current password', async () => {
    const created = await request('/sellers', 'POST', {
      name: 'Temporary store',
      email: `store-${randomUUID()}@example.com`,
      password: 'password1',
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    const original = await prisma.seller.findUniqueOrThrow({ where: { id } });
    for (const body of [
      {},
      { oldPassword: 'password1' },
      { password: 'password2' },
      { password: 'password2', oldPassword: 'wrong' },
      { product_ids: [] },
    ]) {
      expect((await request(`/sellers/${id}`, 'PATCH', body)).status).toBe(400);
    }
    expect((await prisma.seller.findUniqueOrThrow({ where: { id } })).passwordHash).toBe(
      original.passwordHash,
    );
    const updated = await request(`/sellers/${id}`, 'PATCH', {
      name: 'New store',
      password: 'password2',
      oldPassword: 'password1',
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).passwordHash).toBeUndefined();
    expect((await prisma.seller.findUniqueOrThrow({ where: { id } })).passwordHash).not.toBe(
      original.passwordHash,
    );
    expect((await request(`/sellers/${id}`, 'DELETE')).status).toBe(204);
    expect((await request(`/sellers/${id}`, 'DELETE')).status).toBe(404);
  });

  it('keeps drafts out of search, rejects empty patches and deletes unreferenced products', async () => {
    const name = `Lifecycle-${randomUUID()}`;
    const id = await publishedProduct(name, 1);
    const visible = await request(`/products/search?name=${encodeURIComponent(name)}`);
    expect((await visible.json()).map((product: { id: string }) => product.id)).toEqual([id]);
    expect((await request(`/products/${id}`, 'PATCH', {})).status).toBe(400);
    expect((await request(`/products/${id}`, 'PATCH', { sellerId: randomUUID() })).status).toBe(
      400,
    );
    expect((await request(`/products/${id}/unpublish`, 'PATCH')).status).toBe(200);
    const found = await request(`/products/search?name=${encodeURIComponent(name)}`);
    expect(await found.json()).toEqual([]);
    expect((await request(`/products/${id}`, 'DELETE')).status).toBe(204);
    expect((await request(`/products/${id}`, 'DELETE')).status).toBe(404);
    expect((await request(`/products/${id}/publish`, 'PATCH')).status).toBe(404);
    for (const method of ['PATCH', 'DELETE'])
      expect(
        (
          await request(
            '/products/invalid',
            method,
            method === 'PATCH' ? { name: 'New' } : undefined,
          )
        ).status,
      ).toBe(400);
    expect((await request('/products/invalid/publish', 'PATCH')).status).toBe(400);
    expect((await request('/products/invalid/unpublish', 'PATCH')).status).toBe(400);
  });

  it('returns safe client errors for malformed JSON, duplicate emails and referenced record deletion', async () => {
    const malformed = await fetch(`${base}/buyers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":',
    });
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
    const duplicate = await request('/buyers', 'POST', {
      name: 'Duplicate',
      email: 'legacy-buyer@example.com',
      password: 'password1',
    });
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ code: 'CONFLICT' });
    for (const path of [
      `/buyers/${legacyBuyerId}`,
      `/sellers/${legacySellerId}`,
      `/products/${legacyProductId}`,
    ]) {
      expect((await request(path, 'DELETE')).status).toBe(409);
    }
    expect(await prisma.order.findUnique({ where: { id: legacyOrderId } })).not.toBeNull();
  });

  it('rejects missing, unpublished, out-of-stock and unaffordable purchases without changing state', async () => {
    const id = await publishedProduct('Rejected purchases', 1, 500);
    const sellerBefore = await prisma.seller.findUniqueOrThrow({ where: { id: legacySellerId } });
    await prisma.buyer.update({ where: { id: legacyBuyerId }, data: { balance: 499 } });
    const count = await prisma.order.count();
    const order = { buyer_id: legacyBuyerId, seller_id: legacySellerId, product_ids: [id] };
    expect((await request('/orders', 'POST', order)).status).toBe(409);
    for (const field of ['buyer_id', 'seller_id'])
      expect((await request('/orders', 'POST', { ...order, [field]: randomUUID() })).status).toBe(
        404,
      );
    expect(
      (await request('/orders', 'POST', { ...order, product_ids: [randomUUID()] })).status,
    ).toBe(404);
    await prisma.product.update({ where: { id }, data: { isPublished: false } });
    expect((await request('/orders', 'POST', order)).status).toBe(400);
    await prisma.product.update({ where: { id }, data: { isPublished: true, stockQuantity: 0 } });
    expect((await request('/orders', 'POST', order)).status).toBe(400);
    expect(await prisma.order.count()).toBe(count);
    expect((await prisma.buyer.findUniqueOrThrow({ where: { id: legacyBuyerId } })).balance).toBe(
      499,
    );
    expect((await prisma.seller.findUniqueOrThrow({ where: { id: legacySellerId } })).balance).toBe(
      sellerBefore.balance,
    );
  });

  it('atomically deposits concurrent amounts and rejects overflow without corrupting persistence', async () => {
    const created = await request('/buyers', 'POST', {
      name: 'Depositor',
      email: `deposit-${randomUUID()}@example.com`,
      password: 'password1',
    });
    const { id } = (await created.json()) as { id: string };
    const service = new BuyerService(new PrismaBuyerRepository(prisma));
    await Promise.all([service.deposit(id, 100), service.deposit(id, 200)]);
    expect((await prisma.buyer.findUniqueOrThrow({ where: { id } })).balance).toBe(300);
    await prisma.buyer.update({ where: { id }, data: { balance: MAX_MONEY_CENTS } });
    await expect(service.deposit(id, 1)).rejects.toThrow();
    expect((await prisma.buyer.findUniqueOrThrow({ where: { id } })).balance).toBe(MAX_MONEY_CENTS);
    await expect(service.deposit(randomUUID(), 1)).rejects.toThrow('Buyer was not found');
  });

  it('exhausts three real serialization conflicts and rolls back every attempted write', async () => {
    const id = await publishedProduct('Serialization exhaustion', 5);
    const transaction = new PrismaPurchaseTransaction(prisma);
    let attempts = 0;
    await expect(
      transaction.execute(async (repositories) => {
        attempts++;
        const product = await repositories.productRepository.findById(id);
        expect(product?.stockQuantity).toBe(5);
        // This committed write invalidates the serializable transaction snapshot on every attempt.
        await prisma.product.update({ where: { id }, data: { brand: `Conflict ${attempts}` } });
        await repositories.productRepository.update(id, { stockQuantity: 4 });
      }),
    ).rejects.toMatchObject({ code: 'P2034' });
    expect(attempts).toBe(3);
    const stored = await prisma.product.findUniqueOrThrow({ where: { id } });
    expect(stored.stockQuantity).toBe(5);
    expect(stored.brand).toBe('Conflict 3');
  });
  it('covers invalid account mutations and missing seller updates at the HTTP boundary', async () => {
    for (const path of ['/buyers/invalid', '/sellers/invalid']) {
      expect((await request(path, 'PATCH', { name: 'New' })).status).toBe(400);
      expect((await request(path, 'DELETE')).status).toBe(400);
    }
    expect((await request(`/sellers/${randomUUID()}`, 'PATCH', { name: 'Missing' })).status).toBe(
      404,
    );
    expect(
      (await request('/buyers', 'POST', { name: 'Buyer', email: 'invalid', password: 'short' }))
        .status,
    ).toBe(400);
  });

  it('persists seller product-set updates without dropping required ownership', async () => {
    const product = await publishedProduct('Association contract', 1);
    const repository = new PrismaSellerRepository(prisma);
    const seller = await repository.findById(legacySellerId);
    if (!seller) throw new Error('Expected the legacy seller to exist');
    const updated = await repository.update(legacySellerId, {
      productIds: seller.productIds.slice(),
    });
    expect(updated?.productIds).toContain(product);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product } })).sellerId).toBe(
      legacySellerId,
    );
  });
});
