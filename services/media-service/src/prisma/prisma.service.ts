import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/index.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit() {
    await this.$connect().catch((err) => {
      console.warn('[PrismaService] Prisma failed to connect to database at startup. Will retry on demand.', err);
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
