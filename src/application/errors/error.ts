export abstract class AppError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends AppError {
  constructor(message?: string) {
    super('NOT_FOUND', message ?? 'The requested resource was not found.');
  }
}

export class ValidationError extends AppError {
  constructor(message?: string) {
    super('VALIDATION_ERROR', message ?? 'The provided data is invalid.');
  }
}

export class UnauthorizedError extends AppError {
  constructor(message?: string) {
    super(
      'UNAUTHORIZED',
      message ?? 'You are not authorized to perform this action.',
    );
  }
}

export class InsufficientBalanceError extends AppError {
  constructor(message?: string) {
    super(
      'INSUFFICIENT_BALANCE_ERROR',
      message ?? 'You have insufficient balance to perform this operation.',
    );
  }
}

export class InternalServerError extends AppError {
  constructor() {
    super('INTERNAL_SERVER_ERROR', 'An unexpected error occurred.');
  }
}
