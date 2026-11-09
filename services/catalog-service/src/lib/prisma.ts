import './load-env.js';
import { randomUUID } from 'node:crypto';
import { logger } from '@lms/logger';
import { PrismaClient } from '../generated/prisma/index.js';
import { createCoursePrismaAdapter } from './prisma-adapter.js';

// Prisma Singleton — prevents "too many connections" during HMR
declare global {
  // eslint-disable-next-line no-var
  var prismaGlobal: PrismaClient | undefined;
}

const prisma: PrismaClient =
  global.prismaGlobal ??
  new PrismaClient({
    adapter: createCoursePrismaAdapter(),
    // Prisma query logs expose SQL and are a user-visible development surface.
    // Application routes log stable codes with their request trace instead.
    log: [],
  });

if (process.env.NODE_ENV !== 'production') {
  global.prismaGlobal = prisma;
}

// Neon cold-start: khoi dong truoc de giam latency request dau tien.
// Khong await — neu Neon dang sleep, service van khoi dong binh thuong.
prisma.$connect().catch(() => {
  logger.warn({ errorCode: 'COURSE_DATABASE_CONNECT_FAILED', traceId: randomUUID() }, 'Initial database connection deferred');
});

export default prisma;
