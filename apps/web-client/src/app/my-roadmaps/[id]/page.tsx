import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PersonalRoadmapEditor } from '@/components/roadmap/personal/personal-roadmap-editor';

export default async function PersonalRoadmapPage({ params }: { params: Promise<{ id: string }> }) {
  const [route, catalog] = await Promise.all([params, getRoadmapCatalog()]);
  return <PersonalRoadmapEditor planId={route.id} dataset={catalog.success ? catalog.data?.dataset ?? null : null} />;
}
