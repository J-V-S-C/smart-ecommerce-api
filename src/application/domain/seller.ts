import { ValidationError } from '@/application/errors/error';
import { User } from '@/application/domain/user';

export class Seller extends User {
  productIds: string[];
  private constructor(
    id: string,
    name: string,
    email: string,
    passwordHash: string,
    balance: number = 0,
    productIds: string[] = [],
  ) {
    super(id, name, email, passwordHash, balance);
    this.productIds = productIds;
  }

  static restore(
    id: string,
    name: string,
    email: string,
    passwordHash: string,
    balance: number,
    productIds: string[],
  ): Seller {
    return new Seller(id, name, email, passwordHash, balance, productIds);
  }

  increaseBalance(amount: number) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new ValidationError(
        'Invalid amount. The value must be a positive integer.',
      );
    }
    this._balance += amount;
  }

  static async create(
    name: string,
    email: string,
    password: string,
    productIds: string[],
  ): Promise<Seller> {
    const creds = await this.prepareCredentials(email, password);

    return new Seller(
      creds.id,
      name,
      creds.email,
      creds.passwordHash,
      0,
      productIds,
    );
  }
}
