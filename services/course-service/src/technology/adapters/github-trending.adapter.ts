import type {
  CanonicalItemCandidate,
  FetchContext,
  TechnologySourceAdapter,
  TechnologySourceRecord,
} from '../types/technology.types.js';
import { cleanCanonicalUrl, generateExternalKey } from '../pipeline/deduplicator.js';
import { parseSourceDate } from '../pipeline/normalizer.js';
import { extractStructuredReadme } from '../pipeline/readme-extractor.js';

export class GithubTrendingAdapter implements TechnologySourceAdapter {
  supports(kind: string): boolean {
    return kind === 'GITHUB_TRENDING';
  }

  async fetch(source: TechnologySourceRecord, context: FetchContext): Promise<CanonicalItemCandidate[]> {
    const response = await context.fetchAllowed(source.endpoint, source.config);
    if (response.notModified || !response.body) return [];

    let parsed: any;
    try {
      parsed = JSON.parse(response.body);
    } catch {
      return [];
    }

    const items: Array<Record<string, unknown>> = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];

    const candidates: CanonicalItemCandidate[] = [];

    for (const raw of items) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, any>;
      const fullName = String(item.full_name || item.name || '').trim();
      const rawUrl = String(item.html_url || item.url || '').trim();
      if (!fullName || !rawUrl) continue;

      const [owner, namePart] = fullName.includes('/') ? fullName.split('/') : ['unknown', fullName];
      const repoName = namePart || fullName;
      const canonicalUrl = cleanCanonicalUrl(rawUrl);
      const externalKey = generateExternalKey('github:repo', fullName);
      const stars = Number(item.stargazers_count ?? item.stars ?? 0);
      const forks = Number(item.forks_count ?? item.forks ?? 0);
      const starsDelta24h = Number(item.stars_today ?? item.currentPeriodStars ?? item.stars_delta_24h ?? 0);
      const rawStarsDelta7d = item.stars_this_week ?? item.stars_delta_7d;
      const starsDelta7d = rawStarsDelta7d == null ? undefined : Number(rawStarsDelta7d);
      const language = item.language ? String(item.language).trim() : undefined;
      const description = String(item.description || item.summary || fullName).trim();
      const publishedAt = parseSourceDate(item.pushed_at || item.created_at);
      if (!publishedAt || publishedAt.getTime() > context.now.getTime()) continue;
      const rawTopics = Array.isArray(item.topics) ? item.topics.map(String) : [];

      // Extract structured README summary (with fallback to description)
      const rawReadme = typeof item.readme === 'string' ? item.readme : undefined;
      const readmeSummary = extractStructuredReadme(rawReadme, {
        fullName,
        description,
        starsDelta24h,
        starsDelta7d,
        primaryLanguage: language,
        topics: rawTopics,
      });

      // Semantic display title: e.g. "Browser Use — framework giúp AI Agent điều khiển trình duyệt"
      const tagline = description && description !== fullName
        ? description.replace(new RegExp(`^${repoName}\\s*[-:—]\\s*`, 'i'), '').trim()
        : readmeSummary.whatItDoes.slice(0, 80);
      const displayTitle = tagline ? `${repoName} — ${tagline.slice(0, 90)}` : fullName;

      const significance = ((starsDelta7d ?? 0) > 5000 || starsDelta24h > 1000) ? 'HIGH' : 'MEDIUM';
      const tags = Array.from(new Set(['GitHub', 'Open Source', ...(language ? [language] : []), ...rawTopics.slice(0, 3)]));

      candidates.push({
        externalKey,
        itemType: 'REPOSITORY',
        title: displayTitle,
        summary: readmeSummary.whatItDoes,
        sourceTitle: fullName,
        displayTitle,
        sourceSummary: description,
        displaySummary: readmeSummary.whatItDoes,
        canonicalUrl,
        publishedAt,
        vendor: owner,
        repository: fullName,
        stars,
        starsDelta24h,
        starsDelta7d,
        forks,
        primaryLanguage: language,
        whatItDoes: readmeSummary.whatItDoes,
        // Repository size and README-derived copy are not evidence of a current trend.
        whyTrending: readmeSummary.whyTrending || undefined,
        keyFeatures: readmeSummary.keyFeatures,
        useCases: readmeSummary.useCases,
        readmeHash: readmeSummary.readmeHash,
        significance,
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
