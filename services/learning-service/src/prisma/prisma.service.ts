import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/index.js';
import { createLearningPrismaAdapter } from '../infrastructure/runtime/prisma-adapter.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnApplicationShutdown {
  constructor() {
    super({
      adapter: createLearningPrismaAdapter(),
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
