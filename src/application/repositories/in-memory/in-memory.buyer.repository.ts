import { Buyer } from '@/application/domain/buyer';
import { ValidationError } from '@/application/errors/error';
import type { BuyerChanges, BuyerRepository } from '@/application/repositories/buyer.repository';

export class InMemoryBuyerRepository implements BuyerRepository {
  private readonly buyers = new Map<string, Buyer>();

  async create(buyer: Buyer): Promise<Buyer> {
    if (this.buyers.has(buyer.id)) {
      throw new ValidationError('Buyer id already exists.');
    }
    this.ensureEmailAvailable(buyer);
    const stored = this.copy(buyer);
    this.buyers.set(stored.id, stored);
    return this.copy(stored);
  }

  async findById(id: string): Promise<Buyer | null> {
    const buyer = this.buyers.get(id);
    return buyer ? this.copy(buyer) : null;
  }

  async findAll(): Promise<Buyer[]> {
    return Array.from(this.buyers.values(), (buyer) => this.copy(buyer));
  }

  async update(id: string, changes: BuyerChanges): Promise<Buyer | null> {
    const buyer = this.buyers.get(id);
    if (!buyer) return null;

    const updated = this.copy(buyer, changes);
    this.ensureEmailAvailable(updated);
    this.buyers.set(id, updated);
    return this.copy(updated);
  }

  async incrementBalance(id: string, amount: number): Promise<Buyer | null> {
    const buyer = await this.findById(id);
    if (!buyer) return null;
    buyer.increaseBalance(amount);
    return this.update(id, { balance: buyer.balance });
  }

  async delete(id: string): Promise<boolean> {
    return this.buyers.delete(id);
  }

  private ensureEmailAvailable(buyer: Buyer): void {
    for (const stored of this.buyers.values()) {
      if (stored.id !== buyer.id && stored.email === buyer.email) {
        throw new ValidationError('Buyer email already exists.');
      }
    }
  }

  private copy(buyer: Buyer, changes: BuyerChanges = {}): Buyer {
    return Buyer.restore(
      buyer.id,
      changes.name ?? buyer.name,
      changes.email ?? buyer.email,
      changes.passwordHash ?? buyer.passwordHash,
      changes.balance ?? buyer.balance,
    );
  }
}
