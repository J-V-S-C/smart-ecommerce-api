import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@/generated/prisma/client';
import { createApp } from '@/infra/composition/create-app';

const { interaction } = vi.hoisted(() => ({ interaction: vi.fn() }));
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    interactions = { create: interaction };
  },
}));
let server: Server;
beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test-placeholder');
  interaction.mockReset();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  if (server?.listening)
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
});
async function start(prisma: object) {
  server = createApp(prisma as PrismaClient).listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('HTTP health and AI boundary integration', () => {
  it('reports both healthy and unavailable database states', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ value: 1 }])
      .mockRejectedValueOnce(new Error('Unavailable'));
    const base = await start({ $queryRaw: query });
    const healthy = await fetch(`${base}/health`);
    expect(healthy.status).toBe(200);
    expect(await healthy.json()).toEqual({ status: 'ok' });
    const unhealthy = await fetch(`${base}/health`);
    expect(unhealthy.status).toBe(503);
    expect(await unhealthy.json()).toEqual({ status: 'unhealthy' });
  });
  it('rejects invalid AI inputs before invoking the provider', async () => {
    const base = await start({});
    for (const body of [{}, { input: '' }, { input: 12 }]) {
      const response = await fetch(`${base}/ai`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(400);
    }
    expect(interaction).not.toHaveBeenCalled();
  });
  it('returns authoritative catalog data through the AI route with a simulated provider response', async () => {
    const row = {
      id: 'product',
      name: 'Mouse',
      description: 'Wireless',
      category: 'Accessories',
      price: 105,
      stockQuantity: 2,
      isPublished: true,
      imageURLs: [],
      brand: 'Aurora',
      sellerId: 'seller',
    };
    const findMany = vi.fn().mockResolvedValue([row]);
    const base = await start({ product: { findMany } });
    interaction.mockResolvedValueOnce({
      steps: [
        { type: 'text', text: 'Preparing' },
        { type: 'function_call', name: 'other' },
        { type: 'function_call', name: 'searchProducts', arguments: { name: 'mouse' } },
      ],
    });
    const response = await fetch(`${base}/ai`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: 'Find a mouse' }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([{ name: row.name, price: '$ 1.05' }]);
    expect(findMany).toHaveBeenCalledWith({ where: { isPublished: true } });
  });
});
