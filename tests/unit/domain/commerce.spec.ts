import { describe, expect, it } from 'vitest';
import { comparePasswords, hashPassword } from '@/application/domain/auth';
import { Buyer } from '@/application/domain/buyer';
import { Order } from '@/application/domain/order';
import { Product } from '@/application/domain/product';
import { Seller } from '@/application/domain/seller';
import { InsufficientBalanceError, ValidationError } from '@/application/errors/error';
import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';

const account = (balance = 100) =>
  Buyer.restore('buyer', ' Buyer ', ' BUYER@EXAMPLE.COM ', 'test-hash', balance);
const item = () =>
  Product.create({
    sellerId: 'seller',
    name: ' Mouse ',
    category: ' Accessories ',
    description: '',
    price: 100,
    stockQuantity: 2,
  });

describe('account invariants', () => {
  it('normalizes profiles and preserves identity and credentials', () => {
    const buyer = account();
    expect(buyer).toMatchObject({
      id: 'buyer',
      name: 'Buyer',
      email: 'buyer@example.com',
      balance: 100,
    });
    buyer.rename(' Updated ');
    buyer.changeEmail(' NEW@EXAMPLE.COM ');
    expect(buyer).toMatchObject({
      id: 'buyer',
      name: 'Updated',
      email: 'new@example.com',
      passwordHash: 'test-hash',
    });
    expect(() => buyer.rename(' ')).toThrow(ValidationError);
    expect(() => buyer.changeEmail(' ')).toThrow(ValidationError);
    expect(buyer.name).toBe('Updated');
    expect(buyer.email).toBe('new@example.com');
  });
  it.each([-1, 0.5, NaN, Infinity, MAX_MONEY_CENTS + 1])(
    'rejects invalid restored balance %s',
    (balance) => {
      expect(() => account(balance)).toThrow(ValidationError);
    },
  );
  it.each([0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid transfers %s without changing balance',
    (amount) => {
      const buyer = account();
      expect(() => buyer.increaseBalance(amount)).toThrow(ValidationError);
      expect(() => buyer.decreaseBalance(amount)).toThrow(ValidationError);
      expect(buyer.balance).toBe(100);
    },
  );
  it('permits exact funding/spending boundaries and rejects overflow and overdraft atomically', () => {
    const buyer = account(0);
    buyer.increaseBalance(MAX_MONEY_CENTS);
    expect(() => buyer.increaseBalance(1)).toThrow(ValidationError);
    expect(buyer.balance).toBe(MAX_MONEY_CENTS);
    buyer.decreaseBalance(MAX_MONEY_CENTS);
    expect(buyer.balance).toBe(0);
    expect(() => buyer.decreaseBalance(1)).toThrow(InsufficientBalanceError);
    expect(buyer.balance).toBe(0);
  });
  it.each(['id', 'name', 'email', 'hash'])('rejects a blank required %s', (field) => {
    const values = {
      id: 'id',
      name: 'name',
      email: 'email@example.com',
      hash: 'hash',
      [field]: ' ',
    };
    expect(() => Buyer.restore(values.id, values.name, values.email, values.hash, 0)).toThrow(
      ValidationError,
    );
  });
  it('copies and freezes seller product identifiers', () => {
    const ids = ['a', 'a', 'b'];
    const seller = Seller.restore('seller', 'Store', 's@example.com', 'hash', 0, ids);
    ids.push('other');
    expect(seller.productIds).toEqual(['a', 'a', 'b']);
    expect(Object.isFrozen(seller.productIds)).toBe(true);
    expect(() => Seller.restore('seller', 'Store', 's@example.com', 'hash', 0, [' '])).toThrow(
      ValidationError,
    );
    expect(() =>
      Seller.restore('seller', 'Store', 's@example.com', 'hash', 0, null as never),
    ).toThrow(ValidationError);
  });
  it('requires the current password and preserves the hash on failed changes', async () => {
    const buyer = await Buyer.create('Buyer', 'b@example.com', 'password1');
    const original = buyer.passwordHash;
    await expect(buyer.changePassword('wrong', 'password2')).rejects.toThrow(ValidationError);
    await expect(buyer.changePassword('password1', 'short')).rejects.toThrow(ValidationError);
    expect(buyer.passwordHash).toBe(original);
    await buyer.changePassword('password1', 'password2');
    expect(await buyer.verifyPassword('password1')).toBe(false);
    expect(await buyer.verifyPassword('password2')).toBe(true);
  });
  it.each(['', '1234567', null, 123])('rejects invalid password %s', async (password) => {
    await expect(hashPassword(password as string)).rejects.toThrow(ValidationError);
  });
  it('uses salted verifiable hashes for minimum-length passwords', async () => {
    const first = await hashPassword('12345678');
    const second = await hashPassword('12345678');
    expect(first).not.toBe(second);
    expect(first).toContain('$argon2id$');
    expect(await comparePasswords(first, '12345678')).toBe(true);
    expect(await comparePasswords(first, 'wrong')).toBe(false);
  });
});

describe('product invariants', () => {
  it('defaults to a draft, trims names and categories, and transitions publication', () => {
    const product = item();
    expect(product).toMatchObject({
      name: 'Mouse',
      category: 'Accessories',
      isPublished: false,
      brand: '',
      imageURLs: [],
      stockQuantity: 2,
    });
    product.rename(' New mouse ');
    product.changeCategory(' Peripherals ');
    product.publish();
    expect(product.isPublished).toBe(true);
    product.unpublish();
    expect(product.isPublished).toBe(false);
    expect(product.name).toBe('New mouse');
    expect(product.category).toBe('Peripherals');
  });
  it.each([0, -1, 0.5, NaN, Infinity, MAX_MONEY_CENTS + 1])(
    'rejects invalid price %s without mutation',
    (price) => {
      const product = item();
      expect(() => product.changePrice(price)).toThrow(ValidationError);
      expect(() =>
        Product.create({ sellerId: 's', name: 'Mouse', category: 'Tests', description: '', price }),
      ).toThrow(ValidationError);
      expect(product.price).toBe(100);
    },
  );
  it('accepts the largest supported price', () => {
    const product = item();
    product.changePrice(MAX_MONEY_CENTS);
    expect(product.price).toBe(MAX_MONEY_CENTS);
  });
  it.each([-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid stock %s without mutation',
    (stock) => {
      const product = item();
      expect(() => product.changeStockQuantity(stock)).toThrow(ValidationError);
      expect(product.stockQuantity).toBe(2);
    },
  );
  it('copies image arrays on construction, replacement and access', () => {
    const images = ['https://example.com/a.png'];
    const product = Product.create({
      sellerId: 's',
      name: 'Mouse',
      category: 'Tests',
      description: '',
      price: 1,
      imageURLs: images,
    });
    images.push('other');
    product.imageURLs.push('external');
    expect(product.imageURLs).toHaveLength(1);
    product.changeImages(images);
    images.length = 0;
    expect(product.imageURLs).toHaveLength(2);
  });
  it.each([0, -1, 0.5, NaN, Infinity, 3])(
    'rejects invalid or unavailable purchase quantity %s',
    (quantity) => {
      const product = item();
      product.publish();
      expect(() => product.purchase('seller', quantity)).toThrow(ValidationError);
      expect(product.stockQuantity).toBe(2);
    },
  );
  it('rejects wrong sellers and drafts, and allows exact stock depletion', () => {
    const product = item();
    expect(() => product.purchase('seller', 1)).toThrow(ValidationError);
    product.publish();
    expect(() => product.purchase('other', 1)).toThrow(ValidationError);
    expect(product.stockQuantity).toBe(2);
    product.purchase('seller', 2);
    expect(product.stockQuantity).toBe(0);
    expect(() => product.purchase('seller', 1)).toThrow(ValidationError);
  });
  it('rejects invalid identity, required text and publication status', () => {
    for (const index of [0, 1, 3, 9]) {
      const args: Parameters<typeof Product.restore> = [
        'id',
        'Mouse',
        '',
        'Tests',
        1,
        true,
        [],
        '',
        0,
        'seller',
      ];
      args[index] = ' ' as never;
      expect(() => Product.restore(...args)).toThrow(ValidationError);
    }
    expect(() =>
      Product.restore('id', 'Mouse', '', 'Tests', 1, 'yes' as never, [], '', 0, 'seller'),
    ).toThrow(ValidationError);
    const product = item();
    expect(() => product.rename(' ')).toThrow(ValidationError);
    expect(() => product.changeCategory(' ')).toThrow(ValidationError);
  });
});

describe('order invariants', () => {
  it('preserves ordered duplicate items and protects them from external mutation', () => {
    const ids = ['b', 'a', 'a'];
    const order = Order.create('buyer', ids, 'seller');
    ids.length = 0;
    expect(order.product_ids).toEqual(['b', 'a', 'a']);
    expect(Object.isFrozen(order.product_ids)).toBe(true);
    expect(order.id).toMatch(/^[0-9a-f-]{36}$/);
  });
  it.each([[], [' '], null])('rejects invalid item collections %j', (ids) => {
    expect(() => Order.create('buyer', ids as string[], 'seller')).toThrow(ValidationError);
  });
  it('rejects missing identities', () => {
    expect(() => new Order(' ', 'buyer', ['p'], 's')).toThrow(ValidationError);
    expect(() => Order.create(' ', ['p'], 's')).toThrow(ValidationError);
    expect(() => Order.create('b', ['p'], ' ')).toThrow(ValidationError);
  });
});
