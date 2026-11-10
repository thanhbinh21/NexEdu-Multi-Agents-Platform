import crypto from 'node:crypto';
import { Controller, Get, OnModuleDestroy, Param, Patch, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import type { Request, Response } from '../../common/http.js';
import type { ApiResponse } from '@lms/types';
import { AuthGuard, RoleGuard, Roles, GOVERNANCE_POLICY_VERSION, hashEvidence } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { getCacheClient } from '@lms/cache';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { handlePrismaError } from '../../lib/prisma-errors.js';
import { checkCreatorMutationEligibility } from '../../infrastructure/clients/auth-client.js';
import { TechnologyIngestionService } from './technology-ingestion.service.js';
import {
  TECHNOLOGY_FEED_POLICY_VERSION,
  TECHNOLOGY_PUBLIC_LIMIT,
  selectPublicFeed,
} from './feed-policy.js';
import { TechnologyFeedCache } from './technology-feed-cache.js';

const httpUrl = z.string().url().refine((value) => {
  const protocol = new URL(value).protocol;
  return protocol === 'http:' || protocol === 'https:';
}, 'URL must use http or https');

const opportunitySchema = z.object({
  slug: z.string().trim().min(3).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(8).max(180),
  summary: z.string().trim().min(20).max(4000),
  sourceName: z.string().trim().min(2).max(120),
  sourceUrl: httpUrl,
  publishedAt: z.coerce.date(),
  technologyKeys: z.array(z.string().trim().min(1)).max(20).default([]),
  goalKeys: z.array(z.string().trim().min(1)).max(20).default([]),
  conceptKeys: z.array(z.string().trim().min(1)).max(30).default([]),
  learningUnitIds: z.array(z.string().uuid()).max(30).default([]),
  impactSummary: z.string().trim().min(20).max(4000),
  affectedAudience: z.string().trim().min(8).max(1200),
  learningNeed: z.string().trim().min(20).max(4000),
  actionLabel: z.string().trim().min(2).max(120).optional(),
  actionUrl: httpUrl.optional(),
  editorialLabel: z.string().trim().max(120).optional(),
});

const listQuerySchema = z.object({
  tab: z.enum(['trending', 'notable', 'latest']).transform((value) => value === 'trending' ? 'notable' : value).default('latest'),
  type: z.enum(['REPOSITORY', 'MODEL_RELEASE', 'LIBRARY_RELEASE', 'ARTICLE', 'PAPER', 'TOOL']).optional(),
  goalKey: z.string().trim().optional(),
  conceptKey: z.string().trim().optional(),
  technologyKey: z.string().trim().optional(),
  topic: z.string().trim().max(80).optional(),
  window: z.enum(['24h', '72h', '7d']).optional(),
  page: z.coerce.number().int().min(1).max(1).default(1),
  limit: z.coerce.number().int().min(1).max(TECHNOLOGY_PUBLIC_LIMIT).default(TECHNOLOGY_PUBLIC_LIMIT),
});

type OpportunityRecord = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: Date;
  itemType?: string;
  externalKey?: string | null;
  vendor?: string | null;
  repository?: string | null;
  stars?: number | null;
  starsDelta24h?: number | null;
  forks?: number | null;
  primaryLanguage?: string | null;
  rankScore?: number | null;
  starsDelta7d?: number | null;
  whatItDoes?: string | null;
  whyTrending?: string | null;
  keyFeatures?: unknown;
  releaseType?: string | null;
  releaseChannel?: string | null;
  significance?: string | null;
  affectedAreas?: unknown;
  notableChanges?: unknown;
  primaryFinding?: string | null;
  sourceTitle?: string | null;
  displayTitle?: string | null;
  sourceSummary?: string | null;
  displaySummary?: string | null;
  releaseGroupKey?: string | null;
  aggregatedVersions?: unknown;
  technologyKeys: unknown;
  goalKeys: unknown;
  conceptKeys: unknown;
  learningUnitIds: unknown;
  impactSummary: string | null;
  affectedAudience: string | null;
  learningNeed: string | null;
  useCases?: unknown;
  limitations?: unknown;
  actionLabel: string | null;
  actionUrl: string | null;
  editorialLabel: string | null;
  status: string;
  ownerId: string | null;
  contentType: string;
  sourceKind: string;
  externalId: string | null;
  canonicalUrl: string | null;
  provenance: unknown;
  lastFetchedAt: Date | null;
  lastSeenAt?: Date | null;
  isHidden: boolean;
  ingestionError: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type PublicFeedValue = {
  items: OpportunityRecord[];
  generatedAt: string;
  sourceStatus: { state: 'healthy' | 'partial' | 'stale' | 'unavailable'; enabledSources: number; failedSources: number; lastSuccessAt: string | null };
};

function jsonStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function present(record: OpportunityRecord, includeOperations = false) {
  const displayTitle = record.displayTitle || record.title;
  const displaySummary = record.displaySummary || record.whatItDoes || record.summary;
  const sourceTitle = record.sourceTitle || record.title;
  const sourceSummary = record.sourceSummary || record.summary;

  const payload = {
    id: record.id,
    slug: record.slug,
    title: displayTitle,
    displayTitle,
    sourceTitle,
    summary: displaySummary,
    displaySummary,
    sourceSummary,
    sourceName: record.sourceName,
    sourceUrl: record.sourceUrl,
    publishedAt: record.publishedAt,
    itemType: record.itemType || 'ARTICLE',
    vendor: record.vendor || null,
    repository: record.repository || null,
    stars: typeof record.stars === 'number' ? record.stars : 0,
    starsDelta24h: typeof record.starsDelta24h === 'number' ? record.starsDelta24h : 0,
    starsDelta7d: typeof record.starsDelta7d === 'number' ? record.starsDelta7d : 0,
    forks: typeof record.forks === 'number' ? record.forks : 0,
    primaryLanguage: record.primaryLanguage || null,
    whatItDoes: record.whatItDoes || null,
    whyTrending: record.itemType === 'REPOSITORY' && !((record.starsDelta24h ?? 0) > 0 || (record.starsDelta7d ?? 0) > 0)
      ? null
      : record.whyTrending || null,
    keyFeatures: jsonStringArray(record.keyFeatures),
    releaseType: record.releaseType || null,
    releaseChannel: record.releaseChannel || null,
    significance: record.significance || 'MEDIUM',
    affectedAreas: jsonStringArray(record.affectedAreas),
    aggregatedVersions: jsonStringArray(record.aggregatedVersions),
    notableChanges: jsonStringArray(record.notableChanges),
    primaryFinding: record.primaryFinding || null,
    rankScore: typeof record.rankScore === 'number' ? record.rankScore : 0,
    technologyKeys: jsonStringArray(record.technologyKeys),
    goalKeys: jsonStringArray(record.goalKeys),
    conceptKeys: jsonStringArray(record.conceptKeys),
    learningUnitIds: jsonStringArray(record.learningUnitIds),
    impactSummary: record.impactSummary,
    affectedAudience: record.affectedAudience,
    learningNeed: record.learningNeed,
    useCases: jsonStringArray(record.useCases),
    limitations: jsonStringArray(record.limitations),
    actionLabel: record.actionLabel,
    actionUrl: record.actionUrl,
    editorialLabel: record.editorialLabel,
    contentType: record.contentType,
    sourceKind: record.sourceKind,
    canonicalUrl: record.canonicalUrl,
    provenance: record.provenance,
    lastFetchedAt: record.lastFetchedAt,
    lastSeenAt: record.lastSeenAt || null,
  };
  return includeOperations
    ? {
      ...payload,
      status: record.status,
      ownerId: record.ownerId,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    }
    : payload;
}

@Controller('api/technology-opportunities')
export class TechnologyController implements OnModuleDestroy {
  private readonly feedCache = new TechnologyFeedCache<PublicFeedValue>(getCacheClient());

  constructor(private readonly prisma: PrismaService, private readonly ingestion: TechnologyIngestionService) {}

  async onModuleDestroy(): Promise<void> {
    await this.feedCache.close();
  }

  @Get()
  async list(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Query khong hop le', data: null, trace_id: traceId });
    try {
      const { tab, type, goalKey, conceptKey, technologyKey, topic, window, limit } = parsed.data;
      const cacheKey = `cache:technology:feed:${JSON.stringify([
        TECHNOLOGY_FEED_POLICY_VERSION,
        tab,
        type || '',
        topic || '',
        technologyKey || '',
        goalKey || '',
        conceptKey || '',
        window || '7d',
        limit,
      ])}`;
      const snapshot = await this.feedCache.get(cacheKey, () => this.loadPublicFeed({
        tab,
        type,
        topic: topic || technologyKey,
        goalKey,
        conceptKey,
        window,
        limit,
      }));
      const items = snapshot.value.items.map((row) => present(row));
      const body: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Technology opportunities fetched',
        data: {
          items,
          total: items.length,
          page: 1,
          limit,
          windowDays: 7,
          generatedAt: snapshot.value.generatedAt,
          stale: snapshot.stale,
          sourceStatus: snapshot.value.sourceStatus,
        },
        trace_id: traceId,
      };
      return res.status(200).json(body);
    } catch (error) {
      return handlePrismaError(error, res, traceId, 'listTechnologyOpportunities');
    }
  }

  @Get('mine')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async mine(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = req.user?.userId || String(req.headers['x-user-id'] || '');
    const role = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    try {
      const rows = await this.prisma.technologyOpportunity.findMany({
        where: role === 'ADMIN' ? {} : { ownerId: actorId },
        orderBy: { updatedAt: 'desc' },
      }) as unknown as OpportunityRecord[];
      return res.status(200).json({ success: true, code: 200, message: 'Creator opportunities fetched', data: rows.map((row) => present(row, true)), trace_id: traceId });
    } catch (error) {
      return handlePrismaError(error, res, traceId, 'listCreatorTechnologyOpportunities');
    }
  }

  @Get('authoring-options')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async authoringOptions(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const versions = await this.prisma.goalLearningPackVersion.findMany({
        where: { status: 'PUBLISHED' },
        orderBy: { publishedAt: 'desc' },
        take: 50,
        include: { pack: { select: { key: true, title: true } }, units: { orderBy: { order: 'asc' }, select: { id: true, key: true, title: true, conceptKey: true } } },
      });
      return res.status(200).json({ success: true, code: 200, message: 'Authoring options fetched', data: versions.map((version) => ({ versionId: version.id, goalKey: version.goalId, packKey: version.pack.key, packTitle: version.pack.title, version: version.version, units: version.units })), trace_id: traceId });
    } catch (error) {
      return handlePrismaError(error, res, traceId, 'listTechnologyAuthoringOptions');
    }
  }

  @Get('sources')
  @Roles('admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async sources(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const rows = await this.prisma.technologySource.findMany({ orderBy: { name: 'asc' } });
      return res.status(200).json({ success: true, code: 200, message: 'Technology sources fetched', data: rows, trace_id: traceId });
    } catch (error) {
      return handlePrismaError(error, res, traceId, 'listTechnologySources');
    }
  }

  @Patch('sources/:key')
  @Roles('admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async updateSource(@Param('key') key: string, @Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const body = req.body as { enabled?: unknown };
    const enabled = typeof body?.enabled === 'boolean' ? body.enabled : null;
    if (enabled === null) return res.status(400).json({ success: false, code: 400, message: 'enabled must be boolean', data: null, trace_id: traceId });
    try {
      const row = await this.prisma.technologySource.update({ where: { key }, data: { enabled } });
      return res.status(200).json({ success: true, code: 200, message: 'Technology source updated', data: row, trace_id: traceId });
    } catch (error) {
      return handlePrismaError(error, res, traceId, 'updateTechnologySource');
    }
  }

  @Post('sources/refresh')
  @Roles('admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async refreshSources(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const result = await this.ingestion.refresh();
    return res.status(200).json({ success: true, code: 200, message: 'Technology sources refreshed', data: result, trace_id: traceId });
  }

  @Post(':id/hide')
  @Roles('admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async hide(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    return this.setHidden(id, true, req, res);
  }

  @Post(':id/restore')
  @Roles('admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async restore(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    return this.setHidden(id, false, req, res);
  }

  @Get(':slug')
  async get(@Param('slug') slug: string, @Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const row = await this.prisma.technologyOpportunity.findFirst({ where: { slug, status: 'PUBLISHED', isHidden: false } }) as OpportunityRecord | null;
      if (!row) return res.status(404).json({ success: false, code: 404, message: 'Khong tim thay cap nhat cong nghe', data: null, trace_id: traceId });
      const body: ApiResponse<unknown> = { success: true, code: 200, message: 'Technology opportunity fetched', data: present(row), trace_id: traceId };
      return res.status(200).json(body);
    } catch (error) {
      return handlePrismaError(error, res, traceId, 'getTechnologyOpportunity');
    }
  }

  @Post()
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async create(@Req() req: Request, @Res() res: Response) {
    return this.save(req, res, false);
  }

  @Put(':id')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async update(@Req() req: Request, @Res() res: Response) {
    return this.save(req, res, true);
  }

  @Post(':id/publish')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  async publish(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = req.user?.userId || String(req.headers['x-user-id'] || '');
    const role = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    try {
      const existing = await this.prisma.technologyOpportunity.findUnique({ where: { id } }) as OpportunityRecord | null;
      if (!existing) return res.status(404).json({ success: false, code: 404, message: 'Khong tim thay cap nhat cong nghe', data: null, trace_id: traceId });
      if (role !== 'ADMIN' && existing.ownerId !== actorId) return res.status(403).json({ success: false, code: 403, message: 'Ban khong phai chu so huu', data: null, trace_id: traceId });
      const unitIds = jsonStringArray(existing.learningUnitIds);
      const readinessIssue = await this.getPublishReadinessIssue(existing.sourceUrl, unitIds, actorId, role, traceId, id);
      if (readinessIssue) return res.status(readinessIssue.status).json({ success: false, code: readinessIssue.status, message: readinessIssue.message, data: null, trace_id: traceId });
      const updated = await this.prisma.technologyOpportunity.update({ where: { id }, data: { status: 'PUBLISHED' } });
      return res.status(200).json({ success: true, code: 200, message: 'Da publish learning opportunity', data: present(updated as unknown as OpportunityRecord, true), trace_id: traceId });
    } catch (error) {
      return handlePrismaError(error, res, traceId, 'publishTechnologyOpportunity');
    }
  }

  private async save(req: Request, res: Response, update: boolean) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = req.user?.userId || String(req.headers['x-user-id'] || '');
    const role = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    const parsed = opportunitySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Du lieu khong hop le', data: null, trace_id: traceId });
    const mutationEligibility = await checkCreatorMutationEligibility(actorId, role, traceId);
    if (!mutationEligibility.allowed) return res.status(mutationEligibility.statusCode).json({ success: false, code: mutationEligibility.statusCode, message: mutationEligibility.message, data: null, trace_id: traceId });
    try {
      if (update) {
        const id = req.params.id;
        const existing = await this.prisma.technologyOpportunity.findUnique({ where: { id } });
        if (!existing) return res.status(404).json({ success: false, code: 404, message: 'Khong tim thay cap nhat cong nghe', data: null, trace_id: traceId });
        if (role !== 'ADMIN' && existing.ownerId !== actorId) return res.status(403).json({ success: false, code: 403, message: 'Ban khong phai chu so huu', data: null, trace_id: traceId });
        if (existing.status === 'PUBLISHED') {
          const readinessIssue = await this.getPublishReadinessIssue(
            parsed.data.sourceUrl,
            parsed.data.learningUnitIds,
            actorId,
            role,
            traceId,
            id,
          );
          if (readinessIssue) return res.status(readinessIssue.status).json({ success: false, code: readinessIssue.status, message: readinessIssue.message, data: null, trace_id: traceId });
        }
        const updated = await this.prisma.technologyOpportunity.update({
          where: { id },
          data: { ...parsed.data, status: existing.status, ownerId: existing.ownerId },
        });
        return res.status(200).json({ success: true, code: 200, message: 'Da cap nhat learning opportunity', data: present(updated as unknown as OpportunityRecord, true), trace_id: traceId });
      }
      const data = { ...parsed.data, status: 'DRAFT', ownerId: actorId };
      const created = await this.prisma.technologyOpportunity.create({ data });
      return res.status(201).json({ success: true, code: 201, message: 'Da tao learning opportunity', data: present(created as unknown as OpportunityRecord, true), trace_id: traceId });
    } catch (error) {
      return handlePrismaError(error, res, traceId, update ? 'updateTechnologyOpportunity' : 'createTechnologyOpportunity');
    }
  }

  private async loadPublicFeed(options: {
    tab: 'latest' | 'notable';
    type?: string;
    topic?: string;
    goalKey?: string;
    conceptKey?: string;
    window?: '24h' | '72h' | '7d';
    limit: number;
  }): Promise<{
    items: OpportunityRecord[];
    generatedAt: string;
    sourceStatus: { state: 'healthy' | 'partial' | 'stale' | 'unavailable'; enabledSources: number; failedSources: number; lastSuccessAt: string | null };
  }> {
    const now = new Date();
    const eventDays = options.window === '24h' ? 1 : options.window === '72h' ? 3 : 7;
    const repositoryDays = options.window ? eventDays : 14;
    const windowStart = new Date(now.getTime() - eventDays * 86_400_000);
    const repositoryStart = new Date(now.getTime() - repositoryDays * 86_400_000);
    const resourceTypes = ['REPOSITORY', 'TOOL'];
    const baseWhere = {
      status: 'PUBLISHED',
      isHidden: false,
      significance: { not: 'LOW' },
      ...(options.goalKey ? { goalKeys: { array_contains: [options.goalKey] } } : {}),
      ...(options.conceptKey ? { conceptKeys: { array_contains: [options.conceptKey] } } : {}),
    } as any;
    const eventOrderBy = options.tab === 'latest'
      ? [{ publishedAt: 'desc' as const }, { id: 'desc' as const }]
      : [{ significance: 'asc' as const }, { publishedAt: 'desc' as const }, { id: 'desc' as const }];
    const repositoryOrderBy = options.tab === 'latest'
      ? [{ lastSeenAt: 'desc' as const }, { id: 'desc' as const }]
      : [{ significance: 'asc' as const }, { lastSeenAt: 'desc' as const }, { id: 'desc' as const }];
    const [eventRows, repositoryRows, sources] = await Promise.all([
      this.prisma.technologyOpportunity.findMany({
        where: { ...baseWhere, itemType: { notIn: resourceTypes }, publishedAt: { gte: windowStart, lte: now } },
        orderBy: eventOrderBy,
        take: 240,
      }) as unknown as Promise<OpportunityRecord[]>,
      this.prisma.technologyOpportunity.findMany({
        where: { ...baseWhere, itemType: { in: resourceTypes }, lastSeenAt: { gte: repositoryStart, lte: now } },
        orderBy: repositoryOrderBy,
        take: 60,
      }) as unknown as Promise<OpportunityRecord[]>,
      this.prisma.technologySource.findMany({
        where: { enabled: true },
        select: { lastSuccessAt: true, consecutiveFailures: true },
      }),
    ]);
    const candidateRows = [...eventRows, ...repositoryRows];
    const selected = selectPublicFeed(candidateRows, {
      now,
      tab: options.tab,
      type: options.type,
      topic: options.topic,
      goalKey: options.goalKey,
      conceptKey: options.conceptKey,
      window: options.window,
      limit: options.limit,
    }) as OpportunityRecord[];
    const lastSuccessAt = sources
      .map((source) => source.lastSuccessAt)
      .filter((value): value is Date => value instanceof Date)
      .sort((left, right) => right.getTime() - left.getTime())[0] ?? null;
    const failedSources = sources.filter((source) => source.consecutiveFailures > 0).length;
    const isOutdated = !lastSuccessAt || now.getTime() - lastSuccessAt.getTime() > 24 * 60 * 60_000;
    const state = sources.length === 0 ? 'unavailable' : isOutdated ? 'stale' : failedSources > 0 ? 'partial' : 'healthy';
    return {
      items: selected,
      generatedAt: now.toISOString(),
      sourceStatus: { state, enabledSources: sources.length, failedSources, lastSuccessAt: lastSuccessAt?.toISOString() ?? null },
    };
  }

  private async getPublishReadinessIssue(
    sourceUrl: string,
    unitIds: string[],
    actorId: string,
    role: string,
    traceId: string,
    opportunityId: string,
  ): Promise<{ status: number; message: string } | null> {
    if (role === 'CREATOR') {
      const mutationEligibility = await checkCreatorMutationEligibility(actorId, role, traceId);
      if (!mutationEligibility.allowed) {
        return { status: mutationEligibility.statusCode, message: mutationEligibility.message };
      }
    }
    // External discovery is independent of Foundation. Legacy explicit references
    // remain validated links; they never promote this item into Goal knowledge.
    if (unitIds.length > 0) {
      const publishedUnits = await this.prisma.learningUnit.count({
        where: { id: { in: unitIds }, packVersion: { status: 'PUBLISHED' } },
      });
      if (publishedUnits !== unitIds.length) {
        return { status: 422, message: 'Learning unit reference chua tro den noi dung da publish' };
      }
    }
    const duplicateSource = await this.prisma.technologyOpportunity.findFirst({
      where: { sourceUrl, status: 'PUBLISHED', NOT: { id: opportunityId } },
      select: { id: true },
    });
    if (duplicateSource) {
      return { status: 409, message: 'Nguon nay da co mot learning opportunity dang publish' };
    }
    return null;
  }

  private async setHidden(id: string, isHidden: boolean, req: Request, res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const body = req.body as { reason?: string; commandId?: string };
      const reason = String(body?.reason || (isHidden ? 'Technology item hidden by moderation' : 'Technology item restored')).trim();
      if (reason.length < 5) return res.status(400).json({ success: false, code: 400, message: 'A moderation reason is required', data: null, trace_id: traceId });
      const actorId = String(req.user?.userId || req.headers['x-user-id'] || 'unknown');
      const actorRole = String(req.user?.userRole || req.headers['x-user-role'] || 'ADMIN').toUpperCase();
      const commandId = String(body?.commandId || `technology-moderation:${id}:${isHidden ? 'HIDE' : 'REINSTATE'}:${traceId}`);
      const duplicate = await this.prisma.technologyModerationAction.findUnique({ where: { commandId } });
      if (duplicate) {
        const current = await this.prisma.technologyOpportunity.findUnique({ where: { id } }) as unknown as OpportunityRecord;
        return res.status(200).json({ success: true, code: 200, message: 'Technology moderation command already applied', data: present(current, true), trace_id: traceId });
      }
      const existing = await this.prisma.technologyOpportunity.findUnique({ where: { id }, select: { id: true, isHidden: true } });
      if (!existing) return res.status(404).json({ success: false, code: 404, message: 'Technology opportunity not found', data: null, trace_id: traceId });
      const row = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.technologyOpportunity.update({ where: { id }, data: { isHidden } }) as unknown as OpportunityRecord;
        await tx.technologyModerationAction.create({
          data: {
            opportunityId: id,
            commandId,
            action: isHidden ? 'HIDE' : 'REINSTATE',
            fromHidden: existing.isHidden,
            toHidden: isHidden,
            actorId,
            actorRole,
            reason,
            policyVersion: GOVERNANCE_POLICY_VERSION,
            evidenceHash: hashEvidence({ opportunityId: id, fromHidden: existing.isHidden, toHidden: isHidden, reason }),
            traceId,
          },
        });
        return updated;
      });
      return res.status(200).json({ success: true, code: 200, message: isHidden ? 'Technology item hidden' : 'Technology item restored', data: present(row, true), trace_id: traceId });
    } catch (error) {
      return handlePrismaError(error, res, traceId, isHidden ? 'hideTechnologyOpportunity' : 'restoreTechnologyOpportunity');
    }
  }
}
