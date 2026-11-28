import { hashPassword } from '@/application/domain/auth';
import { Seller } from '@/application/domain/seller';
import type { SellerChanges, SellerRepository } from '@/application/repositories/seller.repository';

export interface CreateSellerInput {
  name: string;
  email: string;
  password: string;
  productIds: string[];
}

export type UpdateSellerInput = Partial<CreateSellerInput>;

export class SellerService {
  constructor(private sellerRepository: SellerRepository) {}

  async createSeller({ name, email, password, productIds }: CreateSellerInput): Promise<string> {
    const seller = await Seller.create(name, email, password, productIds);
    await this.sellerRepository.create(seller);
    return seller.id;
  }

  findSellerById(id: string): Promise<Seller | null> {
    return this.sellerRepository.findById(id);
  }

  listSellers(): Promise<Seller[]> {
    return this.sellerRepository.findAll();
  }

  async updateSeller(id: string, changes: UpdateSellerInput): Promise<Seller | null> {
    const updates: SellerChanges = {
      ...(changes.name !== undefined && { name: changes.name }),
      ...(changes.email !== undefined && { email: changes.email.trim().toLowerCase() }),
      ...(changes.productIds !== undefined && { productIds: changes.productIds }),
      ...(changes.password !== undefined && { passwordHash: await hashPassword(changes.password) }),
    };
    return this.sellerRepository.update(id, updates);
  }

  deleteSeller(id: string): Promise<boolean> {
    return this.sellerRepository.delete(id);
  }
}
