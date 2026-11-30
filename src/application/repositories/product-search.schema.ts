import { z } from 'zod';

export const productSearchSchema = z.strictObject({
  query: z.string().optional(),
  name: z.string().optional(),
  brand: z.string().optional(),
  description: z.string().optional(),
  category: z.string().optional(),
  sortBy: z.enum(['name', 'price']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});
