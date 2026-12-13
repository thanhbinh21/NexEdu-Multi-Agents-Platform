import { careerSkillRegistryNamesForLabel } from './career-intelligence.js';
import type { RoadmapDataset } from './roadmap.js';

export interface CareerCatalogSearchResult {
  kind: 'ROADMAP' | 'ITEM';
  id: string;
  label: string;
  itemCount: number;
  detail: string;
}

export interface CareerCatalogSearchOptions {
  roadmapIds?: readonly string[];
  roadmapKinds?: Array<'ROLE_BASED' | 'SKILL_BASED'>;
  includeItems?: boolean;
}

function normalize(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();
}

function rankRoadmap(title: string, slug: string, query: string, registryNames: string[]): number {
  const normalizedTitle = normalize(title);
  const normalizedSlug = normalize(slug.replace(/[-_]/g, ' '));
  if (normalizedTitle === query || normalizedSlug === query) return 120;
  if (registryNames.some((name) => normalize(name) === normalizedTitle || normalize(name) === normalizedSlug)) return 112;
  if (normalizedTitle.startsWith(query) || normalizedSlug.startsWith(query)) return 100;
  if (normalizedTitle.includes(query) || normalizedSlug.includes(query)) return 90;
  if (registryNames.some((name) => normalizedTitle.includes(normalize(name)) || normalizedSlug.includes(normalize(name)))) return 82;
  return 0;
}

export function searchCareerCatalog(dataset: RoadmapDataset, input: string, limit = 8, options: CareerCatalogSearchOptions = {}): CareerCatalogSearchResult[] {
  const query = normalize(input);
  if (query.length < 2 || !Number.isInteger(limit) || limit < 1) return [];

  const allowedRoadmaps = options.roadmapIds === undefined ? undefined : new Set(options.roadmapIds);
  const allowedKinds = new Set(options.roadmapKinds ?? ['SKILL_BASED']);
  const registryNames = careerSkillRegistryNamesForLabel(input.trim());
  const results: Array<CareerCatalogSearchResult & { score: number }> = [];
  for (const roadmap of dataset.roadmaps) {
    if (!allowedKinds.has(roadmap.kind) || (roadmap.status !== 'SUPPORTED' && roadmap.status !== 'PREVIEW')
      || allowedRoadmaps && !allowedRoadmaps.has(roadmap.id)) continue;
    const exactName = rankRoadmap(roadmap.title, roadmap.slug, query, registryNames);
    const scopeMatch = [...roadmap.scope.inScope, roadmap.scope.audience].some((value) => normalize(value).includes(query));
    const descriptiveMatch = normalize(roadmap.description).includes(query);
    const score = exactName || (scopeMatch ? 55 : descriptiveMatch ? 40 : 0);
    if (!score) continue;
    const itemCount = new Set(roadmap.placements.map((placement) => placement.itemId)).size;
    results.push({ kind: 'ROADMAP', id: roadmap.id, label: roadmap.title, itemCount,
      detail: `Lộ trình ${roadmap.kind === 'ROLE_BASED' ? 'nghề nghiệp' : 'kỹ năng'} · ${itemCount} chủ đề NexEdu`, score });
  }

  if (options.includeItems !== false) for (const item of dataset.items) {
    const title = normalize(item.title);
    const aliases = (item.aliases ?? []).map(normalize);
    const tags = (item.tags ?? []).map(normalize);
    const score = title === query ? 110
      : aliases.some((alias) => alias === query) ? 105
        : title.startsWith(query) ? 85
          : aliases.some((alias) => alias.startsWith(query)) ? 78
            : title.includes(query) ? 70
              : tags.some((tag) => tag.includes(query)) ? 55
                : normalize(item.summary).includes(query) ? 35 : 0;
    if (!score) continue;
    results.push({ kind: 'ITEM', id: item.id, label: item.title, itemCount: 1,
      detail: 'Chủ đề NexEdu · phạm vi sẽ được xác nhận ở bản xem trước', score });
  }

  const hasStrongRoadmapMatch = results.some((result) => result.kind === 'ROADMAP' && result.score >= 80);
  return results.filter((result) => options.includeItems === true || !hasStrongRoadmapMatch || result.kind === 'ROADMAP')
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label, 'vi') || a.id.localeCompare(b.id))
    .slice(0, limit).map(({ kind, id, label, itemCount, detail }) => ({ kind, id, label, itemCount, detail }));
}
