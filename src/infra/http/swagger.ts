import type { Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from '@/infra/http/openapi';

export function setupSwagger(app: Express): void {
  app.get('/openapi.json', (_request, response) => response.json(openApiDocument));
  app.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(null, {
      customSiteTitle: 'Commerce Copilot — API',
      swaggerOptions: {
        url: '/openapi.json',
        docExpansion: 'list',
        filter: true,
        validatorUrl: null,
      },
    }),
  );
}
