import { XMLParser } from 'fast-xml-parser';
import type {
  CanonicalItemCandidate,
  FetchContext,
  TechnologySourceAdapter,
  TechnologySourceRecord,
} from '../types/technology.types.js';
import { cleanCanonicalUrl, generateExternalKey } from '../pipeline/deduplicator.js';
import { parseSourceDate, stripHtml, truncateSummary } from '../pipeline/normalizer.js';

export class GenericRssAdapter implements TechnologySourceAdapter {
  private readonly parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    processEntities: false,
  });

  supports(kind: string): boolean {
    return kind === 'RSS' || kind === 'ARXIV';
  }

  async fetch(source: TechnologySourceRecord, context: FetchContext): Promise<CanonicalItemCandidate[]> {
    const response = await context.fetchAllowed(source.endpoint, source.config);
    if (response.notModified || !response.body) return [];

    let parsed: any;
    try {
      parsed = this.parser.parse(response.body);
    } catch {
      return [];
    }

    const isArxiv = source.kind === 'ARXIV';
    const channelItems = isArxiv
      ? parsed.feed?.entry
      : parsed.rss?.channel?.item || parsed.feed?.entry;
    const entries: any[] = Array.isArray(channelItems) ? channelItems : [channelItems].filter(Boolean);

    const config = (source.config && typeof source.config === 'object' ? source.config : {}) as Record<string, unknown>;
    const defaultTags = Array.isArray(config.technologyKeys) ? (config.technologyKeys as string[]) : [];

    const candidates: CanonicalItemCandidate[] = [];

    for (const raw of entries) {
      if (!raw || typeof raw !== 'object') continue;
      const rawTitle = stripHtml(String(raw.title?.['#text'] || raw.title || '')).trim();
      const rawLink = typeof raw.link === 'object'
        ? String(raw.link?.['@_href'] || raw.link?.['#text'] || '')
        : String(raw.link || '');
      const rawId = String(raw.id || raw.guid?.['#text'] || raw.guid || rawLink || '').trim();

      if (!rawTitle || (!rawLink && !rawId)) continue;

      const canonicalUrl = cleanCanonicalUrl(rawLink || rawId, source.baseUrl || source.endpoint);
      const rawSummary = String(raw.summary || raw.description || raw['content:encoded'] || rawTitle);
      const summary = truncateSummary(rawSummary, 600);
      const publishedAt = parseSourceDate(raw.published || raw.pubDate || raw.updated || raw['dc:date']);
      if (!publishedAt || publishedAt.getTime() > context.now.getTime()) continue;

      const itemType = isArxiv ? 'PAPER' : 'ARTICLE';
      const prefix = isArxiv ? 'arxiv' : `rss:${source.key}`;
      const externalKey = generateExternalKey(prefix, rawId || canonicalUrl);

      const tags = Array.from(new Set([...defaultTags, isArxiv ? 'Research Paper' : 'Tech Blog']));

      candidates.push({
        externalKey,
        itemType,
        title: rawTitle,
        summary: summary || rawTitle,
        canonicalUrl,
        publishedAt,
        primaryFinding: isArxiv ? summary.slice(0, 300) : undefined,
        tags,
        provenance: {
          sourceKey: source.key,
          sourceUrl: canonicalUrl,
          fetchedAt: context.now.toISOString(),
        },
      });
    }

    return candidates;
  }
}
