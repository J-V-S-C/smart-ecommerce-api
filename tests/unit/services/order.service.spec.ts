import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Buyer } from '@/application/domain/buyer';
import { Product } from '@/application/domain/product';
import { Seller } from '@/application/domain/seller';
import {
  InsufficientBalanceError,
  NotFoundError,
  ValidationError,
} from '@/application/errors/error';
import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';
import { InMemoryBuyerRepository } from '@/application/repositories/in-memory/in-memory.buyer.repository';
import { InMemoryOrderRepository } from '@/application/repositories/in-memory/in-memory.order.repository';
import { InMemoryProductRepository } from '@/application/repositories/in-memory/in-memory.product.repository';
import { InMemorySellerRepository } from '@/application/repositories/in-memory/in-memory.seller.repository';
import { OrderService } from '@/application/services/order.service';

const buyerId = 'buyer-1';
const sellerId = 'seller-1';
const input = { buyer_id: buyerId, seller_id: sellerId, product_ids: ['product-a'] };

describe('OrderService', () => {
  let buyerRepository: InMemoryBuyerRepository;
  let sellerRepository: InMemorySellerRepository;
  let productRepository: InMemoryProductRepository;
  let orderRepository: InMemoryOrderRepository;
  let service: OrderService;

  beforeEach(async () => {
    buyerRepository = new InMemoryBuyerRepository();
    sellerRepository = new InMemorySellerRepository();
    productRepository = new InMemoryProductRepository();
    orderRepository = new InMemoryOrderRepository();
    service = new OrderService(orderRepository, {
      execute: (purchase) =>
        purchase({ buyerRepository, sellerRepository, productRepository, orderRepository }),
    });

    await buyerRepository.create(
      Buyer.restore(buyerId, 'Buyer', 'buyer@example.com', 'test-hash', 1300),
    );
    await sellerRepository.create(
      Seller.restore(sellerId, 'Seller', 'seller@example.com', 'test-hash', 100, []),
    );
    await productRepository.create(
      Product.restore('product-a', 'Product A', '', 'Tests', 300, true, [], '', 2, sellerId),
    );
    await productRepository.create(
      Product.restore('product-b', 'Product B', '', 'Tests', 700, true, [], '', 1, sellerId),
    );
  });

  it('transfers the exact balance, decrements repeated items, and preserves item order', async () => {
    const purchase = { ...input, product_ids: ['product-b', 'product-a', 'product-a'] };
    const id = await service.createOrder(purchase);

    expect(purchase.product_ids).toEqual(['product-b', 'product-a', 'product-a']);
    await expect(service.findOrderById(id)).resolves.toMatchObject({ id, ...purchase });
    await expect(service.findOrderById('missing')).resolves.toBeNull();
    await expect(service.listOrders()).resolves.toMatchObject([{ id }]);
    await expect(buyerRepository.findById(buyerId)).resolves.toMatchObject({ balance: 0 });
    await expect(sellerRepository.findById(sellerId)).resolves.toMatchObject({ balance: 1400 });
    await expect(productRepository.findAll()).resolves.toMatchObject([
      { stockQuantity: 0 },
      { stockQuantity: 0 },
    ]);
  });

  it.each([{ buyer_id: 'missing' }, { seller_id: 'missing' }, { product_ids: ['missing'] }])(
    'rejects missing resources (%j)',
    async (changes) => {
      await expect(service.createOrder({ ...input, ...changes })).rejects.toBeInstanceOf(
        NotFoundError,
      );
      await expect(service.listOrders()).resolves.toEqual([]);
    },
  );

  it.each([{ isPublished: false }, { sellerId: 'other-seller' }, { stockQuantity: 0 }])(
    'rejects unavailable products without transferring money (%j)',
    async (changes) => {
      await productRepository.update('product-a', changes);
      await expect(service.createOrder(input)).rejects.toBeInstanceOf(ValidationError);
      await expect(service.listOrders()).resolves.toEqual([]);
      await expect(buyerRepository.findById(buyerId)).resolves.toMatchObject({ balance: 1300 });
      await expect(sellerRepository.findById(sellerId)).resolves.toMatchObject({ balance: 100 });
    },
  );

  it.each([{ productIds: [] }, { productIds: ['   '] }])(
    'rejects invalid item lists (%j)',
    async ({ productIds }) => {
      await expect(
        service.createOrder({ ...input, product_ids: productIds }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(service.listOrders()).resolves.toEqual([]);
    },
  );

  it('rejects insufficient funds before persisting any stock changes', async () => {
    await buyerRepository.update(buyerId, { balance: 299 });
    await expect(service.createOrder(input)).rejects.toBeInstanceOf(InsufficientBalanceError);
    await expect(productRepository.findById('product-a')).resolves.toMatchObject({
      stockQuantity: 2,
    });
    await expect(service.listOrders()).resolves.toEqual([]);
  });

  it('rejects a purchase that would overflow the seller balance', async () => {
    await sellerRepository.update(sellerId, { balance: MAX_MONEY_CENTS });
    await expect(service.createOrder(input)).rejects.toBeInstanceOf(ValidationError);
    await expect(buyerRepository.findById(buyerId)).resolves.toMatchObject({ balance: 1300 });
    await expect(service.listOrders()).resolves.toEqual([]);
  });

  it('propagates a repository write failure without returning an order ID', async () => {
    const error = new Error('Order could not be saved');
    vi.spyOn(orderRepository, 'create').mockRejectedValueOnce(error);
    await expect(service.createOrder(input)).rejects.toBe(error);
    await expect(service.listOrders()).resolves.toEqual([]);
  });
  it.each(['product', 'buyer', 'seller'])(
    'fails if the %s disappears during a purchase',
    async (kind) => {
      if (kind === 'product') vi.spyOn(productRepository, 'update').mockResolvedValueOnce(null);
      if (kind === 'buyer') vi.spyOn(buyerRepository, 'update').mockResolvedValueOnce(null);
      if (kind === 'seller') vi.spyOn(sellerRepository, 'update').mockResolvedValueOnce(null);
      await expect(service.createOrder(input)).rejects.toThrow(NotFoundError);
      await expect(service.listOrders()).resolves.toEqual([]);
    },
  );
});
