import { InsufficientBalanceError, ValidationError } from '@/application/errors/error';
import { User } from '@/application/domain/user';

export class Buyer extends User {
  private constructor(
    id: string,
    name: string,
    email: string,
    passwordHash: string,
    balance: number = 0,
  ) {
    super(id, name, email, passwordHash, balance);
  }

  static async create(
    name: string,
    email: string,
    password: string,
  ): Promise<Buyer> {
    const creds = await this.prepareCredentials(email, password);
    return new Buyer(creds.id, name, creds.email, creds.passwordHash);
  }

  static restore(
    id: string,
    name: string,
    email: string,
    passwordHash: string,
    balance: number,
  ) {
    return new Buyer(id, name, email, passwordHash, balance);
  }

  decreaseBalance(amount: number) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new ValidationError(
        'Saldo inválido. O valor deve ser um número inteiro positivo.',
      );
    }

    if (amount > this.balance) {
      throw new InsufficientBalanceError();
    }

    this._balance -= amount;
  }
}
