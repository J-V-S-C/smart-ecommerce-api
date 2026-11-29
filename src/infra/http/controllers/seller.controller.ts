import { SellerPresenter } from '@/infra/http/presenters/seller.presenter';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { SellerService } from '@/application/services/seller.service';

const idSchema = z.object({ id: z.uuid() });
const createSchema = z.object({
  name: z.string().min(1),
  email: z.email(),
  password: z.string().min(8),
}).strict();
const updateSchema = z
  .object({
    name: z.string().min(1).optional(),
    email: z.email().optional(),
    password: z.string().min(8).optional(),
    oldPassword: z.string().min(1).optional(),
  })
  .strict()
  .refine(
    (value) => value.name !== undefined || value.email !== undefined || value.password !== undefined,
    'At least one field is required',
  )
  .refine(
    (value) => value.password === undefined || value.oldPassword !== undefined,
    { message: 'Current password is required to change the password.', path: ['oldPassword'] },
  );

export class SellerController {
  constructor(private sellerService: SellerService) {}

  async createSeller(req: Request, res: Response): Promise<Response> {
    const body = createSchema.safeParse(req.body);
    if (!body.success)
      return res.status(400).json({ errors: body.error.issues });
    const id = await this.sellerService.createSeller({
      name: body.data.name,
      email: body.data.email,
      password: body.data.password,
    });
    return res.status(201).json({ id });
  }

  async getSellerById(req: Request, res: Response): Promise<Response> {
    const params = idSchema.safeParse(req.params);
    if (!params.success)
      return res.status(400).json({ errors: params.error.issues });
    const seller = await this.sellerService.findSellerById(params.data.id);
    return seller
      ? res.status(200).json(SellerPresenter.toHTTP(seller))
      : res.sendStatus(404);
  }

  async listSellers(_req: Request, res: Response): Promise<Response> {
    return res
      .status(200)
      .json(
        (await this.sellerService.listSellers()).map(SellerPresenter.toHTTP),
      );
  }

  async updateSeller(req: Request, res: Response): Promise<Response> {
    const params = idSchema.safeParse(req.params);
    const body = updateSchema.safeParse(req.body);
    if (!params.success)
      return res.status(400).json({ errors: params.error.issues });
    if (!body.success)
      return res.status(400).json({ errors: body.error.issues });
    const seller = await this.sellerService.updateSeller(params.data.id, {
      name: body.data.name,
      email: body.data.email,
      password: body.data.password,
      oldPassword: body.data.oldPassword,
    });
    return res.status(200).json(SellerPresenter.toHTTP(seller));
  }

  async deleteSeller(req: Request, res: Response): Promise<Response> {
    const params = idSchema.safeParse(req.params);
    if (!params.success)
      return res.status(400).json({ errors: params.error.issues });
    return (await this.sellerService.deleteSeller(params.data.id))
      ? res.sendStatus(204)
      : res.sendStatus(404);
  }
}
