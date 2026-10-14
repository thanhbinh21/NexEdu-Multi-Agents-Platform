import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PersonalRoadmapLearning } from '@/components/roadmap/personal/personal-roadmap-learning';

export default async function PersonalRoadmapPage({ params }: { params: Promise<{ id: string }> }) {
  const [route, catalog] = await Promise.all([params, getRoadmapCatalog()]);
  return <PersonalRoadmapLearning planId={route.id} dataset={catalog.success ? catalog.data?.dataset ?? null : null} />;
}
