import { describe, expect, it, vi } from 'vitest';
import { Prisma, type PrismaClient } from '@/generated/prisma/client';
import { PrismaPurchaseTransaction } from '@/infra/prisma/transactions';

function conflict() {
  return new Prisma.PrismaClientKnownRequestError('Write conflict', {
    code: 'P2034',
    clientVersion: 'test',
  });
}

function fixture() {
  const findUnique = vi.fn().mockResolvedValue(null);
  const tx = { buyer: { findUnique } } as unknown as Prisma.TransactionClient;
  const $transaction = vi.fn((operation: (client: Prisma.TransactionClient) => Promise<void>) =>
    operation(tx),
  );
  const prisma = { $transaction } as unknown as PrismaClient;
  return { $transaction, findUnique, transaction: new PrismaPurchaseTransaction(prisma) };
}

describe('PrismaPurchaseTransaction', () => {
  it('retries a write conflict and uses the transaction client at Serializable isolation', async () => {
    const { $transaction, findUnique, transaction } = fixture();
    $transaction.mockRejectedValueOnce(conflict());
    await transaction.execute(async ({ buyerRepository }) => {
      await buyerRepository.findById('buyer-1');
    });
    expect($transaction).toHaveBeenCalledTimes(2);
    expect($transaction).toHaveBeenLastCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'buyer-1' } });
  });

  it('propagates the final conflict after three attempts', async () => {
    const { $transaction, transaction } = fixture();
    const error = conflict();
    $transaction.mockRejectedValue(error);
    await expect(transaction.execute(async () => {})).rejects.toBe(error);
    expect($transaction).toHaveBeenCalledTimes(3);
  });

  it('propagates a non-conflict failure without retrying', async () => {
    const { $transaction, transaction } = fixture();
    const error = new Error('Purchase failed');
    await expect(
      transaction.execute(async () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect($transaction).toHaveBeenCalledTimes(1);
  });
});
