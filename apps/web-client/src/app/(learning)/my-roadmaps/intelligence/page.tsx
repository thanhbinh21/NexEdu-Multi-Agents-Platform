import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { PersonalRoadmapIntelligence } from '@/components/roadmap/personal/intelligence/personal-roadmap-intelligence';

export default async function PersonalRoadmapIntelligencePage() {
  const result = await getRoadmapCatalog();
  return <PersonalRoadmapIntelligence dataset={result.success ? result.data?.dataset ?? null : null} />;
}
