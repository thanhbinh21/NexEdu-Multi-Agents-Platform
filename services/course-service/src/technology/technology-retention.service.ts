import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';

export interface CleanupResult {
  deletedRejected: number;
  deletedEvents: number;
  deletedStaleRepos: number;
  deletedFailures: number;
  totalDeleted: number;
  dryRun: boolean;
}

@Injectable()
export class TechnologyRetentionService {
  private readonly logger = new Logger(TechnologyRetentionService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async scheduledCleanup(): Promise<void> {
    const isEnabled = process.env.TECH_RADAR_ENABLED !== 'false';
    if (!isEnabled) return;
    try {
      const result = await this.cleanup({ dryRun: false });
      this.logger.log(`Scheduled technology retention cleanup completed: ${JSON.stringify(result)}`);
    } catch (error) {
      this.logger.warn(`Scheduled retention cleanup failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  async cleanup(options: { dryRun?: boolean; now?: Date } = {}): Promise<CleanupResult> {
    const dryRun = Boolean(options.dryRun);
    const now = options.now ?? new Date();

    const itemRetentionDays = Number(process.env.TECH_RADAR_ITEM_RETENTION_DAYS || 30);
    const rejectedRetentionDays = Number(process.env.TECH_RADAR_REJECTED_RETENTION_DAYS || 7);
    const failureRetentionDays = Number(process.env.TECH_RADAR_FAILURE_RETENTION_DAYS || 7);
    const repoStaleRetentionDays = Number(process.env.TECH_RADAR_REPO_STALE_RETENTION_DAYS || 14);
    const batchSize = Number(process.env.TECH_RADAR_CLEANUP_BATCH_SIZE || 200);

    const eventThreshold = new Date(now.getTime() - itemRetentionDays * 86_400_000);
    const rejectedThreshold = new Date(now.getTime() - rejectedRetentionDays * 86_400_000);
    const failureThreshold = new Date(now.getTime() - failureRetentionDays * 86_400_000);
    const repoStaleThreshold = new Date(now.getTime() - repoStaleRetentionDays * 86_400_000);

    // 1. Rejected items beyond retention
    const rejectedFilter = {
      status: 'REJECTED',
      updatedAt: { lt: rejectedThreshold },
    };

    // 2. Failed temporary ingestion items
    const failureFilter = {
      status: 'DRAFT',
      ingestionError: { not: null },
      updatedAt: { lt: failureThreshold },
    };

    // 3. Expired events (ARTICLE, MODEL_RELEASE, LIBRARY_RELEASE, PAPER) by publishedAt
    // Excludes EDITORIAL items, items mapped to learning units, or items with an owner
    const eventFilter = {
      contentType: 'INGESTED',
      ownerId: null,
      itemType: { in: ['ARTICLE', 'MODEL_RELEASE', 'LIBRARY_RELEASE', 'PAPER'] },
      publishedAt: { lt: eventThreshold },
      learningUnitIds: { equals: [] },
    };

    // 4. Stale repositories/tools by lastSeenAt (NOT publishedAt!)
    const staleRepoFilter = {
      contentType: 'INGESTED',
      ownerId: null,
      itemType: { in: ['REPOSITORY', 'TOOL'] },
      lastSeenAt: { lt: repoStaleThreshold },
      learningUnitIds: { equals: [] },
    };

    if (dryRun) {
      const [deletedRejected, deletedFailures, deletedEvents, deletedStaleRepos] = await Promise.all([
        this.prisma.technologyOpportunity.count({ where: rejectedFilter as any }),
        this.prisma.technologyOpportunity.count({ where: failureFilter as any }),
        this.prisma.technologyOpportunity.count({ where: eventFilter as any }),
        this.prisma.technologyOpportunity.count({ where: staleRepoFilter as any }),
      ]);
      return {
        deletedRejected,
        deletedFailures,
        deletedEvents,
        deletedStaleRepos,
        totalDeleted: deletedRejected + deletedFailures + deletedEvents + deletedStaleRepos,
        dryRun: true,
      };
    }

    // Execute batch deletions to avoid locking database
    const deletedRejected = await this.batchDelete(rejectedFilter, batchSize);
    const deletedFailures = await this.batchDelete(failureFilter, batchSize);
    const deletedEvents = await this.batchDelete(eventFilter, batchSize);
    const deletedStaleRepos = await this.batchDelete(staleRepoFilter, batchSize);

    const totalDeleted = deletedRejected + deletedFailures + deletedEvents + deletedStaleRepos;
    this.logger.log(`Technology retention cleanup: deleted ${totalDeleted} records`);

    return {
      deletedRejected,
      deletedFailures,
      deletedEvents,
      deletedStaleRepos,
      totalDeleted,
      dryRun: false,
    };
  }

  private async batchDelete(where: Record<string, unknown>, batchSize: number): Promise<number> {
    let total = 0;
    const maxLoops = 50; // Safety cap
    for (let loop = 0; loop < maxLoops; loop += 1) {
      const items = await this.prisma.technologyOpportunity.findMany({
        where: where as any,
        select: { id: true },
        take: batchSize,
      });
      if (items.length === 0) break;

      const ids = items.map((item) => item.id);
      const deleted = await this.prisma.technologyOpportunity.deleteMany({
        where: { id: { in: ids } },
      });
      total += deleted.count;
      if (items.length < batchSize) break;
    }
    return total;
  }
}
