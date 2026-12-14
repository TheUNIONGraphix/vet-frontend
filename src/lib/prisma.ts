import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { vetPrisma?: PrismaClient };

export const vetPrisma = globalForPrisma.vetPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.vetPrisma = vetPrisma;
}
