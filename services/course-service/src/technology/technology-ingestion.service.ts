import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { XMLParser } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';

type SourceKind = 'GITHUB_RELEASE' | 'RSS' | 'ARXIV';
type SourceDefinition = {
  key: string;
  name: string;
  kind: SourceKind;
  endpoint: string;
  technologyKeys: string[];
};

type IngestedItem = {
  externalId: string;
  title: string;
  summary: string;
  sourceUrl: string;
  publishedAt: Date;
};

const SOURCE_DEFINITIONS: SourceDefinition[] = [
  { key: 'github-nodejs', name: 'Node.js GitHub Releases', kind: 'GITHUB_RELEASE', endpoint: 'https://api.github.com/repos/nodejs/node/releases?per_page=10', technologyKeys: ['Node.js', 'JavaScript'] },
  { key: 'github-nextjs', name: 'Next.js GitHub Releases', kind: 'GITHUB_RELEASE', endpoint: 'https://api.github.com/repos/vercel/next.js/releases?per_page=10', technologyKeys: ['Next.js', 'React'] },
  { key: 'github-typescript', name: 'TypeScript GitHub Releases', kind: 'GITHUB_RELEASE', endpoint: 'https://api.github.com/repos/microsoft/TypeScript/releases?per_page=10', technologyKeys: ['TypeScript', 'JavaScript'] },
  { key: 'huggingface-blog', name: 'Hugging Face Blog', kind: 'RSS', endpoint: 'https://huggingface.co/blog/feed.xml', technologyKeys: ['Hugging Face', 'AI', 'Machine Learning'] },
  { key: 'arxiv-cs-ai', name: 'arXiv cs.AI', kind: 'ARXIV', endpoint: 'https://export.arxiv.org/api/query?search_query=cat:cs.AI&start=0&max_results=10&sortBy=submittedDate&sortOrder=descending', technologyKeys: ['arXiv', 'AI'] },
  { key: 'arxiv-cs-cl', name: 'arXiv cs.CL', kind: 'ARXIV', endpoint: 'https://export.arxiv.org/api/query?search_query=cat:cs.CL&start=0&max_results=10&sortBy=submittedDate&sortOrder=descending', technologyKeys: ['arXiv', 'NLP'] },
];

const ALLOWED_HOSTS = new Set(['api.github.com', 'huggingface.co', 'export.arxiv.org']);
const MAX_RESPONSE_BYTES = 1_000_000;
const LOCK_KEY = 'nexedu:technology-ingestion:v1';
const xmlParser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', processEntities: false });

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function firstString(...values: unknown[]): string {
  return values.map(asString).find(Boolean) || '';
}

function stripMarkup(value: string): string {
  return value.replace(/<[^>]*>/g, ' ').replace(/&(?:amp|lt|gt|quot|#39|apos);/g, (entity) => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'" }[entity] || entity)).replace(/\s+/g, ' ').trim();
}

function shortSummary(value: string, fallback: string): string {
  const clean = stripMarkup(value) || fallback;
  return clean.length > 700 ? `${clean.slice(0, 697).trimEnd()}...` : clean;
}

function parseDate(value: unknown): Date {
  const parsed = new Date(asString(value));
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function slugPart(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'item';
}

function canonicalUrl(value: string, base: string): string {
  try {
    const url = new URL(value, base);
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : base;
  } catch {
    return base;
  }
}

function parseGithubItems(body: unknown): IngestedItem[] {
  if (!Array.isArray(body)) return [];
  return body.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const item = raw as Record<string, unknown>;
    const externalId = firstString(item.id, item.tag_name, item.name);
    const title = firstString(item.name, item.tag_name);
    const sourceUrl = firstString(item.html_url, item.url);
    return externalId && title && sourceUrl ? [{ externalId, title, summary: shortSummary(asString(item.body), title), sourceUrl, publishedAt: parseDate(item.published_at || item.created_at) }] : [];
  });
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value ? [value] : [];
}

function parseFeedItems(body: string, kind: SourceKind): IngestedItem[] {
  const parsed = xmlParser.parse(body) as Record<string, any>;
  const entries = kind === 'ARXIV'
    ? asArray(parsed.feed?.entry)
    : asArray(parsed.rss?.channel?.item || parsed.feed?.entry);
  return entries.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const item = raw as Record<string, any>;
    const id = firstString(item.id, item.guid, item.link?.['#text'], item.link);
    const link = typeof item.link === 'object' ? firstString(item.link?.['@_href'], item.link?.['#text']) : firstString(item.link);
    const title = stripMarkup(firstString(item.title));
    const summary = firstString(item.summary, item.description, item['content:encoded']);
    const published = firstString(item.published, item.updated, item.pubDate, item['dc:date']);
    const sourceUrl = canonicalUrl(link || id, 'https://export.arxiv.org');
    return id && title && sourceUrl ? [{ externalId: id, title, summary: shortSummary(summary, title), sourceUrl, publishedAt: parseDate(published) }] : [];
  });
}

@Injectable()
export class TechnologyIngestionService implements OnModuleInit {
  private readonly logger = new Logger(TechnologyIngestionService.name);
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      for (const definition of SOURCE_DEFINITIONS) {
        await this.prisma.technologySource.upsert({
          where: { key: definition.key },
          create: { key: definition.key, name: definition.name, kind: definition.kind, endpoint: definition.endpoint, config: {} },
          update: { name: definition.name, kind: definition.kind, endpoint: definition.endpoint },
        });
      }
    } catch (error) {
      this.logger.warn(`Technology source catalog unavailable: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async scheduledRefresh(): Promise<void> {
    await this.refresh();
  }

  async refresh(): Promise<{ sources: number; items: number; failedSources: string[]; skipped: boolean }> {
    if (this.running) return { sources: 0, items: 0, failedSources: [], skipped: true };
    this.running = true;
    let locked = false;
    try {
      const lockRows = await this.prisma.$queryRaw<Array<{ locked: boolean }>>`SELECT pg_try_advisory_lock(hashtext(${LOCK_KEY})) AS locked`;
      locked = Boolean(lockRows[0]?.locked);
      if (!locked) return { sources: 0, items: 0, failedSources: [], skipped: true };

      let itemCount = 0;
      const failedSources: string[] = [];
      for (const definition of SOURCE_DEFINITIONS) {
        const result = await this.refreshSource(definition);
        itemCount += result.items;
        if (result.failed) failedSources.push(definition.key);
      }
      return { sources: SOURCE_DEFINITIONS.length, items: itemCount, failedSources, skipped: false };
    } catch (error) {
      this.logger.warn(`Technology ingestion skipped: ${error instanceof Error ? error.message : 'unknown error'}`);
      return { sources: 0, items: 0, failedSources: [], skipped: true };
    } finally {
      if (locked) await this.prisma.$queryRaw`SELECT pg_advisory_unlock(hashtext(${LOCK_KEY}))`;
      this.running = false;
    }
  }

  private async refreshSource(definition: SourceDefinition): Promise<{ items: number; failed: boolean }> {
    const source = await this.prisma.technologySource.upsert({
      where: { key: definition.key },
      create: { key: definition.key, name: definition.name, kind: definition.kind, endpoint: definition.endpoint, config: {} },
      update: { name: definition.name, kind: definition.kind, endpoint: definition.endpoint },
    });
    if (!source.enabled) return { items: 0, failed: false };

    const fetchedAt = new Date();
    try {
      const response = await this.fetchAllowed(source.endpoint, source.config);
      if (response.notModified) {
        await this.prisma.technologySource.update({ where: { id: source.id }, data: { lastFetchedAt: fetchedAt } });
        return { items: 0, failed: false };
      }
      const items = definition.kind === 'GITHUB_RELEASE'
        ? parseGithubItems(JSON.parse(response.body))
        : parseFeedItems(response.body, definition.kind);
      for (const item of items) await this.upsertItem(definition, item, fetchedAt);
      await this.prisma.technologySource.update({
        where: { id: source.id },
        data: { lastFetchedAt: fetchedAt, lastSuccessAt: fetchedAt, lastError: null, config: { ...(source.config as Record<string, unknown>), etag: response.etag, lastModified: response.lastModified } },
      });
      return { items: items.length, failed: false };
    } catch (error) {
      await this.prisma.technologySource.update({ where: { id: source.id }, data: { lastFetchedAt: fetchedAt, lastError: error instanceof Error ? error.message.slice(0, 500) : 'Unknown ingestion error' } });
      this.logger.warn(`Technology source ${definition.key} failed`);
      return { items: 0, failed: true };
    }
  }

  private async upsertItem(definition: SourceDefinition, item: IngestedItem, fetchedAt: Date): Promise<void> {
    const canonical = canonicalUrl(item.sourceUrl, definition.endpoint);
    const existing = await this.prisma.technologyOpportunity.findFirst({ where: { sourceKind: definition.kind, externalId: item.externalId } });
    const slug = `tech-${slugPart(definition.key)}-${slugPart(item.externalId)}-${createHash('sha1').update(canonical).digest('hex').slice(0, 8)}`.slice(0, 120);
    const data = {
      slug,
      title: item.title.slice(0, 180),
      summary: item.summary,
      sourceName: definition.name,
      sourceUrl: canonical,
      publishedAt: item.publishedAt,
      technologyKeys: definition.technologyKeys,
      goalKeys: [],
      conceptKeys: [],
      learningUnitIds: [],
      impactSummary: null,
      affectedAudience: null,
      learningNeed: null,
      actionLabel: 'Đọc nguồn',
      actionUrl: canonical,
      editorialLabel: 'Tech News',
      contentType: 'INGESTED',
      sourceKind: definition.kind,
      externalId: item.externalId,
      canonicalUrl: canonical,
      provenance: { sourceKey: definition.key, fetchedAt: fetchedAt.toISOString(), language: 'original' },
      lastFetchedAt: fetchedAt,
      ingestionError: null,
      status: 'PUBLISHED',
      ownerId: null,
    };
    if (existing) {
      await this.prisma.technologyOpportunity.update({ where: { id: existing.id }, data });
    } else {
      await this.prisma.technologyOpportunity.create({ data });
    }
  }

  private async fetchAllowed(endpoint: string, config: unknown, redirectCount = 0): Promise<{ body: string; etag?: string; lastModified?: string; notModified?: boolean }> {
    if (redirectCount > 3) throw new Error('Source redirect limit exceeded');
    const initial = new URL(endpoint);
    if (!['http:', 'https:'].includes(initial.protocol)) throw new Error('Source protocol is not allowed');
    if (!ALLOWED_HOSTS.has(initial.hostname)) throw new Error('Source host is not allowlisted');
    const stored = config && typeof config === 'object' ? config as Record<string, unknown> : {};
    const headers: Record<string, string> = { accept: 'application/json, application/atom+xml, application/rss+xml, application/xml, text/xml', 'user-agent': 'NexEdu-TechNews/1.0' };
    if (typeof stored.etag === 'string') headers['if-none-match'] = stored.etag;
    if (typeof stored.lastModified === 'string') headers['if-modified-since'] = stored.lastModified;
    const response = await fetch(initial, { headers, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    if (response.status === 304) return { body: '', notModified: true };
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new Error('Source redirect has no location');
      const redirected = new URL(location, initial);
      if (!ALLOWED_HOSTS.has(redirected.hostname)) throw new Error('Source redirect host is not allowlisted');
      return this.fetchAllowed(redirected.toString(), config, redirectCount + 1);
    }
    if (!response.ok) throw new Error(`Source returned HTTP ${response.status}`);
    const length = Number(response.headers.get('content-length') || 0);
    if (length > MAX_RESPONSE_BYTES) throw new Error('Source response is too large');
    const body = await response.text();
    if (Buffer.byteLength(body, 'utf8') > MAX_RESPONSE_BYTES) throw new Error('Source response is too large');
    return { body, etag: response.headers.get('etag') || undefined, lastModified: response.headers.get('last-modified') || undefined };
  }
}

export { parseFeedItems };
