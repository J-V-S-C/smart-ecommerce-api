import { Client } from 'pg';

const base = process.argv[2];
if (!base) throw new Error('Provide the production container base URL');

for (const path of ['/health', '/docs/', '/openapi.json', '/products/search?name=mouse']) {
  const response = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(10000) });
  if (!response.ok)
    throw new Error(`Production smoke test failed: ${path} returned ${response.status}`);
  if (path === '/health' && (await response.json()).status !== 'ok') {
    throw new Error('Production database health check failed');
  }
}
const invalid = await fetch(`${base}/products/search?limit=0`);
if (invalid.status !== 400)
  throw new Error('Production search validation did not reject an invalid limit');

async function request(path, method, body, expectedStatus) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (response.status !== expectedStatus) {
    throw new Error(`Production smoke test failed: ${method} ${path} returned ${response.status}`);
  }
  return response.json();
}

const seller = await request(
  '/sellers',
  'POST',
  {
    name: 'Smoke Store',
    email: 'smoke-store@example.com',
    password: 'test-password',
  },
  201,
);
const buyer = await request(
  '/buyers',
  'POST',
  {
    name: 'Smoke Buyer',
    email: 'smoke-buyer@example.com',
    password: 'test-password',
  },
  201,
);
const product = await request(
  '/products',
  'POST',
  {
    sellerId: seller.id,
    name: 'Smoke Mouse',
    description: 'Wireless',
    category: 'Peripherals',
    price: 100,
    stockQuantity: 1,
  },
  201,
);
await request(`/products/${product.id}/publish`, 'PATCH', {}, 200);

// Fund only the newly created smoke-test buyer in this disposable test database.
if (!process.env.TEST_DATABASE_URL)
  throw new Error('TEST_DATABASE_URL is required for the smoke test');
const database = new Client({ connectionString: process.env.TEST_DATABASE_URL });
await database.connect();
try {
  await database.query('UPDATE "Buyer" SET balance = 100 WHERE id = $1', [buyer.id]);
} finally {
  await database.end();
}
await request(
  '/orders',
  'POST',
  {
    buyer_id: buyer.id,
    seller_id: seller.id,
    product_ids: [product.id],
  },
  201,
);
const stock = await (await fetch(`${base}/products/${product.id}`)).json();
const account = await (await fetch(`${base}/buyers/${buyer.id}`)).json();
if (stock.stockQuantity !== 0 || account.balance !== 0) {
  throw new Error('Production purchase did not update stock and buyer balance');
}
console.log('Production image smoke tests passed');
