import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/index.js';
import { createLearningPrismaAdapter } from '../lib/prisma-adapter.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      adapter: createLearningPrismaAdapter(),
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit() {
    try {
      await this.$connect();
    } catch (err) {
      // Neon may defer the first TLS connection on Windows; model queries
      // retry through Prisma's lazy connection path.
      console.warn('[PrismaService] Database connection deferred; will retry on demand.', err);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
