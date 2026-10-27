import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PersonalRoadmapCreate } from '@/components/roadmap/personal/editor/personal-roadmap-create';

export default async function NewPersonalRoadmapPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, catalog] = await Promise.all([searchParams, getRoadmapCatalog()]);
  const source = Array.isArray(params.source) ? params.source[0] : params.source;
  const choiceParams = Object.fromEntries(Object.entries(params).flatMap(([key, value]) => {
    if (!key.startsWith('choice.') || value === undefined) return [];
    return [[key, Array.isArray(value) ? value[0] ?? '' : value]];
  }));
  return <PersonalRoadmapCreate dataset={catalog.success ? catalog.data?.dataset ?? null : null} sourceId={source} choiceParams={choiceParams} />;
}
