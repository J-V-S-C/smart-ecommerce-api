import type { Seller } from '@/application/domain/seller';
import type { CrudRepository } from '@/application/repositories/crud.repository';

export type SellerChanges = Partial<
  Pick<Seller, 'name' | 'email' | 'passwordHash' | 'balance' | 'productIds'>
>;

export interface SellerRepository extends CrudRepository<Seller, SellerChanges> {}
