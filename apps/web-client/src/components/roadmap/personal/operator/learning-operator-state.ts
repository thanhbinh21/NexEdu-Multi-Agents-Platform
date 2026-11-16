import type { OperatorTaskView } from '@lms/types';

export type OperatorCapabilities = {
  enabled: boolean;
  supportedKinds?: Array<'GOAL_TO_SKILLS' | 'EDIT_OWNED_ROADMAP' | 'ARCHIVE_CREATED_PLAN'>;
  allowApply: boolean;
  providerEnabled: boolean;
  provider: string;
  model: string | null;
  profileVersion: string;
  policyVersion: string;
  termsVersion: string | null;
  disclosure: string | null;
  executionMode: string;
  bounds: { skills: number; calls: number; tools: number; activeMs: number };
};

export type OperatorPendingCommand = { path: string; body: Record<string, unknown>; submittedDraft?: string };

export function canRebindExistingRoadmapAction(recovery: {
  phase: string;
  recoveryAvailable: boolean;
  taskId?: string;
  expectedRevision?: number;
  operatorConsent?: unknown;
} | null | undefined): boolean {
  return recovery?.phase === 'PREPARED' && recovery.recoveryAvailable && isOperatorTaskId(recovery.taskId)
    && recovery.expectedRevision === undefined && !recovery.operatorConsent;
}

export function isOperatorAuthContextChanged(response: { code: number; data: unknown | null }) {
  return response.code === 401 || response.code === 409 && response.data === null;
}

export function operatorStorageKey(actorId: string) {
  return `nexedu-learning-operator:${actorId}`;
}

export function isOperatorTaskId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function readOperatorTaskId(raw: string | null): string | null {
  return readOperatorRecovery(raw)?.taskId ?? null;
}

export function readOperatorRecovery(raw: string | null): { taskId?: string; requestId?: string } | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    if ('taskId' in value && isOperatorTaskId(value.taskId)) return { taskId: value.taskId };
    if ('requestId' in value && isOperatorTaskId(value.requestId)) return { requestId: value.requestId };
  } catch { /* Invalid recovery metadata is discarded by its caller. */ }
  return null;
}

export function isOperatorTaskActive(task: OperatorTaskView) {
  return !['COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(task.status);
}

function operatorPendingActionMatchesTask(task: OperatorTaskView) {
  const action = task.pendingAction;
  if (!action) return true;
  const append = task.proposal?.append;
  const edit = task.proposal?.edit;
  const target = edit ?? append;
  return action.lane === 'OPERATOR' && action.operation === (edit ? edit.operation.kind : append ? 'APPEND' : 'CREATE')
    && action.taskId === task.taskId && action.taskRevision === task.revision
    && action.operationId === task.proposal?.operationId && action.proposalRevision === task.proposal?.revision
    && action.recipeHash === task.proposal?.recipeHash && action.effectiveHash === task.proposal?.effectiveHash
    && (target ? action.planId === target.planId && action.expectedRevision === target.revision : !action.planId && !action.expectedRevision);
}

export function operatorTaskNeedsRecovery(task: OperatorTaskView) {
  if (task.status === 'UNKNOWN' || task.harness?.state === 'UNKNOWN' || task.pendingAction?.state === 'UNKNOWN' || !operatorPendingActionMatchesTask(task)) return true;
  if (task.outcome && 'kind' in task.outcome && typeof task.outcome.kind === 'string') {
    return ['UNKNOWN', 'APPLIED_UNVERIFIED', 'INTEGRITY_FAILURE'].includes(task.outcome.kind);
  }
  if (task.outcome && 'status' in task.outcome && task.outcome.status === 'APPLIED_UNVERIFIED') return true;
  if (task.outcome && 'reason' in task.outcome && typeof task.outcome.reason === 'string') {
    return ['UNKNOWN_OUTCOME', 'NO_EFFECT_FENCED'].includes(task.outcome.reason);
  }
  if (task.outcome && 'reason' in task.outcome && ['UNAVAILABLE', 'QUOTA_EXCEEDED'].includes(String(task.outcome.reason))) return false;
  return ['COMPLETED', 'PARTIAL'].includes(task.status);
}

export function operatorVisibleStatus(task: OperatorTaskView): OperatorTaskView['status'] | 'UNKNOWN' {
  return task.harness?.state === 'UNKNOWN' || task.pendingAction?.state === 'UNKNOWN'
    || !operatorPendingActionMatchesTask(task) ? 'UNKNOWN' : task.status;
}

export function operatorAutoPollDelay(task: OperatorTaskView | null, attempt: number, failedReads = 0) {
  if (!task) return Math.min(30_000, 2_000 * 2 ** Math.max(0, failedReads));
  if (operatorTaskNeedsRecovery(task)) return 15_000;
  if (task.status === 'WAITING_INPUT' || task.status === 'WAITING_CONFIRMATION') return null;
  if (task.status === 'RUNNING' || task.status === 'VERIFYING') return Math.min(30_000, 4_000 * 2 ** Math.max(0, failedReads));
  if (task.status === 'QUEUED' || task.status === 'APPLY_QUEUED') return Math.min(30_000, 2_000 * 2 ** Math.max(0, attempt));
  return null;
}

export function operatorCommandRejectionMessage(code: number, data: unknown): string | null {
  if (code < 400 || code >= 500) return null;
  const reason = typeof data === 'object' && data !== null && 'reason' in data && typeof data.reason === 'string'
    ? data.reason.toUpperCase() : '';
  const messages: Record<string, string> = {
    STALE_TASK: 'Yêu cầu đã thay đổi. Trạng thái mới đang được tải để bạn kiểm tra trước khi tiếp tục.',
    STALE_PROPOSAL: 'Đề xuất đã thay đổi. Trạng thái mới đang được tải để bạn kiểm tra hoặc cập nhật bản xem trước.',
    OUTSIDE_SCOPE: 'Thao tác nằm ngoài phạm vi đã chọn. Hãy kiểm tra lại lộ trình và nội dung cần thay đổi trước khi chuẩn bị bản xem trước mới.',
    NO_MATCHING_SKILL: 'Chưa tìm thấy Skill công khai phù hợp. Hãy diễn đạt mục tiêu cụ thể hơn hoặc thử một chủ đề công nghệ khác.',
    UNSUPPORTED_COVERAGE: 'Chưa thể chuẩn bị bản xem trước cho nội dung này. Hãy chọn phạm vi hẹp hơn hoặc tiếp tục quản lý My Roadmap thủ công.',
    ALREADY_PRESENT: 'Skill này đã có trong My Roadmap nên không có thay đổi nào được lưu. Bạn có thể chọn Skill khác.',
    INVALID_INPUT: 'Thông tin gửi lên chưa hợp lệ. Hãy chỉnh mục tiêu hoặc đề xuất rồi thử lại.',
    QUOTA_EXCEEDED: 'Yêu cầu đã chạm giới hạn xử lý. Chưa có xác nhận thành công; hãy kiểm tra trạng thái trước khi tiếp tục.',
    CAPACITY_UNAVAILABLE: 'AI đang tạm thời chưa khả dụng. Bạn có thể quay lại sau để tiếp tục yêu cầu này.',
    PROVIDER_RATE_LIMITED: 'Yêu cầu đang tạm giới hạn. Hãy kiểm tra trạng thái rồi thử lại sau.',
    BUSY: 'Hệ thống đang bận và chưa nhận thao tác này. Hãy kiểm tra trạng thái rồi thử lại sau.',
    UNAVAILABLE: 'NexEdu chưa thể hoàn tất yêu cầu và chưa xác nhận thao tác. Hãy kiểm tra trạng thái rồi thử lại sau.',
    CONSENT_STALE: 'Thông tin đồng ý đã thay đổi. Hãy bắt đầu yêu cầu mới và xem lại nội dung trước khi tiếp tục.',
    EXPIRED: 'Yêu cầu đã hết hạn. Hãy kiểm tra trạng thái rồi bắt đầu yêu cầu mới nếu cần.',
  };
  return messages[reason] ?? 'Máy chủ đã từ chối thao tác. Chưa có xác nhận thành công; hãy kiểm tra trạng thái trước khi tiếp tục.';
}

export function operatorCommandErrorMessage(code: number, data: unknown): string {
  return operatorCommandRejectionMessage(code, data)
    ?? 'Chưa xác định được kết quả thao tác. Yêu cầu vẫn được giữ; hãy kiểm tra trạng thái trước khi tiếp tục.';
}

export function operatorTraceSummary(trace: OperatorTaskView['toolTrace'][number]) {
  const tools: Record<string, string> = {
    search_skills: 'Tìm Skill công khai', read_skill: 'Đọc phạm vi Skill',
    read_item: 'Kiểm tra nội dung', preview_skills: 'Chuẩn bị bản xem trước',
  };
  const statuses: Record<string, string> = {
    data: 'Đã tìm thấy nội dung', empty: 'Không có kết quả', 'needs-input': 'Cần thêm thông tin',
    unsupported: 'Ngoài phạm vi hỗ trợ', unavailable: 'Tạm thời không khả dụng', retryable: 'Có thể thử lại',
    conflict: 'Dữ liệu đã thay đổi', denied: 'Không được phép',
  };
  return `${tools[trace.name] ?? 'Một bước xử lý'}: ${statuses[trace.status] ?? 'Đã xử lý'}${trace.sourceRefs.length ? ` (${trace.sourceRefs.length} nguồn công khai)` : ''}.`;
}

export function operatorCommandHasTask(data: OperatorTaskView | { taskId: string; revision: number; status: string }): data is OperatorTaskView {
  return 'kind' in data;
}

export function canConfirmOperatorTask(task: OperatorTaskView | null, allowApply: boolean) {
  const append = task?.proposal?.append;
  const edit = task?.proposal?.edit;
  const editReady = task?.kind === 'EDIT_OWNED_ROADMAP'
    ? !!edit && !edit.operation.noOp && !!edit.planId && !!edit.title
      && edit.status === 'ACTIVE' && Number.isSafeInteger(edit.revision) && edit.revision > 0
    : !edit;
  const action = task?.pendingAction;
  const appendReady = !append || (task?.kind === 'GOAL_TO_SKILLS'
    && !!append.planId && !!append.title && Number.isSafeInteger(append.revision) && append.revision > 0
    && !!append.skillRoadmapId && !!append.skillTitle && Array.isArray(append.addedItems) && append.addedItems.length > 0
    && append.addedItems.every(item => !!item.itemId && !!item.title && !!item.groupTitle)
    && Number.isSafeInteger(append.skippedExistingCount) && append.skippedExistingCount >= 0);
  const actionMatches = !!task && operatorPendingActionMatchesTask(task) && (!action || action.state === 'WAITING_CONFIRMATION')
    && task.harness?.state !== 'UNKNOWN';
  return allowApply && !!task && editReady && appendReady && actionMatches && task.status === 'WAITING_CONFIRMATION' && task.proposal?.operationStatus === 'DRAFT'
    && !!task.proposal.recipeHash && !!task.proposal.effectiveHash;
}

export function canSendOperatorFeedback(task: OperatorTaskView | null) {
  return !!task && task.executionMode === 'OPERATOR' && ['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(task.status);
}

export function canResumeOperatorTask(task: OperatorTaskView | null) {
  if (task?.harness?.state === 'UNKNOWN' || task?.pendingAction?.state === 'UNKNOWN'
    || task && !operatorPendingActionMatchesTask(task)) return false;
  if (!task || task.status !== 'PARTIAL' || !task.outcome || !('reason' in task.outcome)) return false;
  const reason = task.outcome.reason;
  if (reason === 'NO_EFFECT_FENCED') return task.proposal?.operationStatus === 'CONFIRMED';
  return typeof reason === 'string' && !task.proposal && ['UNAVAILABLE', 'CAPACITY_UNAVAILABLE'].includes(reason);
}

export function operatorConfirmationBody(task: OperatorTaskView, requestId: string) {
  if (!canConfirmOperatorTask(task, true)) throw new Error('No current draft proposal');
  const proposal = task.proposal!;
  return { requestId, expectedTaskRevision: task.revision, operationId: proposal.operationId,
    proposalRevision: proposal.revision, recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash };
}

/** Enable the GOAL_TO_SKILLS composer whenever Operator is enabled and GOAL_TO_SKILLS is supported (or legacy omitted). */
export function canComposeOperatorGoal<T extends Pick<OperatorCapabilities, 'enabled' | 'supportedKinds'>>(
  capabilities: T | null | undefined,
): capabilities is T {
  return !!capabilities?.enabled && (capabilities.supportedKinds ? capabilities.supportedKinds.includes('GOAL_TO_SKILLS') : true);
}

/** Require explicit EDIT_OWNED_ROADMAP support before exposing owned roadmap mutation controls. */
export function canEditOwnedRoadmap<T extends Pick<OperatorCapabilities, 'enabled' | 'supportedKinds'>>(
  capabilities: T | null | undefined,
): capabilities is T {
  return !!capabilities?.enabled && capabilities.supportedKinds?.includes('EDIT_OWNED_ROADMAP') === true;
}
