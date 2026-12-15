import { legacyRoadmapSlug } from '@/components/roadmap/legacy-roadmap';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PersonalRoadmapCreate } from '@/components/roadmap/personal/editor/personal-roadmap-create';

export default async function NewPersonalRoadmapPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, catalog] = await Promise.all([searchParams, getRoadmapCatalog()]);
  const source = Array.isArray(params.source) ? params.source[0] : params.source;
  const target = source ? await legacyRoadmapSlug(source.replace(/^roadmap\./, ''), params) : undefined;
  return <PersonalRoadmapCreate dataset={catalog.success ? catalog.data?.dataset ?? null : null} sourceId={target ? 'roadmap.' + target : source} />;
}
