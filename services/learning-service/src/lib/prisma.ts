import { PrismaClient } from '../generated/prisma/index.js';
import { createLearningPrismaAdapter } from './prisma-adapter.js';

// Singleton pattern de tranh "too many connections" trong dev (HMR)
const globalForPrisma = global as unknown as { prisma: PrismaClient };

const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    adapter: createLearningPrismaAdapter(),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
