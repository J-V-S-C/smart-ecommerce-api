import { Seller } from '@/application/domain/seller';
import type { SellerChanges, SellerRepository } from '@/application/repositories/seller.repository';

export class InMemorySellerRepository implements SellerRepository {
  public sellers: Seller[] = [];

  async create(seller: Seller): Promise<Seller> {
    this.sellers.push(seller);
    return seller;
  }

  async findById(id: string): Promise<Seller | null> {
    return this.sellers.find((seller) => seller.id === id) ?? null;
  }

  async findAll(): Promise<Seller[]> {
    return [...this.sellers];
  }

  async update(id: string, changes: SellerChanges): Promise<Seller | null> {
    const seller = await this.findById(id);
    if (!seller) return null;
    const updated = Seller.restore(seller.id, changes.name ?? seller.name,
      changes.email ?? seller.email, changes.passwordHash ?? seller.passwordHash,
      changes.balance ?? seller.balance, changes.productIds ?? seller.productIds);
    this.sellers[this.sellers.indexOf(seller)] = updated;
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const index = this.sellers.findIndex((seller) => seller.id === id);
    if (index === -1) return false;
    this.sellers.splice(index, 1);
    return true;
  }
}
