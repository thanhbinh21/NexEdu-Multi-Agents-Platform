import type {
  CanonicalItemCandidate,
  FetchContext,
  TechnologySourceAdapter,
  TechnologySourceRecord,
} from '../types/technology.types.js';
import { cleanCanonicalUrl, generateExternalKey } from '../pipeline/deduplicator.js';
import { parseSourceDate } from '../pipeline/normalizer.js';
import { evaluateRelease } from '../pipeline/release-evaluator.js';

export class GithubReleaseAdapter implements TechnologySourceAdapter {
  supports(kind: string): boolean {
    return kind === 'GITHUB_RELEASE';
  }

  async fetch(source: TechnologySourceRecord, context: FetchContext): Promise<CanonicalItemCandidate[]> {
    const response = await context.fetchAllowed(source.endpoint, source.config);
    if (response.notModified || !response.body) return [];

    const parsed = JSON.parse(response.body);
    if (!Array.isArray(parsed)) return [];

    const config = (source.config && typeof source.config === 'object' ? source.config : {}) as Record<string, unknown>;
    const defaultTags = Array.isArray(config.technologyKeys) ? (config.technologyKeys as string[]) : [];
    const repository = typeof config.repository === 'string' ? config.repository : undefined;
    const vendor = typeof config.vendor === 'string' ? config.vendor : (repository?.split('/')[0] ?? undefined);
    const projectName = typeof config.projectName === 'string' ? config.projectName : (repository?.split('/')[1] || source.name.replace(/Releases?/i, '').trim());

    const candidates: CanonicalItemCandidate[] = [];

    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const rawTag = String(item.tag_name || item.name || '').trim();
      const rawUrl = String(item.html_url || item.url || '').trim();
      if (!rawTag || !rawUrl) continue;

      const rawTitle = String(item.name || rawTag).trim();
      const rawBody = String(item.body || '');
      const canonicalUrl = cleanCanonicalUrl(rawUrl);
      const repoKey = repository || source.key;
      const externalKey = generateExternalKey('github:release', `${repoKey}:${rawTag}`);
      const publishedAt = parseSourceDate(item.published_at || item.created_at);
      if (!publishedAt || publishedAt.getTime() > context.now.getTime()) continue;

      // Semantic Release Evaluation
      const evaluated = evaluateRelease(projectName, rawTitle, rawBody);
      const timeBucket = publishedAt.toISOString().slice(0, 10);
      const releaseGroupKey = `${repoKey.toLowerCase()}:${evaluated.releaseChannel.toLowerCase()}:${timeBucket}`;

      candidates.push({
        externalKey,
        itemType: 'LIBRARY_RELEASE',
        title: evaluated.displayTitle,
        summary: evaluated.displaySummary,
        sourceTitle: rawTitle,
        displayTitle: evaluated.displayTitle,
        sourceSummary: rawBody.slice(0, 1000),
        displaySummary: evaluated.displaySummary,
        canonicalUrl,
        publishedAt,
        vendor,
        repository,
        releaseType: evaluated.releaseChannel === 'SECURITY' ? 'SECURITY' : evaluated.releaseChannel === 'CANARY' ? 'CANARY' : 'STABLE',
        releaseChannel: evaluated.releaseChannel,
        significance: evaluated.significance,
        affectedAreas: evaluated.affectedAreas,
        releaseGroupKey,
        aggregatedVersions: [evaluated.releaseVersion],
        notableChanges: evaluated.notableChanges,
        whatItDoes: evaluated.impact,
        tags: Array.from(new Set([...defaultTags, 'Release', evaluated.releaseChannel, ...evaluated.affectedAreas])),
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
