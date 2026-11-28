import { Router } from 'express';
import type { PrismaClient } from '../../../generated/prisma/client';
import { ProductService } from '../../../application/services/product.service';
import { AIService } from '../../../application/services/ai.service';
import { BuyerService } from '../../../application/services/buyer.service';
import { SellerService } from '../../../application/services/seller.service';
import { OrderService } from '../../../application/services/order.service';
import { ProductController } from '../../controllers/product.controller';
import { AIController } from '../../controllers/ai.controller';
import { BuyerController } from '../../controllers/buyer.controller';
import { SellerController } from '../../controllers/seller.controller';
import { OrderController } from '../../controllers/order.controller';
import { PrismaProductRepository } from '../../repositories/prisma-product.repository';
import { PrismaBuyerRepository } from '../../repositories/prisma-buyer.repository';
import { PrismaSellerRepository } from '../../repositories/prisma-seller.repository';
import { PrismaOrderRepository } from '../../repositories/prisma-order.repository';
import { createProductRouter } from './product.routes';
import { createAIRouter } from './ai.routes';
import { createBuyerRouter } from './buyer.routes';
import { createSellerRouter } from './seller.routes';
import { createOrderRouter } from './order.routes';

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
