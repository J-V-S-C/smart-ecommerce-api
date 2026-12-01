import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';

const ids = {
  product: 'a1b2c3d4-1111-4111-8111-111111111111',
  buyer: 'a1b2c3d4-2222-4222-8222-222222222222',
  seller: 'a1b2c3d4-3333-4333-8333-333333333333',
  order: 'a1b2c3d4-4444-4444-8444-444444444444',
};

const productInput = {
  sellerId: ids.seller,
  name: 'Aurora Laptop 14',
  description: 'Laptop with 16 GB RAM and a 512 GB SSD.',
  category: 'Laptops',
  price: 349990,
  stockQuantity: 10,
  brand: 'Aurora',
  imageURLs: ['https://example.com/notebook.jpg'],
};
const buyerInput = {
  name: 'Marina Silva',
  email: 'marina@example.com',
  password: 'example-password-123',
};
const sellerInput = {
  name: 'Aurora Store',
  email: 'store@example.com',
  password: 'example-password-123',
};
const orderInput = {
  buyer_id: ids.buyer,
  seller_id: ids.seller,
  product_ids: [ids.product],
};

const uuid = { type: 'string', format: 'uuid' };
const money = {
  type: 'integer',
  maximum: MAX_MONEY_CENTS,
  description: 'Amount in integer cents: 1000 represents 10.00.',
};
const productProperties = {
  name: { type: 'string', minLength: 1 },
  description: { type: 'string' },
  category: { type: 'string', minLength: 1 },
  price: { ...money, minimum: 0, exclusiveMinimum: true },
  stockQuantity: {
    type: 'integer',
    minimum: 0,
    maximum: 2_147_483_647,
    default: 0,
    description: 'Number of available product units.',
  },
  isPublished: {
    type: 'boolean',
    default: false,
    description: 'Products are created as drafts. Publish or unpublish using PATCH.',
  },
  imageURLs: {
    type: 'array',
    items: { type: 'string', format: 'uri' },
    default: [],
  },
  brand: { type: 'string', default: '' },
  sellerId: uuid,
};
const buyerProperties = {
  name: { type: 'string', minLength: 1 },
  email: { type: 'string', format: 'email' },
  password: { type: 'string', minLength: 8, writeOnly: true },
};
const buyerUpdateProperties = { name: buyerProperties.name, email: buyerProperties.email };
const { sellerId: _sellerIdProperty, ...productUpdateProperties } = productProperties;
const buyerResponseProperties = {
  name: buyerProperties.name,
  balance: { ...money, minimum: 0 },
};
const sellerProperties = {
  name: { type: 'string', minLength: 1 },
  email: { type: 'string', format: 'email' },
  password: { type: 'string', minLength: 8, writeOnly: true },
  product_ids: {
    type: 'array',
    items: uuid,
    default: [],
    description: 'IDs of products owned by the seller; read-only.',
  },
};
const orderProperties = {
  buyer_id: uuid,
  seller_id: uuid,
  product_ids: { type: 'array', items: uuid, minItems: 1 },
};

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object, example?: unknown) => ({
  'application/json': { schema, ...(example !== undefined && { example }) },
});
const body = (name: string, example: unknown) => ({
  required: true,
  content: json(ref(name), example),
});
const validation = {
  description: 'Invalid parameter or request body.',
  content: json({
    oneOf: [
      ref('ValidationError'),
      {
        type: 'object',
        required: ['code', 'message'],
        properties: {
          code: { type: 'string', enum: ['VALIDATION_ERROR'] },
          message: { type: 'string' },
        },
      },
    ],
  }),
};
const notFound = {
  description: 'Record not found.',
  content: {
    'text/plain': { schema: { type: 'string' }, example: 'Not Found' },
  },
};
const conflict = {
  description: 'Conflicting data, concurrent transaction, or insufficient purchase balance.',
  content: json(
    {
      type: 'object',
      required: ['code', 'message'],
      properties: {
        code: { type: 'string', enum: ['CONFLICT', 'INSUFFICIENT_BALANCE_ERROR'] },
        message: { type: 'string' },
      },
    },
    {
      code: 'INSUFFICIENT_BALANCE_ERROR',
      message: 'You have insufficient balance to perform this operation.',
    },
  ),
};
const internalError = {
  description: 'Internal server error.',
};

function crud(
  path: string,
  name: string,
  tag: string,
  id: string,
  input: object,
  output: object,
  update: object,
  mutable = true,
) {
  const record = {
    description: 'Record retrieved or updated.',
    content: json(ref(name), output),
  };
  const parameters = [
    {
      name: 'id',
      in: 'path',
      required: true,
      schema: uuid,
      example: id,
      description: 'Use the ID returned when creating the record.',
    },
  ];
  return {
    [path]: {
      get: {
        tags: [tag],
        summary: `List ${tag.toLowerCase()}`,
        responses: {
          200: {
            description: 'Records, or an empty array when no records exist.',
            content: json({ type: 'array', items: ref(name) }, [output]),
          },
          500: internalError,
        },
      },
      post: {
        tags: [tag],
        summary: `Create ${name}`,
        requestBody: body(`${name}Input`, input),
        responses: {
          201: {
            description: 'Server-generated ID.',
            content: json(ref('Created'), { id }),
          },
          400: validation,
          409: conflict,
          500: internalError,
        },
      },
    },
    [`${path}/{id}`]: {
      parameters,
      get: {
        tags: [tag],
        summary: `Get ${name}`,
        responses: {
          200: record,
          400: validation,
          404: notFound,
          500: internalError,
        },
      },
      ...(mutable
        ? {
            patch: {
              tags: [tag],
              summary: `Update ${name}`,
              description: 'Provide at least one editable field.',
              requestBody: body(`${name}Update`, update),
              responses: {
                200: record,
                400: validation,
                404: notFound,
                409: conflict,
                500: internalError,
              },
            },
            delete: {
              tags: [tag],
              summary: `Delete ${name}`,
              responses: {
                204: {
                  description: 'Record deleted; no response body.',
                },
                400: validation,
                404: notFound,
                409: conflict,
                500: internalError,
              },
            },
          }
        : {}),
    },
  };
}

function schemas(
  name: string,
  properties: object,
  required: string[],
  example: object,
  responseProperties = properties,
  mutable = true,
) {
  return {
    [`${name}Input`]: { type: 'object', properties, required, example },
    ...(mutable ? { [`${name}Update`]: { type: 'object', properties, minProperties: 1 } } : {}),
    [name]: {
      type: 'object',
      properties: { id: uuid, ...responseProperties },
      required: ['id', ...Object.keys(responseProperties)],
    },
  };
}

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Commerce Copilot API',
    version: '1.0.0',
    description:
      'Product, buyer, seller, order, and AI catalog search API. Create a seller before creating products and use the returned IDs for orders. Examples use fictional data.',
  },
  servers: [{ url: '/', description: 'Same server as the documentation UI' }],
  tags: ['Products', 'Buyers', 'Sellers', 'Orders', 'AI', 'Health'].map((name) => ({ name })),
  paths: {
    ...crud(
      '/products',
      'Product',
      'Products',
      ids.product,
      productInput,
      { id: ids.product, ...productInput, isPublished: false },
      { price: 329990 },
    ),
    ...crud(
      '/buyers',
      'Buyer',
      'Buyers',
      ids.buyer,
      buyerInput,
      { id: ids.buyer, name: buyerInput.name, balance: 0 },
      { name: 'Marina Smith' },
    ),
    ...crud(
      '/sellers',
      'Seller',
      'Sellers',
      ids.seller,
      sellerInput,
      {
        id: ids.seller,
        name: sellerInput.name,
        email: sellerInput.email,
        product_ids: [],
      },
      { name: 'Aurora Official Store' },
    ),
    ...crud(
      '/orders',
      'Order',
      'Orders',
      ids.order,
      orderInput,
      { id: ids.order, ...orderInput },
      {},
      false,
    ),
    '/products/search': {
      get: {
        tags: ['Products'],
        summary: 'Search products by relevance',
        description:
          'Search published products with separate name, brand, description, and category constraints. Each supplied constraint must match its own field. Brand uses complete words; name, description, and category also support prefixes of at least 3 characters. Query provides optional broad text matching. Weights are name 8, brand 4, category 3, and description 1; prefixes receive half weight. English connecting words are ignored. Relevance always ranks first; optional price or name sorting applies to equally relevant results. Limits apply after filtering and ranking.',
        parameters: [
          {
            name: 'query',
            in: 'query',
            description:
              'Search terms across product name, brand, category, and description. Partial matches are included.',
            schema: { type: 'string' },
            example: 'notebook',
          },
          {
            name: 'name',
            in: 'query',
            description:
              'Required product name or type; all meaningful terms must match the name field.',
            schema: { type: 'string' },
            example: 'mouse',
          },
          {
            name: 'brand',
            in: 'query',
            description: 'Required complete brand words, matched only in the brand field.',
            schema: { type: 'string' },
            example: 'Logitech',
          },
          {
            name: 'description',
            in: 'query',
            description:
              'Required features; all meaningful terms must match the description field.',
            schema: { type: 'string' },
            example: 'wireless',
          },
          {
            name: 'category',
            in: 'query',
            description:
              'Required category filter: every meaningful term must match a category word or prefix.',
            schema: { type: 'string' },
            example: 'Laptops',
          },
          {
            name: 'sortBy',
            in: 'query',
            description:
              'Optional ordering among equally relevant products. Relevance always ranks first.',
            schema: {
              type: 'string',
              enum: ['name', 'price'],
            },
          },
          {
            name: 'sortOrder',
            in: 'query',
            description: 'Defaults to asc for the requested secondary name or price ordering.',
            schema: { type: 'string', enum: ['asc', 'desc'] },
          },
          {
            name: 'limit',
            in: 'query',
            schema: { type: 'integer', minimum: 1, maximum: 100 },
            example: 10,
          },
        ],
        responses: {
          200: {
            description: 'Products found.',
            content: json({ type: 'array', items: ref('Product') }),
          },
          400: validation,
          500: internalError,
        },
      },
    },
    ...Object.fromEntries(
      ['publish', 'unpublish'].map((action) => [
        `/products/{id}/${action}`,
        {
          patch: {
            tags: ['Products'],
            summary: action === 'publish' ? 'Publish product' : 'Unpublish product',
            description:
              'Update product publication. Drafts are excluded from search and remain available through administrative reads.',
            parameters: [
              {
                name: 'id',
                in: 'path',
                required: true,
                schema: uuid,
                example: ids.product,
              },
            ],
            responses: {
              200: {
                description: 'Product updated.',
                content: json(ref('Product')),
              },
              400: validation,
              404: notFound,
              500: internalError,
            },
          },
        },
      ]),
    ),
    '/ai': {
      post: {
        tags: ['AI'],
        summary: 'Search products using natural language',
        description:
          'Uses Gemini to generate English catalog search terms. Requires GEMINI_API_KEY.',
        requestBody: {
          required: true,
          content: json(
            {
              type: 'object',
              required: ['input'],
              properties: { input: { type: 'string', minLength: 1 } },
            },
            {
              input: 'Show the 3 cheapest laptops in the Laptops category',
            },
          ),
        },
        responses: {
          200: {
            description: 'Products found, or an empty array when nothing matches.',
            content: json(
              {
                type: 'array',
                items: {
                  type: 'object',
                  required: ['name', 'price'],
                  properties: {
                    name: { type: 'string' },
                    price: { type: 'string' },
                  },
                },
              },
              [{ name: 'Aurora Laptop 14', price: '$ 3499.90' }],
            ),
          },
          400: validation,
          500: internalError,
        },
      },
    },
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Check PostgreSQL connectivity',
        responses: {
          200: {
            description: 'Database available.',
            content: json(
              {
                type: 'object',
                properties: { status: { type: 'string', enum: ['ok'] } },
                required: ['status'],
              },
              { status: 'ok' },
            ),
          },
          503: {
            description: 'Database unavailable.',
            content: json(
              {
                type: 'object',
                properties: { status: { type: 'string', enum: ['unhealthy'] } },
                required: ['status'],
              },
              { status: 'unhealthy' },
            ),
          },
        },
      },
    },
  },
  components: {
    schemas: {
      ...schemas(
        'Product',
        productProperties,
        ['name', 'description', 'category', 'price', 'sellerId'],
        productInput,
      ),
      ...schemas(
        'Buyer',
        buyerProperties,
        ['name', 'email', 'password'],
        buyerInput,
        buyerResponseProperties,
      ),
      BuyerUpdate: {
        type: 'object',
        properties: buyerUpdateProperties,
        minProperties: 1,
        additionalProperties: false,
      },
      ...schemas('Seller', sellerProperties, ['name', 'email', 'password'], sellerInput, {
        name: sellerProperties.name,
        email: { type: 'string', format: 'email' },
        product_ids: sellerProperties.product_ids,
      }),
      ProductUpdate: {
        type: 'object',
        properties: productUpdateProperties,
        minProperties: 1,
        additionalProperties: false,
      },
      SellerInput: {
        type: 'object',
        required: ['name', 'email', 'password'],
        example: sellerInput,
        properties: {
          name: sellerProperties.name,
          email: sellerProperties.email,
          password: sellerProperties.password,
        },
        additionalProperties: false,
      },
      SellerUpdate: {
        type: 'object',
        minProperties: 1,
        additionalProperties: false,
        properties: {
          name: sellerProperties.name,
          email: sellerProperties.email,
          password: sellerProperties.password,
          oldPassword: {
            type: 'string',
            minLength: 1,
            writeOnly: true,
            description: 'Required when changing password; must match the current password.',
          },
        },
      },
      ...schemas(
        'Order',
        orderProperties,
        ['buyer_id', 'seller_id', 'product_ids'],
        orderInput,
        orderProperties,
        false,
      ),
      Created: { type: 'object', properties: { id: uuid }, required: ['id'] },
      ValidationError: {
        type: 'object',
        required: ['errors'],
        properties: {
          errors: {
            type: 'array',
            items: {
              type: 'object',
              required: ['code', 'path', 'message'],
              additionalProperties: true,
              properties: {
                code: { type: 'string' },
                path: {
                  type: 'array',
                  items: { oneOf: [{ type: 'string' }, { type: 'integer' }] },
                },
                message: { type: 'string' },
              },
            },
          },
        },
        example: {
          errors: [
            {
              origin: 'string',
              code: 'too_small',
              minimum: 1,
              inclusive: true,
              path: ['name'],
              message: 'Too small: expected string to have >=1 characters',
            },
          ],
        },
      },
    },
  },
};
