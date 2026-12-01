import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@/generated/prisma/client';
import { isMissingRecord } from '@/infra/prisma/errors';
import { PrismaBuyerRepository } from '@/infra/prisma/repositories/buyer.repository';
import { PrismaProductRepository } from '@/infra/prisma/repositories/product.repository';
import { PrismaSellerRepository } from '@/infra/prisma/repositories/seller.repository';

describe('repository error contracts', () => {
  it('recognizes missing records only from actual typed database errors', () => {
    expect(isMissingRecord({ code: 'P2025' })).toBe(false);
    expect(isMissingRecord(new Error('P2025'))).toBe(false);
  });
  for (const [table, Repository] of [
    ['buyer', PrismaBuyerRepository],
    ['seller', PrismaSellerRepository],
    ['product', PrismaProductRepository],
  ] as const) {
    it(`returns null for missing ${table} updates and propagates unrelated failures`, async () => {
      const update = vi.fn();
      const repository = new Repository({
        [table]: { update },
      } as unknown as Prisma.TransactionClient);
      const missing = new Prisma.PrismaClientKnownRequestError('Missing', {
        code: 'P2025',
        clientVersion: 'test',
      });
      update.mockRejectedValueOnce(missing);
      expect(await repository.update('missing', {})).toBeNull();
      const failure = new Error('Connection lost');
      update.mockRejectedValueOnce(failure);
      await expect(repository.update('id', {})).rejects.toBe(failure);
    });
  }
});
