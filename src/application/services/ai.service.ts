import { GoogleGenAI } from '@google/genai';
import type { Product } from '@/application/domain/product';
import type { ProductRepository } from '@/application/repositories/product.repository';
import { productSearchSchema } from '@/application/repositories/product-search.schema';

interface AIInput {
  input: string;
}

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
        `Extract a product catalog search from this request: ${input}. Use searchProducts. ` +
        'The catalog is stored in English. Interpret the request and generate English search terms and category values, even when the request is in another language. Preserve brand names and model identifiers. ' +
        'Use separate fields: name for product names or types, brand for required brands, description for required features, and category for required categories. ' +
        'Each supplied field restricts matches to that field. Ignore connecting words and preserve meaningful constraints. Use query only for broad terms that cannot be assigned to a specific field; do not repeat structured terms there. ' +
        'Set category only when the user explicitly requires that category; it is a strict filter. ' +
        'Relevance always ranks results first. Price or name ordering applies within equally relevant results. Omit sortBy and sortOrder unless requested. ' +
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
              query: {
                type: 'string',
                description:
                  'Broad English search terms when no specific field applies. Do not duplicate name, brand, category, or description constraints.',
              },
              name: {
                type: 'string',
                description: 'Required product name or type, matched only against product names.',
              },
              brand: {
                type: 'string',
                description:
                  'Required brand, matched as complete words only in the brand field. Preserve its spelling.',
              },
              description: {
                type: 'string',
                description: 'Required product features, matched only against the description.',
              },
              category: {
                type: 'string',
                description: 'Strict catalog category filter, only when explicitly required.',
              },
              sortBy: {
                type: 'string',
                enum: ['name', 'price'],
                description:
                  'Optional ordering within equally relevant results. Relevance always ranks first.',
              },
              sortOrder: {
                type: 'string',
                enum: ['asc', 'desc'],
                description:
                  'Ascending or descending within equally relevant results; defaults to ascending.',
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
    if (call?.type !== 'function_call') throw new Error('AI did not request a product search');

    const options = productSearchSchema.parse(call.arguments);
    const products = await this.productRepository.searchProducts(options);

    if (products.length === 0) return [];
    return products;
  }
}
