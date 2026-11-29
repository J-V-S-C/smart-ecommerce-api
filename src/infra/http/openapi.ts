import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';

const ids = {
  product: 'a1b2c3d4-1111-4111-8111-111111111111',
  buyer: 'a1b2c3d4-2222-4222-8222-222222222222',
  seller: 'a1b2c3d4-3333-4333-8333-333333333333',
  order: 'a1b2c3d4-4444-4444-8444-444444444444',
};

const productInput = {
  sellerId: ids.seller,
  name: 'Notebook Aurora 14',
  description: 'Notebook com 16 GB de RAM e SSD de 512 GB.',
  category: 'Notebooks',
  price: 349990,
  stockQuantity: 10,
  brand: 'Aurora',
  imageURLs: ['https://example.com/notebook.jpg'],
};
const buyerInput = {
  name: 'Marina Silva',
  email: 'marina@example.com',
  password: 'senha-ficticia-123',
};
const sellerInput = {
  name: 'Loja Aurora',
  email: 'loja@example.com',
  password: 'senha-ficticia-123',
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
  description: 'Valor em centavos inteiros: 1000 representa 10,00.',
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
    description: 'Quantidade de unidades disponíveis do produto.',
  },
  isPublished: {
    type: 'boolean',
    default: false,
    description:
      'Criação sempre inicia como false. Altere via PATCH ou pelas rotas publish/unpublish.',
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
    description: 'IDs dos produtos pertencentes ao vendedor; somente leitura.',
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
  description: 'Parâmetro ou corpo inválido.',
  content: json(ref('ValidationError')),
};
const notFound = {
  description: 'Registro não encontrado.',
  content: {
    'text/plain': { schema: { type: 'string' }, example: 'Not Found' },
  },
};
const insufficientBalance = {
  description: 'Saldo insuficiente para concluir a compra.',
  content: json(
    {
      type: 'object',
      required: ['code', 'message'],
      properties: {
        code: { type: 'string', enum: ['INSUFFICIENT_BALANCE_ERROR'] },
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
  description:
    'Falha interna. A aplicação ainda usa o tratamento padrão de erros do Express.',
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
    description: 'Registro encontrado ou atualizado.',
    content: json(ref(name), output),
  };
  const parameters = [
    {
      name: 'id',
      in: 'path',
      required: true,
      schema: uuid,
      example: id,
      description: 'Substitua pelo ID retornado na criação.',
    },
  ];
  return {
    [path]: {
      get: {
        tags: [tag],
        summary: `Listar ${tag.toLowerCase()}`,
        responses: {
          200: {
            description: 'Lista de registros (pode estar vazia).',
            content: json({ type: 'array', items: ref(name) }, [output]),
          },
          500: internalError,
        },
      },
      post: {
        tags: [tag],
        summary: `Criar ${name}`,
        requestBody: body(`${name}Input`, input),
        responses: {
          201: {
            description: 'ID gerado pelo servidor.',
            content: json(ref('Created'), { id }),
          },
          400: validation,
          ...(name === 'Order' ? { 409: insufficientBalance } : {}),
          500: internalError,
        },
      },
    },
    [`${path}/{id}`]: {
      parameters,
      get: {
        tags: [tag],
        summary: `Consultar ${name}`,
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
              summary: `Atualizar ${name}`,
              description: 'Envie pelo menos um dos campos editáveis deste recurso.',
              requestBody: body(`${name}Update`, update),
              responses: {
                200: record,
                400: validation,
                404: notFound,
                500: internalError,
              },
            },
            delete: {
              tags: [tag],
              summary: `Excluir ${name}`,
              responses: {
                204: {
                  description: 'Registro excluído, sem corpo de resposta.',
                },
                400: validation,
                404: notFound,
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
    ...(mutable
      ? { [`${name}Update`]: { type: 'object', properties, minProperties: 1 } }
      : {}),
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
      'API atual de produtos, compradores, vendedores, pedidos e busca por IA. Use Try it out para chamar a API real. Os exemplos são fictícios e não inserem dados automaticamente. Crie produto, comprador e vendedor primeiro e copie os IDs retornados para criar pedidos ou associar produtos a vendedores. Ainda não há autenticação. Conflitos de banco atualmente retornam 500 pelo Express.',
  },
  servers: [{ url: '/', description: 'Mesmo servidor da interface' }],
  tags: ['Produtos', 'Compradores', 'Vendedores', 'Pedidos', 'IA', 'Saúde'].map(
    (name) => ({ name }),
  ),
  paths: {
    ...crud(
      '/products',
      'Product',
      'Produtos',
      ids.product,
      productInput,
      { id: ids.product, ...productInput, isPublished: false },
      { price: 329990 },
    ),
    ...crud(
      '/buyers',
      'Buyer',
      'Compradores',
      ids.buyer,
      buyerInput,
      { id: ids.buyer, name: buyerInput.name, balance: 0 },
      { name: 'Marina Silva Atualizada' },
    ),
    ...crud(
      '/sellers',
      'Seller',
      'Vendedores',
      ids.seller,
      sellerInput,
      {
        id: ids.seller,
        name: sellerInput.name,
        email: sellerInput.email,
        product_ids: [],
      },
      { name: 'Loja Aurora Oficial' },
    ),
    ...crud(
      '/orders',
      'Order',
      'Pedidos',
      ids.order,
      orderInput,
      { id: ids.order, ...orderInput },
      {},
      false,
    ),
    '/products/search': {
      get: {
        tags: ['Produtos'],
        summary: 'Buscar produtos por nome ou categoria',
        description:
          'Ignora acentos e maiúsculas. Sem limit, retorna todos os resultados. Somente produtos publicados aparecem na busca, inclusive na busca por IA.',
        parameters: [
          {
            name: 'name',
            in: 'query',
            schema: { type: 'string' },
            example: 'notebook',
          },
          {
            name: 'category',
            in: 'query',
            schema: { type: 'string' },
            example: 'Notebooks',
          },
          {
            name: 'sortBy',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['name', 'price'],
              default: 'name',
            },
          },
          {
            name: 'sortOrder',
            in: 'query',
            schema: { type: 'string', enum: ['asc', 'desc'], default: 'asc' },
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
            description: 'Produtos encontrados.',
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
            tags: ['Produtos'],
            summary:
              action === 'publish' ? 'Publicar produto' : 'Despublicar produto',
            description:
              'Altera e persiste a publicação do produto. Produtos despublicados ficam fora das buscas, mas continuam acessíveis no CRUD.',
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
                description: 'Produto atualizado.',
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
        tags: ['IA'],
        summary: 'Buscar produtos usando linguagem natural',
        description:
          'Requer GEMINI_API_KEY válida no servidor e acesso ao Gemini. O conteúdo depende do catálogo existente.',
        requestBody: {
          required: true,
          content: json(
            {
              type: 'object',
              required: ['input'],
              properties: { input: { type: 'string', minLength: 1 } },
            },
            {
              input:
                'Mostre os 3 notebooks mais baratos da categoria Notebooks',
            },
          ),
        },
        responses: {
          200: {
            description:
              'Produtos encontrados (array vazio quando não há resultados).',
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
              [{ name: 'Notebook Aurora 14', price: '$ 3499.90' }],
            ),
          },
          400: validation,
          500: internalError,
        },
      },
    },
    '/health': {
      get: {
        tags: ['Saúde'],
        summary: 'Verificar conexão com PostgreSQL',
        responses: {
          200: {
            description: 'Banco disponível.',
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
            description: 'Banco indisponível.',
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
      ...schemas(
        'Seller',
        sellerProperties,
        ['name', 'email', 'password'],
        sellerInput,
        {
          name: sellerProperties.name,
          email: { type: 'string', format: 'email' },
          product_ids: sellerProperties.product_ids,
        },
      ),
      ProductUpdate: {
        type: 'object', properties: productUpdateProperties,
        minProperties: 1, additionalProperties: false,
      },
      SellerInput: {
        type: 'object', required: ['name', 'email', 'password'], example: sellerInput,
        properties: { name: sellerProperties.name, email: sellerProperties.email, password: sellerProperties.password },
        additionalProperties: false,
      },
      SellerUpdate: {
        type: 'object', minProperties: 1, additionalProperties: false,
        properties: {
          name: sellerProperties.name, email: sellerProperties.email,
          password: sellerProperties.password,
          oldPassword: { type: 'string', minLength: 1, writeOnly: true, description: 'Obrigatória ao informar password; deve corresponder à senha atual.' },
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
