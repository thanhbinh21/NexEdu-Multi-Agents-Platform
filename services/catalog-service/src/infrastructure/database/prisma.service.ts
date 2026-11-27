import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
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
    try {
      await this.$connect();
      const [binding] = await this.$queryRaw<Array<{ ready: boolean }>>`
        SELECT to_regclass('public.creator_item_resource_proposals') IS NOT NULL
          AND to_regclass('public.roadmap_catalog_state') IS NOT NULL
          AND to_regclass('public.goal_learning_packs') IS NULL AS ready
      `;
      if (binding?.ready === true) return;
    } catch {
      // The startup boundary reports a stable failure code without DB details.
    }
    await this.$disconnect().catch(() => undefined);
    throw new Error('CATALOG_RELEASE_SCHEMA_REQUIRED');
  }

  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
