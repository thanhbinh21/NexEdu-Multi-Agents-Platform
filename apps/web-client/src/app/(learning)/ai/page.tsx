import { Suspense } from 'react';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { AiWorkspaceAuthLoading } from '@/components/ai/ai-workspace-shell';
import { AgentWorkspace } from '@/components/roadmap/personal/operator/agent-workspace';

export const metadata = { title: 'NexEdu AI' };

export default async function AiPage() {
  const result = await getRoadmapCatalog();
  return (
    <Suspense fallback={<AiWorkspaceAuthLoading />}>
      <AgentWorkspace catalog={result.success ? result.data ?? null : null} workspacePath="/ai" />
    </Suspense>
  );
}
