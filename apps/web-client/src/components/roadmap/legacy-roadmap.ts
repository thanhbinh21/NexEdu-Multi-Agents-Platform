import { getRoadmapCatalog, getRoadmapProgressHistory } from '@/app/actions/roadmap';

const replacements = {
  frontend: {
    key: 'choice.frontend.framework-track',
    choices: { 'track-react': 'frontend-react', 'track-vue': 'frontend-vue' },
  },
  'cloud-engineer': {
    key: 'choice.cloud.provider-choice',
    choices: { 'choice-aws': 'cloud-engineer-aws', 'choice-cloud-agnostic': 'cloud-engineer-multicloud' },
  },
};

export async function legacyRoadmapSlug(
  slug: string,
  query: Record<string, string | string[] | undefined>,
  itemId?: string,
) {
  if (slug !== 'frontend' && slug !== 'cloud-engineer') return;
  const { key, choices } = replacements[slug];
  const targets = Object.values(choices);
  if (itemId) {
    const catalog = await getRoadmapCatalog();
    const matches = catalog.data?.dataset.roadmaps.filter(r =>
      targets.includes(r.slug) && r.placements.some(p => p.itemId === itemId));
    if (matches?.length === 1) return matches[0].slug;
  }
  const explicit = Object.entries(choices).find(([id]) => id === query[key]);
  if (explicit) return explicit[1];
  const history = await getRoadmapProgressHistory();
  return history.data?.entries.find(entry => targets.includes(entry.slug))?.slug ?? targets[0];
}

export function legacyRoadmapHref(slug: string, view: string | string[] | undefined, itemId?: string) {
  const path = itemId ? '/items/' + encodeURIComponent(itemId) : '';
  const suffix = view === 'graph' || view === 'sections' ? '?view=' + view : '';
  return '/roadmaps/' + slug + path + suffix;
}
