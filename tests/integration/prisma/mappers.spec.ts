import { describe, expect, it } from 'vitest';
import { Buyer } from '@/application/domain/buyer';
import { Order } from '@/application/domain/order';
import { Product } from '@/application/domain/product';
import { Seller } from '@/application/domain/seller';
import { BuyerPresenter } from '@/infra/http/presenters/buyer.presenter';
import { SellerPresenter } from '@/infra/http/presenters/seller.presenter';
import { PrismaBuyerMapper } from '@/infra/prisma/mappers/buyer.mapper';
import { PrismaOrderMapper } from '@/infra/prisma/mappers/order.mapper';
import { PrismaProductMapper } from '@/infra/prisma/mappers/product.mapper';
import { PrismaSellerMapper } from '@/infra/prisma/mappers/seller.mapper';

describe('Prisma mappers', () => {
  it('persists buyer credentials and restores password verification and balance behavior', async () => {
    const buyer = await Buyer.create('Buyer', 'BUYER@example.com', 'test-password');
    const data = PrismaBuyerMapper.toPrisma(buyer);
    expect(data.email).toBe('buyer@example.com');
    expect(data.passwordHash).not.toBe('test-password');
    const restored = PrismaBuyerMapper.toDomain({ ...data, balance: 10025 });
    expect(await restored.verifyPassword('test-password')).toBe(true);
    restored.decreaseBalance(2500);
    expect(restored.balance).toBe(7525);
    expect(BuyerPresenter.toHTTP(restored)).not.toHaveProperty('passwordHash');
  });

  it('preserves seller credentials, balance and product associations without rehashing', async () => {
    const seller = await Seller.create('Seller', 'SELLER@example.com', 'test-password', [
      'product-2',
      'product-1',
    ]);
    expect(seller.balance).toBe(0);
    seller.increaseBalance(30);
    const data = PrismaSellerMapper.toPrisma(seller);
    expect(data.products).toEqual({ connect: [{ id: 'product-2' }, { id: 'product-1' }] });
    const restored = PrismaSellerMapper.toDomain({
      id: seller.id,
      name: seller.name,
      email: seller.email,
      passwordHash: seller.passwordHash,
      balance: Number(data.balance),
      products: [{ id: 'product-2' }, { id: 'product-1' }],
    });
    expect(restored.balance).toBe(30);
    expect(restored.passwordHash).toBe(seller.passwordHash);
    expect(restored.productIds).toEqual(seller.productIds);
    expect(await restored.verifyPassword('test-password')).toBe(true);
    expect(SellerPresenter.toHTTP(restored)).not.toHaveProperty('passwordHash');
  });

  it('preserves prices in integer cents, stock, publication and media', () => {
    const product = new Product(
      'product-1',
      'Product',
      'Description',
      'Category',
      1234,
      true,
      ['https://example.com/image.png'],
      'Brand',
      7,
      'seller-1',
    );
    const data = PrismaProductMapper.toPrisma(product);
    expect(data.sellerId).toBe('seller-1');
    const restored = PrismaProductMapper.toDomain({
      id: product.id,
      name: product.name,
      description: product.description,
      category: product.category,
      price: Number(data.price),
      stockQuantity: product.stockQuantity,
      isPublished: product.isPublished,
      imageURLs: product.imageURLs,
      brand: product.brand,
      sellerId: product.sellerId,
    });
    expect(restored).toEqual(product);
  });

  it('preserves ordered and repeated products in orders', () => {
    const order = new Order(
      'order-1',
      'buyer-1',
      ['product-2', 'product-1', 'product-2'],
      'seller-1',
    );
    expect(PrismaOrderMapper.toPrisma(order).products).toEqual({
      create: [
        { productId: 'product-2', position: 0 },
        { productId: 'product-1', position: 1 },
        { productId: 'product-2', position: 2 },
      ],
    });
    const restored = PrismaOrderMapper.toDomain({
      id: order.id,
      buyerId: order.buyer_id,
      sellerId: order.seller_id,
      products: order.product_ids.map((productId, position) => ({
        orderId: order.id,
        productId,
        position,
      })),
    });
    expect(restored).toEqual(order);
  });
});
