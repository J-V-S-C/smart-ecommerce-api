import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { Product } from '@/application/domain/product';
import { Seller } from '@/application/domain/seller';
import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';
import {
  InsufficientBalanceError,
  ValidationError,
} from '@/application/errors/error';
import { errorHandler } from '@/infra/http/middlewares/error-handler';

const product = (price = 1000, stockQuantity = 2) =>
  Product.create({
    name: 'Product',
    description: '',
    category: 'Tests',
    price,
    stockQuantity,
    sellerId: 'seller-1',
    isPublished: true,
  });

describe('Purchase money and stock invariants', () => {
  it.each([1.5, 0, -1, NaN, Infinity, MAX_MONEY_CENTS + 1])(
    'rejects invalid prices in cents: %s',
    (price) => {
      expect(() => product(price)).toThrow(ValidationError);
    },
  );

  it('preserves valid integer cents, including the maximum supported amount', () => {
    expect(product(1000).price).toBe(1000);
    expect(product(MAX_MONEY_CENTS).price).toBe(MAX_MONEY_CENTS);
  });

  it.each([0, -1, 0.5, 3, NaN, Infinity])(
    'rejects invalid or unavailable quantities without changing stock: %s',
    (quantity) => {
      const item = product();
      expect(() => item.decreaseQuantity(quantity)).toThrow(ValidationError);
      expect(item.stockQuantity).toBe(2);
    },
  );

  it('allows buying the last units and rejects another purchase', () => {
    const item = product();
    item.decreaseQuantity(2);
    expect(item.stockQuantity).toBe(0);
    expect(() => item.decreaseQuantity(1)).toThrow(ValidationError);
    expect(item.stockQuantity).toBe(0);
  });

  it('rejects seller balance overflow without changing the balance', () => {
    const seller = Seller.restore(
      'seller-1',
      'Seller',
      'seller@example.com',
      'test-hash',
      MAX_MONEY_CENTS,
      [],
    );
    expect(() => seller.increaseBalance(1)).toThrow(ValidationError);
    expect(seller.balance).toBe(MAX_MONEY_CENTS);
  });

  it('responds with 409 and a specific code for insufficient balance', () => {
    const response = {
      headersSent: false,
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const next = vi.fn();
    errorHandler(
      new InsufficientBalanceError(),
      {} as Request,
      response as unknown as Response,
      next as NextFunction,
    );
    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith({
      code: 'INSUFFICIENT_BALANCE_ERROR',
      message: 'You have insufficient balance to perform this operation.',
    });
    expect(next).not.toHaveBeenCalled();
  });
});
