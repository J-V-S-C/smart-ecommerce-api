import argon2 from 'argon2';
import { beforeEach, describe, expect, it } from 'vitest';
import { InMemorySellerRepository } from '../../../src/application/repositories/in-memory/in-memory.seller.repository';
import { SellerService } from '../../../src/application/services/seller.service';

describe('SellerService', () => {
  let repository: InMemorySellerRepository;
  let service: SellerService;
  const input = { name: 'Store A', email: 'Store@Example.com', password: 'test-password', productIds: ['product-1'] };

  beforeEach(() => {
    repository = new InMemorySellerRepository();
    service = new SellerService(repository);
  });

  it('creates a seller with normalized email and a verifiable password hash', async () => {
    const id = await service.createSeller(input);
    const seller = await service.findSellerById(id);

    expect(seller).toMatchObject({ id, name: 'Store A', email: 'store@example.com', productIds: ['product-1'] });
    expect(seller?.passwordHash).not.toBe(input.password);
    expect(await argon2.verify(seller!.passwordHash!, input.password)).toBe(true);
  });

  it('finds and lists sellers', async () => {
    const id = await service.createSeller(input);
    await service.createSeller({ ...input, name: 'Store B', email: 'b@example.com' });

    await expect(service.findSellerById(id)).resolves.toMatchObject({ name: 'Store A' });
    await expect(service.findSellerById('unknown')).resolves.toBeNull();
    await expect(service.listSellers()).resolves.toHaveLength(2);
  });

  it('updates seller fields and hashes a replacement password without clearing other fields', async () => {
    const id = await service.createSeller(input);
    const originalHash = (await service.findSellerById(id))!.passwordHash;

    const updated = await service.updateSeller(id, { name: 'Store A+', password: 'new-password', productIds: ['product-2'] });
    expect(updated).toMatchObject({ id, name: 'Store A+', email: 'store@example.com', productIds: ['product-2'] });
    expect(updated?.passwordHash).not.toBe(originalHash);
    expect(await argon2.verify(updated!.passwordHash!, 'new-password')).toBe(true);
    await expect(service.updateSeller('unknown', { name: 'Missing' })).resolves.toBeNull();
  });

  it('deletes an existing seller and returns false for an unknown id', async () => {
    const id = await service.createSeller(input);

    await expect(service.deleteSeller(id)).resolves.toBe(true);
    await expect(service.findSellerById(id)).resolves.toBeNull();
    await expect(service.deleteSeller('unknown')).resolves.toBe(false);
  });
});
