import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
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

const LOCK_KEY = 'nexedu:technology-ingestion:v2';

const SEED_SOURCES = [
  {
    key: 'github-nodejs',
    name: 'Node.js Releases',
    kind: 'GITHUB_RELEASE',
    endpoint: 'https://api.github.com/repos/nodejs/node/releases?per_page=10',
    trustLevel: 'PRIMARY',
    config: { repository: 'nodejs/node', vendor: 'Node.js', technologyKeys: ['Node.js', 'JavaScript', 'Backend'] },
  },
  {
    key: 'github-nextjs',
    name: 'Next.js Releases',
    kind: 'GITHUB_RELEASE',
    endpoint: 'https://api.github.com/repos/vercel/next.js/releases?per_page=10',
    trustLevel: 'PRIMARY',
    config: { repository: 'vercel/next.js', vendor: 'Vercel', technologyKeys: ['Next.js', 'React', 'Frontend'] },
  },
  {
    key: 'github-typescript',
    name: 'TypeScript Releases',
    kind: 'GITHUB_RELEASE',
    endpoint: 'https://api.github.com/repos/microsoft/TypeScript/releases?per_page=10',
    trustLevel: 'PRIMARY',
    config: { repository: 'microsoft/TypeScript', vendor: 'Microsoft', technologyKeys: ['TypeScript', 'JavaScript'] },
  },
  {
    key: 'github-trending',
    name: 'GitHub Trending Repositories',
    kind: 'GITHUB_TRENDING',
    endpoint: 'https://api.github.com/search/repositories?q=stars:>500+pushed:>2026-09-01&sort=stars&order=desc&per_page=15',
    trustLevel: 'SECONDARY',
    config: { technologyKeys: ['Open Source', 'Trending'] },
  },
  {
    key: 'openai-blog',
    name: 'OpenAI Official News',
    kind: 'AI_OFFICIAL',
    endpoint: 'https://openai.com/news/rss.xml',
    trustLevel: 'PRIMARY',
    config: { vendor: 'OpenAI', technologyKeys: ['OpenAI', 'AI', 'Models'] },
  },
  {
    key: 'anthropic-news',
    name: 'Anthropic Research & News',
    kind: 'AI_OFFICIAL',
    endpoint: 'https://www.anthropic.com/feed.xml',
    trustLevel: 'PRIMARY',
    config: { vendor: 'Anthropic', technologyKeys: ['Anthropic', 'Claude', 'AI'] },
  },
  {
    key: 'huggingface-blog',
    name: 'Hugging Face Blog',
    kind: 'RSS',
    endpoint: 'https://huggingface.co/blog/feed.xml',
    trustLevel: 'SECONDARY',
    config: { technologyKeys: ['Hugging Face', 'AI', 'Machine Learning'] },
  },
  {
    key: 'arxiv-cs-ai',
    name: 'arXiv cs.AI',
    kind: 'ARXIV',
    endpoint: 'https://export.arxiv.org/api/query?search_query=cat:cs.AI&start=0&max_results=10&sortBy=submittedDate&sortOrder=descending',
    trustLevel: 'SECONDARY',
    config: { technologyKeys: ['arXiv', 'AI', 'Research'] },
  },
];

@Injectable()
export class TechnologyIngestionService implements OnModuleInit {
  private readonly logger = new Logger(TechnologyIngestionService.name);
  private readonly adapters: TechnologySourceAdapter[] = createDefaultAdapters();
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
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
            enabled: true,
          },
          update: {
            name: def.name,
            kind: def.kind,
            endpoint: def.endpoint,
            trustLevel: def.trustLevel,
          },
        });
      }
    } catch (error) {
      this.logger.warn(`Technology sources bootstrap skipped: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async scheduledRefresh(): Promise<void> {
    const isEnabled = process.env.TECH_RADAR_ENABLED !== 'false';
    if (!isEnabled) return;
    await this.refresh();
  }

  async refresh(targetSourceKey?: string): Promise<{
    sources: number;
    items: number;
    failedSources: string[];
    skipped: boolean;
  }> {
    if (this.running) {
      return { sources: 0, items: 0, failedSources: [], skipped: true };
    }
    this.running = true;

    let locked = false;
    try {
      // Concurrency protection via Postgres advisory lock
      const lockRows = await this.prisma.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_lock(hashtext(${LOCK_KEY})) AS locked
      `;
      locked = Boolean(lockRows[0]?.locked);
      if (!locked) {
        return { sources: 0, items: 0, failedSources: [], skipped: true };
      }

      const whereClause = targetSourceKey
        ? { key: targetSourceKey, enabled: true }
        : { enabled: true };

      const sources = await this.prisma.technologySource.findMany({
        where: whereClause,
        orderBy: { key: 'asc' },
      });

      let totalIngested = 0;
      const failedSources: string[] = [];
      const now = new Date();

      // Sequential bounded execution (concurrency = 1) per repository rules
      for (const source of sources) {
        const result = await this.processSingleSource(source as TechnologySourceRecord, now);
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
      if (locked) {
        await this.prisma.$queryRaw`SELECT pg_advisory_unlock(hashtext(${LOCK_KEY}))`;
      }
      this.running = false;
    }
  }

  private async processSingleSource(
    source: TechnologySourceRecord,
    now: Date,
  ): Promise<{ itemCount: number; failed: boolean }> {
    const adapter = this.adapters.find((a) => a.supports(source.kind));
    if (!adapter) {
      this.logger.warn(`No adapter found for source kind: ${source.kind} (${source.key})`);
      return { itemCount: 0, failed: false };
    }

    const context: FetchContext = {
      fetchAllowed: (endpoint, config) => this.fetchAllowed(endpoint, config),
      now,
    };

    try {
      const candidates = await adapter.fetch(source, context);
      let ingestedCount = 0;

      for (const candidate of candidates) {
        await this.upsertCanonicalCandidate(source, candidate, now);
        ingestedCount += 1;
      }

      // Record source success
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
      const errorMessage = error instanceof Error ? error.message.slice(0, 500) : 'Ingestion failed';
      this.logger.warn(`Source ${source.key} failed: ${errorMessage}`);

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
  ): Promise<void> {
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
      // Check if both contentHash and readmeHash (for repositories) are unchanged
      const isReadmeUnchanged = !candidate.readmeHash || (existing.readmeHash === candidate.readmeHash);
      const isContentUnchanged = existing.contentHash === contentHash;

      if (isContentUnchanged && isReadmeUnchanged) {
        // Only update current metrics, lastSeenAt, and rankScore. No history row or re-summarize!
        await this.prisma.technologyOpportunity.update({
          where: { id: existing.id },
          data: {
            lastSeenAt: now,
            stars: candidate.stars ?? existing.stars,
            starsDelta24h: candidate.starsDelta24h ?? existing.starsDelta24h,
            starsDelta7d: candidate.starsDelta7d ?? existing.starsDelta7d,
            forks: candidate.forks ?? existing.forks,
            rankScore,
          },
        });
        return;
      }

      // Content or README changed: update row in-place, keeping canonical id
      const enriched = await enrichCandidate(candidate);
      const displayTitle = candidate.displayTitle || candidate.title;
      const displaySummary = candidate.displaySummary || candidate.whatItDoes || enriched.summary;

      await this.prisma.technologyOpportunity.update({
        where: { id: existing.id },
        data: {
          title: displayTitle.slice(0, 180),
          displayTitle: displayTitle.slice(0, 180),
          sourceTitle: candidate.sourceTitle || existing.sourceTitle,
          summary: displaySummary,
          displaySummary,
          sourceSummary: candidate.sourceSummary || existing.sourceSummary,
          whatItDoes: candidate.whatItDoes || existing.whatItDoes || enriched.summary,
          whyTrending: candidate.whyTrending || existing.whyTrending,
          keyFeatures: (candidate.keyFeatures && candidate.keyFeatures.length > 0 ? candidate.keyFeatures : existing.keyFeatures) as any,
          releaseType: candidate.releaseType || existing.releaseType,
          releaseChannel: candidate.releaseChannel || existing.releaseChannel,
          significance: candidate.significance || existing.significance,
          affectedAreas: (candidate.affectedAreas && candidate.affectedAreas.length > 0 ? candidate.affectedAreas : existing.affectedAreas) as any,
          releaseGroupKey: candidate.releaseGroupKey || existing.releaseGroupKey,
          aggregatedVersions: (candidate.aggregatedVersions && candidate.aggregatedVersions.length > 0 ? candidate.aggregatedVersions : existing.aggregatedVersions) as any,
          notableChanges: (candidate.notableChanges && candidate.notableChanges.length > 0 ? candidate.notableChanges : existing.notableChanges) as any,
          primaryFinding: candidate.primaryFinding || existing.primaryFinding,
          readmeHash: candidate.readmeHash || existing.readmeHash,
          impactSummary: existing.impactSummary || candidate.whyTrending || enriched.whyItMatters,
          useCases: (candidate.useCases && candidate.useCases.length > 0 ? candidate.useCases : enriched.useCases) as any,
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
      return;
    }

    // Coalesce consecutive releases from same project/channel/bucket if not HIGH significance
    if (candidate.itemType === 'LIBRARY_RELEASE' && candidate.releaseGroupKey && candidate.significance !== 'HIGH') {
      const existingGroup = await this.prisma.technologyOpportunity.findFirst({
        where: {
          releaseGroupKey: candidate.releaseGroupKey,
          status: 'PUBLISHED',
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
        const groupTitle = `${projectName} ${channelLabel} — ${mergedVersions.length} cập nhật mới trong 24 giờ`;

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
        return;
      }
    }

    // New canonical item
    const enriched = await enrichCandidate(candidate);
    const slugBase = `tech-${slugify(source.key)}-${slugify(candidate.title.slice(0, 50))}`;
    const hashSuffix = createHash('sha1').update(candidate.externalKey).digest('hex').slice(0, 8);
    const slug = `${slugBase}-${hashSuffix}`.slice(0, 120);

    const displayTitle = candidate.displayTitle || candidate.title;
    const displaySummary = candidate.displaySummary || candidate.whatItDoes || enriched.summary;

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
        impactSummary: candidate.whyTrending || enriched.whyItMatters,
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
  }

  private async fetchAllowed(endpoint: string, config: unknown, redirectCount = 0): Promise<FetchResult> {
    if (redirectCount > 3) throw new Error('Source redirect limit exceeded');
    const initial = new URL(endpoint);
    if (!['http:', 'https:'].includes(initial.protocol)) throw new Error('Source protocol is not allowed');
    if (!ALLOWED_HOSTS.has(initial.hostname)) throw new Error(`Source host is not allowlisted: ${initial.hostname}`);

    const stored = config && typeof config === 'object' ? (config as Record<string, unknown>) : {};
    const headers: Record<string, string> = {
      accept: 'application/json, application/atom+xml, application/rss+xml, application/xml, text/xml',
      'user-agent': 'NexEdu-TechRadar/1.0',
    };
    if (typeof stored.etag === 'string') headers['if-none-match'] = stored.etag;
    if (typeof stored.lastModified === 'string') headers['if-modified-since'] = stored.lastModified;

    const response = await fetch(initial, { headers, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    if (response.status === 304) return { body: '', notModified: true };

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new Error('Redirect without location header');
      return this.fetchAllowed(new URL(location, initial).toString(), config, redirectCount + 1);
    }

    if (!response.ok) throw new Error(`HTTP error ${response.status}`);
    const body = await response.text();

    return {
      body,
      etag: response.headers.get('etag') || undefined,
      lastModified: response.headers.get('last-modified') || undefined,
    };
  }
}
