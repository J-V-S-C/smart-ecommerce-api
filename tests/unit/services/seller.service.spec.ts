import argon2 from 'argon2';
import { assert, beforeEach, describe, expect, it } from 'vitest';
import { NotFoundError, ValidationError } from '@/application/errors/error';
import { InMemorySellerRepository } from '@/application/repositories/in-memory/in-memory.seller.repository';
import { SellerService } from '@/application/services/seller.service';

describe('SellerService', () => {
  let repository: InMemorySellerRepository;
  let service: SellerService;
  const input = { name: 'Store A', email: 'Store@Example.com', password: 'test-password' };

  beforeEach(() => {
    repository = new InMemorySellerRepository();
    service = new SellerService(repository);
  });

  it('creates a seller with normalized email and a verifiable password hash', async () => {
    const id = await service.createSeller(input);
    const seller = await service.findSellerById(id);

    expect(seller).toMatchObject({
      id,
      name: 'Store A',
      email: 'store@example.com',
      productIds: [],
    });
    assert(seller);
    expect(seller.passwordHash).not.toBe(input.password);
    expect(await argon2.verify(seller.passwordHash, input.password)).toBe(true);
  });

  it('finds and lists sellers', async () => {
    const id = await service.createSeller(input);
    await service.createSeller({ ...input, name: 'Store B', email: 'b@example.com' });

    await expect(service.findSellerById(id)).resolves.toMatchObject({ name: 'Store A' });
    await expect(service.findSellerById('unknown')).resolves.toBeNull();
    await expect(service.listSellers()).resolves.toHaveLength(2);
  });

  it('rejects a blank seller name without storing an account', async () => {
    await expect(service.createSeller({ ...input, name: '   ' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(service.listSellers()).resolves.toEqual([]);
  });

  it('updates seller fields and hashes a replacement password without clearing other fields', async () => {
    const id = await service.createSeller(input);
    const original = await service.findSellerById(id);
    assert(original);
    const originalHash = original.passwordHash;

    const updated = await service.updateSeller(id, {
      name: ' Store A+ ',
      password: 'new-password',
      oldPassword: input.password,
    });
    expect(updated).toMatchObject({
      id,
      name: 'Store A+',
      email: 'store@example.com',
      productIds: [],
    });
    assert(updated);
    expect(updated.passwordHash).not.toBe(originalHash);
    expect(await argon2.verify(updated.passwordHash, 'new-password')).toBe(true);
    await expect(service.updateSeller('unknown', { name: 'Missing' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it.each([
    ['the current password is missing', { password: 'new-password' }],
    ['the current password is wrong', { password: 'new-password', oldPassword: 'wrong-password' }],
    ['the replacement password is too short', { password: 'short', oldPassword: input.password }],
  ] as const)(
    'leaves profile and credentials unchanged when %s',
    async (_reason, passwordChange) => {
      const id = await service.createSeller(input);
      await expect(
        service.updateSeller(id, { name: 'Not saved', ...passwordChange }),
      ).rejects.toBeInstanceOf(ValidationError);
      const seller = await service.findSellerById(id);
      expect(seller?.name).toBe(input.name);
      await expect(seller?.verifyPassword(input.password)).resolves.toBe(true);
    },
  );

  it('deletes an existing seller and returns false for an unknown id', async () => {
    const id = await service.createSeller(input);

    await expect(service.deleteSeller(id)).resolves.toBe(true);
    await expect(service.findSellerById(id)).resolves.toBeNull();
    await expect(service.deleteSeller('unknown')).resolves.toBe(false);
  });
});
