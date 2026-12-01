import { describe, expect, it } from 'vitest';
import {
  InsufficientBalanceError,
  InternalServerError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@/application/errors/error';

describe('application error contracts', () => {
  it.each([
    [NotFoundError, 'NOT_FOUND', 'The requested resource was not found.'],
    [ValidationError, 'VALIDATION_ERROR', 'The provided data is invalid.'],
    [UnauthorizedError, 'UNAUTHORIZED', 'You are not authorized to perform this action.'],
    [
      InsufficientBalanceError,
      'INSUFFICIENT_BALANCE_ERROR',
      'You have insufficient balance to perform this operation.',
    ],
  ] as const)(
    'preserves the public code, default message and custom context for %s',
    (ErrorType, code, message) => {
      const error = new ErrorType();
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe(ErrorType.name);
      expect(error.code).toBe(code);
      expect(error.message).toBe(message);
      expect(new ErrorType('Specific application context')).toMatchObject({
        code,
        message: 'Specific application context',
      });
    },
  );
  it('provides a stable internal failure without requiring infrastructure errors', () => {
    expect(new InternalServerError()).toMatchObject({
      name: 'InternalServerError',
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred.',
    });
  });
});
