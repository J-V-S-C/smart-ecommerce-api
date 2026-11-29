import { Seller } from '@/application/domain/seller';
import { ValidationError } from '@/application/errors/error';
import type {
  SellerChanges,
  SellerRepository,
} from '@/application/repositories/seller.repository';

export class InMemorySellerRepository implements SellerRepository {
  private readonly sellers = new Map<string, Seller>();

  async create(seller: Seller): Promise<Seller> {
    if (this.sellers.has(seller.id)) {
      throw new ValidationError('Seller id already exists.');
    }
    this.ensureEmailAvailable(seller);
    const stored = this.copy(seller);
    this.sellers.set(stored.id, stored);
    return this.copy(stored);
  }

  async findById(id: string): Promise<Seller | null> {
    const seller = this.sellers.get(id);
    return seller ? this.copy(seller) : null;
  }

  async findAll(): Promise<Seller[]> {
    return Array.from(this.sellers.values(), (seller) => this.copy(seller));
  }

  async update(id: string, changes: SellerChanges): Promise<Seller | null> {
    const seller = this.sellers.get(id);
    if (!seller) return null;

    const updated = this.copy(seller, changes);
    this.ensureEmailAvailable(updated);
    this.sellers.set(id, updated);
    return this.copy(updated);
  }

  async delete(id: string): Promise<boolean> {
    return this.sellers.delete(id);
  }

  private ensureEmailAvailable(seller: Seller): void {
    for (const stored of this.sellers.values()) {
      if (stored.id !== seller.id && stored.email === seller.email) {
        throw new ValidationError('Seller email already exists.');
      }
    }
  }

  private copy(seller: Seller, changes: SellerChanges = {}): Seller {
    return Seller.restore(
      seller.id,
      changes.name ?? seller.name,
      changes.email ?? seller.email,
      changes.passwordHash ?? seller.passwordHash,
      changes.balance ?? seller.balance,
      changes.productIds ?? seller.productIds,
    );
  }
}
