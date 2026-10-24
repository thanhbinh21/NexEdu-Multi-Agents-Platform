import { LearningOperatorPanel } from '@/components/roadmap/personal/operator/learning-operator-panel';
import { isOperatorTaskId } from '@/components/roadmap/personal/operator/learning-operator-state';
import { getRoadmapCatalog } from '@/app/actions/roadmap';

export default async function LearningOperatorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const taskId = isOperatorTaskId(params.task) ? params.task : undefined;
  const result = await getRoadmapCatalog();
  return <LearningOperatorPanel initialTaskId={taskId} dataset={result.success ? result.data?.dataset ?? null : null} />;
}
