import { ValidationError } from '@/application/errors/error';
import { comparePasswords, hashPassword } from '@/application/domain/auth';
import { v4 as uuidv4 } from 'uuid';

export abstract class User {
  protected constructor(
    public readonly id: string,
    public name: string,
    private _email: string,
    private _passwordHash: string,
    protected _balance: number = 0,
  ) {}

  get balance(): number {
    return this._balance;
  }

  get email(): string {
    return this._email;
  }

  get passwordHash(): string {
    return this._passwordHash;
  }

  verifyPassword(password: string): Promise<boolean> {
    return comparePasswords(this._passwordHash, password);
  }

  changeEmail(email: string): void {
    this._email = email.trim().toLowerCase();
  }

  async changePassword(
    oldPassword: string,
    newPassword: string,
  ): Promise<void> {
    if (!(await this.verifyPassword(oldPassword))) {
      throw new ValidationError('Invalid credentials.');
    }
    this._passwordHash = await hashPassword(newPassword);
  }

  protected static async prepareCredentials(
    email: string,
    password: string,
  ): Promise<{ id: string; email: string; passwordHash: string }> {
    const id = uuidv4();
    const passwordHash = await hashPassword(password);
    return {
      id,
      email: email.trim().toLowerCase(),
      passwordHash,
    };
  }
}
