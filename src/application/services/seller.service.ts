import { Seller } from '@/application/domain/seller';
import { NotFoundError } from '@/application/errors/error';
import { buildUpdate } from '@/application/helpers/buildUpdate';
import type { SellerChanges, SellerRepository } from '@/application/repositories/seller.repository';

export interface CreateSellerInput {
  name: string;
  email: string;
  password: string;
}

type SellerProfileFields = Partial<Pick<CreateSellerInput, 'name' | 'email'>>;

export type UpdateSellerInput = SellerProfileFields &
  Partial<Pick<CreateSellerInput, 'password'>> & {
    oldPassword?: string;
  };

export class SellerService {
  constructor(private sellerRepository: SellerRepository) {}

  async createSeller({ name, email, password }: CreateSellerInput): Promise<string> {
    const seller = await Seller.create(name, email, password, []);
    await this.sellerRepository.create(seller);
    return seller.id;
  }

  findSellerById(id: string): Promise<Seller | null> {
    return this.sellerRepository.findById(id);
  }

  listSellers(): Promise<Seller[]> {
    return this.sellerRepository.findAll();
  }

  async updateSeller(id: string, input: UpdateSellerInput): Promise<Seller> {
    const sellerToUpdate = await this.sellerRepository.findById(id);
    if (!sellerToUpdate) throw new NotFoundError('Seller was not found.');

    const seller = Seller.restore(
      sellerToUpdate.id,
      sellerToUpdate.name,
      sellerToUpdate.email,
      sellerToUpdate.passwordHash,
      sellerToUpdate.balance,
      sellerToUpdate.productIds,
    );
    const profileUpdate = buildUpdate<Required<SellerProfileFields>>(input, {
      name: (name) => {
        seller.rename(name);
        return seller.name;
      },
      email: (email) => {
        seller.changeEmail(email);
        return seller.email;
      },
    });

    let passwordUpdate: Pick<SellerChanges, 'passwordHash'> = {};
    if (input.password !== undefined) {
      await seller.changePassword(input.oldPassword ?? '', input.password);
      passwordUpdate = { passwordHash: seller.passwordHash };
    }

    const updatedSeller = await this.sellerRepository.update(id, {
      ...profileUpdate,
      ...passwordUpdate,
    });
    if (!updatedSeller) throw new NotFoundError('Seller was not found.');
    return updatedSeller;
  }

  deleteSeller(id: string): Promise<boolean> {
    return this.sellerRepository.delete(id);
  }
}
