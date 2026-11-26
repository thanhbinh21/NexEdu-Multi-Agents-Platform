import { PersonalRoadmapList } from '@/components/roadmap/personal/library/personal-roadmap-list';
import { parsePersonalRoadmapListState } from '@/components/roadmap/personal/library/personal-roadmap-list-state';
import { LearnerWorkspaceShell } from '@/components/dashboard/learner-workspace-shell';

export default async function MyRoadmapsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const state = parsePersonalRoadmapListState(await searchParams);
  return (
    <LearnerWorkspaceShell>
      <PersonalRoadmapList variant="workspace" initialStatus={state.status} initialPage={state.page} />
    </LearnerWorkspaceShell>
  );
}
