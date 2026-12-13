import type {
  AiHarnessProjection,
  CompanionActionDecision,
  CompanionContextResolution,
  CompanionContextRef,
  CompanionConversationView,
  CompanionRoadmapReadSummaryV1,
  CompanionTurnView,
  OperatorCapabilities,
  OwnerComposedRoadmapInputV3,
  PersonalRoadmapPreview,
  SelectComposedActionV1,
} from '@lms/types';
import { selectComposedActionV1Schema } from '@lms/types';
import { cloneFlowFromPendingAction, type CompanionCloneFlow } from './companion-clone-state';
import { isTaintedCompanionTurn } from './companion-turn-privacy';

export const companionApiBase = '/api/learning-companion';

export async function readCompanionCapabilities(
  api: (path: string, init: RequestInit) => Promise<{ success: boolean; code: number; data: unknown }>,
  isCurrent: () => boolean,
) {
  const read = () => api('/capabilities', { method: 'GET', signal: AbortSignal.timeout(15_000) });
  const result = await read();
  // This parameterless read also returned a transient 400 in production.
  if (!result.success && (result.code === 400 || result.code === 408 || result.code >= 500) && isCurrent()) {
    await new Promise(resolve => setTimeout(resolve, 1_000));
    if (isCurrent()) return read();
  }
  return result;
}

export function sameRef(a: CompanionContextRef, b: CompanionContextRef): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function contextResolutionMatchesRefs(
  resolution: CompanionContextResolution,
  refs: readonly CompanionContextRef[],
): boolean {
  return resolution.rejected.length === 0 && resolution.contexts.length === refs.length
    && resolution.contexts.every((context, index) => sameRef(context.ref, refs[index]!));
}

export function mayReplayPendingTurnAfterLookup(result: { success: boolean; code: number }): boolean {
  return !result.success && result.code === 404;
}

export function clearSubmittedDraft(currentDraft: string, submittedText: string): string {
  return currentDraft.trim() === submittedText.trim() ? '' : currentDraft;
}

export function settledCompanionDraft(content: {
  text: string;
  conversationId?: string;
  contextRefs?: CompanionContextRef[];
  pendingSubmit?: { requestId: string };
}, submittedText: string) {
  const text = clearSubmittedDraft(content.text, submittedText);
  if (!text.trim()) return null;
  return { mode: 'COMPANION' as const, text, ...(content.conversationId ? { conversationId: content.conversationId } : {}),
    ...(content.contextRefs?.length ? { contextRefs: content.contextRefs } : {}) };
}

export const companionCloneCopy = {
  receipt: 'Đã xác minh bản sao trong My Roadmap.',
  requestId: 'Mã yêu cầu',
  openRoadmap: 'Mở My Roadmap của bạn',
  cancelled: 'Đề xuất đã được hủy',
  expired: 'Đề xuất đã hết hạn',
  checking: 'Đang kiểm tra trạng thái My Roadmap',
  preview: 'Bản xem trước sao chép My Roadmap',
  structurePrefix: 'Cấu trúc lộ trình gồm',
  structureMiddle: 'giai đoạn và',
  structureSuffix: 'môn học chuẩn.',
  unknown: 'Chưa xác minh được kết quả. Hệ thống giữ nguyên yêu cầu và chỉ kiểm tra trạng thái.',
  cancelledDescription: 'My Roadmap đã xác nhận hủy đề xuất này.',
  expiredDescription: 'My Roadmap đã xác nhận đề xuất này hết hạn.',
  notSaved: 'Chưa có dữ liệu nào được lưu. Bạn có thể đặt tên rồi xác nhận sao chép vào My Roadmap cá nhân.',
  title: 'Tên My Roadmap',
  titleAfterReload: 'Bản xem trước đã được khôi phục. Nhập tên My Roadmap trước khi xác nhận.',
  titleConflict: 'Tên trước đã được dùng. Hãy chọn tên khác rồi xác nhận lại.',
  confirm: 'Xác nhận sao chép vào My Roadmap',
  cancel: 'Hủy đề xuất',
  check: 'Kiểm tra lại trạng thái',
  cancelUnknown: 'Chưa xác minh được việc hủy trên My Roadmap. Hãy kiểm tra lại trước khi tiếp tục.',
  proposalUnknown: 'Chưa xác minh được trạng thái bản xem trước. Hãy kiểm tra lại trước khi xác nhận.',
  resultUnknown: 'Chưa xác minh được kết quả sao chép. Hãy kiểm tra lại cùng yêu cầu; hệ thống giữ nguyên mã lệnh.',
  publicRoadmap: 'Lộ trình công khai',
} as const;

export const pendingCompanionTurnStatus = (status: string) => status === 'QUEUED' || status === 'RUNNING';
export const visibleCompanionTurnStatus = (turn: CompanionTurnView) => turn.status === 'UNKNOWN' ? turn.status : turn.harness?.state ?? turn.status;

export const companionTurnReasons: Record<string, string> = {
  UNKNOWN_OUTCOME: 'Chưa xác định được kết quả từ AI. Hệ thống không tự gửi lại lượt này.',
  QUOTA_EXCEEDED: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.',
  PROVIDER_TIMEOUT: 'AI chưa trả lời trong thời gian cho phép. Hãy kiểm tra trạng thái trước khi gửi câu hỏi mới.',
  PROVIDER_TIMEOUT_UNKNOWN: 'Chưa xác định được kết quả của lượt hỏi này. Hệ thống không tự gửi lại; hãy kiểm tra trạng thái trước khi tiếp tục.',
  PROVIDER_QUOTA_EXCEEDED: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.',
  BUSY: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.',
  UNAVAILABLE: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.',
  PROVIDER_RESPONSE_INVALID: 'Câu trả lời chưa thể hiển thị đầy đủ. Hãy thử lại sau hoặc mở nguồn học NexEdu.',
  CONSENT_STALE: 'Điều khoản đã thay đổi. Hãy đồng ý lại trước khi tiếp tục.',
  SOURCE_UNAVAILABLE: 'Chưa đọc được nguồn học. Bạn hãy kiểm tra quyền truy cập hoặc chọn lại nguồn.',
  LOCAL_QUOTA_DENIED: 'Trợ lý AI hiện đang bận. Vui lòng thử lại sau.',
  STALE_TASK: 'Hội thoại vừa được cập nhật kết quả mới. Hệ thống đã đồng bộ lại; bạn có thể gửi tiếp ngay.',
  INPUT_TOO_LARGE: 'Câu hỏi và ngữ cảnh vượt giới hạn xử lý. Hãy rút gọn hoặc bắt đầu hội thoại mới.',
  PROVIDER_DISABLED: 'Trợ lý AI hiện chưa thể xử lý yêu cầu. Bạn vẫn có thể mở nguồn học NexEdu.',
};

export const operatorWorkflowStatusLabels: Record<string, string> = {
  QUEUED: 'Đang xếp hàng',
  RUNNING: 'Đang chuẩn bị đề xuất',
  WAITING_INPUT: 'Cần bổ sung thông tin',
  WAITING_CONFIRMATION: 'Chờ bạn xác nhận',
  APPLY_QUEUED: 'Đã nhận xác nhận',
  VERIFYING: 'Đang kiểm tra kết quả',
  COMPLETED: 'Đã hoàn tất',
  PARTIAL: 'Cần kiểm tra kết quả',
  FAILED: 'Không thể hoàn tất',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Đã hết hạn',
  UNKNOWN: 'Chưa xác định được kết quả',
};

export type CompanionRoadmapDecision = Extract<CompanionActionDecision, { kind: 'PREPARE_ROADMAP' }> & {
  unifiedTurnId?: string;
  expectedRevision?: number;
  compositionDraft?: OwnerComposedRoadmapInputV3;
};

export function companionRoadmapDecisionForTurn(turn: CompanionTurnView): CompanionRoadmapDecision | null {
  if (isTaintedCompanionTurn(turn)) return null;
  if (turn.actionDecision?.kind === 'PREPARE_ROADMAP') return turn.actionDecision;
  if (turn.actionDecision?.kind === 'PREPARE_APPEND') {
    const action = turn.actionDecision;
    if (turn.status !== 'COMPLETED' || !Number.isSafeInteger(action.expectedRevision) || !action.expectedRevision || action.expectedRevision <= 0) return null;
    return { kind: 'PREPARE_ROADMAP', destination: { kind: 'APPEND', roadmapId: action.roadmapId, skillRoadmapId: action.skillRoadmapId },
      unifiedTurnId: turn.turnId, expectedRevision: action.expectedRevision };
  }
  if (turn.actionDecision?.kind === 'PREPARE_CREATE') {
    if (turn.status !== 'COMPLETED') return null;
    return {
      kind: 'PREPARE_ROADMAP',
      goal: turn.actionDecision.goal,
      destination: { kind: 'CREATE' },
      unifiedTurnId: turn.turnId,
      ...(turn.actionDecision.compositionDraft ? { compositionDraft: turn.actionDecision.compositionDraft } : {}),
    };
  }
  return null;
}

export type CompanionItemEditDecision = Extract<CompanionActionDecision, { kind: 'PREPARE_ITEM_EDIT' }>;

export function companionItemEditDecisionForTurn(turn: CompanionTurnView): CompanionItemEditDecision | null {
  if (turn.status !== 'COMPLETED' || turn.imageRefs?.length) return null;
  const decision = turn.actionDecision;
  if (!decision || decision.kind !== 'PREPARE_ITEM_EDIT') return null;
  if (decision.target.kind !== 'MY_ROADMAP' || !decision.target.planId.trim()) return null;
  if (!Number.isSafeInteger(decision.target.expectedRevision) || decision.target.expectedRevision <= 0) return null;
  return decision;
}

export function companionEditHandoffHref(turn: CompanionTurnView): string | null {
  if (isTaintedCompanionTurn(turn) || turn.status !== 'COMPLETED' || turn.actionDecision?.kind !== 'UNSUPPORTED') return null;
  if (turn.actionDecision.attemptedOperation === 'REMOVE') {
    return '/my-roadmaps/operator?view=tasks&edit=1&assisted=1&operation=REMOVE_PLACEMENTS';
  }
  if (turn.actionDecision.attemptedOperation === 'UPDATE') return '/my-roadmaps/operator?view=tasks&edit=1&assisted=1';
  return null;
}

export function cloneDecisionTurnIds(conversation: CompanionConversationView | null): string[] {
  if (!conversation) return [];
  return conversation.turns.filter(turn => !isTaintedCompanionTurn(turn) && (
    turn.status === 'COMPLETED' && companionRoadmapDecisionForTurn(turn)?.destination.kind === 'CLONE'
    || cloneFlowFromPendingAction(turn.pendingAction, conversation.conversationId, turn.turnId) !== null
  )).map(turn => turn.turnId);
}

const compositionStateLabels: Record<string, string> = {
  QUEUED: 'Chưa bắt đầu', RUNNING: 'Đang xử lý', WAITING_INPUT: 'Cần thêm thông tin',
  WAITING_CONFIRMATION: 'Chờ bạn xác nhận', EXECUTING: 'Đang thực hiện', VERIFYING: 'Đang kiểm tra kết quả',
  COMPLETED: 'Đã hoàn tất', PARTIAL: 'Cần kiểm tra kết quả', FAILED: 'Chưa thể hoàn tất',
  CANCELLED: 'Đã hủy', EXPIRED: 'Đã hết hạn', UNKNOWN: 'Chưa xác minh được trạng thái',
};
const compositionStepLabels: Record<string, string> = {
  READ: 'Đọc lộ trình phù hợp', CHOOSE: 'Chọn lộ trình', PREPARE: 'Chuẩn bị bản xem trước',
  AWAIT_CONFIRMATION: 'Chờ bạn xác nhận', VERIFY: 'Kiểm tra kết quả', REPORT: 'Cập nhật trạng thái',
};
const compositionOperationLabels: Record<string, string> = {
  CLONE: 'Sao chép lộ trình công khai', CREATE: 'Tạo My Roadmap', APPEND: 'Thêm Skill vào My Roadmap',
};

export function companionCompositionProgressSummary(turn: CompanionTurnView, cloneFlow?: CompanionCloneFlow) {
  const composition = turn.composition;
  if (!composition) return null;
  const selected = composition.selection;
  const sourceTitle = selected
    ? turn.result?.readView?.candidates.find(candidate => candidate.id === selected.ref.id)?.title
    : undefined;
  const cloneCompleted = selected?.operation === 'CLONE' && cloneFlow?.kind === 'RECEIPT' && Boolean(cloneFlow.sourceRoadmapId && cloneFlow.sourceRoadmapId === selected.ref.id);
  return {
    statusLabel: compositionStateLabels[cloneCompleted ? 'COMPLETED' : composition.status] ?? 'Đang xử lý',
    ...(selected ? { operationLabel: compositionOperationLabels[selected.operation] ?? 'Thao tác đã chọn' } : {}),
    ...(sourceTitle ? { sourceTitle } : {}),
    steps: composition.steps.map(step => ({
      key: step.id,
      label: compositionStepLabels[step.kind] ?? 'Bước xử lý',
      statusLabel: compositionStateLabels[cloneCompleted ? 'COMPLETED' : step.state] ?? 'Đang xử lý',
    })),
  };
}

export function companionPendingTurnMessage(status: string) {
  return status === 'QUEUED' ? 'Yêu cầu đang được xử lý…' : 'AI đang suy nghĩ và soạn câu trả lời…';
}

export type CompanionPublicReadCandidate = Extract<CompanionRoadmapReadSummaryV1, { type: 'PUBLIC_ROADMAP' }>;

export const companionSettledResult = (turn: CompanionTurnView) => turn.status === 'COMPLETED' ? turn.result : undefined;
export const companionSettledModelNarrative = (turn: CompanionTurnView) => {
  const result = companionSettledResult(turn);
  return result?.groundingStatus === 'GROUNDED' ? result.modelNarrative : undefined;
};

export function companionSettledReadProjection(
  turn: CompanionTurnView,
  conversation: CompanionConversationView | null,
  expectedConversationId: string,
) {
  const readView = turn.result?.readView;
  const expectedCapability = turn.answerPurpose === 'CATALOG_LOOKUP' ? 'search_public_roadmaps'
    : turn.answerPurpose === 'PERSONAL_ROADMAP_READ' ? 'search_owned_roadmaps' : null;
  if (isTaintedCompanionTurn(turn) || turn.status !== 'COMPLETED' || !readView || !expectedCapability
    || readView.searchCapability !== expectedCapability || !conversation || !expectedConversationId
    || conversation.conversationId !== expectedConversationId
    || !conversation.turns.some(current => current.turnId === turn.turnId && current.revision === turn.revision && current.status === 'COMPLETED')) return null;
  return {
    complete: readView.complete,
    candidates: readView.candidates.map(candidate => {
      const summary = {
        title: candidate.title,
        status: candidate.status,
        matchedItems: candidate.matchedItems.map(({ title }) => title),
      };
      return candidate.type === 'PUBLIC_ROADMAP'
        ? { ...summary, id: candidate.id, type: candidate.type, kind: candidate.kind }
        : { ...summary, type: candidate.type };
    }),
  };
}

export function companionComposedCloneCandidates(turn: CompanionTurnView, conversationId: string): CompanionPublicReadCandidate[] {
  const composition = turn.composition;
  const readView = turn.result?.readView;
  if (isTaintedCompanionTurn(turn) || !conversationId || turn.status !== 'COMPLETED' || !composition || !readView
    || composition.status !== 'WAITING_INPUT' || composition.id !== turn.turnId || composition.origin.turnId !== turn.turnId
    || composition.origin.conversationId !== conversationId || !composition.displayedSetFingerprint || composition.selection
    || !composition.steps.some(step => step.kind === 'CHOOSE' && step.state === 'WAITING_INPUT')) return [];
  return readView.candidates.filter((candidate): candidate is CompanionPublicReadCandidate => candidate.type === 'PUBLIC_ROADMAP');
}

export function companionComposedCloneSelectionRequest(
  conversation: CompanionConversationView,
  turn: CompanionTurnView,
  candidateId: string,
  requestId: string,
): SelectComposedActionV1 | null {
  return companionComposedActionSelectionRequest(conversation, turn, candidateId, requestId, 'CLONE');
}

export function companionComposedActionSelectionRequest(
  conversation: CompanionConversationView,
  turn: CompanionTurnView,
  candidateId: string,
  requestId: string,
  operation: SelectComposedActionV1['operation'],
  operatorConsent?: SelectComposedActionV1['operatorConsent'],
  destination?: SelectComposedActionV1['destination'],
): SelectComposedActionV1 | null {
  const candidate = companionComposedCloneCandidates(turn, conversation.conversationId).find(item => item.id === candidateId);
  const composition = turn.composition;
  if (!candidate || !composition) return null;
  if (operation === 'APPEND' && candidate.kind !== 'SKILL_BASED') return null;
  const parsed = selectComposedActionV1Schema.safeParse({
    action: 'SELECT_COMPOSED_ACTION', requestId, expectedRevision: conversation.revision,
    selection: {
      originTurnId: turn.turnId, expectedTurnRevision: turn.revision,
      compositionRevision: composition.revision, displayedSetFingerprint: composition.displayedSetFingerprint,
      ref: { kind: operation === 'APPEND' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP', id: candidate.id },
    },
    operation,
    ...(operatorConsent ? { operatorConsent } : {}),
    ...(destination ? { destination } : {}),
  });
  return parsed.success ? parsed.data : null;
}

export function companionComposedCloneSelection(turn: CompanionTurnView, conversationId: string) {
  const selection = turn.composition?.selection;
  if (isTaintedCompanionTurn(turn) || turn.status !== 'COMPLETED' || !selection || selection.operation !== 'CLONE' || selection.ref.kind !== 'PUBLIC_ROADMAP'
    || turn.composition?.status !== 'WAITING_CONFIRMATION'
    || turn.composition?.origin.conversationId !== conversationId || turn.composition.origin.turnId !== turn.turnId
    || turn.composition.id !== turn.turnId) return null;
  const candidate = turn.result?.readView?.candidates.find(item => item.type === 'PUBLIC_ROADMAP' && item.id === selection.ref.id);
  return candidate?.type === 'PUBLIC_ROADMAP'
    ? { sourceRoadmapId: candidate.id, sourceTitle: candidate.title }
    : null;
}

export function readPendingComposedSelection(key: string): SelectComposedActionV1 | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = selectComposedActionV1Schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export function persistPendingComposedSelection(key: string, request: SelectComposedActionV1): boolean {
  try { sessionStorage.setItem(key, JSON.stringify(request)); return true; }
  catch { return false; }
}

export function parseCompanionClonePreview(value: unknown, sourceRoadmapId: string, proposalId?: string): PersonalRoadmapPreview | null {
  if (!value || typeof value !== 'object') return null;
  const preview = value as PersonalRoadmapPreview;
  if (preview.mode !== 'CLONE' || preview.sourceRoadmapId !== sourceRoadmapId
    || typeof preview.title !== 'string' || !preview.title
    || typeof preview.sourceFingerprint !== 'string' || !/^[a-f0-9]{64}$/i.test(preview.sourceFingerprint)
    || typeof preview.proposalId !== 'string' || proposalId && preview.proposalId !== proposalId
    || !preview.document || !Array.isArray(preview.document.placements) || !Array.isArray(preview.document.groups)
    || !preview.initialSelectedChoices || typeof preview.initialSelectedChoices !== 'object'
    || Object.values(preview.initialSelectedChoices).some(choice => typeof choice !== 'string')) return null;
  return preview;
}

export function latestAcceptedContextRefForRestore(turns: readonly CompanionTurnView[]): CompanionContextRef[] | null {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index]!;
    if (turn.status !== 'COMPLETED' || !turn.contextSummary) continue;
    const refs = turn.contextSummary.map(({ ref }) => ref);
    return new Set(refs.map((ref) => JSON.stringify(ref))).size === refs.length ? refs : null;
  }
  return null;
}

export function describeWorkspaceAvailability(
  operatorCaps: OperatorCapabilities | null,
  companionEnabled: boolean | undefined,
  actorId: string | null = 'signed-in',
): {
  tone: 'ready' | 'caution' | 'unavailable';
  headline: string;
  detail: string;
  canRetry?: boolean;
} {
  if (!actorId) {
    return {
      tone: 'caution',
      headline: 'Cần đăng nhập',
      detail: 'Đăng nhập để hỏi đáp, lưu bản nháp và lập My Roadmap cá nhân.',
    };
  }
  const state = operatorCaps?.availabilityState;
  const reason = typeof (operatorCaps as { availabilityReason?: unknown } | null)?.availabilityReason === 'string'
    ? (operatorCaps as { availabilityReason: string }).availabilityReason
    : undefined;
  const isTransientOutage = reason === 'WORKER_UNAVAILABLE' || reason === 'PROVIDER_UNAVAILABLE' || reason === 'TRANSPORT_LANE_INACTIVE';
  if (state === 'INFERENCE_READY') {
    return {
      tone: 'ready',
      headline: 'Hỏi đáp & đề xuất lộ trình sẵn sàng',
      detail: operatorCaps?.createAuthorized === false
        ? 'Bạn có thể hỏi đáp và xem trước lộ trình; bước lưu vào My Roadmap cần cấp phép.'
        : 'Bạn có thể hỏi đáp và tạo bản xem trước My Roadmap.',
    };
  }
  if (state === 'CREATE_READY') {
    return {
      tone: 'ready',
      headline: 'Đầy đủ hỏi đáp & tạo lộ trình',
      detail: 'AI hỗ trợ hỏi đáp, xem trước và lưu lộ trình sau khi bạn xác nhận.',
    };
  }
  if (state === 'DEGRADED_CAPACITY') {
    return {
      tone: 'caution',
      headline: 'Hệ thống đang bận tạm thời',
      detail: 'Một số thao tác AI tạm giới hạn năng lực; hội thoại và lộ trình đã lưu vẫn mở để kiểm tra.',
      ...(isTransientOutage ? { canRetry: true } : {}),
    };
  }
  if (state === 'SESSION_EXPIRED') {
    return {
      tone: 'caution',
      headline: 'Phiên sử dụng AI cần gia hạn',
      detail: 'Bạn vẫn xem lại hội thoại và kết quả trước đó; gửi yêu cầu AI mới cần gia hạn phiên.',
    };
  }
  if (state === 'SAFE_OFF' || companionEnabled === false) {
    return {
      tone: 'unavailable',
      headline: 'AI đang tạm tắt ở chế độ an toàn',
      detail: 'Bạn vẫn xem lại hội thoại cũ, tra cứu catalog và khôi phục trạng thái yêu cầu.',
    };
  }
  if (companionEnabled) {
    return {
      tone: 'ready',
      headline: 'Trợ lý học tập sẵn sàng',
      detail: 'Hỏi đáp công nghệ và khám phá Skill công khai trong catalog NexEdu.',
    };
  }
  return {
    tone: 'caution',
    headline: 'Đang kiểm tra trạng thái trợ lý',
    detail: 'Dữ liệu học tập đã lưu vẫn có thể xem lại bất kỳ lúc nào.',
  };
}

export type WorkspaceHarnessRecovery = AiHarnessProjection['inferenceRecovery'];
