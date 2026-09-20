import type { GoalJourneyDto } from '@/app/actions/learning';

const DEFAULT_RETURN_PATH = '/dashboard';

/**
 * The journey response is a snapshot. Keeping its identity in one value lets
 * callers reject late responses after a learner switches goal or pack.
 */
export function getGoalJourneyContextKey(journey: GoalJourneyDto | null | undefined): string {
  if (!journey?.goalPlanId) return 'journey:none';
  return [
    journey.goalPlanId,
    journey.goalId ?? '',
    journey.packVersionId ?? '',
    journey.knowledgeStateRevision ?? '',
    journey.pathRevision ?? '',
  ].join(':');
}

export function hasPinnedGoalPack(selection: { packVersionId?: string | null } | null | undefined): boolean {
  return Boolean(selection?.packVersionId);
}

export function isSafeJourneyReturnPath(value: string | null | undefined): value is string {
  if (!value || value.includes('..') || value.includes('\\')) return false;
  return Boolean(value && (
    value === '/dashboard'
    || value.startsWith('/dashboard/')
    || value.startsWith('/dashboard?')
    || value.startsWith('/dashboard#')
  ));
}

export function getSafeJourneyReturnPath(value: string | null | undefined): string {
  return isSafeJourneyReturnPath(value) ? value : DEFAULT_RETURN_PATH;
}

export function buildLearningUnitHref(unitId: string, returnTo = DEFAULT_RETURN_PATH): string {
  const safeUnitId = encodeURIComponent(unitId);
  const safeReturnTo = getSafeJourneyReturnPath(returnTo);
  return `/learn/unit/${safeUnitId}?returnTo=${encodeURIComponent(safeReturnTo)}`;
}

export function getJourneyStatusCopy(journey: GoalJourneyDto): string {
  if (journey.status === 'NO_ACTIVE_GOAL') return 'Chọn một mục tiêu để bắt đầu hành trình học.';
  if (journey.status === 'NEEDS_PUBLISHED_PACK') return 'Mục tiêu đã lưu; hãy chọn một gói kiến thức đã phát hành.';
  if (journey.status === 'PACK_RETIRED') return 'Gói kiến thức hiện tại không còn khả dụng; hãy chọn gói mới.';

  switch (journey.nextAction.action) {
    case 'GOAL_ACHIEVED':
      return 'Bạn đã đạt mục tiêu này theo các phần đã được kiểm chứng.';
    case 'WAIT_UNTIL':
      return 'Bạn đã hoàn thành bước hiện tại; hệ thống sẽ kiểm tra lại khi đến thời điểm phù hợp.';
    case 'BLOCKED':
      return 'Một phần cần được xử lý trước khi bạn tiếp tục.';
    case 'START_PRACTICE':
    case 'REVISE_PRACTICE':
      return 'Bước tiếp theo là thực hành để kiểm tra khả năng áp dụng kiến thức.';
    case 'RETRIEVAL_DUE':
    case 'VERIFY_CLAIM':
      return 'Ôn lại phần này để xác nhận bạn còn nhớ và hiểu đúng.';
    case 'TAKE_KNOWLEDGE_CHECK':
      return 'Hoàn thành bài kiểm tra ngắn được gắn với mục tiêu hiện tại.';
    case 'RESELECT_PACK':
      return 'Hãy chọn lại gói kiến thức để tiếp tục hành trình.';
    default:
      return 'Bước tiếp theo được chọn theo mục tiêu và bằng chứng hiện tại của bạn.';
  }
}
