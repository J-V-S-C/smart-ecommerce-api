import type { Buyer } from '@/application/domain/buyer';
import type { CrudRepository } from '@/application/repositories/crud.repository';

export type BuyerChanges = Partial<Pick<Buyer, 'name' | 'email' | 'passwordHash' | 'balance'>>;

export interface BuyerRepository extends CrudRepository<Buyer, BuyerChanges> {
  incrementBalance(id: string, amount: number): Promise<Buyer | null>;
}
