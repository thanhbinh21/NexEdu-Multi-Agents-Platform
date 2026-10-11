import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PersonalRoadmapCreate } from '@/components/roadmap/personal/personal-roadmap-create';

export default async function NewPersonalRoadmapPage({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  const [params, catalog] = await Promise.all([searchParams, getRoadmapCatalog()]);
  return <PersonalRoadmapCreate dataset={catalog.success ? catalog.data?.dataset ?? null : null} sourceId={params.source} />;
}
