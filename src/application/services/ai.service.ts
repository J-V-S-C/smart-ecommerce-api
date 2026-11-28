import type { ProductRepository } from '@/application/repositories/product.repository';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import type { Product } from '@/application/domain/product';

interface AIInput {
  input: string;
}

const searchArguments = z.object({
  name: z.string().optional(),
  category: z.string().optional(),
  sortBy: z.enum(['name', 'price']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export class AIService {
  constructor(private productRepository: ProductRepository) {}

  async callAI({ input }: AIInput): Promise<Product[]> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    const ai = new GoogleGenAI({ apiKey });

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input:
        `Extract a product catalog search from this request: ${input}, you must identify and suggest the product name, the exact name of the product may not be always in the user's input, you must identify it, and search for a probable probable correct querie that would find that product's name or category, in the ecommerce context. Use searchProducts. ` +
        'Use only product words for name, and a category only when the user specifies one. ' +
        'Put ordering requests in sortBy and sortOrder (cheapest = price ascending, most expensive = price descending). ' +
        'Set limit only when the user explicitly asks for a number of results or a single result.',
      tools: [
        {
          type: 'function',
          name: 'searchProducts',
          description:
            'Search the catalog and return every matching product unless a result limit is requested.',
          parameters: {
            type: 'object',
            properties: {
              name: {
                type: 'string',
                description:
                  'Product name or key product terms only; omit descriptive words such as cheap.',
              },
              category: {
                type: 'string',
                description:
                  'Catalog category, only when explicitly requested.',
              },
              sortBy: {
                type: 'string',
                enum: ['name', 'price'],
                description: 'Field to sort by; defaults to name.',
              },
              sortOrder: {
                type: 'string',
                enum: ['asc', 'desc'],
                description: 'Ascending or descending; defaults to ascending.',
              },
              limit: {
                type: 'integer',
                minimum: 1,
                maximum: 100,
                description: 'Maximum results, only when explicitly requested.',
              },
            },
          },
        },
      ],
    });
    const call = interaction.steps.find(
      (step) => step.type === 'function_call' && step.name === 'searchProducts',
    );
    if (!call || call.type !== 'function_call')
      throw new Error('AI did not request a product search');

    const query = searchArguments.parse(call.arguments);
    const products = await this.productRepository.searchProducts(query);

    if (products.length === 0) return [];
    return products;
  }
}
