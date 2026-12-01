import { v4 as uuidv4 } from 'uuid';
import { comparePasswords, hashPassword } from '@/application/domain/auth';
import { InsufficientBalanceError, ValidationError } from '@/application/errors/error';
import { validateRequiredText } from '@/application/helpers/validation';
import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';

export abstract class User {
  protected constructor(
    public readonly id: string,
    private _name: string,
    private _email: string,
    private _passwordHash: string,
    protected _balance: number = 0,
  ) {
    validateRequiredText(id, 'User id');
    validateRequiredText(_passwordHash, 'Password hash');
    if (!Number.isSafeInteger(_balance) || _balance < 0 || _balance > MAX_MONEY_CENTS) {
      throw new ValidationError(
        'Balance must be nonnegative integer cents within the supported range.',
      );
    }
    this._name = validateRequiredText(_name, 'Name');
    this._email = User.normalizeEmail(_email);
  }

  get name(): string {
    return this._name;
  }

  get balance(): number {
    return this._balance;
  }

  get email(): string {
    return this._email;
  }

  get passwordHash(): string {
    return this._passwordHash;
  }

  rename(name: string): void {
    this._name = validateRequiredText(name, 'Name');
  }

  verifyPassword(password: string): Promise<boolean> {
    return comparePasswords(this._passwordHash, password);
  }

  changeEmail(email: string): void {
    this._email = User.normalizeEmail(email);
  }

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    if (!(await this.verifyPassword(oldPassword))) {
      throw new ValidationError('Invalid credentials.');
    }
    this._passwordHash = await hashPassword(newPassword);
  }

  protected static async prepareCredentials(
    email: string,
    password: string,
  ): Promise<{ id: string; email: string; passwordHash: string }> {
    const normalizedEmail = User.normalizeEmail(email);
    const id = uuidv4();
    const passwordHash = await hashPassword(password);
    return {
      id,
      email: normalizedEmail,
      passwordHash,
    };
  }

  decreaseBalance(amount: number) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new ValidationError('Amount must be a positive safe integer.');
    }

    if (amount > this.balance) {
      throw new InsufficientBalanceError();
    }

    this._balance -= amount;
  }

  increaseBalance(amount: number) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new ValidationError('Invalid amount. The value must be a positive integer.');
    }
    const balance = this._balance + amount;
    if (!Number.isSafeInteger(balance) || balance > MAX_MONEY_CENTS) {
      throw new ValidationError('Balance exceeds the supported range in cents.');
    }
    this._balance = balance;
  }

  private static normalizeEmail(email: string): string {
    return validateRequiredText(email, 'Email').toLowerCase();
  }
}
