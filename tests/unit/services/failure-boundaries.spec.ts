import { describe, expect, it, vi } from 'vitest';
import { Buyer } from '@/application/domain/buyer';
import { Product } from '@/application/domain/product';
import { Seller } from '@/application/domain/seller';
import { NotFoundError, ValidationError } from '@/application/errors/error';
import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';
import { InMemoryBuyerRepository } from '@/application/repositories/in-memory/in-memory.buyer.repository';
import { InMemoryProductRepository } from '@/application/repositories/in-memory/in-memory.product.repository';
import { InMemorySellerRepository } from '@/application/repositories/in-memory/in-memory.seller.repository';
import { BuyerService } from '@/application/services/buyer.service';
import { ProductService } from '@/application/services/product.service';
import { SellerService } from '@/application/services/seller.service';

describe('buyer deposits', () => {
  async function setup(balance = 100) {
    const repository = new InMemoryBuyerRepository();
    await repository.create(Buyer.restore('b', 'Buyer', 'b@example.com', 'hash', balance));
    return { repository, service: new BuyerService(repository) };
  }
  it('adds deposits rather than replacing the current balance', async () => {
    const { service } = await setup();
    await expect(service.deposit('b', 50)).resolves.toMatchObject({ balance: 150 });
    await expect(service.deposit('b', 25)).resolves.toMatchObject({ balance: 175 });
    await expect(service.findBuyerById('b')).resolves.toMatchObject({ balance: 175 });
  });
  it.each([0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid amount %s before calling persistence',
    async (amount) => {
      const { repository, service } = await setup();
      const increment = vi.spyOn(repository, 'incrementBalance');
      await expect(service.deposit('b', amount)).rejects.toThrow(ValidationError);
      expect(increment).not.toHaveBeenCalled();
      await expect(service.findBuyerById('b')).resolves.toMatchObject({ balance: 100 });
    },
  );
  it('rejects overflow without changing the stored balance', async () => {
    const { service } = await setup(MAX_MONEY_CENTS);
    await expect(service.deposit('b', 1)).rejects.toThrow(ValidationError);
    await expect(service.findBuyerById('b')).resolves.toMatchObject({ balance: MAX_MONEY_CENTS });
  });
  it('reports missing buyers and propagates persistence failures', async () => {
    const { repository, service } = await setup();
    await expect(service.deposit('missing', 1)).rejects.toThrow(NotFoundError);
    const error = new Error('Database unavailable');
    vi.spyOn(repository, 'incrementBalance').mockRejectedValueOnce(error);
    await expect(service.deposit('b', 1)).rejects.toBe(error);
    await expect(service.findBuyerById('b')).resolves.toMatchObject({ balance: 100 });
  });
});

describe('profile and catalog update boundaries', () => {
  it('ignores explicitly undefined profile fields without clearing stored data', async () => {
    const repository = new InMemoryBuyerRepository();
    await repository.create(Buyer.restore('b', 'Buyer', 'b@example.com', 'hash', 100));
    const service = new BuyerService(repository);
    await expect(
      service.updateBuyer('b', { name: undefined, email: undefined }),
    ).resolves.toMatchObject({
      name: 'Buyer',
      email: 'b@example.com',
      balance: 100,
      passwordHash: 'hash',
    });
  });

  it('handles buyer deletion between lookup and update', async () => {
    const repository = new InMemoryBuyerRepository();
    await repository.create(Buyer.restore('b', 'Buyer', 'b@example.com', 'hash', 0));
    vi.spyOn(repository, 'update').mockResolvedValueOnce(null);
    await expect(new BuyerService(repository).updateBuyer('b', { name: 'New' })).rejects.toThrow(
      NotFoundError,
    );
  });
  it('normalizes seller email and handles deletion between lookup and update', async () => {
    const repository = new InMemorySellerRepository();
    await repository.create(Seller.restore('s', 'Store', 's@example.com', 'hash', 0, []));
    const service = new SellerService(repository);
    await expect(service.updateSeller('s', { email: ' NEW@EXAMPLE.COM ' })).resolves.toMatchObject({
      email: 'new@example.com',
    });
    vi.spyOn(repository, 'update').mockResolvedValueOnce(null);
    await expect(service.updateSeller('s', { name: 'New' })).rejects.toThrow(NotFoundError);
  });
  it('unpublishes products and handles deletion between lookup and update', async () => {
    const repository = new InMemoryProductRepository();
    const product = Product.create({
      name: 'Mouse',
      category: 'Tests',
      description: '',
      sellerId: 's',
      price: 1,
      isPublished: true,
    });
    await repository.create(product);
    const service = new ProductService(repository, new InMemorySellerRepository());
    await expect(service.updateProduct(product.id, { brand: 'Aurora' })).resolves.toMatchObject({
      brand: 'Aurora',
    });
    await expect(service.publishProduct(product.id)).resolves.toMatchObject({ isPublished: true });
    await expect(service.unpublishProduct(product.id)).resolves.toMatchObject({
      isPublished: false,
    });
    vi.spyOn(repository, 'update').mockResolvedValueOnce(null);
    await expect(service.updateProduct(product.id, { category: ' Accessories ' })).rejects.toThrow(
      NotFoundError,
    );
  });
});
