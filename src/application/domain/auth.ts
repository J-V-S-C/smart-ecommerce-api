import argon2 from 'argon2';
import { ValidationError } from '@/application/errors/error';

export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== 'string' || password.length < 8) {
    throw new ValidationError('Password must be at least 8 characters long');
  }
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export function comparePasswords(
  hash: string,
  password: string,
): Promise<boolean> {
  return argon2.verify(hash, password);
}
