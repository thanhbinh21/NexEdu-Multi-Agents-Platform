import { XMLParser } from 'fast-xml-parser';
import type {
  CanonicalItemCandidate,
  FetchContext,
  TechnologySourceAdapter,
  TechnologySourceRecord,
} from '../types/technology.types.js';
import { cleanCanonicalUrl, generateExternalKey } from '../pipeline/deduplicator.js';
import { parseSafeDate, stripHtml, truncateSummary } from '../pipeline/normalizer.js';

export class AiOfficialBlogAdapter implements TechnologySourceAdapter {
  private readonly parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    processEntities: false,
  });

  supports(kind: string): boolean {
    return kind === 'AI_OFFICIAL';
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

    const config = (source.config && typeof source.config === 'object' ? source.config : {}) as Record<string, unknown>;
    const vendor = typeof config.vendor === 'string' ? config.vendor : this.detectVendor(source.name);

    const channelItems = parsed.rss?.channel?.item || parsed.feed?.entry || [];
    const entries: any[] = Array.isArray(channelItems) ? channelItems : [channelItems].filter(Boolean);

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
      const rawSummary = String(raw.description || raw.summary || raw['content:encoded'] || rawTitle);
      const summary = truncateSummary(rawSummary, 600);
      const publishedAt = parseSafeDate(raw.pubDate || raw.published || raw.updated, context.now);

      // Detect if model release or article
      const lowerTitle = rawTitle.toLowerCase();
      const isModelRelease = /model|gpt|claude|gemini|llama|release|announcing|introducing|o1|o3/i.test(lowerTitle);
      const itemType = isModelRelease ? 'MODEL_RELEASE' : 'ARTICLE';

      const externalKey = generateExternalKey(
        `ai:${vendor.toLowerCase()}`,
        rawId || rawTitle,
      );

      const tags = Array.from(new Set(['AI', vendor, isModelRelease ? 'Model Release' : 'Research']));

      candidates.push({
        externalKey,
        itemType,
        title: rawTitle,
        summary: summary || `${vendor} công bố cập nhật mới: ${rawTitle}`,
        canonicalUrl,
        publishedAt,
        vendor,
        whatItDoes: isModelRelease ? `${vendor} phát hành/cập nhật mô hình AI: ${rawTitle}` : summary,
        keyFeatures: isModelRelease ? ['Cải tiến năng lực suy luận', 'Cập nhật API và benchmark hiệu năng'] : [],
        useCases: isModelRelease ? ['Tích hợp LLM vào ứng dụng', 'Tối ưu chi phí và tốc độ xử lý'] : [],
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

  private detectVendor(name: string): string {
    const lower = name.toLowerCase();
    if (lower.includes('openai')) return 'OpenAI';
    if (lower.includes('anthropic') || lower.includes('claude')) return 'Anthropic';
    if (lower.includes('google') || lower.includes('deepmind') || lower.includes('gemini')) return 'Google';
    if (lower.includes('meta')) return 'Meta';
    if (lower.includes('hugging')) return 'Hugging Face';
    return 'AI Provider';
  }
}
