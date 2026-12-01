import { Router } from 'express';
import { AIService } from '@/application/services/ai.service';
import { BuyerService } from '@/application/services/buyer.service';
import { OrderService } from '@/application/services/order.service';
import { ProductService } from '@/application/services/product.service';
import { SellerService } from '@/application/services/seller.service';
import type { PrismaClient } from '@/generated/prisma/client';
import { AIController } from '@/infra/http/controllers/ai.controller';
import { BuyerController } from '@/infra/http/controllers/buyer.controller';
import { OrderController } from '@/infra/http/controllers/order.controller';
import { ProductController } from '@/infra/http/controllers/product.controller';
import { SellerController } from '@/infra/http/controllers/seller.controller';
import { createAIRouter } from '@/infra/http/routes/ai.routes';
import { createBuyerRouter } from '@/infra/http/routes/buyer.routes';
import { createOrderRouter } from '@/infra/http/routes/order.routes';
import { createProductRouter } from '@/infra/http/routes/product.routes';
import { createSellerRouter } from '@/infra/http/routes/seller.routes';
import { PrismaBuyerRepository } from '@/infra/prisma/repositories/buyer.repository';
import { PrismaOrderRepository } from '@/infra/prisma/repositories/order.repository';
import { PrismaProductRepository } from '@/infra/prisma/repositories/product.repository';
import { PrismaSellerRepository } from '@/infra/prisma/repositories/seller.repository';
import { PrismaPurchaseTransaction } from '@/infra/prisma/transactions';

export function createRouter(prisma: PrismaClient): Router {
  const router = Router();
  const productRepository = new PrismaProductRepository(prisma);
  const buyerRepository = new PrismaBuyerRepository(prisma);
  const sellerRepository = new PrismaSellerRepository(prisma);
  const orderRepository = new PrismaOrderRepository(prisma);
  const purchaseTransaction = new PrismaPurchaseTransaction(prisma);

  router.use(
    '/products',
    createProductRouter(
      new ProductController(new ProductService(productRepository, sellerRepository)),
    ),
  );
  router.use('/ai', createAIRouter(new AIController(new AIService(productRepository))));
  router.use('/buyers', createBuyerRouter(new BuyerController(new BuyerService(buyerRepository))));
  router.use(
    '/sellers',
    createSellerRouter(new SellerController(new SellerService(sellerRepository))),
  );
  router.use(
    '/orders',
    createOrderRouter(new OrderController(new OrderService(orderRepository, purchaseTransaction))),
  );

  return router;
}
