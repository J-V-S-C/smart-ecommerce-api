import { describe, expect, it } from 'vitest';
import { Buyer } from '@/application/domain/buyer';
import { Order } from '@/application/domain/order';
import { Product } from '@/application/domain/product';
import { Seller } from '@/application/domain/seller';
import { ValidationError } from '@/application/errors/error';
import { InMemoryBuyerRepository } from '@/application/repositories/in-memory/in-memory.buyer.repository';
import { InMemoryOrderRepository } from '@/application/repositories/in-memory/in-memory.order.repository';
import { InMemoryProductRepository } from '@/application/repositories/in-memory/in-memory.product.repository';
import { InMemorySellerRepository } from '@/application/repositories/in-memory/in-memory.seller.repository';

describe('in-memory persistence boundaries', () => {
  it('rejects duplicate buyer IDs and normalized emails without replacing records', async () => {
    const repo = new InMemoryBuyerRepository();
    const buyer = Buyer.restore('b', 'Buyer', 'b@example.com', 'hash', 0);
    await repo.create(buyer);
    await expect(repo.create(buyer)).rejects.toThrow(ValidationError);
    await expect(
      repo.create(Buyer.restore('other', 'Other', ' B@EXAMPLE.COM ', 'hash', 0)),
    ).rejects.toThrow(ValidationError);
    buyer.rename('External mutation');
    const found = await repo.findById('b');
    found?.rename('External lookup mutation');
    expect((await repo.findAll())[0].name).toBe('Buyer');
    expect(await repo.update('missing', {})).toBeNull();
  });
  it('rejects duplicate seller identity and email, including conflicting updates', async () => {
    const repo = new InMemorySellerRepository();
    const seller = Seller.restore('s', 'Store', 's@example.com', 'hash', 0, []);
    await repo.create(seller);
    await expect(repo.create(seller)).rejects.toThrow(ValidationError);
    await expect(
      repo.create(Seller.restore('other', 'Other', ' S@EXAMPLE.COM ', 'hash', 0, [])),
    ).rejects.toThrow(ValidationError);
    await repo.create(Seller.restore('second', 'Second', 'second@example.com', 'hash', 0, []));
    await expect(
      repo.update('second', { name: 'Not saved', email: 's@example.com' }),
    ).rejects.toThrow(ValidationError);
    expect((await repo.findById('second'))?.name).toBe('Second');
    expect(await repo.update('missing', {})).toBeNull();
  });
  it('keeps order items immutable and rejects duplicate IDs', async () => {
    const repo = new InMemoryOrderRepository();
    const order = Order.create('b', ['p', 'p'], 's');
    await repo.create(order);
    await expect(repo.create(order)).rejects.toThrow(ValidationError);
    expect(await repo.findAll()).toMatchObject([{ product_ids: ['p', 'p'] }]);
  });
  it('preserves product snapshots, rejects duplicate saves, and supports lookup aliases', async () => {
    const repo = new InMemoryProductRepository();
    const product = Product.create({
      sellerId: 's',
      name: 'Mouse',
      category: 'Tests',
      description: '',
      price: 1,
    });
    await repo.save(product);
    product.rename('External mutation');
    expect((await repo.getByID(product.id))?.name).toBe('Mouse');
    await expect(repo.save(product)).rejects.toThrow(ValidationError);
    const listed = await repo.findAll();
    listed[0].rename('External mutation');
    expect((await repo.findById(product.id))?.name).toBe('Mouse');
    expect(await repo.update('missing', {})).toBeNull();
  });
});
