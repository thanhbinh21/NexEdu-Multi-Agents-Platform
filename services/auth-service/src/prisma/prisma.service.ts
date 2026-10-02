import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma';
import { createAuthPrismaAdapter } from '../lib/prisma-adapter';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      adapter: createAuthPrismaAdapter(),
      log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : [],
    });
  }
  async onModuleInit() {
    await this.$connect().catch((err) => {
      console.warn('[PrismaService] Prisma failed to connect to database at startup. Will retry on demand.', err);
    });
  }
  async onModuleDestroy() { await this.$disconnect(); }
}
