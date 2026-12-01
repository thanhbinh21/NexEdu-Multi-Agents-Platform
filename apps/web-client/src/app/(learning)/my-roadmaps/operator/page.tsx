import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { companionContextRefSchema, normalizeReturnIntent } from '@lms/types';
import { AgentWorkspace } from '@/components/roadmap/personal/operator/agent-workspace';
import { isOperatorTaskId } from '@/components/roadmap/personal/operator/learning-operator-state';

export default async function LearningOperatorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const taskId = isOperatorTaskId(params.task) ? params.task : undefined;
  const conversationId = isOperatorTaskId(params.conversation) ? params.conversation : undefined;
  if (taskId && conversationId) {
    return <p role="alert">Chỉ mở một hội thoại hoặc một yêu cầu lộ trình mỗi lần.</p>;
  }
  const context = companionContextRefSchema.safeParse(
    params.contextKind === 'LESSON'
      ? { kind: params.contextKind, courseId: params.courseId, lessonId: params.lessonId }
      : { kind: params.contextKind, id: params.id, ...(params.roadmapId ? { roadmapId: params.roadmapId } : {}) },
  );
  const returnTo = normalizeReturnIntent(typeof params.returnTo === 'string' ? params.returnTo : undefined) ?? undefined;
  const result = await getRoadmapCatalog();
  const catalog = result.success ? result.data ?? null : null;

  return (
    <AgentWorkspace
      catalog={catalog}
      returnTo={returnTo}
      initialTaskId={taskId}
      initialConversationId={conversationId}
      preselect={context.success ? context.data : undefined}
    />
  );
}
