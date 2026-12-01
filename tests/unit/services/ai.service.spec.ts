import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { Product } from '@/application/domain/product';
import { InMemoryProductRepository } from '@/application/repositories/in-memory/in-memory.product.repository';
import { AIService } from '@/application/services/ai.service';
import { searchCatalog } from '../../fixtures/search-catalog';

const createMock = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(
    class {
      interactions = { create: createMock };
    },
  ),
}));

describe('AIService', () => {
  it('executes separate model fields against a competing catalog and returns the cheapest eligible mouse', async () => {
    for (const product of searchCatalog()) await repository.create(product);
    const options = {
      name: 'mouse',
      brand: 'Logitech',
      description: 'wireless',
      category: 'peripherals',
      sortBy: 'price',
      limit: 1,
    };
    createMock.mockResolvedValueOnce({
      steps: [{ type: 'function_call', name: 'searchProducts', arguments: options }],
    });
    const search = vi.spyOn(repository, 'searchProducts');
    await expect(
      service.callAI({ input: 'Find the cheapest Logitech wireless mouse in peripherals' }),
    ).resolves.toEqual([expect.objectContaining({ id: 'mouse' })]);
    expect(search).toHaveBeenCalledWith(options);
    const properties = createMock.mock.calls[0][0].tools[0].parameters.properties;
    for (const field of ['name', 'brand', 'description', 'category', 'query'])
      expect(properties).toHaveProperty(field);
  });
  let repository: InMemoryProductRepository;
  let service: AIService;

  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    repository = new InMemoryProductRepository();
    service = new AIService(repository);
    createMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('executes catalog search arguments in the requested price order', async () => {
    await repository.create(
      new Product(
        'product-1',
        'Blue sunglasses',
        'Blue lenses',
        'accessories',
        14990,
        true,
        [],
        '',
        0,
        'seller-1',
      ),
    );
    await repository.create(
      new Product(
        'product-2',
        'Black sunglasses',
        'Black lenses',
        'accessories',
        8990,
        true,
        [],
        '',
        0,
        'seller-1',
      ),
    );
    await repository.create(
      new Product(
        'draft',
        'Draft sunglasses',
        'Unpublished',
        'accessories',
        10,
        false,
        [],
        '',
        0,
        'seller-1',
      ),
    );

    createMock.mockResolvedValueOnce({
      id: 'interaction-1',
      steps: [
        {
          type: 'function_call',
          id: 'call-1',
          name: 'searchProducts',
          arguments: {
            query: 'sunglasses',
            category: 'accessories',
            sortBy: 'price',
            sortOrder: 'asc',
          },
        },
      ],
    });

    const result = await service.callAI({
      input: 'Show the cheapest sunglasses in the accessories category',
    });

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock.mock.calls[0][0].input).toContain(
      'generate English search terms and category values',
    );
    expect(createMock.mock.calls[0][0].input).toContain(
      'Preserve brand names and model identifiers',
    );
    expect(createMock.mock.calls[0][0].tools[0].parameters.properties).toHaveProperty('query');
    expect(createMock.mock.calls[0][0].tools[0].parameters.properties).toHaveProperty('name');
    expect(result.map((product) => ({ id: product.id, price: product.price }))).toEqual([
      { id: 'product-2', price: 8990 },
      { id: 'product-1', price: 14990 },
    ]);
    expect(createMock.mock.calls[0][0].tools[0].parameters.properties.sortBy.enum).toEqual([
      'name',
      'price',
    ]);
  });

  it('ranks brand and partial matches by relevance when the model omits ordering', async () => {
    await repository.create(
      new Product(
        'description',
        'Alpha',
        'Aurora sunglasses',
        'accessories',
        100,
        true,
        [],
        '',
        0,
        'seller-1',
      ),
    );
    await repository.create(
      new Product(
        'name',
        'Sunglasses',
        'Lenses',
        'accessories',
        200,
        true,
        [],
        'Aurora',
        0,
        'seller-1',
      ),
    );
    createMock.mockResolvedValueOnce({
      steps: [
        {
          type: 'function_call',
          name: 'searchProducts',
          arguments: { query: 'sung of aurora', limit: 1 },
        },
      ],
    });
    await expect(service.callAI({ input: 'Aurora sunglasses' })).resolves.toEqual([
      expect.objectContaining({ id: 'name' }),
    ]);
  });

  it('accepts a required brand independently of product names', async () => {
    await repository.create(
      new Product(
        'brand',
        'Alpha',
        'Lenses',
        'accessories',
        100,
        true,
        [],
        'Aurora',
        0,
        'seller-1',
      ),
    );
    createMock.mockResolvedValueOnce({
      steps: [{ type: 'function_call', name: 'searchProducts', arguments: { brand: 'Aurora' } }],
    });
    await expect(service.callAI({ input: 'Aurora' })).resolves.toEqual([
      expect.objectContaining({ id: 'brand' }),
    ]);
  });

  it('honors an explicit single-result limit', async () => {
    await repository.create(
      new Product('1', 'Mouse A', 'USB', 'peripherals', 20, true, [], '', 0, 'seller-1'),
    );
    await repository.create(
      new Product('2', 'Mouse B', 'USB', 'peripherals', 30, true, [], '', 0, 'seller-1'),
    );
    createMock.mockResolvedValueOnce({
      steps: [
        {
          type: 'function_call',
          name: 'searchProducts',
          arguments: {
            query: 'mouse',
            sortBy: 'price',
            sortOrder: 'desc',
            limit: 1,
          },
        },
      ],
    });
    await expect(service.callAI({ input: 'Show the most expensive mouse' })).resolves.toEqual([
      expect.objectContaining({ id: '2', name: 'Mouse B', price: 30 }),
    ]);
  });

  it('fails before calling the provider when its key is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', undefined);
    await expect(service.callAI({ input: 'Find a mouse' })).rejects.toThrow(
      'GEMINI_API_KEY is not configured',
    );
    expect(createMock).not.toHaveBeenCalled();
  });

  it('rejects a model response that does not call the search tool', async () => {
    createMock.mockResolvedValueOnce({ steps: [] });
    await expect(service.callAI({ input: 'Find a mouse' })).rejects.toThrow(
      'AI did not request a product search',
    );
  });

  it('rejects invalid search arguments before querying the catalog', async () => {
    const search = vi.spyOn(repository, 'searchProducts');
    createMock.mockResolvedValueOnce({
      steps: [{ type: 'function_call', name: 'searchProducts', arguments: { limit: 101 } }],
    });
    await expect(service.callAI({ input: 'Find a mouse' })).rejects.toBeInstanceOf(ZodError);
    expect(search).not.toHaveBeenCalled();
  });

  it('propagates provider failures', async () => {
    const error = new Error('Provider unavailable');
    createMock.mockRejectedValueOnce(error);
    await expect(service.callAI({ input: 'Find a mouse' })).rejects.toBe(error);
  });

  it('rejects unsupported tool arguments before searching the catalog', async () => {
    const search = vi.spyOn(repository, 'searchProducts');
    createMock.mockResolvedValueOnce({
      steps: [
        { type: 'function_call', name: 'searchProducts', arguments: { manufacturer: 'mouse' } },
      ],
    });
    await expect(service.callAI({ input: 'Find a mouse' })).rejects.toBeInstanceOf(ZodError);
    expect(search).not.toHaveBeenCalled();
  });
  it('returns an empty result when the validated search has no matching products', async () => {
    createMock.mockResolvedValueOnce({
      steps: [
        { type: 'function_call', name: 'searchProducts', arguments: { name: 'unavailable' } },
      ],
    });
    await expect(service.callAI({ input: 'Find unavailable products' })).resolves.toEqual([]);
  });
});
