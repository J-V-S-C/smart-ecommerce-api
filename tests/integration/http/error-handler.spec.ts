import type { Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AppError,
  InsufficientBalanceError,
  InternalServerError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@/application/errors/error';
import { Prisma } from '@/generated/prisma/client';
import { errorHandler } from '@/infra/http/middlewares/error-handler';

afterEach(() => vi.restoreAllMocks());
function handle(error: unknown, headersSent = false) {
  const res = { headersSent, status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  errorHandler(error, {} as Request, res as unknown as Response, next);
  return { res, next };
}
describe('safe error responses', () => {
  it.each([
    [new NotFoundError(), 404],
    [new ValidationError(), 400],
    [new UnauthorizedError(), 401],
    [new InternalServerError(), 500],
    [new InsufficientBalanceError(), 409],
  ] as const)('maps %s to %s', (error, status) => {
    const { res } = handle(error);
    expect(res.status).toHaveBeenCalledWith(status);
    expect(res.json).toHaveBeenCalledWith({ code: error.code, message: error.message });
  });
  it('falls back to 500 for an unrecognized application error code', () => {
    class UnknownError extends AppError {}
    expect(handle(new UnknownError('UNKNOWN', 'Unknown failure')).res.status).toHaveBeenCalledWith(
      500,
    );
  });
  it('delegates after response headers have been sent', () => {
    const error = new Error('failure');
    const { res, next } = handle(error, true);
    expect(next).toHaveBeenCalledWith(error);
    expect(res.status).not.toHaveBeenCalled();
  });
  it('does not expose unknown errors or misclassify arbitrary SyntaxErrors', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const error of [
      new Error('internal database details'),
      new SyntaxError('internal parser details'),
      Object.assign(new SyntaxError('internal'), { type: 'other' }),
    ]) {
      const { res } = handle(error);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
      });
    }
  });
  it.each(['P2002', 'P2003', 'P2014', 'P2034'])(
    'maps database conflict %s without leaking database details',
    (code) => {
      const error = new Prisma.PrismaClientKnownRequestError('private database details', {
        code,
        clientVersion: 'test',
      });
      const { res } = handle(error);
      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json.mock.calls[0][0].message).not.toContain('private');
    },
  );
  it('does not classify unrelated database failures as client conflicts', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Prisma.PrismaClientKnownRequestError('Unavailable', {
      code: 'P1001',
      clientVersion: 'test',
    });
    expect(handle(error).res.status).toHaveBeenCalledWith(500);
  });
});
