import { Router } from 'express';
import type { PrismaClient } from '@/generated/prisma/client';
import { ProductService } from '@/application/services/product.service';
import { AIService } from '@/application/services/ai.service';
import { BuyerService } from '@/application/services/buyer.service';
import { SellerService } from '@/application/services/seller.service';
import { OrderService } from '@/application/services/order.service';
import { ProductController } from '@/infra/http/controllers/product.controller';
import { AIController } from '@/infra/http/controllers/ai.controller';
import { BuyerController } from '@/infra/http/controllers/buyer.controller';
import { SellerController } from '@/infra/http/controllers/seller.controller';
import { OrderController } from '@/infra/http/controllers/order.controller';
import { PrismaProductRepository } from '@/infra/prisma/repositories/prisma-product.repository';
import { PrismaBuyerRepository } from '@/infra/prisma/repositories/prisma-buyer.repository';
import { PrismaSellerRepository } from '@/infra/prisma/repositories/prisma-seller.repository';
import { PrismaOrderRepository } from '@/infra/prisma/repositories/prisma-order.repository';
import { createProductRouter } from '@/infra/http/routes/product.routes';
import { createAIRouter } from '@/infra/http/routes/ai.routes';
import { createBuyerRouter } from '@/infra/http/routes/buyer.routes';
import { createSellerRouter } from '@/infra/http/routes/seller.routes';
import { createOrderRouter } from '@/infra/http/routes/order.routes';

export function createRouter(prisma: PrismaClient): Router {
  const router = Router();
  const productRepository = new PrismaProductRepository(prisma);
  const buyerRepository = new PrismaBuyerRepository(prisma);
  const sellerRepository = new PrismaSellerRepository(prisma);
  const orderRepository = new PrismaOrderRepository(prisma);

  router.use('/products', createProductRouter(new ProductController(new ProductService(productRepository))));
  router.use('/ai', createAIRouter(new AIController(new AIService(productRepository))));
  router.use('/buyers', createBuyerRouter(new BuyerController(new BuyerService(buyerRepository))));
  router.use('/sellers', createSellerRouter(new SellerController(new SellerService(sellerRepository))));
  router.use('/orders', createOrderRouter(new OrderController(new OrderService(
    orderRepository, buyerRepository, sellerRepository, productRepository,
  ))));

  return router;
}
