import { User } from '@/application/domain/user';
import { ValidationError } from '@/application/errors/error';
import { validateRequiredText } from '@/application/helpers/validation';

export class Seller extends User {
  public readonly productIds: readonly string[];
  private constructor(
    id: string,
    name: string,
    email: string,
    passwordHash: string,
    balance: number = 0,
    productIds: readonly string[] = [],
  ) {
    super(id, name, email, passwordHash, balance);
    if (!Array.isArray(productIds)) {
      throw new ValidationError('Product ids must be an array.');
    }
    for (const productId of productIds) {
      validateRequiredText(productId, 'Product id');
    }
    this.productIds = Object.freeze([...productIds]);
  }

  static restore(
    id: string,
    name: string,
    email: string,
    passwordHash: string,
    balance: number,
    productIds: readonly string[],
  ): Seller {
    return new Seller(id, name, email, passwordHash, balance, productIds);
  }

  static async create(
    name: string,
    email: string,
    password: string,
    productIds: readonly string[],
  ): Promise<Seller> {
    const creds = await Seller.prepareCredentials(email, password);

    return new Seller(creds.id, name, creds.email, creds.passwordHash, 0, productIds);
  }
}
