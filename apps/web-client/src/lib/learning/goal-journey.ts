import type { GoalJourneyDto } from '@/app/actions/learning';
import { normalizeReturnIntent } from '../return-intent';

const DEFAULT_RETURN_PATH = '/dashboard';

/**
 * The journey response is a snapshot. Keeping its identity in one value lets
 * callers reject late responses after a learner switches goal or pack.
 */
export function getGoalJourneyContextKey(journey: GoalJourneyDto | null | undefined): string {
  if (!journey) return 'journey:none';
  return [
    journey.goalPlanId ?? journey.mode ?? 'exploration',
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

export function buildLearningUnitHref(unitId: string, returnTo = DEFAULT_RETURN_PATH, goalPlanId?: string | null, expectedPersonalPathRevision?: number): string {
  const safeUnitId = encodeURIComponent(unitId);
  const safeReturnTo = normalizeReturnIntent(returnTo) ?? DEFAULT_RETURN_PATH;
  const params = new URLSearchParams({ returnTo: safeReturnTo });
  if (goalPlanId) params.set('goalPlanId', goalPlanId);
  if (Number.isSafeInteger(expectedPersonalPathRevision) && expectedPersonalPathRevision! >= 0) {
    params.set('personalPathRevision', String(expectedPersonalPathRevision));
  }
  return `/learn/unit/${safeUnitId}?${params.toString()}`;
}

export function getJourneyStatusCopy(journey: GoalJourneyDto): string {
  if (journey.status === 'NO_ACTIVE_GOAL') return 'Bạn có thể học tự do hoặc chọn một lộ trình để lưu và tiếp tục.';
  if (journey.status === 'NEEDS_PUBLISHED_PACK') return 'Chưa có nội dung đã phát hành phù hợp với lựa chọn cũ. Bạn vẫn có thể xem lộ trình công khai và chọn phạm vi khác.';
  if (journey.status === 'PACK_RETIRED') return 'Phiên bản hiện tại đã ngừng nhận lựa chọn mới. Lịch sử vẫn giữ nguyên; hãy xem trạng thái trước khi chọn phiên bản khác.';

  switch (journey.nextAction.action) {
    case 'NO_ACTION':
      return journey.progression?.completedSelfPractice ? 'Đã đi qua lượt tự luyện. Bạn có thể đọc lại hoặc chọn nhu cầu khác; tự kiểm tra không tạo mastery hay VERIFIED.' : 'Chọn nội dung để tiếp tục khám phá.';
    case 'LEARN_UNIT':
      return journey.nextAction.reasonCode === 'SELF_CHECK_NEEDS_REVISIT' ? 'Xem lại lời giải và thử lại phần cần ôn.' : journey.nextAction.reasonCode === 'SELF_CHECK_TRY_FIRST' ? 'Thử tự kiểm tra trước; đọc lại mô hình khi cần.' : 'Đọc mô hình và tự kiểm tra để tiếp tục.';
    case 'GOAL_ACHIEVED':
      return 'Các yêu cầu kiến thức đã lưu đang đạt theo bằng chứng hiện có; điều này không xác nhận outcome ngoài phạm vi đã chọn.';
    case 'WAIT_UNTIL':
      return 'Bạn đã hoàn thành bước hiện tại; hệ thống sẽ kiểm tra lại khi đến thời điểm phù hợp.';
    case 'BLOCKED':
      return journey.nextAction.reasonCode === 'OUTSIDE_COVERAGE' ? 'Trọng tâm này chưa có nội dung tương ứng trong lộ trình đã chọn. Hãy chọn một chủ đề có nội dung hoặc xem các lựa chọn khác.' : 'Một phần cần được xử lý trước khi bạn tiếp tục.';
    case 'START_PRACTICE':
    case 'REVISE_PRACTICE':
      return 'Bước tiếp theo là thực hành để kiểm tra khả năng áp dụng kiến thức.';
    case 'RETRIEVAL_DUE':
    case 'VERIFY_CLAIM':
      return 'Ôn lại phần này để xác nhận bạn còn nhớ và hiểu đúng.';
    case 'TAKE_KNOWLEDGE_CHECK':
      return 'Hoàn thành bài kiểm tra ngắn được gắn với mục tiêu hiện tại.';
    case 'RESELECT_PACK':
      return 'Hãy xem lựa chọn lộ trình để tiếp tục hành trình.';
    default:
      return 'Bước tiếp theo được chọn theo mục tiêu và bằng chứng hiện tại của bạn.';
  }
}
