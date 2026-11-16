import { Injectable, OnModuleInit, OnApplicationShutdown } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma';
import { createAuthPrismaAdapter } from '../lib/prisma-adapter';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  constructor() {
    super({
      adapter: createAuthPrismaAdapter(),
      // Prisma's development query/error logs can include bind values such as email addresses and OTP digests.
      log: [],
    });
  }
  async onModuleInit() {
    await this.$connect().catch(() => {
      console.warn({ errorCode: 'AUTH_DATABASE_CONNECT_FAILED' }, 'Initial database connection deferred');
    });
  }
  async onApplicationShutdown() { await this.$disconnect(); }
}
