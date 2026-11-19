import { normalizeReturnIntent, companionContextRefSchema } from '@lms/types';
import { LearningOperatorPanel } from '@/components/roadmap/personal/operator/learning-operator-panel';
import { isOperatorTaskId } from '@/components/roadmap/personal/operator/learning-operator-state';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { LearningCompanionPanel } from '@/components/roadmap/personal/operator/learning-companion-panel';

export default async function LearningOperatorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const taskId = isOperatorTaskId(params.task) ? params.task : undefined;
  const conversationId = isOperatorTaskId(params.conversation) ? params.conversation : undefined;
  if (params.task && params.conversation) return <p role="alert">Chỉ mở một hội thoại hoặc một yêu cầu lộ trình mỗi lần.</p>;
  const context = companionContextRefSchema.safeParse(params.contextKind === 'LESSON'
    ? {kind: params.contextKind, courseId: params.courseId, lessonId: params.lessonId}
    : {kind: params.contextKind, id: params.id});
  const returnTo = normalizeReturnIntent(typeof params.returnTo === 'string' ? params.returnTo : undefined);
  const result = await getRoadmapCatalog();
  const catalog = result.success ? result.data ?? null : null;
  const mode = params.mode === 'OPERATOR' || params.mode !== 'COMPANION' && (taskId || params.view === 'tasks') ? 'OPERATOR' : 'COMPANION';
  if (mode === 'COMPANION') return <LearningCompanionPanel initialConversationId={conversationId} catalog={catalog} {...(context.success ? {preselect: context.data} : {})} {...(returnTo ? {returnTo} : {})} />;
  return <LearningOperatorPanel initialTaskId={taskId} dataset={catalog?.dataset ?? null} />;
}
