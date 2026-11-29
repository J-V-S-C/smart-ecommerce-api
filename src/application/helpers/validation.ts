import { ValidationError } from '@/application/errors/error';

export function validateRequiredText(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${field} must not be blank.`);
  }
}
