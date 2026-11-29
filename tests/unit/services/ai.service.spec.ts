import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Product } from '@/application/domain/product';
import { InMemoryProductRepository } from '@/application/repositories/in-memory/in-memory.product.repository';
import { AIService } from '@/application/services/ai.service';

const createMock = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(function () {
    return {
      interactions: {
        create: createMock,
      },
    };
  }),
}));

describe('AIService', () => {
  let repository: InMemoryProductRepository;
  let service: AIService;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = 'test-key';
    repository = new InMemoryProductRepository();
    service = new AIService(repository);
    createMock.mockReset();
  });

  it('returns every matching product in the requested price order', async () => {
    await repository.create(
      new Product('product-1', 'Óculos Azul', 'Lente azul', 'acessorios', 14990, true, [], '', 0, 'seller-1'),
    );
    await repository.create(new Product('product-2', 'Óculos Preto', 'Lente preta', 'acessorios', 8990, true, [], '', 0, 'seller-1'));
    await repository.create(new Product('draft', 'Óculos Rascunho', 'Não publicado', 'acessorios', 10, false, [], '', 0, 'seller-1'));

    createMock
      .mockResolvedValueOnce({
        id: 'interaction-1',
        steps: [
          {
            type: 'function_call',
            id: 'call-1',
            name: 'searchProducts',
            arguments: {
              name: 'óculos',
              category: 'acessorios',
              sortBy: 'price',
              sortOrder: 'asc',
            },
          },
        ],
      });

    const result = await service.callAI({
      input: 'Quero os óculos de sol mais baratos',
    });

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(result.map((product) => ({ id: product.id, price: product.price }))).toEqual([
      { id: 'product-2', price: 8990 },
      { id: 'product-1', price: 14990 },
    ]);
    expect(createMock.mock.calls[0][0].tools[0].parameters.properties.sortBy.enum).toEqual(['name', 'price']);
  });

  it('honors an explicit single-result limit', async () => {
    await repository.create(new Product('1', 'Mouse A', 'USB', 'peripherals', 20, true, [], '', 0, 'seller-1'));
    await repository.create(new Product('2', 'Mouse B', 'USB', 'peripherals', 30, true, [], '', 0, 'seller-1'));
    createMock.mockResolvedValueOnce({
      steps: [{ type: 'function_call', name: 'searchProducts', arguments: {
        name: 'mouse', sortBy: 'price', sortOrder: 'desc', limit: 1,
      } }],
    });
    await expect(service.callAI({ input: 'Mostre o mouse mais caro' })).resolves.toEqual([
      expect.objectContaining({ id: '2', name: 'Mouse B', price: 30 }),
    ]);
  });
});
