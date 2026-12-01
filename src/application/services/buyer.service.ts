import { Buyer } from '@/application/domain/buyer';
import { NotFoundError, ValidationError } from '@/application/errors/error';
import { buildUpdate } from '@/application/helpers/buildUpdate';
import type { BuyerRepository } from '@/application/repositories/buyer.repository';

export interface CreateBuyerInput {
  name: string;
  email: string;
  password: string;
}

export type UpdateBuyerInput = Partial<Pick<CreateBuyerInput, 'name' | 'email'>>;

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

  async updateBuyer(id: string, input: UpdateBuyerInput): Promise<Buyer> {
    const buyer = await this.buyerRepository.findById(id);
    if (!buyer) throw new NotFoundError('Buyer was not found.');

    const updateInput = buildUpdate<Required<UpdateBuyerInput>>(input, {
      name: (name) => {
        buyer.rename(name);
        return buyer.name;
      },
      email: (email) => {
        buyer.changeEmail(email);
        return buyer.email;
      },
    });

    const updatedBuyer = await this.buyerRepository.update(id, updateInput);
    if (!updatedBuyer) throw new NotFoundError('Buyer was not found.');
    return updatedBuyer;
  }

  async deposit(id: string, amount: number): Promise<Buyer> {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new ValidationError('Amount must be a positive safe integer.');
    }

    const updatedBuyer = await this.buyerRepository.incrementBalance(id, amount);
    if (!updatedBuyer) throw new NotFoundError('Buyer was not found.');
    return updatedBuyer;
  }

  deleteBuyer(id: string): Promise<boolean> {
    return this.buyerRepository.delete(id);
  }
}
