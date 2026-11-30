import 'dotenv/config';
import { createApp } from '@/infra/composition/create-app';
import { readPort } from '@/infra/http/server-config';
import { createPrismaClient } from '@/infra/prisma/client';

async function main(): Promise<void> {
  const port = readPort(process.env.PORT);
  const prisma = createPrismaClient();

  try {
    await prisma.$connect();
    const server = createApp(prisma).listen(port, () => {
      console.log(`Server running on http://localhost:${port}`);
    });

    const shutdown = () => {
      server.close(() => {
        void prisma.$disconnect();
      });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    console.error('Failed to connect to PostgreSQL', error);
    await prisma.$disconnect();
    process.exitCode = 1;
  }
}

void main();
