import { Buyer } from '@/application/domain/buyer';
import type { BuyerChanges, BuyerRepository } from '@/application/repositories/buyer.repository';

export interface CreateBuyerInput {
  name: string;
  email: string;
  password: string;
}

export class BuyerService {
  constructor(private buyerRepository: BuyerRepository) {}

  async createBuyer({ name, email, password }: CreateBuyerInput): Promise<string> {
    const buyer = await Buyer.create(name, email, password);
    await this.buyerRepository.create(buyer);
    return buyer.id;
  }

  findBuyerById(id: string): Promise<Buyer | null> {
    return this.buyerRepository.findById(id);
  }

  listBuyers(): Promise<Buyer[]> {
    return this.buyerRepository.findAll();
  }

  updateBuyer(id: string, changes: BuyerChanges): Promise<Buyer | null> {
    return this.buyerRepository.update(id, changes);
  }

  deleteBuyer(id: string): Promise<boolean> {
    return this.buyerRepository.delete(id);
  }
}
