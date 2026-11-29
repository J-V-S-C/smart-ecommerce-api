import { ProductPresenter } from '@/infra/http/presenters/product.presenter';
import type { ProductService } from '@/application/services/product.service';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';

const createProductSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  category: z.string().min(1),
  price: z.number().int().positive().max(MAX_MONEY_CENTS),
  stockQuantity: z.number().int().min(0).max(2_147_483_647).optional(),
  isPublished: z.boolean().optional(),
  imageURLs: z.array(z.url()).optional(),
  brand: z.string().optional(),
  sellerId: z.uuid(),
});

const getProductByIdSchema = z.object({
  id: z.uuid(),
});

const updateProductSchema = createProductSchema
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    'At least one field is required',
  );

export class ProductController {
  constructor(private productService: ProductService) {}

  async createProduct(req: Request, res: Response): Promise<Response> {
    const parsed = createProductSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ errors: parsed.error.issues });
    }

    const id = await this.productService.createProduct(parsed.data);

    return res.status(201).json({ id });
  }

  async getProductById(req: Request, res: Response): Promise<Response> {
    const parsed = getProductByIdSchema.safeParse(req.params);
    if (!parsed.success) {
      return res.status(400).json({ errors: parsed.error.issues });
    }
    const product = await this.productService.findProductById(parsed.data.id);
    return product
      ? res.status(200).json(ProductPresenter.toHTTP(product))
      : res.sendStatus(404);
  }

  async listProducts(_req: Request, res: Response): Promise<Response> {
    return res
      .status(200)
      .json(
        (await this.productService.listProducts()).map(ProductPresenter.toHTTP),
      );
  }

  async searchProducts(req: Request, res: Response): Promise<Response> {
    const parsed = z
      .object({
        name: z.string().optional(),
        category: z.string().optional(),
        sortBy: z.enum(['name', 'price']).optional(),
        sortOrder: z.enum(['asc', 'desc']).optional(),
        limit: z.coerce.number().int().min(1).max(100).optional(),
      })
      .safeParse(req.query);
    if (!parsed.success)
      return res.status(400).json({ errors: parsed.error.issues });
    return res
      .status(200)
      .json(
        (await this.productService.searchProducts(parsed.data)).map(
          ProductPresenter.toHTTP,
        ),
      );
  }

  async updateProduct(req: Request, res: Response): Promise<Response> {
    const params = getProductByIdSchema.safeParse(req.params);
    const body = updateProductSchema.safeParse(req.body);
    if (!params.success)
      return res.status(400).json({ errors: params.error.issues });
    if (!body.success)
      return res.status(400).json({ errors: body.error.issues });

    const product = await this.productService.updateProduct(
      params.data.id,
      body.data,
    );
    return product
      ? res.status(200).json(ProductPresenter.toHTTP(product))
      : res.sendStatus(404);
  }

  async publishProduct(req: Request, res: Response): Promise<Response> {
    const params = getProductByIdSchema.safeParse(req.params);
    if (!params.success)
      return res.status(400).json({ errors: params.error.issues });

    const product = await this.productService.publishProduct(params.data.id);
    return product
      ? res.status(200).json(ProductPresenter.toHTTP(product))
      : res.sendStatus(404);
  }

  async unpublishProduct(req: Request, res: Response): Promise<Response> {
    const params = getProductByIdSchema.safeParse(req.params);
    if (!params.success)
      return res.status(400).json({ errors: params.error.issues });

    const product = await this.productService.unpublishProduct(params.data.id);
    return product
      ? res.status(200).json(ProductPresenter.toHTTP(product))
      : res.sendStatus(404);
  }

  async deleteProduct(req: Request, res: Response): Promise<Response> {
    const params = getProductByIdSchema.safeParse(req.params);
    if (!params.success)
      return res.status(400).json({ errors: params.error.issues });

    const deleted = await this.productService.deleteProduct(params.data.id);
    return deleted ? res.sendStatus(204) : res.sendStatus(404);
  }
}
