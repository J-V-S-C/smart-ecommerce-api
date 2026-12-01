import type { ErrorRequestHandler } from 'express';
import { AppError } from '@/application/errors/error';
import { Prisma } from '@/generated/prisma/client';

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

  if (error instanceof SyntaxError && 'type' in error && error.type === 'entity.parse.failed') {
    res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Request body must be valid JSON.' });
    return;
  }

  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2002', 'P2003', 'P2014', 'P2034'].includes(error.code)
  ) {
    res.status(409).json({
      code: 'CONFLICT',
      message: 'The operation conflicts with existing data. Retry or update the request.',
    });
    return;
  }

  console.error(error);

  res.status(500).json({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Internal server error',
  });
};
