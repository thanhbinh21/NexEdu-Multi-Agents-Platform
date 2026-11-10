import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { TECHNOLOGY_ADMISSION_DAYS, TECHNOLOGY_REPOSITORY_RECENCY_DAYS } from './feed-policy.js';

const DAY_MS = 86_400_000;
const CLEANUP_BATCH_SIZE = 100;
const MAX_CLEANUP_BATCHES = 10;

export interface CleanupResult {
  wouldArchiveEvents: number;
  wouldArchiveStaleRepos: number;
  archivedEvents: number;
  archivedStaleRepos: number;
  totalWouldArchive: number;
  totalArchived: number;
  dryRun: boolean;
  applied: boolean;
  reason?: 'RETENTION_GATE_DISABLED';
}

@Injectable()
export class TechnologyRetentionService implements OnModuleDestroy {
  private readonly logger = new Logger(TechnologyRetentionService.name);
  private readonly scheduledCleanups = new Set<Promise<void>>();
  private stopping = false;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    await Promise.allSettled(this.scheduledCleanups);
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  scheduledCleanup(): Promise<void> {
    if (this.stopping) return Promise.resolve();
    const mutationEnabled = process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED === 'true';
    const cleanup = this.cleanup({ dryRun: !mutationEnabled })
      .then((result) => this.logger.log(`Technology retention assessment completed: ${JSON.stringify(result)}`))
      .catch(() => {
        this.logger.warn({ errorCode: 'TECHNOLOGY_RETENTION_FAILED', traceId: randomUUID() }, 'Scheduled technology retention assessment failed');
      });
    this.scheduledCleanups.add(cleanup);
    return cleanup.finally(() => this.scheduledCleanups.delete(cleanup));
  }

  async cleanup(options: { dryRun?: boolean; now?: Date } = {}): Promise<CleanupResult> {
    const now = options.now ?? new Date();
    const mutationRequested = options.dryRun === false;
    const mutationEnabled = process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED === 'true';
    const dryRun = !mutationRequested || !mutationEnabled;
    const eventThreshold = new Date(now.getTime() - TECHNOLOGY_ADMISSION_DAYS * DAY_MS);
    const repoThreshold = new Date(now.getTime() - TECHNOLOGY_REPOSITORY_RECENCY_DAYS * DAY_MS);
    const safeBase = {
      status: 'PUBLISHED',
      contentType: 'INGESTED',
      ownerId: null,
      isHidden: false,
      goalKeys: { equals: [] },
      conceptKeys: { equals: [] },
      learningUnitIds: { equals: [] },
      moderationActions: { none: {} },
    };
    const eventFilter = {
      ...safeBase,
      itemType: { in: ['ARTICLE', 'MODEL_RELEASE', 'LIBRARY_RELEASE', 'PAPER'] },
      publishedAt: { lt: eventThreshold },
    };
    const staleRepoFilter = {
      ...safeBase,
      itemType: { in: ['REPOSITORY', 'TOOL'] },
      lastSeenAt: { lt: repoThreshold },
    };

    const [wouldArchiveEvents, wouldArchiveStaleRepos] = await Promise.all([
      this.prisma.technologyOpportunity.count({ where: eventFilter as any }),
      this.prisma.technologyOpportunity.count({ where: staleRepoFilter as any }),
    ]);
    const result: CleanupResult = {
      wouldArchiveEvents,
      wouldArchiveStaleRepos,
      archivedEvents: 0,
      archivedStaleRepos: 0,
      totalWouldArchive: wouldArchiveEvents + wouldArchiveStaleRepos,
      totalArchived: 0,
      dryRun,
      applied: false,
      ...(mutationRequested && !mutationEnabled ? { reason: 'RETENTION_GATE_DISABLED' as const } : {}),
    };

    if (dryRun) return result;

    result.archivedEvents = await this.archiveBatches(eventFilter);
    result.archivedStaleRepos = await this.archiveBatches(staleRepoFilter);
    result.totalArchived = result.archivedEvents + result.archivedStaleRepos;
    result.applied = true;
    this.logger.log(`Technology retention archived ${result.totalArchived} unreferenced feed rows as tombstones`);
    return result;
  }

  private async archiveBatches(where: Record<string, unknown>): Promise<number> {
    let archived = 0;
    for (let batch = 0; batch < MAX_CLEANUP_BATCHES; batch += 1) {
      const candidates = await this.prisma.technologyOpportunity.findMany({
        where: where as any,
        orderBy: { publishedAt: 'asc' },
        select: { id: true },
        take: CLEANUP_BATCH_SIZE,
      });
      if (candidates.length === 0) break;

      const ids = candidates.map((candidate) => candidate.id);
      const result = await this.prisma.technologyOpportunity.updateMany({
        where: { ...where, id: { in: ids } } as any,
        data: {
          status: 'ARCHIVED',
          title: 'Cập nhật công nghệ đã được lưu trữ',
          summary: 'Mục này đã hết thời hạn hiển thị công khai.',
          displayTitle: null,
          displaySummary: null,
          sourceTitle: null,
          sourceSummary: null,
          whatItDoes: null,
          whyTrending: null,
          keyFeatures: [],
          useCases: [],
          limitations: [],
          affectedAreas: [],
          notableChanges: [],
          primaryFinding: null,
          readmeHash: null,
          aggregatedVersions: [],
          stars: null,
          starsDelta24h: null,
          starsDelta7d: null,
          forks: null,
          primaryLanguage: null,
          rankScore: 0,
          relevanceScore: 0,
          trendScore: 0,
          impactSummary: null,
          affectedAudience: null,
          learningNeed: null,
          actionLabel: null,
          actionUrl: null,
          technologyKeys: [],
          goalKeys: [],
          conceptKeys: [],
          learningUnitIds: [],
          vendor: null,
          repository: null,
          releaseType: null,
          releaseChannel: null,
          releaseGroupKey: null,
          isHidden: true,
        },
      });
      archived += result.count;
      if (candidates.length < CLEANUP_BATCH_SIZE) break;
    }
    return archived;
  }
}
