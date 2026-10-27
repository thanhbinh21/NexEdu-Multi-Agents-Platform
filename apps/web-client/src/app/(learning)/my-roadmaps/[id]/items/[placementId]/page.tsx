import { PersonalRoadmapReader } from '@/components/roadmap/personal/learning/personal-roadmap-reader';

export default async function PersonalRoadmapItemPage({ params }: { params: Promise<{ id: string; placementId: string }> }) {
  const route = await params;
  return <PersonalRoadmapReader planId={route.id} placementId={route.placementId} />;
}
