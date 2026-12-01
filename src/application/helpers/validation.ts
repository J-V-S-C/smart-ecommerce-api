import { ValidationError } from '@/application/errors/error';

export function validateRequiredText(value: string, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${field} must not be blank.`);
  }
  return value.trim();
}
