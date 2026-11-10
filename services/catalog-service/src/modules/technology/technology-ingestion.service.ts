import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  CanonicalItemCandidate,
  FetchContext,
  FetchResult,
  TechnologySourceAdapter,
  TechnologySourceRecord,
} from './types/technology.types.js';
import { createDefaultAdapters } from './adapters/index.js';
import { cleanCanonicalUrl, computeContentHash } from './pipeline/deduplicator.js';
import { slugify } from './pipeline/normalizer.js';
import { calculateRankScore } from './pipeline/ranking.js';
import { enrichCandidate } from './pipeline/enricher.js';
import { admitCandidate, isSourceDue, TECHNOLOGY_ADMISSION_DAYS, TECHNOLOGY_GLOBAL_INGESTED_LIMIT, TECHNOLOGY_REPOSITORY_RECENCY_DAYS, TECHNOLOGY_SOURCE_INGESTED_LIMIT } from './feed-policy.js';

const ALLOWED_HOSTS = new Set([
  'api.github.com',
  'huggingface.co',
  'export.arxiv.org',
  'openai.com',
  'www.anthropic.com',
  'blog.google',
  'deepmind.google',
  'github.com',
  'feeds.feedburner.com',
]);

const LOCK_KEY = 'technology-feed-v1';
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_SOURCE_CANDIDATES = 50;

interface AdmissionBudget {
  total: number;
  bySource: Map<string, number>;
}

const SEED_SOURCES = [
  {
    key: 'github-nodejs',
    name: 'Node.js Releases',
    kind: 'GITHUB_RELEASE',
    endpoint: 'https://api.github.com/repos/nodejs/node/releases?per_page=10',
    trustLevel: 'PRIMARY',
    refreshIntervalMinutes: 90,
    config: { repository: 'nodejs/node', vendor: 'Node.js', technologyKeys: ['Node.js', 'JavaScript', 'Backend'] },
  },
  {
    key: 'github-nextjs',
    name: 'Next.js Releases',
    kind: 'GITHUB_RELEASE',
    endpoint: 'https://api.github.com/repos/vercel/next.js/releases?per_page=10',
    trustLevel: 'PRIMARY',
    refreshIntervalMinutes: 90,
    config: { repository: 'vercel/next.js', vendor: 'Vercel', technologyKeys: ['Next.js', 'React', 'Frontend'] },
  },
  {
    key: 'github-typescript',
    name: 'TypeScript Releases',
    kind: 'GITHUB_RELEASE',
    endpoint: 'https://api.github.com/repos/microsoft/TypeScript/releases?per_page=10',
    trustLevel: 'PRIMARY',
    refreshIntervalMinutes: 90,
    config: { repository: 'microsoft/TypeScript', vendor: 'Microsoft', technologyKeys: ['TypeScript', 'JavaScript'] },
  },
  {
    key: 'github-trending',
    name: 'Recently Updated GitHub Repositories',
    kind: 'GITHUB_TRENDING',
    endpoint: 'https://api.github.com/search/repositories?q=stars:>100&sort=updated&order=desc&per_page=30',
    trustLevel: 'SECONDARY',
    refreshIntervalMinutes: 720,
    config: { technologyKeys: ['Open Source', 'GitHub'] },
  },
  {
    key: 'openai-blog',
    name: 'OpenAI Official News',
    kind: 'AI_OFFICIAL',
    endpoint: 'https://openai.com/news/rss.xml',
    trustLevel: 'PRIMARY',
    refreshIntervalMinutes: 240,
    config: { vendor: 'OpenAI', technologyKeys: ['OpenAI', 'AI', 'Models'] },
  },
  {
    key: 'anthropic-news',
    name: 'Anthropic Research & News',
    kind: 'AI_OFFICIAL',
    endpoint: 'https://www.anthropic.com/feed.xml',
    trustLevel: 'PRIMARY',
    refreshIntervalMinutes: 240,
    config: { vendor: 'Anthropic', technologyKeys: ['Anthropic', 'Claude', 'AI'] },
  },
  {
    key: 'huggingface-blog',
    name: 'Hugging Face Blog',
    kind: 'RSS',
    endpoint: 'https://huggingface.co/blog/feed.xml',
    trustLevel: 'SECONDARY',
    refreshIntervalMinutes: 240,
    config: { technologyKeys: ['Hugging Face', 'AI', 'Machine Learning'] },
  },
  {
    key: 'arxiv-cs-ai',
    name: 'arXiv cs.AI',
    kind: 'ARXIV',
    endpoint: 'https://export.arxiv.org/api/query?search_query=cat:cs.AI&start=0&max_results=10&sortBy=submittedDate&sortOrder=descending',
    trustLevel: 'SECONDARY',
    refreshIntervalMinutes: 360,
    config: { technologyKeys: ['arXiv', 'AI', 'Research'] },
  },
];

@Injectable()
export class TechnologyIngestionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TechnologyIngestionService.name);
  private readonly adapters: TechnologySourceAdapter[] = createDefaultAdapters();
  private readonly scheduledRefreshes = new Set<Promise<unknown>>();
  private running = false;
  private stopping = false;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    if (process.env.TECH_RADAR_BOOTSTRAP_DEFAULTS !== 'true') return;

    try {
      for (const def of SEED_SOURCES) {
        await this.prisma.technologySource.upsert({
          where: { key: def.key },
          create: {
            key: def.key,
            name: def.name,
            kind: def.kind,
            endpoint: def.endpoint,
            trustLevel: def.trustLevel,
            config: def.config,
            refreshIntervalMinutes: def.refreshIntervalMinutes,
            enabled: true,
          },
          update: {},
        });
      }
    } catch (error) {
      this.logger.warn(`Technology sources bootstrap skipped: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    await Promise.allSettled(this.scheduledRefreshes);
  }

  @Cron(CronExpression.EVERY_HOUR)
  scheduledRefresh(): Promise<void> {
    if (this.stopping || process.env.TECH_RADAR_ENABLED === 'false') return Promise.resolve();
    const refresh = this.refresh();
    this.scheduledRefreshes.add(refresh);
    return refresh.then(() => undefined).finally(() => this.scheduledRefreshes.delete(refresh));
  }

  async refresh(targetSourceKey?: string, force = false): Promise<{
    sources: number;
    items: number;
    failedSources: string[];
    skipped: boolean;
  }> {
    if (this.running) {
      return { sources: 0, items: 0, failedSources: [], skipped: true };
    }
    this.running = true;

    let leaseToken: string | null = null;
    try {
      leaseToken = await this.claimLease();
      if (!leaseToken) {
        return { sources: 0, items: 0, failedSources: [], skipped: true };
      }

      const whereClause = targetSourceKey
        ? { key: targetSourceKey, enabled: true }
        : { enabled: true };

      const eligibleSources = await this.prisma.technologySource.findMany({
        where: whereClause,
        orderBy: { key: 'asc' },
      });
      const now = new Date();
      const budget = await this.loadAdmissionBudget(now);
      const sources = eligibleSources.filter((source) => force || Boolean(targetSourceKey) || isSourceDue({
        now,
        lastFetchedAt: source.lastFetchedAt,
        refreshIntervalMinutes: source.refreshIntervalMinutes,
        consecutiveFailures: source.consecutiveFailures,
      }));

      let totalIngested = 0;
      const failedSources: string[] = [];
      // Sequential bounded execution (concurrency = 1) per repository rules
      for (const source of sources) {
        const result = await this.processSingleSource(source as TechnologySourceRecord, now, leaseToken, budget);
        totalIngested += result.itemCount;
        if (result.failed) {
          failedSources.push(source.key);
        }
      }

      this.logger.log(
        `Technology radar ingestion: processed ${sources.length} sources, ${totalIngested} items ingested/updated, ${failedSources.length} failed`,
      );

      return {
        sources: sources.length,
        items: totalIngested,
        failedSources,
        skipped: false,
      };
    } catch (error) {
      this.logger.error(`Technology radar ingestion error: ${error instanceof Error ? error.message : 'unknown error'}`);
      return { sources: 0, items: 0, failedSources: [], skipped: true };
    } finally {
      if (leaseToken) await this.releaseLease(leaseToken);
      this.running = false;
    }
  }

  private async claimLease(): Promise<string | null> {
    const token = randomUUID();
    const rows = await this.prisma.$queryRaw<Array<{ key: string }>>`
      INSERT INTO "technology_ingestion_leases" ("key", "owner_token", "lease_until", "created_at", "updated_at")
      VALUES (${LOCK_KEY}, ${token}, NOW() + INTERVAL '10 minutes', NOW(), NOW())
      ON CONFLICT ("key") DO UPDATE
        SET "owner_token" = EXCLUDED."owner_token",
            "lease_until" = NOW() + INTERVAL '10 minutes',
            "updated_at" = NOW()
      WHERE "technology_ingestion_leases"."lease_until" <= NOW()
      RETURNING "key"
    `;
    return rows[0]?.key ? token : null;
  }

  private async assertLease(token: string): Promise<void> {
    const rows = await this.prisma.$queryRaw<Array<{ key: string }>>`
      UPDATE "technology_ingestion_leases"
      SET "lease_until" = NOW() + INTERVAL '10 minutes', "updated_at" = NOW()
      WHERE "key" = ${LOCK_KEY}
        AND "owner_token" = ${token}
        AND "lease_until" > NOW()
      RETURNING "key"
    `;
    if (!rows[0]?.key) throw new Error('Technology ingestion lease ownership was lost');
  }

  private async releaseLease(token: string): Promise<void> {
    try {
      await this.prisma.$executeRaw`
        DELETE FROM "technology_ingestion_leases"
        WHERE "key" = ${LOCK_KEY} AND "owner_token" = ${token}
      `;
    } catch (error) {
      this.logger.warn(`Technology ingestion lease release failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  private async processSingleSource(
    source: TechnologySourceRecord,
    now: Date,
    leaseToken: string,
    budget: AdmissionBudget,
  ): Promise<{ itemCount: number; failed: boolean }> {
    const adapter = this.adapters.find((a) => a.supports(source.kind));
    if (!adapter) {
      this.logger.warn(`No adapter found for source kind: ${source.kind} (${source.key})`);
      return { itemCount: 0, failed: false };
    }

    let fetchMetadata: FetchResult | null = null;
    try {
      const context: FetchContext = {
        fetchAllowed: async (endpoint, config) => {
          const response = await this.fetchAllowed(endpoint, config);
          fetchMetadata = response;
          return response;
        },
        now,
      };
      const candidates = (await adapter.fetch(source, context)).slice(0, MAX_SOURCE_CANDIDATES);
      if (fetchMetadata) await this.persistValidators(source, fetchMetadata, leaseToken);
      let ingestedCount = 0;

      for (const candidate of candidates) {
        const result = await this.upsertCanonicalCandidate(source, candidate, now, leaseToken, budget);
        if (result) ingestedCount += 1;
      }

      // Record source success
      await this.assertLease(leaseToken);
      await this.prisma.technologySource.update({
        where: { id: source.id },
        data: {
          lastFetchedAt: now,
          lastSuccessAt: now,
          lastError: null,
          lastErrorCode: null,
          consecutiveFailures: 0,
        },
      });

      return { itemCount: ingestedCount, failed: false };
    } catch (error) {
      if (error instanceof Error && error.message === 'Technology ingestion lease ownership was lost') throw error;
      const errorMessage = error instanceof Error ? error.message.slice(0, 500) : 'Ingestion failed';
      this.logger.warn(`Source ${source.key} failed: ${errorMessage}`);

      await this.assertLease(leaseToken);
      await this.prisma.technologySource.update({
        where: { id: source.id },
        data: {
          lastFetchedAt: now,
          lastError: errorMessage,
          lastErrorCode: 'FETCH_ERROR',
          consecutiveFailures: { increment: 1 },
        },
      });

      return { itemCount: 0, failed: true };
    }
  }

  private async upsertCanonicalCandidate(
    source: TechnologySourceRecord,
    candidate: CanonicalItemCandidate,
    now: Date,
    leaseToken: string,
    budget: AdmissionBudget,
  ): Promise<boolean> {
    if (!admitCandidate(candidate, now).admitted) return false;
    const canonicalUrl = cleanCanonicalUrl(candidate.canonicalUrl);
    const contentHash = computeContentHash(canonicalUrl, candidate.title, candidate.summary);

    const rankScore = calculateRankScore(
      {
        itemType: candidate.itemType,
        publishedAt: candidate.publishedAt,
        trustLevel: source.trustLevel,
        starsDelta24h: candidate.starsDelta24h,
        starsDelta7d: candidate.starsDelta7d,
        stars: candidate.stars,
        tags: candidate.tags,
      },
      now,
    );

    // Look for existing item by externalKey, or fallback to canonicalUrl or (sourceKind, externalId)
    const existing = await this.prisma.technologyOpportunity.findFirst({
      where: {
        OR: [
          { externalKey: candidate.externalKey },
          { canonicalUrl },
          { sourceKind: source.kind, externalId: candidate.externalKey },
        ],
      },
    });

    if (existing) {
      if (existing.contentType !== 'INGESTED' || existing.status !== 'PUBLISHED' || existing.ownerId || existing.isHidden) return false;
      // Check if both contentHash and readmeHash (for repositories) are unchanged
      const isReadmeUnchanged = !candidate.readmeHash || (existing.readmeHash === candidate.readmeHash);
      const isContentUnchanged = existing.contentHash === contentHash;

      if (isContentUnchanged && isReadmeUnchanged) {
        // Only update current metrics, lastSeenAt, and rankScore. No history row or re-summarize!
        await this.assertLease(leaseToken);
        await this.prisma.technologyOpportunity.update({
          where: { id: existing.id },
          data: {
            status: 'PUBLISHED',
            isHidden: false,
            title: candidate.displayTitle || candidate.title,
            displayTitle: candidate.displayTitle || candidate.title,
            summary: candidate.displaySummary || candidate.whatItDoes || candidate.summary,
            displaySummary: candidate.displaySummary || candidate.whatItDoes || candidate.summary,
            lastSeenAt: now,
            stars: candidate.stars ?? existing.stars,
            starsDelta24h: candidate.starsDelta24h ?? existing.starsDelta24h,
            starsDelta7d: candidate.starsDelta7d ?? existing.starsDelta7d,
            forks: candidate.forks ?? existing.forks,
            rankScore,
          },
        });
        return true;
      }

      // Content or README changed: update row in-place, keeping canonical id
      const enriched = await enrichCandidate(candidate);
      const displayTitle = candidate.displayTitle || candidate.title;
      const displaySummary = candidate.displaySummary || candidate.whatItDoes || enriched.summary;

      await this.assertLease(leaseToken);
      await this.prisma.technologyOpportunity.update({
        where: { id: existing.id },
        data: {
          status: 'PUBLISHED',
          isHidden: false,
          title: displayTitle.slice(0, 180),
          displayTitle: displayTitle.slice(0, 180),
          sourceTitle: candidate.sourceTitle || existing.sourceTitle,
          summary: displaySummary,
          displaySummary,
          sourceSummary: candidate.sourceSummary || existing.sourceSummary,
          whatItDoes: candidate.whatItDoes || existing.whatItDoes || enriched.summary,
          whyTrending: candidate.whyTrending || null,
          keyFeatures: (candidate.keyFeatures || []) as any,
          releaseType: candidate.releaseType || existing.releaseType,
          releaseChannel: candidate.releaseChannel || existing.releaseChannel,
          significance: candidate.significance || existing.significance,
          affectedAreas: (candidate.affectedAreas || []) as any,
          releaseGroupKey: candidate.releaseGroupKey || existing.releaseGroupKey,
          aggregatedVersions: (candidate.aggregatedVersions || []) as any,
          notableChanges: (candidate.notableChanges || []) as any,
          primaryFinding: candidate.primaryFinding || null,
          readmeHash: candidate.readmeHash || null,
          impactSummary: candidate.whyTrending || candidate.primaryFinding || null,
          useCases: (candidate.useCases || []) as any,
          limitations: enriched.limitations as any,
          canonicalUrl,
          contentHash,
          publishedAt: candidate.publishedAt,
          stars: candidate.stars ?? existing.stars,
          starsDelta24h: candidate.starsDelta24h ?? existing.starsDelta24h,
          starsDelta7d: candidate.starsDelta7d ?? existing.starsDelta7d,
          forks: candidate.forks ?? existing.forks,
          rankScore,
          lastSeenAt: now,
          lastFetchedAt: now,
        },
      });
      return true;
    }

    // Coalesce consecutive releases from same project/channel/bucket if not HIGH significance
    if (candidate.itemType === 'LIBRARY_RELEASE' && candidate.releaseGroupKey && candidate.significance !== 'HIGH') {
      const existingGroup = await this.prisma.technologyOpportunity.findFirst({
        where: {
          releaseGroupKey: candidate.releaseGroupKey,
          status: 'PUBLISHED',
          contentType: 'INGESTED',
          ownerId: null,
          isHidden: false,
          moderationActions: { none: {} },
        },
      });

      if (existingGroup) {
        const prevVersions = Array.isArray(existingGroup.aggregatedVersions)
          ? (existingGroup.aggregatedVersions as string[])
          : [];
        const currentVersion = candidate.aggregatedVersions?.[0] || candidate.sourceTitle || candidate.title;
        const mergedVersions = Array.from(new Set([...prevVersions, currentVersion]));

        const prevChanges = Array.isArray(existingGroup.notableChanges)
          ? (existingGroup.notableChanges as string[])
          : [];
        const mergedChanges = Array.from(new Set([...prevChanges, ...(candidate.notableChanges || [])])).slice(0, 5);

        const projectName = candidate.repository?.split('/')[1] || candidate.vendor || 'Dự án';
        const channelLabel = candidate.releaseChannel === 'CANARY' ? 'Canary' : candidate.releaseChannel === 'LTS' ? 'LTS' : 'Release';
        const groupTitle = `${projectName} ${channelLabel} — ${mergedVersions.length} phiên bản cập nhật`;

        await this.assertLease(leaseToken);
        await this.prisma.technologyOpportunity.update({
          where: { id: existingGroup.id },
          data: {
            title: groupTitle,
            displayTitle: groupTitle,
            notableChanges: mergedChanges as any,
            aggregatedVersions: mergedVersions as any,
            lastSeenAt: now,
            rankScore,
          },
        });
        return true;
      }
    }

    if (budget.total >= TECHNOLOGY_GLOBAL_INGESTED_LIMIT
      || (budget.bySource.get(source.key) ?? 0) >= TECHNOLOGY_SOURCE_INGESTED_LIMIT) return false;

    // New canonical item
    const enriched = await enrichCandidate(candidate);
    const slugBase = `tech-${slugify(source.key)}-${slugify(candidate.title.slice(0, 50))}`;
    const hashSuffix = createHash('sha1').update(candidate.externalKey).digest('hex').slice(0, 8);
    const slug = `${slugBase}-${hashSuffix}`.slice(0, 120);

    const displayTitle = candidate.displayTitle || candidate.title;
    const displaySummary = candidate.displaySummary || candidate.whatItDoes || enriched.summary;

    await this.assertLease(leaseToken);
    await this.prisma.technologyOpportunity.create({
      data: {
        slug,
        title: displayTitle.slice(0, 180),
        displayTitle: displayTitle.slice(0, 180),
        sourceTitle: candidate.sourceTitle || candidate.title,
        summary: displaySummary,
        displaySummary,
        sourceSummary: candidate.sourceSummary || candidate.summary,
        whatItDoes: candidate.whatItDoes || enriched.summary,
        whyTrending: candidate.whyTrending,
        keyFeatures: (candidate.keyFeatures || []) as any,
        releaseType: candidate.releaseType,
        releaseChannel: candidate.releaseChannel,
        significance: candidate.significance || 'MEDIUM',
        affectedAreas: (candidate.affectedAreas || []) as any,
        releaseGroupKey: candidate.releaseGroupKey,
        aggregatedVersions: (candidate.aggregatedVersions || []) as any,
        notableChanges: (candidate.notableChanges || []) as any,
        primaryFinding: candidate.primaryFinding,
        readmeHash: candidate.readmeHash,
        impactSummary: candidate.whyTrending || candidate.primaryFinding || null,
        useCases: (candidate.useCases && candidate.useCases.length > 0 ? candidate.useCases : enriched.useCases) as any,
        limitations: enriched.limitations as any,
        sourceName: source.name,
        sourceUrl: canonicalUrl,
        canonicalUrl,
        contentHash,
        externalKey: candidate.externalKey,
        itemType: candidate.itemType,
        vendor: candidate.vendor,
        repository: candidate.repository,
        publishedAt: candidate.publishedAt,
        technologyKeys: candidate.tags,
        goalKeys: [],
        conceptKeys: [],
        learningUnitIds: [],
        actionLabel: 'Đọc nguồn',
        actionUrl: canonicalUrl,
        editorialLabel: 'Tech Radar',
        contentType: 'INGESTED',
        sourceKind: source.kind,
        externalId: candidate.externalKey,
        status: 'PUBLISHED',
        stars: candidate.stars ?? 0,
        starsDelta24h: candidate.starsDelta24h ?? 0,
        starsDelta7d: candidate.starsDelta7d ?? 0,
        forks: candidate.forks ?? 0,
        primaryLanguage: candidate.primaryLanguage,
        rankScore,
        provenance: candidate.provenance,
        lastSeenAt: now,
        lastFetchedAt: now,
      },
    });
    budget.total += 1;
    budget.bySource.set(source.key, (budget.bySource.get(source.key) ?? 0) + 1);
    return true;
  }

  private async loadAdmissionBudget(now: Date): Promise<AdmissionBudget> {
    const eventCutoff = new Date(now.getTime() - TECHNOLOGY_ADMISSION_DAYS * 86_400_000);
    const repositoryCutoff = new Date(now.getTime() - TECHNOLOGY_REPOSITORY_RECENCY_DAYS * 86_400_000);
    const recentRows = await this.prisma.technologyOpportunity.findMany({
      where: {
        contentType: 'INGESTED',
        status: 'PUBLISHED',
        ownerId: null,
        isHidden: false,
        OR: [
          { itemType: { in: ['REPOSITORY', 'TOOL'] }, lastSeenAt: { gte: repositoryCutoff, lte: now } },
          { itemType: { notIn: ['REPOSITORY', 'TOOL'] }, publishedAt: { gte: eventCutoff, lte: now } },
        ],
      },
      select: { provenance: true },
      take: TECHNOLOGY_GLOBAL_INGESTED_LIMIT + 1,
    });
    const bySource = new Map<string, number>();
    for (const row of recentRows) {
      const provenance = row.provenance && typeof row.provenance === 'object' ? row.provenance as Record<string, unknown> : {};
      const sourceKey = typeof provenance.sourceKey === 'string' ? provenance.sourceKey : '';
      if (sourceKey) bySource.set(sourceKey, (bySource.get(sourceKey) ?? 0) + 1);
    }
    return { total: recentRows.length, bySource };
  }

  private async persistValidators(source: TechnologySourceRecord, result: FetchResult, leaseToken: string): Promise<void> {
    const config = source.config && typeof source.config === 'object' && !Array.isArray(source.config)
      ? source.config as Record<string, unknown>
      : {};
    const existingValidators = config._feedValidators && typeof config._feedValidators === 'object'
      ? config._feedValidators as Record<string, unknown>
      : {};
    const etag = typeof result.etag === 'string'
      ? result.etag
      : typeof existingValidators.etag === 'string' ? existingValidators.etag : null;
    const lastModified = typeof result.lastModified === 'string'
      ? result.lastModified
      : typeof existingValidators.lastModified === 'string' ? existingValidators.lastModified : null;
    const validators: Record<string, string> = {
      ...(etag ? { etag } : {}),
      ...(lastModified ? { lastModified } : {}),
    };
    await this.assertLease(leaseToken);
    const nextConfig = { ...config, _feedValidators: validators };
    await this.prisma.technologySource.update({ where: { id: source.id }, data: { config: nextConfig } });
    source.config = nextConfig;
  }

  private async fetchAllowed(endpoint: string, config: unknown, redirectCount = 0): Promise<FetchResult> {
    if (redirectCount > 3) throw new Error('Source redirect limit exceeded');
    const initial = new URL(endpoint);
    if (!['http:', 'https:'].includes(initial.protocol)) throw new Error('Source protocol is not allowed');
    if (!ALLOWED_HOSTS.has(initial.hostname)) throw new Error(`Source host is not allowlisted: ${initial.hostname}`);

    const stored = config && typeof config === 'object' ? (config as Record<string, unknown>) : {};
    const storedValidators = stored._feedValidators && typeof stored._feedValidators === 'object'
      ? stored._feedValidators as Record<string, unknown>
      : {};
    const headers: Record<string, string> = {
      accept: 'application/json, application/atom+xml, application/rss+xml, application/xml, text/xml',
      'user-agent': 'NexEdu-TechRadar/1.0',
    };
    if (typeof storedValidators.etag === 'string') headers['if-none-match'] = storedValidators.etag;
    if (typeof storedValidators.lastModified === 'string') headers['if-modified-since'] = storedValidators.lastModified;

    const response = await fetch(initial, { headers, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    if (response.status === 304) {
      return {
        body: '',
        notModified: true,
        etag: response.headers.get('etag') || undefined,
        lastModified: response.headers.get('last-modified') || undefined,
      };
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new Error('Redirect without location header');
      return this.fetchAllowed(new URL(location, initial).toString(), config, redirectCount + 1);
    }

    if (!response.ok) throw new Error(`HTTP error ${response.status}`);
    const declaredLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
      throw new Error(`Source response exceeds ${MAX_RESPONSE_BYTES} bytes`);
    }
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        try {
          await reader.cancel();
        } catch {
          // The size error remains the source failure even if cancellation races.
        }
        throw new Error(`Source response exceeds ${MAX_RESPONSE_BYTES} bytes`);
      }
      chunks.push(value);
    }
    const bodyBytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bodyBytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const body = new TextDecoder().decode(bodyBytes);

    return {
      body,
      etag: response.headers.get('etag') || undefined,
      lastModified: response.headers.get('last-modified') || undefined,
    };
  }
}
