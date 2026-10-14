import { PersonalDraftProvider } from '@/components/roadmap/personal/personal-draft-provider';
import { PersonalRoadmapList } from '@/components/roadmap/personal/personal-roadmap-list';

export default function DashboardMyRoadmapsPage() {
  return (
    <PersonalDraftProvider>
      <PersonalRoadmapList variant="workspace" />
    </PersonalDraftProvider>
  );
}
