import { ValidationError } from '../errors/error';
import { User } from './user';

export class Seller extends User {
  private constructor(
    id: string,
    name: string,
    email: string,
    passwordHash: string,
    productIds: string[] = [],
  ) {
    super(id, name, email, passwordHash);
  }

  increaseBalance(amount: number) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new ValidationError(
        'Invalid amount. The value must be a positive integer.',
      );
    }
    this._balance = amount;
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
      productIds,
    );
  }
}
