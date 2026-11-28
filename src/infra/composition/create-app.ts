import express from 'express';
import type { PrismaClient } from '@/generated/prisma/client';

import { setupSwagger } from '@/infra/http/swagger';
import { errorHandler } from '@/infra/http/middlewares/error-handler';
import { createRouter } from '@/infra/http/routes/router';

export function createApp(prisma: PrismaClient): express.Express {
  const app = express();
  app.use(express.json());
  setupSwagger(app);

  app.get('/health', async (_request, response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      response.status(200).json({ status: 'ok' });
    } catch {
      response.status(503).json({ status: 'unhealthy' });
    }
  });

  app.use(createRouter(prisma));
  app.use(errorHandler);

  return app;
}
