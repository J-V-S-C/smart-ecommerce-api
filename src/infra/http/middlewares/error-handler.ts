import type { ErrorRequestHandler } from 'express';
import { AppError } from '@/application/errors/error';

const errorStatusMap: Record<string, number> = {
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  INSUFFICIENT_BALANCE_ERROR: 409,
  UNAUTHORIZED: 401,
  INTERNAL_SERVER_ERROR: 500,
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof AppError) {
    res.status(errorStatusMap[error.code] ?? 500).json({
      code: error.code,
      message: error.message,
    });

    return;
  }

  console.error(error);

  res.status(500).json({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Internal server error',
  });
};
