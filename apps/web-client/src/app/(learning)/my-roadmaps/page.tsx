import { PersonalRoadmapList } from '@/components/roadmap/personal/library/personal-roadmap-list';
import { parsePersonalRoadmapListState } from '@/components/roadmap/personal/library/personal-roadmap-list-state';

export default async function MyRoadmapsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const state = parsePersonalRoadmapListState(await searchParams);
  return <PersonalRoadmapList initialStatus={state.status} initialPage={state.page} />;
}
