import { createHash } from 'node:crypto';
import {
  normalizeRoadmapSearchText,
  type ResearchEvidenceV1,
  type ResearchPlanV1,
} from '@lms/types';
import { getPublicRoadmapCatalog } from '../learning-companion/course-roadmap.source.js';
import { tokenizeResearchTerms } from './research-source-reader.js';

function matchesTerm(text: string, term: string): boolean {
  return term.length > 3 ? text.includes(term) : text.split(/[^a-z0-9]+/u).includes(term);
}

export type CatalogReaderDeps = {
  loadCatalog?: typeof getPublicRoadmapCatalog;
  maxItems?: number;
};

/**
 * Extracts up to 2-3 matching SUPPORTED/PREVIEW roadmaps from NexEdu's public Catalog
 * as verified NEXEDU_PUBLIC evidence items (ev-cat-...) without extra LLM calls.
 * Fails open to [] when Course service is unavailable so external research continues.
 */
export async function collectCatalogResearchEvidence(
  plan: Pick<ResearchPlanV1, 'queries' | 'subQuestions' | 'researchMode'>,
  goal: string,
  signal: AbortSignal,
  deps: CatalogReaderDeps = {},
): Promise<ResearchEvidenceV1[]> {
  if (signal.aborted) return [];
  const loadCatalog = deps.loadCatalog ?? getPublicRoadmapCatalog;
  const maxItems = deps.maxItems ?? (plan.researchMode === 'PROJECT_TO_SKILL' ? 3 : 2);

  let snapshot;
  try {
    snapshot = await loadCatalog(signal);
  } catch {
    return [];
  }

  const rawText = [goal, ...plan.queries, ...plan.subQuestions.map((q) => q.question)].join(' ');
  const terms = new Set([
    ...tokenizeResearchTerms(rawText),
    ...tokenizeResearchTerms(normalizeRoadmapSearchText(rawText)),
  ]);
  if (terms.size === 0) return [];

  const itemsById = new Map(snapshot.dataset.items.map((item) => [item.id, item]));
  const eligible = snapshot.dataset.roadmaps.filter(
    (roadmap) => roadmap.status === 'SUPPORTED' || roadmap.status === 'PREVIEW',
  );

  const ranked = eligible
    .map((roadmap) => {
      const placedItems = roadmap.placements
        .map((p) => itemsById.get(p.itemId))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));
      const matchedItems = placedItems.filter((item) => {
        const hay = normalizeRoadmapSearchText(`${item.title} ${item.summary} ${(item.aliases ?? []).join(' ')}`);
        return [...terms].some((t) => t.length >= 2 && matchesTerm(hay, t));
      });

      const titleNorm = normalizeRoadmapSearchText(`${roadmap.title} ${roadmap.slug}`);
      const scopeText = normalizeRoadmapSearchText(
        `${roadmap.description} ${roadmap.scope.inScope.join(' ')} ${roadmap.scope.outcomes.map((o) => o.description).join(' ')}`,
      );

      let score = 0;
      for (const term of terms) {
        if (matchesTerm(titleNorm, term)) score += 20;
        if (matchesTerm(scopeText, term)) score += 8;
      }
      score += matchedItems.length * 6;
      if (roadmap.status === 'SUPPORTED' && score > 0) score += 5;

      return { roadmap, matchedItems: matchedItems.length ? matchedItems : placedItems.slice(0, 4), score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems);

  const now = new Date().toISOString();
  return ranked.map(({ roadmap, matchedItems }) => {
    const itemTitles = matchedItems.slice(0, 6).map((item) => item.title).join(', ');
    const outcomes = roadmap.scope.outcomes.slice(0, 3).map((o) => o.description).join('; ');
    const excerpt = [
      `Roadmap NexEdu: ${roadmap.title} (${roadmap.status}, slug: ${roadmap.slug}).`,
      roadmap.description ? `Mô tả: ${roadmap.description}` : '',
      roadmap.scope.inScope.length ? `Phạm vi: ${roadmap.scope.inScope.slice(0, 5).join(', ')}.` : '',
      outcomes ? `Mục tiêu: ${outcomes}.` : '',
      itemTitles ? `Chủ đề nổi bật: ${itemTitles}.` : '',
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 1_600);

    return {
      evidenceId: `ev-cat-${createHash('sha256').update(roadmap.id).digest('hex').slice(0, 10)}`,
      sourceKind: 'NEXEDU_PUBLIC',
      publisherKey: 'nexedu-public-catalog',
      normalizedUrl: `/roadmaps/${roadmap.slug}`,
      entityId: roadmap.id,
      title: roadmap.title.slice(0, 300),
      locator: `catalog:roadmap:${roadmap.id}`,
      retrievedAt: now,
      publishedAtOrVersion: roadmap.status,
      contentHash: createHash('sha256').update(excerpt, 'utf8').digest('hex'),
      rightsRef: 'NEXEDU_PUBLIC_CATALOG',
      excerpt,
      stale: false,
    };
  });
}
