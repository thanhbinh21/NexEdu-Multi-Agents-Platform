import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { logger } from '@lms/logger';
import { PrismaClient } from '../../generated/prisma/index.js';
import { createCoursePrismaAdapter } from '../../lib/prisma-adapter.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  constructor() {
    super({
      adapter: createCoursePrismaAdapter(),
      log: [],
    });
  }

  async onModuleInit() {
    await this.$connect().catch(() => {
      logger.warn({ errorCode: 'COURSE_DATABASE_CONNECT_FAILED', traceId: randomUUID() }, 'Initial database connection deferred');
    });
  }

  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
