import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { InMemorySellerRepository } from '@/application/repositories/in-memory/in-memory.seller.repository';
import { SellerService } from '@/application/services/seller.service';
import { SellerController } from '@/infra/http/controllers/seller.controller';

function response() {
  const result = { statusCode: 200, body: undefined as unknown };
  const res = {
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.body = body;
      return this;
    },
    sendStatus(code: number) {
      result.statusCode = code;
      return this;
    },
  } as Response;
  return { res, result };
}

function request(body: unknown = {}, id?: string): Request {
  return { body, params: id ? { id } : {} } as Request;
}

describe('SellerController', () => {
  it('validates credentials and never returns the password hash', async () => {
    const controller = new SellerController(new SellerService(new InMemorySellerRepository()));
    const invalid = response();
    await controller.createSeller(
      request({ name: 'Store', email: 'bad', password: 'short' }),
      invalid.res,
    );
    expect(invalid.result.statusCode).toBe(400);

    const created = response();
    await controller.createSeller(
      request({
        name: 'Store',
        email: 'Store@Example.com',
        password: 'test-password',
      }),
      created.res,
    );
    expect(created.result.statusCode).toBe(201);
    const { id } = created.result.body as { id: string };

    const found = response();
    await controller.getSellerById(request({}, id), found.res);
    expect(found.result.body).toEqual({
      id,
      name: 'Store',
      email: 'store@example.com',
      product_ids: [],
    });

    const missingCurrentPassword = response();
    await controller.updateSeller(
      request({ password: 'replacement-password' }, id),
      missingCurrentPassword.res,
    );
    expect(missingCurrentPassword.result.statusCode).toBe(400);

    const updated = response();
    await controller.updateSeller(
      request({ password: 'replacement-password', oldPassword: 'test-password' }, id),
      updated.res,
    );
    expect(updated.result.body).toEqual(found.result.body);

    const listed = response();
    await controller.listSellers(request(), listed.res);
    expect(listed.result.body).toEqual([found.result.body]);
  });
});
