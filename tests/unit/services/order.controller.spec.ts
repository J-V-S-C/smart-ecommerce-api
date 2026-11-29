import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Request, Response } from 'express';
import { InMemoryOrderRepository } from '@/application/repositories/in-memory/in-memory.order.repository';
import { OrderService } from '@/application/services/order.service';
import { OrderController } from '@/infra/http/controllers/order.controller';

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

const input = {
  buyer_id: randomUUID(),
  seller_id: randomUUID(),
  product_ids: [randomUUID(), randomUUID()],
};
const controller = () =>
  new OrderController(new OrderService(new InMemoryOrderRepository()));

describe('OrderController', () => {
  it.each([
    { ...input, seller_id: undefined },
    { ...input, buyer_id: undefined },
    { ...input, product_ids: undefined, product_id: randomUUID() },
    { ...input, product_ids: [] },
    { ...input, product_ids: ['invalid'] },
    { ...input, seller_id: 'invalid' },
    { ...input, buyer_id: 'invalid' },
  ])('rejects invalid order identifiers: %j', async (body) => {
    const result = response();
    await controller().createOrder(request(body), result.res);
    expect(result.result.statusCode).toBe(400);
  });

  it('returns all identifiers on creation, lookup and listing', async () => {
    const orders = controller();
    const created = response();
    await orders.createOrder(request(input), created.res);
    expect(created.result.statusCode).toBe(201);
    const { id } = created.result.body as { id: string };
    const found = response();
    await orders.getOrderById(request({}, id), found.res);
    expect(found.result.body).toEqual({ id, ...input });

    const listed = response();
    await orders.listOrders(request(), listed.res);
    expect(listed.result.body).toEqual([{ id, ...input }]);
  });
});
