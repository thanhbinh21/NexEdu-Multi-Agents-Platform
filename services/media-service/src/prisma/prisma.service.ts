import { Injectable, OnModuleInit, OnApplicationShutdown } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma/index.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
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

  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
