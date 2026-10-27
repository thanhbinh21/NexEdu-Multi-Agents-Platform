import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PersonalRoadmapEditor } from '@/components/roadmap/personal/editor/personal-roadmap-editor';
import { PersonalRoadmapLearning } from '@/components/roadmap/personal/learning/personal-roadmap-learning';

export default async function PersonalRoadmapPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [route, query, catalog] = await Promise.all([params, searchParams, getRoadmapCatalog()]);
  const props = { planId: route.id, dataset: catalog.success ? catalog.data?.dataset ?? null : null };
  return query.edit === '1' ? <PersonalRoadmapEditor {...props} /> : <PersonalRoadmapLearning {...props} />;
}
