'use client';

import { CompanionContextPicker, formatContextScope } from './companion-context-picker';
import { CompanionMarkdown } from './companion-markdown';
import type { CompanionActionDecision, CompanionContextRef, CompanionContextResolution, PersonalRoadmapView, PersonalRoadmapPreview, PersonalRoadmapListResult, ResolvedCompanionContext, RoadmapCatalogSnapshot, StartOperatorTaskInput } from '@lms/types';
import { CompanionPracticeCard } from './companion-practice-card';
import { InferenceRecoveryStatus } from './inference-recovery-status';
import { agentBackupConsent, agentConsentVersion } from './learning-operator-state';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Compass,
  ExternalLink,
  Loader2,
  Map,
  PanelLeft,
  Paperclip,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  companionCapabilitiesSchema,
  companionContextResolutionSchema,
  companionConversationViewSchema,
  companionTurnAcceptedSchema,
  companionAttachmentViewSchema,
  initCompanionAttachmentResponseSchema,
  companionTurnViewSchema,
  operatorTaskListSchema,
  type CompanionCapabilities,
  type CompanionConversationList,
  type CompanionConversationSummary,
  type CompanionConversationView,
  type CompanionTurnView,
  type CreateCompanionTurnRequest,
  type CompanionRoadmapActionAccepted,
  type CompanionTurnAccepted,
  type CompanionRoadmapReadSummaryV1,
  type SelectComposedActionV1,
  type OperatorTaskView,
  selectComposedActionV1Schema,
  selectComposedActionResultV1Schema,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { PublicPageShell } from '@/components/shared/public-page';
import { useHydrated } from '@/hooks/use-hydrated';
import { cn } from '@/lib/utils';
import { useAppSelector } from '@/lib/redux/hooks';
import { usePersonalActorId } from '../editor/personal-draft-provider';
import { isTaintedCompanionTurn } from './companion-turn-privacy';
import { isRetryableImageTurnResponse, ownsActiveImageSend, shouldRevokeLateAllocation } from './image-send-lifecycle';
import { clearPendingImageTurn, readCompanionSessionHint, serializeCompanionSessionHint, type PendingImageTurn } from './companion-session-hint';
import { canClearClonePreviewMarker, canRestoreCloneProposalCommand, claimCloneProposalLookup, classifyCloneFailure, classifyCloneProposalLookup, cloneFlowFromPendingAction, cloneProposalResolution, cloneReadbackMatches, companionClonePersistenceMessage, conversationAfterCloneCancellation, hasActiveCompanionClone, isCompanionAssent, isSafeCloneProposalAbsence, markCloneLookupOnly, parseCloneProposalView, readCompanionCloneFlows, restoreCloneProposalPreview, serializeCompanionCloneFlows, shouldIgnoreCloneProposalView, type CloneProposalLookup, type CompanionCloneFlow, type CompanionClonePending } from './companion-clone-state';
import { newPersonalCommandId, notifyPersonalRoadmapMutation, personalApi } from '../personal-client';
import { canRebindExistingRoadmapAction, findOperatorTaskHandoff, operatorConfirmationBody, canConfirmOperatorTask, isOperatorTaskActive, operatorAutoPollDelay, operatorCommandRejectionMessage, type OperatorCapabilities, isOperatorTaskId, isOperatorAuthContextChanged } from './learning-operator-state';
import { useAgentWorkspaceDraft, type WorkspaceDraftContent } from './use-agent-workspace-draft';
import { AgentWorkspaceDraftStatus } from './agent-workspace-draft-status';
import { AgentWorkspaceNavigation } from './agent-workspace-navigation';

const base = '/api/learning-companion';
const cloneCopy = {
  receipt: '\u0110\u00e3 x\u00e1c minh b\u1ea3n sao trong My Roadmap.',
  requestId: 'M\u00e3 y\u00eau c\u1ea7u',
  openRoadmap: 'M\u1edf My Roadmap c\u1ee7a b\u1ea1n',
  cancelled: '\u0110\u1ec1 xu\u1ea5t \u0111\u00e3 \u0111\u01b0\u1ee3c h\u1ee7y',
  expired: '\u0110\u1ec1 xu\u1ea5t \u0111\u00e3 h\u1ebft h\u1ea1n',
  checking: '\u0110ang ki\u1ec3m tra tr\u1ea1ng th\u00e1i My Roadmap',
  preview: 'B\u1ea3n xem tr\u01b0\u1edbc sao ch\u00e9p My Roadmap',
  structurePrefix: 'C\u1ea5u tr\u00fac l\u1ed9 tr\u00ecnh g\u1ed3m',
  structureMiddle: 'giai \u0111o\u1ea1n v\u00e0',
  structureSuffix: 'm\u00f4n h\u1ecdc chu\u1ea9n.',
  unknown: 'Ch\u01b0a x\u00e1c minh \u0111\u01b0\u1ee3c k\u1ebft qu\u1ea3. H\u1ec7 th\u1ed1ng gi\u1eef nguy\u00ean y\u00eau c\u1ea7u v\u00e0 ch\u1ec9 ki\u1ec3m tra tr\u1ea1ng th\u00e1i.',
  cancelledDescription: 'My Roadmap \u0111\u00e3 x\u00e1c nh\u1eadn h\u1ee7y \u0111\u1ec1 xu\u1ea5t n\u00e0y.',
  expiredDescription: 'My Roadmap \u0111\u00e3 x\u00e1c nh\u1eadn \u0111\u1ec1 xu\u1ea5t n\u00e0y h\u1ebft h\u1ea1n.',
  notSaved: 'Ch\u01b0a c\u00f3 d\u1eef li\u1ec7u n\u00e0o \u0111\u01b0\u1ee3c l\u01b0u. B\u1ea1n c\u00f3 th\u1ec3 \u0111\u1eb7t t\u00ean r\u1ed3i x\u00e1c nh\u1eadn sao ch\u00e9p v\u00e0o My Roadmap c\u00e1 nh\u00e2n.',
  title: 'T\u00ean My Roadmap',
  titleAfterReload: 'B\u1ea3n xem tr\u01b0\u1edbc \u0111\u00e3 \u0111\u01b0\u1ee3c kh\u00f4i ph\u1ee5c. Nh\u1eadp t\u00ean My Roadmap tr\u01b0\u1edbc khi x\u00e1c nh\u1eadn.',
  titleConflict: 'T\u00ean tr\u01b0\u1edbc \u0111\u00e3 \u0111\u01b0\u1ee3c d\u00f9ng. H\u00e3y ch\u1ecdn t\u00ean kh\u00e1c r\u1ed3i x\u00e1c nh\u1eadn l\u1ea1i.',
  confirm: 'X\u00e1c nh\u1eadn sao ch\u00e9p v\u00e0o My Roadmap',
  cancel: 'H\u1ee7y \u0111\u1ec1 xu\u1ea5t',
  check: 'Ki\u1ec3m tra l\u1ea1i tr\u1ea1ng th\u00e1i',
  cancelUnknown: 'Ch\u01b0a x\u00e1c minh \u0111\u01b0\u1ee3c vi\u1ec7c h\u1ee7y tr\u00ean My Roadmap. H\u00e3y ki\u1ec3m tra l\u1ea1i tr\u01b0\u1edbc khi ti\u1ebfp t\u1ee5c.',
  proposalUnknown: 'Ch\u01b0a x\u00e1c minh \u0111\u01b0\u1ee3c tr\u1ea1ng th\u00e1i b\u1ea3n xem tr\u01b0\u1edbc. H\u00e3y ki\u1ec3m tra l\u1ea1i tr\u01b0\u1edbc khi x\u00e1c nh\u1eadn.',
  resultUnknown: 'Ch\u01b0a x\u00e1c minh \u0111\u01b0\u1ee3c k\u1ebft qu\u1ea3 sao ch\u00e9p. H\u00e3y ki\u1ec3m tra l\u1ea1i c\u00f9ng y\u00eau c\u1ea7u; h\u1ec7 th\u1ed1ng gi\u1eef nguy\u00ean m\u00e3 l\u1ec7nh.',
  publicRoadmap: 'L\u1ed9 tr\u00ecnh c\u00f4ng khai',
};

function CompanionRoadmapHandoff({ actorId, catalog, flushCompanion }: { actorId: string | null; catalog?: RoadmapCatalogSnapshot | null;
  flushCompanion: () => Promise<boolean> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [goal, setGoal] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [error, setError] = useState('');
  const [taskIndex, setTaskIndex] = useState<{ activeTaskId?: string; recoveryTaskId?: string; failed?: boolean } | null>(null);
  const handoffDraft = useAgentWorkspaceDraft('OPERATOR', actorId, () => undefined);
  const sources = (catalog?.dataset.roadmaps ?? []).filter(roadmap => roadmap.kind === 'SKILL_BASED'
    && (roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED'));
  const existing = handoffDraft.view?.content?.mode === 'OPERATOR' ? handoffDraft.view.content : null;
  const hasExisting = !!existing && !!(existing.text.trim() || existing.selectedSkillRoadmapIds?.length || existing.proposalEdit);
  const taskPending = Boolean(existing?.pendingSubmit || taskIndex?.activeTaskId);
  const recoveryTaskId = taskIndex?.activeTaskId ?? taskIndex?.recoveryTaskId ?? existing?.taskId;

  useEffect(() => {
    if (!open || !actorId) return;
    const controller = new AbortController();
    void findOperatorTaskHandoff(async cursor => {
      const query = cursor ? `?active=true&cursor=${encodeURIComponent(cursor)}` : '?active=true';
      const result = await personalApi<unknown>(`/api/learning-operator/tasks${query}`, { signal: controller.signal }, actorId);
      const parsed = result.success ? operatorTaskListSchema.safeParse(result.data) : null;
      if (!parsed?.success) throw new Error('Unable to verify active tasks');
      return parsed.data;
    }).then(task => {
      if (!controller.signal.aborted) setTaskIndex(task);
    }).catch(() => {
      if (!controller.signal.aborted) setTaskIndex({ failed: true });
    });
    return () => controller.abort();
  }, [actorId, open]);

  async function handoff() {
    if (!goal.trim() || !actorId || !handoffDraft.loaded || !taskIndex || taskIndex.failed || taskPending || hasExisting && !replaceExisting) return;
    if (!await flushCompanion()) return;
    const content: Extract<WorkspaceDraftContent, { mode: 'OPERATOR' }> = {
      mode: 'OPERATOR', text: goal.trim(), ...(selectedIds.length ? { selectedSkillRoadmapIds: selectedIds } : {}),
    };
    const saved = await handoffDraft.save(content);
    if (!saved) { setError(handoffDraft.status === 'conflict'
      ? 'Bản nháp Lập lộ trình đã thay đổi ở cửa sổ khác. Tải lại rồi kiểm tra trước khi chuyển.'
      : 'Chưa lưu được bản nháp chuyển chế độ. Hãy thử lại.'); return; }
    setError(''); setOpen(false);
    router.push('/my-roadmaps/operator?mode=OPERATOR');
  }

  return <div className="flex justify-end px-3 pb-2 sm:px-4">
    <Button type="button" variant="outline" size="sm" disabled={!actorId || !catalog} onClick={() => { setTaskIndex(null); setOpen(true); }}>
      Chuyển mục tiêu sang Lập lộ trình
    </Button>
    <Dialog open={open} onOpenChange={setOpen} aria-labelledby="agent-handoff-title" aria-describedby="agent-handoff-description">
      <DialogContent className="max-h-[85dvh] max-w-xl overflow-y-auto">
        <DialogTitle id="agent-handoff-title">Kiểm tra thông tin chuyển sang Lập lộ trình</DialogTitle>
        <DialogDescription id="agent-handoff-description">Chỉ mục tiêu và Skill công khai bạn chọn sẽ được chuyển. Hội thoại và ngữ cảnh hiện tại không được sao chép.</DialogDescription>
        <label htmlFor="agent-handoff-goal" className="mt-3 grid gap-2 text-sm font-medium">Mục tiêu học tập
          <Textarea id="agent-handoff-goal" value={goal} maxLength={4000} onChange={event => setGoal(event.target.value)} rows={4} />
        </label>
        <fieldset className="grid gap-2 rounded-xl border p-3">
          <legend className="px-1 text-sm font-medium">Skill công khai muốn tham khảo (tùy chọn, tối đa 3)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {sources.map(source => <label key={source.id} className="flex min-w-0 items-start gap-2 rounded-lg border p-2 text-sm">
              <input type="checkbox" checked={selectedIds.includes(source.id)} disabled={!selectedIds.includes(source.id) && selectedIds.length >= 3}
                onChange={event => setSelectedIds(current => event.target.checked ? [...current, source.id] : current.filter(id => id !== source.id))} />
              <span className="min-w-0"><span className="block font-medium">{source.title}</span><span className="block truncate text-xs text-muted-foreground">{source.id}</span></span>
            </label>)}
          </div>
        </fieldset>
        {!handoffDraft.loaded && <p role="status">Đang kiểm tra bản nháp Lập lộ trình…</p>}
        {taskPending && <p role="alert" className="text-sm text-destructive">Đang có yêu cầu cần tiếp tục hoặc đối soát. Hãy mở Lập lộ trình để xem yêu cầu đó trước khi chuyển nội dung mới.</p>}
        {!taskIndex && <p role="status">Đang kiểm tra yêu cầu đang có…</p>}
        {taskIndex?.failed && <p role="alert">Chưa kiểm tra được yêu cầu đang có. Đóng rồi mở lại để thử lại.</p>}
        {(taskPending || recoveryTaskId) && <Link className="text-sm text-primary underline" target="_blank" rel="noopener noreferrer"
          href={`/my-roadmaps/operator?view=tasks${recoveryTaskId ? `&task=${encodeURIComponent(recoveryTaskId)}` : ''}`}>
          {taskPending ? 'Tiếp tục yêu cầu đang có' : 'Mở yêu cầu trước để kiểm tra trạng thái'}</Link>}
        {hasExisting && !taskPending && <label className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
          <input type="checkbox" checked={replaceExisting} onChange={event => setReplaceExisting(event.target.checked)} />
          <span>Thay thế bản nháp Lập lộ trình hiện có bằng nội dung vừa kiểm tra.</span>
        </label>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>Quay lại hội thoại</Button>
          <Button type="button" disabled={!goal.trim() || !handoffDraft.loaded || !taskIndex || taskIndex.failed || taskPending || hasExisting && !replaceExisting || handoffDraft.status === 'saving'}
            loading={handoffDraft.status === 'saving'} onClick={() => void handoff()}>Lưu bản nháp và chuyển</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
const pendingStatus = (status: string) => status === 'QUEUED' || status === 'RUNNING';
const visibleTurnStatus = (turn: CompanionTurnView) => turn.harness?.state ?? turn.status;
const turnReasons: Record<string, string> = {
  UNKNOWN_OUTCOME: 'Chưa xác định được kết quả từ AI. Hệ thống không tự gửi lại lượt này.',
  QUOTA_EXCEEDED: 'AI t\u1ea1m th\u1eddi ch\u01b0a kh\u1ea3 d\u1ee5ng. B\u1ea1n c\u00f3 th\u1ec3 quay l\u1ea1i sau ho\u1eb7c ti\u1ebfp t\u1ee5c h\u1ecdc qua c\u00e1c ngu\u1ed3n NexEdu.',
  PROVIDER_TIMEOUT: 'AI chưa trả lời trong thời gian cho phép. Hãy kiểm tra trạng thái trước khi gửi câu hỏi mới.',
  PROVIDER_TIMEOUT_UNKNOWN: 'Chưa xác định được kết quả của lượt hỏi này. Hệ thống không tự gửi lại; hãy kiểm tra trạng thái trước khi tiếp tục.',
  PROVIDER_QUOTA_EXCEEDED: 'AI t\u1ea1m th\u1eddi ch\u01b0a kh\u1ea3 d\u1ee5ng. B\u1ea1n c\u00f3 th\u1ec3 quay l\u1ea1i sau ho\u1eb7c ti\u1ebfp t\u1ee5c h\u1ecdc qua c\u00e1c ngu\u1ed3n NexEdu.',
  BUSY: 'Hệ thống đang xử lý một yêu cầu khác. Hãy chờ lượt hiện tại hoàn tất rồi gửi lại.',
  UNAVAILABLE: 'AI tạm thời không khả dụng. Bạn có thể thử lại sau hoặc mở nguồn học NexEdu.',
  PROVIDER_RESPONSE_INVALID: 'Câu trả lời chưa thể hiển thị đầy đủ. Hãy thử lại sau hoặc mở nguồn học NexEdu.',
  CONSENT_STALE: 'Điều khoản đã thay đổi. Hãy đồng ý lại trước khi tiếp tục.',
  SOURCE_UNAVAILABLE: 'Nguồn NexEdu đang tạm thời không khả dụng.',
  LOCAL_QUOTA_DENIED: 'AI t\u1ea1m th\u1eddi ch\u01b0a kh\u1ea3 d\u1ee5ng. B\u1ea1n c\u00f3 th\u1ec3 quay l\u1ea1i sau ho\u1eb7c ti\u1ebfp t\u1ee5c h\u1ecdc qua c\u00e1c ngu\u1ed3n NexEdu.',
  INPUT_TOO_LARGE: 'Câu hỏi và ngữ cảnh vượt giới hạn xử lý. Hãy rút gọn hoặc bắt đầu hội thoại mới.',
  PROVIDER_DISABLED: 'Trợ lý AI hiện chưa thể xử lý yêu cầu. Bạn vẫn có thể mở nguồn học NexEdu.',
};

const operatorStatusLabels: Record<string, string> = {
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
};

function AnswerText({ text }: { text: string }) {
  return <CompanionMarkdown text={text} />;
}

export function companionRoadmapDecisionForTurn(turn: CompanionTurnView): Extract<CompanionActionDecision, { kind: 'PREPARE_ROADMAP' }> | null {
  return !isTaintedCompanionTurn(turn) && turn.actionDecision?.kind === 'PREPARE_ROADMAP' ? turn.actionDecision : null;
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
    steps: composition.steps.map(step => ({ key: step.id,
      label: compositionStepLabels[step.kind] ?? 'Bước xử lý',
      statusLabel: compositionStateLabels[cloneCompleted ? 'COMPLETED' : step.state] ?? 'Đang xử lý' })),
  };
}

export function companionPendingTurnMessage(status: string) {
  return status === 'QUEUED' ? 'Yêu cầu đang được xử lý…' : 'AI đang suy nghĩ và soạn câu trả lời…';
}

type CompanionPublicReadCandidate = Extract<CompanionRoadmapReadSummaryV1, { type: 'PUBLIC_ROADMAP' }>;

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
    selection: { originTurnId: turn.turnId, expectedTurnRevision: turn.revision,
      compositionRevision: composition.revision, displayedSetFingerprint: composition.displayedSetFingerprint,
      ref: { kind: operation === 'APPEND' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP', id: candidate.id } },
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

function readPendingComposedSelection(key: string): SelectComposedActionV1 | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = selectComposedActionV1Schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

function persistPendingComposedSelection(key: string, request: SelectComposedActionV1): boolean {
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

export function latestAcceptedContextRefForRestore(turns: readonly CompanionTurnView[]): CompanionContextRef | null {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index]!;
    if (turn.status !== 'COMPLETED' || !turn.contextSummary?.length) continue;
    return turn.contextSummary.length === 1 ? turn.contextSummary[0]!.ref : null;
  }
  return null;
}

type CompanionCloneRevocationResult =
  | { ok: true; conversation: CompanionConversationView | null }
  | { ok: false };

type ComposedOperatorSelection = {
  turnId: string;
  candidateId: string;
  sourceTitle: string;
  operation: 'CREATE' | 'APPEND';
};

function RoadmapActionCard({
  taskId,
  actorId,
  allowApply,
  onFeedback,
}: {
  taskId: string;
  actorId: string | null;
  allowApply: boolean;
  onFeedback?: (task: OperatorTaskView) => void;
}) {
  const [task, setTask] = useState<OperatorTaskView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [readRevision, setReadRevision] = useState(0);
  const [recovering, setRecovering] = useState(false);
  const [pollExhausted, setPollExhausted] = useState(false);
  const pendingCommand = useRef<{ action: 'cancel' | 'confirm'; body: Record<string, unknown>; expectedRevision: number } | null>(null);

  useEffect(() => {
    if (!actorId || !taskId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;

    const fetchTask = async () => {
      try {
        const res = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks/${taskId}`, undefined, actorId);
        if (!active) return;
        if (res.success && res.data) {
          setPollExhausted(false);
          setTask(res.data);
          const changedDuringCommand = Boolean(pendingCommand.current && res.data.revision > pendingCommand.current.expectedRevision);
          if (pendingCommand.current && res.data.revision > pendingCommand.current.expectedRevision) {
            pendingCommand.current = null;
            setRecovering(false);
            setError('Trạng thái đã thay đổi. Hãy kiểm tra đề xuất mới trước khi tiếp tục.');
          }
          if (!pendingCommand.current && !changedDuringCommand) setError('');
          const delay = operatorAutoPollDelay(res.data, attempts);
          if (delay !== null && attempts++ < 20) timer = setTimeout(fetchTask, delay);
          else if (delay !== null) setPollExhausted(true);
        } else {
          setError(res.message || 'Không thể tải trạng thái lộ trình.');
          setPollExhausted(true);
        }
      } catch {
        if (active) { setError('Lỗi kết nối khi tải trạng thái lộ trình.'); setPollExhausted(true); }
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchTask();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [actorId, taskId, readRevision]);

  const runAction = async (action: 'cancel' | 'confirm') => {
    if (!actorId || actionBusy || !task) return;
    let command = pendingCommand.current;
    if (command && command.action !== action) return;
    if (!command) {
      const requestId = newPersonalCommandId();
      command = { action, expectedRevision: task.revision, body: action === 'cancel'
        ? { requestId, expectedTaskRevision: task.revision }
        : operatorConfirmationBody(task, requestId) };
      pendingCommand.current = command;
    }
    setActionBusy(true);
    setError('');
    try {
      const result = await personalApi(`/api/learning-operator/tasks/${taskId}/${action}`, {
        method: 'POST', body: JSON.stringify(command.body),
      }, actorId);
      if (result.success) {
        pendingCommand.current = null;
        setRecovering(false);
      } else if (result.code >= 400 && result.code < 500) {
        pendingCommand.current = null;
        setRecovering(false);
        setError(result.message || 'Yêu cầu bị từ chối. Trạng thái mới đang được tải.');
      } else {
        setRecovering(true);
        setError('Chưa xác định kết quả. Thử lại sẽ dùng cùng mã yêu cầu.');
      }

      const updated = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks/${taskId}`, undefined, actorId);
      if (updated.success && updated.data) {
        setTask(updated.data);
        if (pendingCommand.current && updated.data.revision > pendingCommand.current.expectedRevision) {
          pendingCommand.current = null;
          setRecovering(false);
          setError('Trạng thái đã thay đổi. Hãy kiểm tra đề xuất mới trước khi tiếp tục.');
        } else if (!pendingCommand.current && result.success) setError('');
        const planId = (updated.data.outcome as { planId?: string } | undefined)?.planId;
        if (action === 'confirm' && planId) notifyPersonalRoadmapMutation(actorId, { kind: 'lifecycle', planId });
      }
    } catch {
      setRecovering(Boolean(pendingCommand.current));
      setError(pendingCommand.current
        ? 'Chưa xác định kết quả. Thử lại sẽ dùng cùng mã yêu cầu.'
        : 'Thao tác đã gửi; không tải được trạng thái mới. Hãy kiểm tra lại trạng thái.');
    } finally {
      setActionBusy(false);
      setReadRevision(value => value + 1);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card/80 p-4 text-sm text-muted-foreground shadow-xs">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-primary" />
        Đang khởi tạo đề xuất lộ trình...
      </div>
    );
  }

  if (error && !task) {
    return (
      <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
        {error}
      </div>
    );
  }

  if (!task) return null;

  const isWaitingConfirm = task.status === 'WAITING_CONFIRMATION';
  const isExecuting = ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status);
  const isCompleted = task.status === 'COMPLETED';
  const planId = (task.outcome as { planId?: string } | undefined)?.planId;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-primary/20 bg-card/90 p-5 shadow-sm backdrop-blur-md">
      <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="size-4" />
          </div>
          <span className="text-sm font-semibold text-foreground">
            {task.proposal?.title || 'Đề xuất My Roadmap'}
          </span>
        </div>
        <span className={cn(
          'rounded-full px-2.5 py-0.5 text-xs font-medium',
          isWaitingConfirm && 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
          isExecuting && 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
          isCompleted && 'bg-green-500/10 text-green-600 dark:text-green-400',
          ['FAILED', 'CANCELLED', 'EXPIRED'].includes(task.status) && 'bg-muted text-muted-foreground'
        )}>
          {operatorStatusLabels[task.status] ?? task.status}
        </span>
      </div>

      {task.reviewedGoal && (
        <p className="text-xs text-muted-foreground">
          Mục tiêu: <span className="font-medium text-foreground">{task.reviewedGoal}</span>
        </p>
      )}

      {task.proposal?.skillRoadmapIds && task.proposal.skillRoadmapIds.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Kỹ năng đề xuất từ catalog NexEdu:</span>
          <div className="flex flex-wrap gap-1.5">
            {task.proposal.skillRoadmapIds.map((skillId) => (
              <span key={skillId} className="rounded-md bg-secondary/80 px-2 py-0.5 text-xs font-mono text-secondary-foreground border border-border/40">
                {skillId}
              </span>
            ))}
          </div>
        </div>
      )}

      {isExecuting && (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-primary" />
          {task.status === 'APPLY_QUEUED' || task.status === 'VERIFYING'
            ? 'Đang tạo My Roadmap và kiểm tra kết quả...'
            : 'AI đang phân tích catalog và chuẩn bị lộ trình...'}
        </p>
      )}

      {task.status === 'PARTIAL' && (
        <p role="status" className="text-sm text-muted-foreground">
          Kết quả chưa được xác minh. Hệ thống không tự gửi lại yêu cầu hoặc tạo lộ trình thay thế. Hãy kiểm tra chi tiết tác vụ.
        </p>
      )}

      {!isCompleted && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Link href={`/my-roadmaps/operator?task=${taskId}`} className="text-xs text-primary underline font-medium">
            Mở chi tiết yêu cầu
          </Link>
          {task.status === 'PARTIAL' && (
            <Button type="button" size="sm" variant="outline" disabled={actionBusy} onClick={() => setReadRevision(value => value + 1)}>
              Kiểm tra trạng thái
            </Button>
          )}
          {!isWaitingConfirm && isOperatorTaskActive(task) && (
            <Button type="button" size="sm" variant="outline" disabled={actionBusy || recovering} onClick={() => void runAction('cancel')}>
              Dừng yêu cầu
            </Button>
          )}
        </div>
      )}

      {isCompleted && planId && (
        <div className="flex items-center justify-between rounded-xl bg-green-500/10 border border-green-500/20 p-3.5 text-sm text-green-700 dark:text-green-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span className="font-medium">Lộ trình của bạn đã được tạo thành công!</span>
          </div>
          <Link
            href={`/my-roadmaps/${planId}`}
            className="inline-flex items-center gap-1 font-semibold underline hover:text-green-800 dark:hover:text-green-200 focus-visible:outline-2 focus-visible:outline-ring"
          >
            Xem My Roadmap <ArrowRight className="size-3.5" />
          </Link>
        </div>
      )}

      {(recovering || pollExhausted) && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {recovering && (
            <Button type="button" variant="outline" size="sm" disabled={actionBusy} onClick={() => void runAction(pendingCommand.current!.action)}>
              Thử lại cùng yêu cầu
            </Button>
          )}
          {pollExhausted && (
            <Button type="button" variant="link" size="sm" disabled={actionBusy} onClick={() => setReadRevision(value => value + 1)}>
              Kiểm tra trạng thái
            </Button>
          )}
        </div>
      )}

      {isWaitingConfirm && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border/50">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={actionBusy || recovering}
            onClick={() => void runAction('cancel')}
          >
            Hủy đề xuất
          </Button>

          {onFeedback && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionBusy || recovering}
              onClick={() => onFeedback(task)}
            >
              Chỉnh sửa đề xuất
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            disabled={actionBusy || recovering || !canConfirmOperatorTask(task, allowApply)}
            onClick={() => void runAction('confirm')}
          >
            <CheckCircle2 className="size-4" /> Xác nhận tạo My Roadmap
          </Button>
        </div>
      )}
    </div>
  );
}

const subscribeDesktopViewport = (callback: () => void) => {
  if (typeof window === 'undefined') return () => undefined;
  const mql = window.matchMedia('(min-width: 1024px)');
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
};

function CompanionTurnArticle({
  turn,
  actorId,
  conversationId,
  conversation,
  catalog,
  operatorCapabilities,
  companionActionsEnabled,
  cloneFlows,
  busy,
  actionPending,
  activeTurnPending,
  hasPending,
  feedbackTask,
  hasPendingFeedback,
  unavailableImages,
  setUnavailableImages,
  saveCloneFlow,
  handleConfirmClone,
  handleCancelClone,
  handleCheckClone,
  handlePrepareClone,
  handleSelectComposedClone,
  handleOpenComposedOperatorSelection,
  handlePrepareRoadmap,
  setRecoveryAction,
  setRoadmapGoal,
  setRequiresFreshPublicGoal,
  setOperatorConsent,
  setRoadmapDialogOpen,
  handleActionCardFeedback,
  handlePracticeReveal,
  handleOpenRoadmapAction,
  actionRead,
}: {
  turn: CompanionTurnView;
  actorId: string | null;
  conversationId: string;
  conversation: CompanionConversationView | null;
  catalog?: RoadmapCatalogSnapshot | null;
  operatorCapabilities: OperatorCapabilities | null;
  companionActionsEnabled: boolean;
  cloneFlows: Record<string, CompanionCloneFlow>;
  busy: boolean;
  actionPending: boolean;
  activeTurnPending: boolean;
  hasPending: boolean;
  feedbackTask: OperatorTaskView | null;
  hasPendingFeedback: boolean;
  unavailableImages: Set<string>;
  setUnavailableImages: React.Dispatch<React.SetStateAction<Set<string>>>;
  saveCloneFlow: (conversationId: string, turnId: string, flow: CompanionCloneFlow) => void;
  handleConfirmClone: (conversationId: string, turnId: string, flow: CompanionClonePending) => Promise<void>;
  handleCancelClone: (conversationId: string, turnId: string, flow: CompanionClonePending) => Promise<void>;
  handleCheckClone: (conversationId: string, turnId: string, flow: CompanionClonePending) => Promise<void>;
  handlePrepareClone: (conversationId: string, turnId: string, sourceRoadmapId: string, defaultTitle: string) => Promise<void>;
  handleSelectComposedClone: (turn: CompanionTurnView, sourceRoadmapId: string) => Promise<void>;
  handleOpenComposedOperatorSelection: (turn: CompanionTurnView, candidateId: string, operation: 'CREATE' | 'APPEND') => void;
  handlePrepareRoadmap: (goal: string, recoveryOpt?: { conversationId: string; recovery: NonNullable<CompanionTurnView['actionRecovery']> }) => Promise<void>;
  setRecoveryAction: (action: { conversationId: string; recovery: NonNullable<CompanionTurnView['actionRecovery']> } | null) => void;
  setRoadmapGoal: (goal: string) => void;
  setRequiresFreshPublicGoal: (req: boolean) => void;
  setOperatorConsent: (consent: boolean) => void;
  setRoadmapDialogOpen: (open: boolean) => void;
  handleActionCardFeedback?: (task: OperatorTaskView) => void;
  handlePracticeReveal: (turnId: string, questionId: string, stage: string) => void;
  handleOpenRoadmapAction: (turn: CompanionTurnView, decision: Extract<CompanionActionDecision, { kind: 'PREPARE_ROADMAP' }>, cloneTitle: string | null) => void;
  actionRead: number;
}) {
  const decision = companionRoadmapDecisionForTurn(turn);
  const runStatus = visibleTurnStatus(turn);
  const runReason = turn.harness?.reason ?? turn.reason;
  const nativeCloneAction = !isTaintedCompanionTurn(turn)
    ? cloneFlowFromPendingAction(turn.pendingAction, conversationId, turn.turnId) : null;
  const selectedComposedClone = companionComposedCloneSelection(turn, conversationId);
  const composedCloneCandidates = companionComposedCloneCandidates(turn, conversationId);
  const append = decision?.destination.kind === 'APPEND' ? decision.destination : null;
  const clone = decision?.destination.kind === 'CLONE' ? decision.destination
    : nativeCloneAction ? { kind: 'CLONE' as const, sourceRoadmapId: nativeCloneAction.sourceRoadmapId! }
      : selectedComposedClone ? { kind: 'CLONE' as const, sourceRoadmapId: selectedComposedClone.sourceRoadmapId } : null;
  const createGoal = decision && 'goal' in decision ? decision.goal : '';
  const safeResult = companionSettledResult(turn);
  const modelNarrative = companionSettledModelNarrative(turn);
  const readProjection = companionSettledReadProjection(turn, conversation, conversationId);
  const skillTitle = append
    ? catalog?.dataset.roadmaps.find(roadmap => roadmap.id === append.skillRoadmapId)?.title ?? 'Skill đã chọn'
    : null;
  const cloneTitle = clone
    ? catalog?.dataset.roadmaps.find(roadmap => roadmap.id === clone.sourceRoadmapId)?.title ?? selectedComposedClone?.sourceTitle ?? 'Lộ trình công khai'
    : null;
  const cloneFlow = clone ? cloneFlows[turn.turnId] ?? nativeCloneAction : undefined;
  const compositionProgress = companionCompositionProgressSummary(turn, cloneFlow);
  const ownedEditHandoffHref = companionEditHandoffHref(turn);

  return (
    <article key={turn.turnId} className="flex min-w-0 flex-col gap-4">
      {compositionProgress && !isTaintedCompanionTurn(turn) && (
        <section aria-label="Tiến độ tác vụ đã chọn" className="mr-auto w-full max-w-lg rounded-2xl border border-primary/25 bg-primary/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-foreground">Đang theo dõi yêu cầu của bạn</h3>
            <span role="status" className="rounded-full bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {compositionProgress.statusLabel}
            </span>
          </div>
          {compositionProgress.operationLabel && (
            <p className="mt-2 text-sm font-medium text-primary">
              {compositionProgress.operationLabel}{compositionProgress.sourceTitle ? `: ${compositionProgress.sourceTitle}` : ''}
            </p>
          )}
          <ol className="mt-3 grid gap-2" aria-label="Các bước xử lý">
            {compositionProgress.steps.map(step => (
              <li key={step.key} className="flex items-center justify-between gap-3 rounded-lg bg-background/80 px-3 py-2 text-xs">
                <span className="text-foreground">{step.label}</span>
                <span className="shrink-0 text-muted-foreground">{step.statusLabel}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {turn.reason === 'ATTACHMENT_UNAVAILABLE' && (
        <p role="status" className="rounded-xl border border-border/60 bg-card/60 px-4 py-3 text-xs text-muted-foreground">
          Ảnh đã hết hạn hoặc bị thu hồi. Câu hỏi và câu trả lời liên quan không còn khả dụng; hãy gửi một câu hỏi mới.
        </p>
      )}
      {(turn.inputText || turn.imageRefs?.length) && (
        <div className="ml-auto max-w-[85%] sm:max-w-[80%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-xs bg-primary text-primary-foreground px-4 py-3 text-sm shadow-xs font-normal leading-relaxed">
          {turn.imageRefs && turn.imageRefs.length > 0 && (
            <div className="mb-2 flex flex-col gap-1.5">
              {!unavailableImages.has(turn.imageRefs[0]!.attachmentId) ? (
                <Image
                  src={`${base}/conversations/${conversationId}/attachments/${turn.imageRefs[0]!.attachmentId}/content`}
                  alt={turn.imageRefs[0]?.filename || 'Ảnh đính kèm'}
                  width={512}
                  height={384}
                  unoptimized
                  className="max-h-48 max-w-full rounded-lg object-contain"
                  onError={() => setUnavailableImages(previous => new Set(previous).add(turn.imageRefs![0]!.attachmentId))}
                />
              ) : (
                <div className="flex items-center gap-2 text-xs">
                  <span>Ảnh không tải được hoặc đã hết hạn.</span>
                  <button
                    type="button"
                    className="underline underline-offset-2"
                    onClick={() => setUnavailableImages(previous => {
                      const next = new Set(previous);
                      next.delete(turn.imageRefs![0]!.attachmentId);
                      return next;
                    })}
                  >Thử lại</button>
                </div>
              )}
              <span className="flex items-center gap-1.5 rounded-lg bg-primary-foreground/15 px-2.5 py-1 text-xs font-medium">
                <Paperclip className="size-3.5 shrink-0" />
                <span className="truncate">{turn.imageRefs[0]?.filename || 'Hình ảnh đính kèm'} · lưu tối đa 24 giờ</span>
              </span>
            </div>
          )}
          {turn.inputText || (!turn.imageRefs?.length ? '' : 'Nội dung câu hỏi không còn khả dụng.')}
        </div>
      )}

      {turn.actionRef && turn.actionRef.kind === 'ROADMAP' && !isTaintedCompanionTurn(turn) && (
        <RoadmapActionCard
          key={`${turn.actionRef.taskId}:${actionRead}`}
          taskId={turn.actionRef.taskId}
          actorId={actorId}
          allowApply={operatorCapabilities?.allowApply === true}
          onFeedback={!feedbackTask && !hasPendingFeedback ? handleActionCardFeedback : undefined}
        />
      )}

      {((turn.status === 'COMPLETED' && (!!decision || !!selectedComposedClone)) || !!nativeCloneAction) && (decision || nativeCloneAction || selectedComposedClone) && (
        cloneFlow?.kind === 'RECEIPT' ? (
          <section aria-label={cloneCopy.receipt} className="mr-auto w-full max-w-lg rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 shadow-2xs">
            <div className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400">
              <Sparkles className="size-4 shrink-0" />
              <span>{cloneCopy.receipt}</span>
            </div>
            <p className="mt-1 text-sm font-medium text-foreground">{cloneFlow.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{cloneCopy.requestId}: {cloneFlow.commandId}</p>
            <div className="mt-3 flex items-center gap-2">
              <Link
                href={'/my-roadmaps/' + encodeURIComponent(cloneFlow.planId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                {cloneCopy.openRoadmap}
                <ExternalLink className="size-3.5" />
              </Link>
            </div>
          </section>
        ) : clone && cloneFlow?.kind === 'PENDING' ? (
          <section aria-label={cloneCopy.preview} className="mr-auto w-full max-w-lg rounded-2xl border border-primary/40 bg-primary/10 p-4 shadow-sm">
            <div className="flex items-center gap-2 font-semibold text-primary">
              <Sparkles className="size-4 shrink-0" />
              <span>
                {cloneFlow.status === 'CANCELLED' ? cloneCopy.cancelled
                  : cloneFlow.status === 'EXPIRED' ? cloneCopy.expired
                    : cloneFlow.status === 'UNKNOWN' ? cloneCopy.checking
                    : cloneCopy.preview + ': ' + (cloneFlow.sourceTitle ?? cloneTitle ?? cloneCopy.publicRoadmap)}
              </span>
            </div>
            {cloneFlow.itemCount !== undefined && cloneFlow.groupCount !== undefined ? (
              <p className="mt-1.5 text-xs text-foreground/90">
                {cloneCopy.structurePrefix} <strong>{cloneFlow.groupCount}</strong> {cloneCopy.structureMiddle} <strong>{cloneFlow.itemCount}</strong> {cloneCopy.structureSuffix}
              </p>
            ) : null}
            <p className="mt-1 text-xs text-muted-foreground">
              {cloneFlow.status === 'UNKNOWN'
                ? cloneCopy.unknown
                : cloneFlow.status === 'CANCELLED'
                  ? cloneCopy.cancelledDescription
                  : cloneFlow.status === 'EXPIRED'
                    ? cloneCopy.expiredDescription
                    : cloneCopy.notSaved}
            </p>
            {cloneFlow.command ? (
              <label className="mt-3 grid gap-1.5 text-xs font-medium text-foreground" htmlFor={'clone-title-' + turn.turnId}>
                {cloneCopy.title}
                <input
                  id={'clone-title-' + turn.turnId}
                  value={cloneFlow.command.title}
                  maxLength={200}
                  disabled={busy || cloneFlow.status !== 'READY'}
                  onChange={event => saveCloneFlow(conversation!.conversationId, turn.turnId, {
                    ...cloneFlow,
                    titleConflict: false,
                    command: { ...cloneFlow.command!, title: event.target.value },
                  })}
                  className="min-h-10 rounded-lg border border-input bg-background px-3 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                />
              </label>
            ) : null}
            {cloneFlow.status === 'READY' && !cloneFlow.command?.title.trim() ? (
              <p role="status" className="mt-2 text-xs text-muted-foreground">{cloneCopy.titleAfterReload}</p>
            ) : null}
            {cloneFlow.titleConflict ? <p role="status" className="text-xs text-amber-800 dark:text-amber-300">{cloneCopy.titleConflict}</p> : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {cloneFlow.status === 'READY' && cloneFlow.command ? <Button
                type="button"
                size="sm"
                disabled={busy || !cloneFlow.command.title.trim() || cloneFlow.lookupOnly}
                loading={busy}
                onClick={() => void handleConfirmClone(conversation!.conversationId, turn.turnId, cloneFlow)}
              >
                <Sparkles className="mr-1.5 size-3.5" />
                {cloneCopy.confirm}
              </Button> : null}
              {cloneFlow.status === 'READY' && cloneFlow.command ? <Button
                type="button" variant="outline" size="sm" disabled={busy}
                onClick={() => void handleCancelClone(conversation!.conversationId, turn.turnId, cloneFlow)}
              >{cloneCopy.cancel}</Button> : null}
              {cloneFlow.status === 'UNKNOWN' ? <Button type="button" variant="outline" size="sm" disabled={busy}
                onClick={() => void handleCheckClone(conversation!.conversationId, turn.turnId, cloneFlow)}
              >{cloneCopy.check}</Button> : null}
              {cloneFlow.status === 'CANCELLED' || cloneFlow.status === 'EXPIRED' ? <Button asChild type="button" size="sm" variant="outline"><Link href="/my-roadmaps">{cloneCopy.openRoadmap}</Link></Button> : null}
            </div>
          </section>
        ) : selectedComposedClone ? (
          <section aria-label="Tiếp tục bản sao đã chọn" className="mr-auto w-full max-w-lg rounded-2xl border border-primary/30 bg-primary/5 p-4 shadow-2xs">
            <p className="text-sm font-medium text-foreground">Đã chọn lộ trình {selectedComposedClone.sourceTitle}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Mở lại bản xem trước cho đúng yêu cầu này. Bạn vẫn cần kiểm tra và xác nhận trước khi lưu vào My Roadmap.
            </p>
            {companionActionsEnabled ? <Button type="button" size="sm" className="mt-3" disabled={busy || actionPending || activeTurnPending || hasPending}
              loading={busy} onClick={() => void handlePrepareClone(conversationId, turn.turnId,
                selectedComposedClone.sourceRoadmapId, selectedComposedClone.sourceTitle)}>
              Tiếp tục xem trước
            </Button> : <p role="status" className="mt-3 text-xs text-muted-foreground">Để chuẩn bị đề xuất My Roadmap, hãy dùng Agent Operator.</p>}
          </section>
        ) : decision && companionActionsEnabled ? (
          <section aria-label="Đề xuất My Roadmap" className="mr-auto w-full max-w-lg rounded-2xl border border-primary/30 bg-primary/5 p-4 shadow-2xs">
            <p className="text-sm font-medium text-foreground">
              {append
                ? `Xem trước việc thêm ${skillTitle} vào My Roadmap`
                : clone
                  ? `Xem trước việc sao chép lộ trình ${cloneTitle} vào My Roadmap`
                  : `Xem trước My Roadmap về ${createGoal || 'mục tiêu đã chọn'}`}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {clone
                ? `Bản sao sẽ giữ nguyên cấu trúc các giai đoạn và môn học từ ${cloneTitle}. Bạn hãy chuẩn bị bản xem trước để kiểm tra nội dung.`
                : append
                  ? `Kỹ năng sẽ được thêm vào giai đoạn phù hợp trong My Roadmap của bạn. Bạn hãy chuẩn bị bản xem trước để kiểm tra nội dung.`
                  : 'NexEdu sẽ chuẩn bị bản xem trước. Chưa có thay đổi nào được lưu cho đến khi bạn xác nhận đề xuất.'}
            </p>
            <Button
              type="button" size="sm" className="mt-3"
              disabled={busy || actionPending || activeTurnPending || hasPending || (!clone && !operatorCapabilities?.enabled)}
              onClick={() => handleOpenRoadmapAction(turn, decision, cloneTitle)}
            >
              <Sparkles className="mr-2 size-4" aria-hidden="true" />
              Chuẩn bị bản xem trước
            </Button>
          </section>
        ) : null
      )}

      {turn.actionRecovery && turn.actionRecovery.phase === 'PREPARED' && !isTaintedCompanionTurn(turn) && (
        <div className="mr-auto w-full max-w-lg rounded-2xl border border-primary/30 bg-primary/5 p-4 text-xs shadow-2xs backdrop-blur-md">
          <div className="flex items-center gap-2 font-semibold text-primary">
            <Sparkles className="size-4 shrink-0" />
            <span>Đang chờ hoàn tất chuẩn bị lộ trình</span>
          </div>
          <p className="mt-1.5 text-muted-foreground leading-relaxed">
            Mục tiêu: <span className="font-medium text-foreground">{turn.actionRecovery.reviewedGoal}</span>. Bạn có thể tiếp tục với cùng yêu cầu đã gửi.
          </p>
          <div className="mt-3 flex items-center gap-2">
            {turn.actionRecovery.recoveryAvailable === true && turn.actionRecovery.expectedRevision !== undefined && turn.actionRecovery.operatorConsent ? (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => {
                  setRecoveryAction({conversationId: conversation?.conversationId ?? '', recovery: turn.actionRecovery!});
                  setRoadmapGoal(turn.actionRecovery!.reviewedGoal);
                  setRequiresFreshPublicGoal(false);
                  setOperatorConsent(false);
                  setRoadmapDialogOpen(true);
                }}
              >Tiếp tục chuẩn bị</Button>
            ) : turn.actionRecovery.recoveryAvailable === true && turn.actionRecovery.taskId
              && turn.actionRecovery.expectedRevision === undefined && !turn.actionRecovery.operatorConsent ? (
              <Button size="sm" disabled={busy} loading={busy} onClick={() => void handlePrepareRoadmap('', {
                conversationId: conversation?.conversationId ?? '', recovery: turn.actionRecovery!,
              })}>Kết nối yêu cầu đã có</Button>
            ) : (
              <p className="text-muted-foreground">Yêu cầu cũ thiếu dữ liệu khôi phục an toàn. Không tạo yêu cầu thay thế.</p>
            )}
          </div>
        </div>
      )}
      {isTaintedCompanionTurn(turn) && (turn.actionRef || turn.actionRecovery) && (
        <p className="mr-auto text-xs text-muted-foreground">Ảnh không thể khởi tạo hoặc khôi phục hành động My Roadmap. Hãy nhập một mục tiêu công khai mới trong hộp thoại chuẩn bị.</p>
      )}

      {turn.practice && (
        <CompanionPracticeCard
          practice={turn.practice}
          busy={busy}
          interactive={false}
          onReveal={(questionId, stage) => void handlePracticeReveal(turn.turnId, questionId, stage)}
        />
      )}

      {safeResult && (
        <div className="mr-auto w-full max-w-full rounded-2xl border border-border/70 bg-card/80 p-5 sm:p-6 shadow-xs backdrop-blur-md transition-colors">
          <div className="mb-4 flex items-center justify-between border-b border-border/40 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Sparkles className="size-3.5" />
              </div>
              <h2 className="text-xs font-semibold text-foreground">
                {turn.answerPurpose === 'CATALOG_LOOKUP'
                  ? 'Kết quả tra cứu NexEdu'
                  : turn.contextSummary?.some(context => context.providerDisposition === 'LOCAL_ONLY')
                    ? 'NexEdu · Ngữ cảnh cục bộ'
                  : turn.answerOrigin === 'GEMINI' || turn.answerOrigin === 'OPENROUTER' ? 'NexEdu AI' : turn.answerOrigin === 'SCRIPTED' ? 'NexEdu · Hướng dẫn' : 'NexEdu · Lịch sử'}
              </h2>
            </div>
          </div>

          {turn.contextSummary?.length ? (
            <p className="mb-3 text-xs text-muted-foreground">
              {turn.contextSummary.map(context => `${context.title}${context.providerDisposition === 'LOCAL_ONLY' ? ' (Chỉ dùng trong NexEdu)' : ' (Có thể dùng với AI)'}`).join(' · ')}
            </p>
          ) : null}

          {turn.truncated && (
            <p className="mb-3 text-xs text-muted-foreground italic">
              Một phần hội thoại cũ đã được lược bớt để giữ giới hạn ngữ cảnh.
            </p>
          )}

          {readProjection && <h3 className="text-xs font-semibold text-muted-foreground">Thông tin tra cứu từ NexEdu</h3>}
          <div className="flex flex-col gap-3">
            {safeResult.blocks.map((block, index) => (
              <div key={index}>
                <AnswerText text={block.text} />
                {block.citationRefs.map(citationId => {
                  const sourceIndex = safeResult.supportingSources.findIndex(source => source.citationRefs.includes(citationId));
                  return sourceIndex >= 0 ? (
                    <a key={citationId} href={`#source-${turn.turnId}-${sourceIndex}`} className="ml-1 text-xs text-primary underline" aria-label={`Nguồn hỗ trợ ${sourceIndex + 1}`}>
                      [{sourceIndex + 1}]
                    </a>
                  ) : null;
                })}
              </div>
            ))}
          </div>

          {modelNarrative && (
            <section aria-label="Phần AI tổng hợp từ nguồn đã đọc" className="mt-4 border-t border-border/40 pt-3.5">
              <h3 className="mb-3 text-xs font-semibold text-muted-foreground">AI tổng hợp từ các nguồn đã đọc</h3>
              <div className="flex flex-col gap-3">
                {modelNarrative.blocks.map((block, index) => (
                  <div key={index}>
                    <AnswerText text={block.text} />
                    {block.citationRefs.map(citationId => {
                      const sourceIndex = safeResult.supportingSources.findIndex(source => source.citationRefs.includes(citationId));
                      return sourceIndex >= 0 ? (
                        <a key={citationId} href={`#source-${turn.turnId}-${sourceIndex}`} className="ml-1 text-xs text-primary underline" aria-label={`Nguồn hỗ trợ ${sourceIndex + 1}`}>
                          [{sourceIndex + 1}]
                        </a>
                      ) : null;
                    })}
                  </div>
                ))}
              </div>
            </section>
          )}

          {safeResult.supportingSources.length > 0 && (
            <div className="mt-5 pt-3.5 border-t border-border/40 flex flex-col gap-2">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Nguồn hỗ trợ câu trả lời
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {safeResult.supportingSources.map((source, index) => (
                  <Link
                    id={`source-${turn.turnId}-${index}`}
                    key={'itemId' in source ? `ITEM:${source.itemId}` : `${source.kind}:${source.sourceId}`}
                    href={source.href}
                    className="rounded-xl border border-border/60 bg-background/50 p-2.5 text-xs hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring transition-colors truncate"
                  >
                    <span className="font-semibold text-primary">[{index + 1}]</span> {source.title}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {safeResult.relatedLearning?.length ? (
            <div className="mt-4 pt-3.5 border-t border-border/40 flex flex-col gap-2">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Học thêm trên NexEdu
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {safeResult.relatedLearning.map(resource => (
                  <Link
                    key={resource.roadmapId}
                    href={resource.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start justify-between gap-2 rounded-xl border border-border/60 bg-background/50 p-3 text-xs hover:bg-secondary/70 hover:border-primary/30 focus-visible:outline-2 focus-visible:outline-ring transition-all"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <span className={cn(
                          'rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                          resource.kind === 'ROADMAP'
                            ? 'bg-primary/10 text-primary border border-primary/20'
                            : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                        )}>
                          {resource.kind === 'ROADMAP' ? 'Roadmap' : 'Skill'}
                        </span>
                        <span className="font-semibold truncate text-foreground group-hover:text-primary transition-colors">
                          {resource.title}
                        </span>
                      </div>
                      <span className="text-muted-foreground line-clamp-1">{resource.reason}</span>
                    </div>
                    <ArrowRight className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all mt-1" />
                  </Link>
                ))}
              </div>
            </div>
          ) : turn.answerPurpose === 'CATALOG_LOOKUP' ? (
            <div role="status" className="mt-3 flex items-center gap-2 rounded-xl border border-border/60 bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
              <Compass className="size-4 shrink-0 text-muted-foreground/80" />
              <span>Chưa tìm thấy Roadmap hoặc Skill được hỗ trợ phù hợp trong catalog NexEdu.</span>
            </div>
          ) : null}

          {safeResult.groundingStatus !== 'GROUNDED' && (
            <p className="mt-3 text-[11px] text-muted-foreground/80">
              {turn.answerPurpose === 'CATALOG_LOOKUP'
                ? 'Tra cứu catalog NexEdu; kết quả chỉ gồm Roadmap và Skill được hỗ trợ.'
                : turn.answerPurpose === 'PERSONAL_ROADMAP_READ' || turn.actionDecision?.kind === 'READ_MY_ROADMAPS'
                  ? 'Dữ liệu từ danh sách My Roadmap cá nhân của bạn.'
                  : turn.actionDecision && ['PREPARE_ROADMAP', 'PREPARE_CREATE', 'PREPARE_CLONE', 'PREPARE_APPEND'].includes(turn.actionDecision.kind)
                    ? companionClonePersistenceMessage(cloneFlows[turn.turnId])
                    : turn.contextSummary?.some(context => context.providerDisposition === 'LOCAL_ONLY')
                      ? 'Câu hỏi được xử lý trong NexEdu; nội dung nguồn đã chọn chưa được gửi cho AI.'
                      : turn.answerOrigin === 'SCRIPTED' ? 'Hướng dẫn thao tác từ NexEdu; các thẻ học thêm không phải nguồn trích dẫn.' : turn.answerOrigin !== 'GEMINI' && turn.answerOrigin !== 'OPENROUTER' ? 'Chưa xác minh nguồn tạo của nội dung lịch sử này.' : safeResult.groundingStatus === 'GENERAL' ? 'Giải thích từ kiến thức chung của AI; chưa có nguồn NexEdu hỗ trợ trực tiếp.' : 'Chưa đủ nguồn NexEdu để xác minh nội dung này.'}
            </p>
          )}
        </div>
      )}

      {readProjection && (
        <section aria-label="Nguồn đã đọc" className="mr-auto w-full max-w-lg rounded-2xl border border-border/70 bg-card/80 p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-foreground">Nguồn đã đọc</h2>
          {readProjection.candidates.length > 0 ? (
            <ul className="mt-3 grid gap-2">
              {readProjection.candidates.map((candidate, index) => {
                const source = candidate.type === 'PUBLIC_ROADMAP'
                  ? catalog?.dataset.roadmaps.find(roadmap => roadmap.id === candidate.id)
                  : undefined;
                const label = candidate.type === 'PUBLIC_ROADMAP'
                  ? candidate.kind === 'SKILL_BASED' ? 'Lộ trình kỹ năng' : 'Lộ trình nghề nghiệp'
                  : 'My Roadmap của bạn';
                const state = candidate.status === 'SUPPORTED' ? 'Được hỗ trợ'
                  : candidate.status === 'PREVIEW' ? 'Bản xem trước'
                    : candidate.status === 'ARCHIVED' ? 'Đã lưu trữ' : 'Đang hoạt động';
                return (
                  <li key={index} className="rounded-lg border border-border/60 bg-background/80 px-3 py-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-medium text-foreground">{candidate.title}</h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">{label} · {state}</p>
                      </div>
                      {source && <Link href={`/roadmaps/${encodeURIComponent(source.slug)}`} target="_blank" rel="noopener noreferrer" aria-label={`Mở lộ trình ${candidate.title} (tab mới)`} className="shrink-0 text-xs font-medium text-primary underline underline-offset-2">Mở lộ trình</Link>}
                    </div>
                    {candidate.matchedItems.length > 0 && (
                      <ul className="mt-2 grid gap-1 border-t border-border/40 pt-2" aria-label={`Mục được khớp trong ${candidate.title}`}>
                        {candidate.matchedItems.map((item, itemIndex) => <li key={itemIndex} className="text-xs text-muted-foreground">{item}</li>)}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p role="status" className="mt-2 text-xs text-muted-foreground">Chưa tìm thấy lộ trình phù hợp trong kết quả đã đọc.</p>
          )}
          {!readProjection.complete && (
            <p role="status" className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Kết quả mới gồm một phần danh sách. Hãy thu hẹp từ khóa để tìm chính xác hơn.</p>
          )}
        </section>
      )}

      {composedCloneCandidates.length > 0 && (
        <section aria-label="Chọn lộ trình để sao chép" className="mr-auto w-full max-w-lg rounded-2xl border border-border/70 bg-card/80 p-4 shadow-xs">
          <h3 className="text-sm font-semibold text-foreground">Chọn lộ trình công khai</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Chọn đúng kết quả để mở bản xem trước. Chưa có thay đổi nào được lưu cho đến khi bạn xác nhận.
          </p>
          <ul className="mt-3 grid gap-2">
            {composedCloneCandidates.map(candidate => (
              <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/80 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium text-foreground">{candidate.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{candidate.kind === 'SKILL_BASED' ? 'Lộ trình kỹ năng' : 'Lộ trình nghề nghiệp'}</p>
                </div>
                {companionActionsEnabled && <Button type="button" size="sm" disabled={busy || actionPending || activeTurnPending || hasPending}
                  loading={busy} onClick={() => void handleSelectComposedClone(turn, candidate.id)}>
                  Sao chép lộ trình: {candidate.title}
                </Button>}
                {companionActionsEnabled && operatorCapabilities?.enabled && (
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" disabled={busy || actionPending || activeTurnPending || hasPending}
                      onClick={() => handleOpenComposedOperatorSelection(turn, candidate.id, 'CREATE')}>
                      Tạo My Roadmap từ: {candidate.title}
                    </Button>
                    {candidate.kind === 'SKILL_BASED' && (
                      <Button type="button" size="sm" variant="outline" disabled={busy || actionPending || activeTurnPending || hasPending}
                        onClick={() => handleOpenComposedOperatorSelection(turn, candidate.id, 'APPEND')}>
                        Thêm Skill vào My Roadmap: {candidate.title}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {!companionActionsEnabled && <p role="status" className="mt-3 text-xs text-muted-foreground">Kết quả chỉ để tham khảo. Để lập My Roadmap, hãy dùng Agent Operator.</p>}
        </section>
      )}

      {ownedEditHandoffHref && (
          <section aria-label="Chỉnh sửa My Roadmap" className="mr-auto w-full max-w-lg rounded-2xl border border-primary/25 bg-primary/5 p-4">
            <p className="text-sm font-medium text-foreground">Bạn có thể tiếp tục bằng cách chọn chính xác My Roadmap và mục cần chỉnh sửa.</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">NexEdu sẽ tải phiên bản hiện tại để bạn chọn thao tác và mục cụ thể. Chưa có thay đổi nào được lưu; bạn sẽ xem trước và xác nhận riêng.</p>
            <Button asChild type="button" size="sm" className="mt-3">
              <Link href={ownedEditHandoffHref}>
                Chọn chính xác mục cần chỉnh sửa
              </Link>
            </Button>
          </section>
        )}

      <InferenceRecoveryStatus recovery={turn.harness?.inferenceRecovery} />

      {pendingStatus(runStatus) && (
        <div role="status" className="mr-auto flex items-center gap-2.5 rounded-2xl border border-border/60 bg-card/60 px-4 py-3 text-xs text-muted-foreground shadow-2xs backdrop-blur-md">
          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-primary" />
          <span>{companionPendingTurnMessage(runStatus)}</span>
        </div>
      )}

      {['FAILED', 'UNKNOWN', 'CANCELLED'].includes(runStatus) && (
        <div role="status" className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-xs text-destructive">
          {runStatus === 'CANCELLED' ? 'Đã dừng lượt trả lời.' : turnReasons[runReason ?? ''] ?? 'Lượt trả lời chưa hoàn tất. Hãy kiểm tra trạng thái trước khi tiếp tục.'}
        </div>
      )}
    </article>
  );
}

export function LearningCompanionPanel({ initialConversationId, preselect, returnTo, catalog }: { initialConversationId?: string; preselect?: CompanionContextRef; returnTo?: string; catalog?: RoadmapCatalogSnapshot | null }) {
  const actorId = usePersonalActorId();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const authReady = hydrated && !authLoading;
  return <CompanionForActor key={authReady ? actorId ?? 'guest' : 'initial'} actorId={authReady ? actorId : null} authReady={authReady} initialConversationId={initialConversationId} preselect={preselect} returnTo={returnTo} catalog={catalog} />;
}

function CompanionForActor({ actorId, authReady, initialConversationId, preselect, returnTo, catalog }: { actorId: string | null; authReady: boolean; initialConversationId?: string; preselect?: CompanionContextRef; returnTo?: string; catalog?: RoadmapCatalogSnapshot | null }) {
  const router = useRouter();
  const [capabilities, setCapabilities] = useState<CompanionCapabilities | null>(null);
  const [conversation, setConversation] = useState<CompanionConversationView | null>(null);
  const [conversationId, setConversationId] = useState(initialConversationId ?? '');
  const [draft, setDraft] = useState('');
  const [selectedContext, setSelectedContext] = useState<ResolvedCompanionContext | null>(null);
  const [restoringWorkspaceContext, setRestoringWorkspaceContext] = useState(false);
  const [contextEpoch, setContextEpoch] = useState(0);
  const contextSelectionVersion = useRef(0);
  const contextRestoreAttempts = useRef(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!actorId);
  const [hasPending, setHasPending] = useState(false);
  const [error, setError] = useState('');
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentVersion, setConsentVersion] = useState('');
  const [privacyExpanded, setPrivacyExpanded] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState('');
  const [retry, setRetry] = useState(0);

  // Layout states: Left Sidebar and Right Context Panel
  const isDesktop = useSyncExternalStore(
    subscribeDesktopViewport,
    () => window.innerWidth >= 1024,
    () => false
  );
  const [userSidebarToggle, setUserSidebarToggle] = useState<boolean | null>(null);
  const sidebarOpen = userSidebarToggle !== null ? userSidebarToggle : isDesktop;
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const sidebarWasOpen = useRef(sidebarOpen);
  const setSidebarOpen = useCallback((action: boolean | ((prev: boolean) => boolean)) => {
    setUserSidebarToggle(prev => {
      const current = prev !== null ? prev : (typeof window !== 'undefined' ? window.innerWidth >= 1024 : false);
      return typeof action === 'function' ? action(current) : action;
    });
  }, []);
  useEffect(() => {
    if (sidebarWasOpen.current && !sidebarOpen && window.innerWidth < 1024) sidebarToggleRef.current?.focus();
    sidebarWasOpen.current = sidebarOpen;
  }, [sidebarOpen]);
  const confirmDeleteConversation = (id: string) => { setDeleteTargetId(id); setDeleteOpen(true); };
  const [contextPanelOpen, setContextPanelOpen] = useState(Boolean(preselect));

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (contextPanelOpen) setContextPanelOpen(false);
        else if (sidebarOpen && typeof window !== 'undefined' && window.innerWidth < 1024) setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [contextPanelOpen, sidebarOpen, setSidebarOpen]);

  // Conversation History state
  const [historyList, setHistoryList] = useState<CompanionConversationSummary[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [turnCursor, setTurnCursor] = useState<string | null>(null);
  const [turnsLoading, setTurnsLoading] = useState(false);
  const turnPaginationConversation = useRef('');

  // Proposal feedback mode
  const [feedbackTask, setFeedbackTask] = useState<OperatorTaskView | null>(null);

  // Roadmap goal preparation dialog & pending action for consent
  const [roadmapDialogOpen, setRoadmapDialogOpen] = useState(false);
  const [roadmapGoal, setRoadmapGoal] = useState('');
  const [recoveryAction, setRecoveryAction] = useState<{conversationId: string; recovery: NonNullable<CompanionTurnView['actionRecovery']>} | null>(null);
  const [companionRoadmapAction, setCompanionRoadmapAction] = useState<{ conversationId: string; turnId: string; decision: Extract<CompanionActionDecision, { kind: 'PREPARE_ROADMAP' }> } | null>(null);
  const [composedOperatorSelection, setComposedOperatorSelection] = useState<ComposedOperatorSelection | null>(null);
  const [composedAppendPlans, setComposedAppendPlans] = useState<PersonalRoadmapListResult | null>(null);
  const [composedAppendPlanId, setComposedAppendPlanId] = useState('');
  const [composedAppendPlansLoading, setComposedAppendPlansLoading] = useState(false);
  const [composedAppendPlansError, setComposedAppendPlansError] = useState('');
  const [cloneFlows, setCloneFlows] = useState<Record<string, CompanionCloneFlow>>({});
  const cloneFlowsRef = useRef<Record<string, CompanionCloneFlow>>({});
  const cloneFlowsHydratedFor = useRef<string | null>(null);
  const [operatorCapabilities, setOperatorCapabilities] = useState<OperatorCapabilities | null>(null);
  const [operatorConsent, setOperatorConsent] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [pendingActionRecovery, setPendingActionRecovery] = useState(false);
  const [actionRead, setActionRead] = useState(0);
  const [hasPendingFeedback, setHasPendingFeedback] = useState(false);
  const pendingAction = useRef<{conversationId: string; body: {recovery?: true; requestId: string; expectedRevision?: number; goal?: string; operatorConsent?: {termsVersion: string; profileVersion: string; accepted: true}}} | null>(null);
  const pendingAppendTask = useRef<{ turnId: string; body: StartOperatorTaskInput } | null>(null);
  const pendingFeedback = useRef<{taskId: string; body: {requestId: string; expectedTaskRevision: number; text: string}} | null>(null);

  const alive = useRef(true);
  const requests = useRef(new Set<AbortController>());
  const commandLock = useRef(false);
  const conversationGeneration = useRef(0);
  const composedSelectionRequestsInFlight = useRef(new Set<string>());
  const creationId = useRef('');
  const currentConversationId = useRef(initialConversationId ?? '');
  const conversationRefreshes = useRef(new globalThis.Map<string, Promise<CompanionConversationView | null>>());
  const pending = useRef<CreateCompanionTurnRequest | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedImage, setSelectedImage] = useState<{
    file: File;
    previewUrl: string;
    filename: string;
    size: number;
    mimeType: string;
    requestId: string;
    attachmentId?: string;
  } | null>(null);
  const [imageConsentVersion, setImageConsentVersion] = useState('');
  const [imageTurnDispatching, setImageTurnDispatching] = useState(false);
  const [acceptedTurnId, setAcceptedTurnId] = useState<string | null>(null);
  const [pendingImageReplay, setPendingImageReplay] = useState(false);
  const [requiresFreshPublicGoal, setRequiresFreshPublicGoal] = useState(false);
  const selectedImageRef = useRef<typeof selectedImage>(null);
  const imageUploadController = useRef<AbortController | null>(null);
  const [unavailableImages, setUnavailableImages] = useState<Set<string>>(() => new Set());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const storageKey = `nexedu-companion:${actorId}`;
  const persistContextCleared = useCallback((id: string, cleared: boolean) => {
    if (!id) return;
    try {
      const key = `${storageKey}:context-cleared:${id}`;
      if (cleared) sessionStorage.setItem(key, '1');
      else sessionStorage.removeItem(key);
    } catch { /* Context is resolved from the owner when the page reloads. */ }
  }, [storageKey]);
  const cloneStorageKey = useCallback((id: string) => `${storageKey}:clones:${id}`, [storageKey]);
  const composedSelectionStorageKey = useCallback((id: string, turnId: string) => `${storageKey}:composed-selection:${id}:${turnId}`, [storageKey]);
  const replaceCloneFlows = useCallback((flows: Record<string, CompanionCloneFlow>) => {
    cloneFlowsRef.current = flows;
    setCloneFlows(flows);
  }, []);
  const saveCloneFlow = useCallback((id: string, turnId: string, flow: CompanionCloneFlow | null) => {
    let current = cloneFlowsRef.current;
    if (currentConversationId.current !== id) {
      try { current = readCompanionCloneFlows(sessionStorage.getItem(cloneStorageKey(id))); } catch { current = {}; }
    }
    const next = { ...current };
    if (flow) next[turnId] = flow;
    else delete next[turnId];
    if (currentConversationId.current === id) replaceCloneFlows(next);
    try {
      const key = cloneStorageKey(id);
      if (Object.keys(next).length) sessionStorage.setItem(key, serializeCompanionCloneFlows(next));
      else sessionStorage.removeItem(key);
    } catch { /* The current page still keeps the exact command in memory. */ }
  }, [cloneStorageKey, replaceCloneFlows]);
  const loadCloneFlows = useCallback((id: string) => {
    let flows: Record<string, CompanionCloneFlow> = {};
    try { flows = readCompanionCloneFlows(sessionStorage.getItem(cloneStorageKey(id))); } catch { /* URL recovery remains available. */ }
    cloneFlowsHydratedFor.current = cloneStorageKey(id);
    replaceCloneFlows(Object.fromEntries(Object.entries(flows).map(([turnId, flow]) => [turnId,
      flow.kind === 'PENDING' ? { ...flow, status: 'UNKNOWN' } : flow])));
  }, [cloneStorageKey, replaceCloneFlows]);
  const versions = agentConsentVersion(capabilities);
  const imagePolicy = capabilities?.imagePolicy?.enabled ? capabilities.imagePolicy : null;
  const imagePolicyVersion = imagePolicy ? `${imagePolicy.termsVersion}:${imagePolicy.profileVersion}` : '';
  const imageConsentAccepted = !!imagePolicyVersion && imageConsentVersion === imagePolicyVersion;
  const activeTurn = conversation?.turns.find(turn => pendingStatus(visibleTurnStatus(turn)));
  const activeTurnId = acceptedTurnId ?? activeTurn?.turnId ?? null;
  const activeTurnPending = !!activeTurnId;
  const transcriptContainerRef = useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const isAtBottomRef = useRef(true);
  const proposalChecks = useRef(new Set<string>());
  const clonePreviewRequestsInFlight = useRef(new Set<string>());

  const applyCloneProposalView = useCallback(async (
    targetConversationId: string,
    turnId: string,
    flow: CompanionClonePending,
    proposal: NonNullable<ReturnType<typeof parseCloneProposalView>>,
  ) => {
    const proposalId = flow.proposalId ?? flow.command?.proposalId ?? proposal.proposalId;
    const sourceRoadmapId = flow.sourceRoadmapId ?? flow.command?.sourceRoadmapId;
    const stillCurrent = () => alive.current && currentConversationId.current === targetConversationId;
    if (!stillCurrent() || proposal.proposalId !== proposalId || proposal.originatingTurnId && proposal.originatingTurnId !== turnId) return;
    const latestFlow = cloneFlowsRef.current[turnId];
    if (latestFlow && shouldIgnoreCloneProposalView(latestFlow, proposal)) return;
    if (proposal.status === 'READY' && latestFlow?.kind === 'PENDING' && latestFlow.lookupOnly && !flow.lookupOnly) {
      saveCloneFlow(targetConversationId, turnId, { ...latestFlow, status: 'UNKNOWN' });
      return;
    }
    const resolution = cloneProposalResolution(proposal);
    if (proposal.status === 'CANCELLED' || proposal.status === 'EXPIRED') {
      saveCloneFlow(targetConversationId, turnId, { ...flow, status: proposal.status, proposalId });
      return;
    }
    if (resolution === 'READBACK' && proposal.status === 'CONFIRMED' && proposal.receipt.status === 'COMMITTED') {
      const ack = proposal.receipt.ack;
      if (!sourceRoadmapId || flow.command && ack.commandId !== flow.command.commandId) {
        saveCloneFlow(targetConversationId, turnId, { ...flow, status: 'UNKNOWN', proposalId, lookupOnly: true });
        return;
      }
      const readback = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(ack.planId)}`, undefined, actorId);
      if (!stillCurrent()) return;
      if (readback.success && readback.data && cloneReadbackMatches(readback.data, {
        planId: ack.planId, title: flow.command?.title, sourceRoadmapId, revision: ack.revision,
      })) {
        saveCloneFlow(targetConversationId, turnId, {
          kind: 'RECEIPT', planId: ack.planId, title: readback.data.title, commandId: ack.commandId,
          sourceTitle: flow.sourceTitle ?? cloneCopy.publicRoadmap, itemCount: flow.itemCount, groupCount: flow.groupCount,
          proposalId, sourceRoadmapId, command: flow.command,
        });
        notifyPersonalRoadmapMutation(actorId, { kind: 'lifecycle', planId: ack.planId });
      } else saveCloneFlow(targetConversationId, turnId, { ...flow, status: 'UNKNOWN', proposalId, lookupOnly: true });
      return;
    }
    if (resolution === 'UNKNOWN') {
      saveCloneFlow(targetConversationId, turnId, { ...flow, status: 'UNKNOWN', proposalId, lookupOnly: true,
        appliedThenChanged: proposal.status === 'CONFIRMED' && proposal.readback?.kind === 'APPLIED_THEN_CHANGED' });
      return;
    }
    if (resolution === 'READY') {
      if (latestFlow?.kind === 'PENDING' && canRestoreCloneProposalCommand(latestFlow, proposal, turnId)) {
        saveCloneFlow(targetConversationId, turnId, { ...latestFlow, status: 'READY', lookupOnly: false, proposalId: proposal.proposalId,
          sourceRoadmapId: latestFlow.command!.sourceRoadmapId });
      } else if (latestFlow?.kind === 'PENDING') {
        const restored = restoreCloneProposalPreview(latestFlow, proposal, turnId);
        saveCloneFlow(targetConversationId, turnId, restored ?? { ...latestFlow, status: 'UNKNOWN', proposalId, lookupOnly: true });
      }
      return;
    }
  }, [actorId, saveCloneFlow]);

  const lookupCloneProposal = useCallback(async (turnId: string, flow: CompanionClonePending): Promise<CloneProposalLookup> => {
    if (!actorId) return { kind: 'UNKNOWN' };
    const proposalId = flow.proposalId ?? flow.command?.proposalId;
    const result = await personalApi<unknown>(
      proposalId
        ? `/api/my-roadmaps/proposals/${encodeURIComponent(proposalId)}`
        : `/api/my-roadmaps/proposals/by-turn/${encodeURIComponent(turnId)}`,
      undefined, actorId,
    );
    const lookup = classifyCloneProposalLookup(result, !proposalId);
    if (lookup.kind !== 'FOUND') return lookup;
    const proposal = lookup.proposal;
    if (proposalId && proposal.proposalId !== proposalId || proposal.originatingTurnId !== turnId) return { kind: 'UNKNOWN' };
    return lookup;
  }, [actorId]);

  useEffect(() => {
    if (!actorId || !conversationId || currentConversationId.current !== conversationId || conversation?.conversationId !== conversationId) return;
    const cloneStorageIsHydrated = cloneFlowsHydratedFor.current === cloneStorageKey(conversationId);
    for (const turn of conversation.turns) {
      const decision = companionRoadmapDecisionForTurn(turn);
      const destination = decision?.destination;
      const projectedFlow = cloneFlowFromPendingAction(turn.pendingAction, conversationId, turn.turnId);
      const sourceRoadmapId = projectedFlow?.sourceRoadmapId
        ?? (destination?.kind === 'CLONE' ? destination.sourceRoadmapId : undefined);
      if (!sourceRoadmapId || turn.status !== 'COMPLETED' && !projectedFlow) continue;
      const turnId = turn.turnId;
      const existingFlow = cloneFlowsRef.current[turnId];
      let flow = existingFlow;
      if (flow?.kind === 'RECEIPT' || flow?.kind === 'PENDING' && (flow.status === 'CANCELLED' || flow.status === 'EXPIRED' || flow.status === 'READY')) continue;
      if (!flow && projectedFlow) flow = projectedFlow;
      else if (flow?.kind === 'PENDING' && projectedFlow) flow = {
        ...flow,
        proposalId: projectedFlow.proposalId,
        sourceRoadmapId: projectedFlow.sourceRoadmapId,
        sourceFingerprint: projectedFlow.sourceFingerprint,
        previewHash: projectedFlow.previewHash,
        commandId: flow.commandId ?? projectedFlow.commandId,
      };
      if (!flow) {
        const sourceTitle = catalog?.dataset.roadmaps.find(roadmap => roadmap.id === sourceRoadmapId)?.title ?? 'Lộ trình công khai';
        flow = { kind: 'PENDING', status: 'UNKNOWN', sourceTitle, sourceRoadmapId,
          commandId: turnId, lookupOnly: true };
      }
      if (flow.kind !== 'PENDING') continue;
      if (!claimCloneProposalLookup(proposalChecks.current, conversationId, turnId, cloneStorageIsHydrated)) continue;
      const lookupOnlyFlow = markCloneLookupOnly(flow);
      saveCloneFlow(conversationId, turnId, lookupOnlyFlow);
      void (async () => {
        try {
          const lookup = await lookupCloneProposal(turnId, lookupOnlyFlow);
          if (!alive.current || currentConversationId.current !== conversationId) return;
          const latestFlow = cloneFlowsRef.current[turnId];
          if (latestFlow !== lookupOnlyFlow) return;
          if (lookup.kind === 'FOUND') {
            const foundFlow = { ...lookupOnlyFlow, proposalId: lookup.proposal.proposalId };
            if (!existingFlow) saveCloneFlow(conversationId, turnId, foundFlow);
            await applyCloneProposalView(conversationId, turnId, {
              ...foundFlow,
              sourceRoadmapId: foundFlow.sourceRoadmapId ?? foundFlow.command?.sourceRoadmapId ?? sourceRoadmapId,
            }, lookup.proposal);
          } else if (lookup.kind === 'ABSENT' && !existingFlow && !projectedFlow
            && !clonePreviewRequestsInFlight.current.has(`${conversationId}:${turnId}`)) {
            saveCloneFlow(conversationId, turnId, null);
          }
        } catch {
          // Keep an existing recovery marker; a missing marker stays absent until Owner proves a proposal exists.
        }
      })();
    }
  }, [actorId, applyCloneProposalView, catalog, conversation, conversationId, cloneFlows, cloneStorageKey, lookupCloneProposal, saveCloneFlow]);

  useEffect(() => {
    if (!conversationId) return;
    const recheck = () => {
      if (document.visibilityState !== 'visible') return;
      for (const [turnId, flow] of Object.entries(cloneFlowsRef.current)) {
        if (flow.kind === 'PENDING' && flow.status === 'READY') {
          saveCloneFlow(conversationId, turnId, { ...flow, status: 'UNKNOWN' });
        }
      }
    };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [conversationId, saveCloneFlow]);

  const handleScroll = useCallback(() => {
    const el = transcriptContainerRef.current;
    if (!el) return;
    const threshold = 120;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
    setIsAtBottom(atBottom);
    isAtBottomRef.current = atBottom;
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = transcriptContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior });
      setIsAtBottom(true);
      isAtBottomRef.current = true;
    }
  }, []);

  // Auto-scroll only when learner is at the bottom
  useEffect(() => {
    if (isAtBottomRef.current && (conversation?.turns.length || activeTurnPending)) {
      scrollToBottom('smooth');
    }
  }, [conversation?.turns.length, activeTurnPending, scrollToBottom]);

  // Scroll to bottom immediately when switching conversation
  useEffect(() => {
    isAtBottomRef.current = true;
    const timer = setTimeout(() => {
      scrollToBottom('auto');
    }, 50);
    return () => clearTimeout(timer);
  }, [conversationId, scrollToBottom]);

  const api = useCallback(async <T,>(path: string, init?: RequestInit) => {
    const controller = new AbortController();
    requests.current.add(controller);
    try {
      const result = await personalApi<T>(path.startsWith('/api/') ? path : base + path, { ...init, signal: controller.signal }, actorId);
      if (alive.current && isOperatorAuthContextChanged(result)) {
        alive.current = false;
        for (const request of requests.current) request.abort();
        const image = selectedImageRef.current;
        if (image) {
          URL.revokeObjectURL(image.previewUrl);
          const pendingImageId = pending.current?.imageRefs?.[0]?.attachmentId;
          if (image.attachmentId && image.attachmentId !== pendingImageId && currentConversationId.current) {
            void fetch(`${base}/conversations/${currentConversationId.current}/attachments/${image.attachmentId}`, {
              method: 'DELETE', headers: { 'x-expected-user-id': actorId ?? '' }, credentials: 'same-origin', keepalive: true,
            }).catch(() => undefined);
          }
        }
        selectedImageRef.current = null;
        setSelectedImage(null);
        setImageConsentVersion('');
        setAcceptedTurnId(null);
        currentConversationId.current = '';
        try { sessionStorage.removeItem(storageKey); } catch {}
        pending.current = null; creationId.current = '';
        pendingAction.current = null; pendingAppendTask.current = null; pendingFeedback.current = null;
        replaceCloneFlows({}); cloneFlowsHydratedFor.current = null;
        setActionPending(false); setPendingActionRecovery(false); setHasPending(false); setHasPendingFeedback(false);
        setComposedOperatorSelection(null); setComposedAppendPlans(null); setComposedAppendPlanId(''); setComposedAppendPlansLoading(false); setComposedAppendPlansError(''); setRoadmapDialogOpen(false);
        setSelectedContext(null); setFeedbackTask(null);
        setConversation(null); setConversationId(''); setDraft(''); setCapabilities(null); setConsentOpen(false);
        setError('Tài khoản đã thay đổi. Hãy tải lại trang để tiếp tục.');
      }
      return result;
    } finally { requests.current.delete(controller); }
  }, [actorId, replaceCloneFlows, storageKey]);

  const restoreWorkspaceDraft = useCallback((content: Extract<WorkspaceDraftContent, { mode: 'COMPANION' }> | null) => {
    if (initialConversationId && content?.conversationId && content.conversationId !== initialConversationId) {
      setRestoringWorkspaceContext(false);
      return;
    }
    setDraft(content?.text ?? '');
    setRestoringWorkspaceContext(!!content?.contextRefs?.length);
    if (content?.conversationId && !initialConversationId && !currentConversationId.current) {
      currentConversationId.current = content.conversationId;
      setConversationId(content.conversationId);
    }
    setHasPending(Boolean(content?.pendingSubmit?.requestId));
  }, [initialConversationId]);
  const workspaceDraft = useAgentWorkspaceDraft('COMPANION', actorId, restoreWorkspaceDraft);
  const { save: saveWorkspaceDraft, clear: clearWorkspaceDraft, editVersion: draftEditVersion, status: workspaceDraftStatus } = workspaceDraft;
  const workspaceContextRef = selectedContext && ['PUBLIC_ROADMAP', 'SKILL_ROADMAP'].includes(selectedContext.ref.kind)
    ? selectedContext.ref : restoringWorkspaceContext && workspaceDraft.view?.content?.mode === 'COMPANION'
      ? workspaceDraft.view.content.contextRefs?.[0] : undefined;
  const pendingWorkspaceSubmit = workspaceDraft.view?.content?.mode === 'COMPANION' ? workspaceDraft.view.content.pendingSubmit : undefined;
  const workspaceContent = useMemo<Extract<WorkspaceDraftContent, { mode: 'COMPANION' }>>(() => ({ mode: 'COMPANION', text: draft,
    ...(conversationId ? { conversationId } : {}), ...(workspaceContextRef ? { contextRefs: [workspaceContextRef] } : {}),
    ...(pendingWorkspaceSubmit ? { pendingSubmit: pendingWorkspaceSubmit } : {}) }),
  [draft, conversationId, workspaceContextRef, pendingWorkspaceSubmit]);
  const workspaceContentChanged = !!workspaceDraft.loaded && JSON.stringify(workspaceContent) !== JSON.stringify(workspaceDraft.view?.content ?? null)
    && (!!workspaceContent.text || !!workspaceContent.conversationId || !!workspaceContent.contextRefs?.length);
  const beforeWorkspaceSwitch = useCallback(async () => {
    if (!workspaceContentChanged) return true;
    const saved = await saveWorkspaceDraft(workspaceContent);
    if (!saved) setError('Chưa lưu được bản nháp. Hãy giải quyết trạng thái lưu trước khi chuyển chế độ.');
    return saved;
  }, [workspaceContentChanged, workspaceContent, saveWorkspaceDraft]);
  useEffect(() => {
    if (!workspaceContentChanged || ['conflict', 'saving', 'error'].includes(workspaceDraftStatus)) return;
    const timer = setTimeout(() => { void saveWorkspaceDraft(workspaceContent); }, 500);
    return () => clearTimeout(timer);
  }, [workspaceContentChanged, workspaceContent, workspaceDraftStatus, saveWorkspaceDraft]);
  useEffect(() => {
    const refs = workspaceDraft.view?.content?.mode === 'COMPANION' ? workspaceDraft.view.content.contextRefs : undefined;
    if (!restoringWorkspaceContext || !refs?.length || selectedContext) return;
    const selectionVersion = contextSelectionVersion.current;
    void api<CompanionContextResolution>('/contexts/resolve', { method: 'POST', body: JSON.stringify({ refs }) }).then(result => {
      if (!alive.current || contextSelectionVersion.current !== selectionVersion) return;
      const parsed = result.success ? companionContextResolutionSchema.safeParse(result.data) : null;
      if (parsed?.success && parsed.data.contexts.length === refs.length && !parsed.data.rejected.length) {
        setSelectedContext(parsed.data.contexts[0]!);
      } else {
        setError('Ngữ cảnh đã lưu không còn khả dụng. Hãy chọn lại nguồn công khai nếu cần.');
        void saveWorkspaceDraft({ mode: 'COMPANION', text: workspaceContent.text,
          ...(workspaceContent.conversationId ? { conversationId: workspaceContent.conversationId } : {}) });
      }
      setRestoringWorkspaceContext(false);
    }).catch(() => {
      if (alive.current && contextSelectionVersion.current === selectionVersion) {
        setRestoringWorkspaceContext(false);
        setError('Chưa xác minh được ngữ cảnh đã lưu. Hãy chọn lại nguồn công khai trước khi gửi.');
      }
    });
  }, [api, restoringWorkspaceContext, selectedContext, workspaceDraft.view, saveWorkspaceDraft, workspaceContent]);

  const restoreContextFromConversation = useCallback(async (view: CompanionConversationView) => {
    if (!actorId || preselect) return;
    const latest = view.turns[view.turns.length - 1];
    const ref = latestAcceptedContextRefForRestore(view.turns);
    if (!latest || !ref) return;
    try {
      if (sessionStorage.getItem(`${storageKey}:context-cleared:${view.conversationId}`) === '1') return;
    } catch { /* Current in-memory interaction still protects the selection. */ }
    const key = `${view.conversationId}:${latest.turnId}`;
    if (contextRestoreAttempts.current.has(key)) return;
    contextRestoreAttempts.current.add(key);
    const selectionVersion = contextSelectionVersion.current;
    try {
      const result = await api<CompanionContextResolution>('/contexts/resolve', {
        method: 'POST', body: JSON.stringify({ refs: [ref] }),
      });
      if (!alive.current || currentConversationId.current !== view.conversationId
        || contextSelectionVersion.current !== selectionVersion) return;
      const parsed = result.success ? companionContextResolutionSchema.safeParse(result.data) : null;
      if (!parsed?.success || parsed.data.contexts.length !== 1 || parsed.data.rejected.length) {
        setError('Ngữ cảnh trước chưa được xác minh. Hãy chọn lại nguồn nếu muốn tiếp tục.');
        return;
      }
      setSelectedContext(parsed.data.contexts[0]!);
    } catch {
      if (alive.current && currentConversationId.current === view.conversationId
        && contextSelectionVersion.current === selectionVersion) {
        setError('Ngữ cảnh trước chưa được xác minh. Hãy chọn lại nguồn nếu muốn tiếp tục.');
      }
    }
  }, [actorId, api, contextSelectionVersion, preselect, storageKey]);

  const clearSelectedImage = (revoke = true) => {
    imageUploadController.current?.abort();
    imageUploadController.current = null;
    const image = selectedImageRef.current;
    if (image) {
      URL.revokeObjectURL(image.previewUrl);
      if (revoke && image.attachmentId && currentConversationId.current) {
        void api(`/conversations/${currentConversationId.current}/attachments/${image.attachmentId}`, { method: 'DELETE' });
      }
    }
    selectedImageRef.current = null;
    setSelectedImage(null);
    setImageConsentVersion('');
    setImageTurnDispatching(false);
  };

  const rememberAcceptedTurn = useCallback((turnId: string | null) => {
    setAcceptedTurnId(turnId);
    const id = currentConversationId.current;
    if (!id) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ conversationId: id, ...(turnId ? { acceptedTurnId: turnId } : {}) }));
    } catch { /* Owner API remains the source of truth. */ }
  }, [storageKey, setAcceptedTurnId]);

  const clearPendingImageHint = useCallback((id: string) => {
    try {
      const hint = readCompanionSessionHint(sessionStorage.getItem(storageKey));
      if (hint?.conversationId === id) sessionStorage.setItem(storageKey, serializeCompanionSessionHint(clearPendingImageTurn(hint)));
    } catch { /* Best effort recovery hint cleanup. */ }
  }, [storageKey]);

  useEffect(() => {
    alive.current = true;
    const controllers = requests.current;
    const refreshes = conversationRefreshes.current;
    return () => {
      alive.current = false;
      controllers.forEach(request => request.abort());
      refreshes.clear();
      const pendingImageId = pending.current?.imageRefs?.[0]?.attachmentId;
      pending.current = null;
      const image = selectedImageRef.current;
      if (image) {
        URL.revokeObjectURL(image.previewUrl);
        if (image.attachmentId && image.attachmentId !== pendingImageId && currentConversationId.current) {
          void fetch(`${base}/conversations/${currentConversationId.current}/attachments/${image.attachmentId}`, {
            method: 'DELETE', headers: { 'x-expected-user-id': actorId ?? '' }, credentials: 'same-origin', keepalive: true,
          }).catch(() => undefined);
        }
      }
      selectedImageRef.current = null;
    };
  }, [actorId]);

  const loadHistory = useCallback(async (cursor?: string) => {
    if (!actorId) return;
    if (!cursor) setHistoryLoaded(false);
    setHistoryLoading(true);
    try {
      const query = cursor ? `?cursor=${encodeURIComponent(cursor)}&limit=20` : '?limit=20';
      const res = await api<CompanionConversationList>(`/conversations${query}`);
      if (!alive.current) return;
      const data = res.data;
      if (res.success && data) {
        setHistoryLoaded(true);
        setHistoryError(false);
        if (cursor) {
          setHistoryList(prev => [...prev, ...data.items]);
        } else {
          setHistoryList(data.items);
        }
        setHistoryCursor(data.nextCursor);
      } else {
        setHistoryError(true);
      }
    } catch {
      if (alive.current) setHistoryError(true);
    } finally {
      if (alive.current) setHistoryLoading(false);
    }
  }, [actorId, api]);

  useEffect(() => {
    if (!actorId) return;
    let current = true;
    void personalApi<OperatorCapabilities>('/api/learning-operator/capabilities', undefined, actorId).then(result => {
      if (current && alive.current && result.success && result.data) setOperatorCapabilities(result.data);
    });
    void api<unknown>('/capabilities').then(result => {
      if (!current || !alive.current) return;
      const parsed = companionCapabilitiesSchema.safeParse(result.data);
      if (result.success && parsed.success) {
        setCapabilities(parsed.data);
        setError('');
        if (parsed.data.features.history) void loadHistory();
      }
      else setError('Không tải được trạng thái AI. Bạn có thể thử lại hoặc mở nguồn học NexEdu.');
      let stored: ReturnType<typeof readCompanionSessionHint> = null;
      try { stored = readCompanionSessionHint(sessionStorage.getItem(storageKey)); } catch { /* URL recovery remains available. */ }
      if (stored && !initialConversationId && !currentConversationId.current) {
        currentConversationId.current = stored.conversationId;
        setConversationId(stored.conversationId);
      }
      const targetConversationId = initialConversationId ?? currentConversationId.current;
      if (targetConversationId) {
        let cloneFlows: Record<string, CompanionCloneFlow> = {};
        try { cloneFlows = readCompanionCloneFlows(sessionStorage.getItem(cloneStorageKey(targetConversationId))); } catch { /* Current page remains usable. */ }
        cloneFlows = Object.fromEntries(Object.entries(cloneFlows).map(([turnId, flow]) => [turnId,
          flow.kind === 'PENDING' ? { ...flow, status: 'UNKNOWN' } : flow]));
        cloneFlowsHydratedFor.current = cloneStorageKey(targetConversationId);
        cloneFlowsRef.current = cloneFlows;
        setCloneFlows(cloneFlows);
      }
      if (stored?.conversationId === targetConversationId && stored.acceptedTurnId) {
        setAcceptedTurnId(stored.acceptedTurnId);
      }
      if (stored?.conversationId === targetConversationId && stored.pendingImageTurn) {
        pending.current = stored.pendingImageTurn;
        setHasPending(true);
        setDraft(stored.pendingImageTurn.text);
        setPendingImageReplay(true);
      }
      setLoading(false);
    });
    return () => { current = false; };
  }, [actorId, api, initialConversationId, storageKey, retry, loadHistory, cloneStorageKey]);

  const refresh = useCallback(async (id: string, force = false) => {
    const existing = conversationRefreshes.current.get(id);
    if (existing && !force) return existing;
    const operation: Promise<CompanionConversationView | null> = api<unknown>(`/conversations/${id}?limit=50`).then(result => {
      if (!alive.current || currentConversationId.current !== id || conversationRefreshes.current.get(id) !== operation) return null;
      const parsed = companionConversationViewSchema.safeParse(result.data);
      if (result.success && parsed.success) {
        const view = parsed.data;
        if (turnPaginationConversation.current !== id) {
          turnPaginationConversation.current = id;
          setTurnCursor(view.nextCursor);
        }
        void restoreContextFromConversation(view);
        setConversation(previous => {
          if (!previous || previous.conversationId !== id) return view;
          const turns = new globalThis.Map([...previous.turns, ...view.turns].map(turn => [turn.turnId, turn]));
          return { ...view, turns: [...turns.values()].sort((a, b) => a.sequence - b.sequence) };
        });
        if (parsed.data.status !== 'ACTIVE') setError('Hội thoại đã xóa hoặc hết hạn. Hãy bắt đầu cuộc trò chuyện mới.');
        return view;
      }
      setError('Không đọc được hội thoại. Hãy tải lại trạng thái trước khi tiếp tục.');
      return null;
    });
    conversationRefreshes.current.set(id, operation);
    try { return await operation; }
    finally { if (conversationRefreshes.current.get(id) === operation) conversationRefreshes.current.delete(id); }
  }, [api, restoreContextFromConversation]);

  useEffect(() => {
    if (!actorId || !conversationId || conversation?.conversationId === conversationId) return;
    void refresh(conversationId);
  }, [actorId, conversationId, conversation?.conversationId, refresh]);

  const loadOlderTurns = async () => {
    if (!turnCursor || !conversation || turnsLoading) return;
    setTurnsLoading(true);
    try {
      const result = await api<unknown>(`/conversations/${conversation.conversationId}?limit=50&cursor=${encodeURIComponent(turnCursor)}`);
      const parsed = companionConversationViewSchema.safeParse(result.data);
      if (!result.success || !parsed.success || parsed.data.conversationId !== currentConversationId.current) {
        setError(result.message || 'Không tải được các tin nhắn cũ hơn.');
        return;
      }
      setConversation(previous => {
        if (!previous || previous.conversationId !== parsed.data.conversationId) return previous;
        const turns = new globalThis.Map([...previous.turns, ...parsed.data.turns].map(turn => [turn.turnId, turn]));
        return { ...previous, turns: [...turns.values()].sort((a, b) => a.sequence - b.sequence) };
      });
      setTurnCursor(parsed.data.nextCursor);
    } finally { setTurnsLoading(false); }
  };

  const refreshActiveTurn = useCallback(async (id: string, turnId: string) => {
    const result = await api<unknown>(`/conversations/${id}/turns/${turnId}`);
    const parsed = companionTurnViewSchema.safeParse(result.data);
    if (!result.success || !parsed.success || currentConversationId.current !== id) return null;
    setConversation(previous => {
      if (!previous || previous.conversationId !== id) return previous;
      const turns = new globalThis.Map(previous.turns.map(turn => [turn.turnId, turn]));
      turns.set(turnId, parsed.data);
      return { ...previous, turns: [...turns.values()].sort((a, b) => a.sequence - b.sequence) };
    });
    return parsed.data;
  }, [api]);

  useEffect(() => {
    const replayBody = pending.current;
    if (!pendingImageReplay || !conversationId || !actorId || !replayBody?.imageRefs?.length || !replayBody.imageConsent) return;
    let cancelled = false;
    commandLock.current = true;
    setBusy(true);
    setImageTurnDispatching(true);

    const replay = async () => {
      try {
        const current = await refresh(conversationId);
        if (cancelled || !alive.current) return;
        if (!current) {
          setHasPending(true);
          setError('Không khôi phục được hội thoại để xác nhận lần gửi ảnh trước. Bản yêu cầu đã được giữ lại.');
          return;
        }
        if (current.status !== 'ACTIVE') {
          pending.current = null;
          setHasPending(false);
          clearPendingImageHint(conversationId);
          setError('Hội thoại không còn hoạt động; yêu cầu ảnh chưa gửi được.');
          return;
        }

        const result = await api<CompanionTurnAccepted>(`/conversations/${conversationId}/turns`, {
          method: 'POST', body: JSON.stringify(replayBody),
        });
        if (cancelled || !alive.current) return;
        const accepted = companionTurnAcceptedSchema.safeParse(result.data);
        if (result.success && accepted.success) {
          rememberAcceptedTurn(accepted.data.turnId);
          pending.current = null;
          setHasPending(false);
          setDraft('');
          await refresh(conversationId);
          void loadHistory();
          return;
        }

        const reason = result.data && typeof result.data === 'object' && 'reason' in result.data ? String(result.data.reason) : '';
        if (isRetryableImageTurnResponse(result.code, reason)) {
          setHasPending(true);
        } else if ([400, 403].includes(result.code)
          || ['CONSENT_STALE', 'PROVIDER_POLICY_REQUIRED', 'PROVIDER_DISABLED', 'POLICY_NOT_APPROVED', 'STALE_TASK'].includes(reason)) {
          pending.current = null;
          setHasPending(false);
          clearPendingImageHint(conversationId);
        } else {
          setHasPending(true);
        }
        setError(result.message || 'Chưa xác định được kết quả khôi phục. Bản yêu cầu ảnh được giữ lại để thử lại sau.');
      } catch {
        if (!cancelled && alive.current) {
          setHasPending(true);
          setError('Chưa xác nhận được kết quả lần gửi ảnh trước. Bản yêu cầu được giữ lại để thử lại sau.');
        }
      } finally {
        commandLock.current = false;
        if (!cancelled && alive.current) { setImageTurnDispatching(false); setBusy(false); setPendingImageReplay(false); }
      }
    };

    void replay();
    return () => { cancelled = true; };
  }, [pendingImageReplay, conversationId, actorId, api, refresh, rememberAcceptedTurn, loadHistory, clearPendingImageHint]);

  useEffect(() => {
    if (!conversationId || !actorId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    if (!activeTurnId) return;
    const poll = async () => {
      const turn = await refreshActiveTurn(conversationId, activeTurnId);
      if (cancelled) return;
      if (!turn || pendingStatus(visibleTurnStatus(turn))) {
        attempts++;
        timer = setTimeout(poll, Math.min(1000 + attempts * 200, 3000));
      } else {
        await refresh(conversationId);
        void loadHistory();
        if (acceptedTurnId === activeTurnId) rememberAcceptedTurn(null);
      }
    };
    void poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [actorId, activeTurnId, acceptedTurnId, conversationId, refresh, refreshActiveTurn, rememberAcceptedTurn, retry, loadHistory]);

  useEffect(() => {
    if (!actorId || !conversationId || !pendingWorkspaceSubmit || busy) return;
    const controller = new AbortController();
    const editAtLookup = draftEditVersion;
    void api<CompanionTurnAccepted>(`/conversations/${conversationId}/turns?requestId=${encodeURIComponent(pendingWorkspaceSubmit.requestId)}`,
      { signal: controller.signal }).then(async result => {
      if (controller.signal.aborted || !alive.current) return;
      const accepted = companionTurnAcceptedSchema.safeParse(result.data);
      if (result.success && accepted.success && accepted.data.conversationId === conversationId) {
        rememberAcceptedTurn(accepted.data.turnId);
        pending.current = null;
        setHasPending(false);
        await clearWorkspaceDraft(editAtLookup, pendingWorkspaceSubmit.requestId);
        return;
      }
      setError(result.code === 404 ? 'Chưa tìm thấy câu hỏi đã gửi. Kiểm tra lại trước khi gửi hoặc xóa bản nháp.'
        : 'Chưa kiểm tra được câu hỏi đã gửi. Chọn Kiểm tra câu hỏi đã gửi để thử lại.');
    });
    return () => controller.abort();
  }, [actorId, api, busy, conversationId, pendingWorkspaceSubmit, rememberAcceptedTurn, retry, clearWorkspaceDraft, draftEditVersion]);

  const remember = (id: string, resetTarget = true) => {
    const turnId = currentConversationId.current === id ? acceptedTurnId : null;
    if (resetTarget && currentConversationId.current !== id) {
      conversationGeneration.current += 1;
      clearSelectedImage();
      contextSelectionVersion.current += 1;
      setFeedbackTask(null); setDraft(''); setSelectedContext(null); setContextEpoch(value => value + 1); setConversation(null);
      setAcceptedTurnId(null);
      setComposedOperatorSelection(null); setComposedAppendPlans(null); setComposedAppendPlanId(''); setComposedAppendPlansLoading(false); setComposedAppendPlansError(''); setRoadmapDialogOpen(false);
    }
    if (currentConversationId.current !== id) loadCloneFlows(id);
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    currentConversationId.current = id;
    setConversationId(id);
    router.replace(`/my-roadmaps/operator?conversation=${id}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ''}`, { scroll: false });
    try {
      const existingHint = readCompanionSessionHint(sessionStorage.getItem(storageKey));
      const pendingImageTurn = existingHint?.conversationId === id ? existingHint.pendingImageTurn : undefined;
      sessionStorage.setItem(storageKey, serializeCompanionSessionHint({ conversationId: id, ...(turnId ? { acceptedTurnId: turnId } : {}), ...(pendingImageTurn ? { pendingImageTurn } : {}) }));
    } catch { /* URL recovery remains the path. */ }
  };
  const handlePrepareRoadmap = async (goalText: string, recovery?: {conversationId: string; recovery: NonNullable<CompanionTurnView['actionRecovery']>}) => {
    const currentCapabilities = capabilities;
    const currentOperatorCapabilities = operatorCapabilities;
    const binding = recovery?.recovery;
    const bindExistingTask = canRebindExistingRoadmapAction(binding);
    const companionConsent = currentCapabilities?.termsVersion && currentCapabilities.profileVersion
      ? { termsVersion: currentCapabilities.termsVersion, profileVersion: currentCapabilities.profileVersion, accepted: true as const }
      : null;
    const operatorTermsVersion = currentOperatorCapabilities?.termsVersion;
    const operatorProfileVersion = currentOperatorCapabilities?.profileVersion;
    const operatorConsentBody = operatorTermsVersion && operatorProfileVersion
      ? { termsVersion: operatorTermsVersion, profileVersion: operatorProfileVersion, accepted: true as const }
      : null;
    if (!actorId || (!recovery && !goalText.trim()) || (!bindExistingTask && (!currentCapabilities?.enabled || !currentOperatorCapabilities?.enabled))
      || (!recovery && (!companionConsent || !operatorConsentBody)) || busy || activeTurnPending || hasPending) return;
    if (commandLock.current) return;
    if (!operatorConsent && !bindExistingTask) {
      setError('Vui lòng đồng ý với điều khoản Trợ lý trước khi bắt đầu.');
      return;
    }
    const exactReplay = binding?.recoveryAvailable === true && binding.expectedRevision !== undefined && !!binding.operatorConsent && operatorConsent;
    const recoveredBody = bindExistingTask
      ? {recovery: true as const, requestId: binding!.requestId}
      : exactReplay
        ? {recovery: true as const, requestId: binding!.requestId, expectedRevision: binding!.expectedRevision!, operatorConsent: binding!.operatorConsent!}
        : null;
    if (recovery && (!recoveredBody || conversation?.conversationId !== recovery.conversationId)) {
      setError('Không thể khôi phục yêu cầu lộ trình này. Hãy giữ nguyên yêu cầu và liên hệ hỗ trợ nếu trạng thái chưa rõ.');
      return;
    }
    if (recovery && pendingAction.current && pendingAction.current.body.requestId !== recovery.recovery.requestId) {
      setError('Đang có một yêu cầu lộ trình khác cần được khôi phục trước.');
      return;
    }
    commandLock.current = true; setBusy(true); setError(''); setRoadmapDialogOpen(false);
    try {
      let current = conversation;
      if (recovery && (!current || current.conversationId !== recovery.conversationId)) {
        setError('Đang khôi phục hội thoại. Hãy tải lại trạng thái trước khi tiếp tục.');
        return;
      }
      if (!current) {
        creationId.current ||= newPersonalCommandId();
        const created = await api<{ conversationId: string; revision: number }>('/conversations', {
          method: 'POST',
          body: JSON.stringify({
            requestId: creationId.current,
            consent: companionConsent!,
          }),
        });
        if (!alive.current) return;
        if (!created.success || !created.data || !isOperatorTaskId(created.data.conversationId)) {
          setError(operatorCommandRejectionMessage(created.code, created.data) ?? 'Không thể mở hội thoại để chuẩn bị lộ trình. Hãy thử lại sau.');
          return;
        }
        remember(created.data.conversationId, false);
        current = await refresh(created.data.conversationId);
        if (!current) return;
      }
      const actionCommand = pendingAction.current ?? (recovery
        ? {conversationId: recovery.conversationId, body: recoveredBody!}
        : {conversationId: current.conversationId, body: {
            requestId: newPersonalCommandId(), expectedRevision: current.revision, goal: goalText.trim(),
            operatorConsent: operatorConsentBody!,
          }});
      pendingAction.current = actionCommand;
      setPendingActionRecovery(actionCommand.body.recovery === true);
      const actionResult = await api<CompanionRoadmapActionAccepted>(
        `/conversations/${actionCommand.conversationId}/actions/roadmap`,
        {method: 'POST', body: JSON.stringify(actionCommand.body)});
      if (!alive.current) return;
      if (actionResult.success) {
        if (actionResult.data?.turnId) rememberAcceptedTurn(actionResult.data.turnId);
        pendingAction.current = null; setActionPending(false); setPendingActionRecovery(false);
        setRecoveryAction(null);
        setCompanionRoadmapAction(null);
        setDraft('');
        setRoadmapGoal('');
        await refresh(current.conversationId);
        void loadHistory();
      } else {
        if (actionResult.code >= 400 && actionResult.code < 500) { pendingAction.current = null; setPendingActionRecovery(false); }
        setActionPending(!!pendingAction.current);
        setError(operatorCommandRejectionMessage(actionResult.code, actionResult.data)
          ?? 'Chưa xác định được kết quả chuẩn bị. Hãy khôi phục cùng yêu cầu.');
      }
    } catch {
      setActionPending(!!pendingAction.current); setError('Chưa xác định kết quả. Hãy khôi phục cùng yêu cầu.');
    } finally {
      commandLock.current = false; if (alive.current) setBusy(false);
    }
  };

  const handlePrepareAppend = async () => {
    const currentAction = companionRoadmapAction;
    if (!actorId || !currentAction || currentAction.decision.destination.kind !== 'APPEND'
      || !operatorCapabilities?.enabled || !operatorCapabilities.termsVersion || !operatorCapabilities.profileVersion
      || !operatorConsent || consentVersion !== versions || busy || activeTurnPending || hasPending || commandLock.current) return;
    const { roadmapId, skillRoadmapId } = currentAction.decision.destination;
    const skill = catalog?.dataset.roadmaps.find(roadmap => roadmap.id === skillRoadmapId && roadmap.kind === 'SKILL_BASED'
      && (roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED'));
    if (!skill) { setError('Skill công khai không còn khả dụng. Hãy gửi yêu cầu mới để kiểm tra lại.'); return; }
    if (pendingAppendTask.current && pendingAppendTask.current.turnId !== currentAction.turnId) {
      setError('Yêu cầu trước chưa được xác nhận. Hãy kiểm tra yêu cầu đó trước khi bắt đầu yêu cầu mới.');
      return;
    }

    commandLock.current = true; setBusy(true); setError(''); setRoadmapDialogOpen(false); setActionPending(true);
    try {
      let pendingAppend = pendingAppendTask.current;
      if (!pendingAppend) {
        const target = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(roadmapId)}`, undefined, actorId);
        if (!alive.current) return;
        if (!target.success || !target.data || target.data.id !== roadmapId || target.data.status !== 'ACTIVE') {
          setActionPending(false);
          setCompanionRoadmapAction(null);
          setError('My Roadmap đã thay đổi hoặc không còn khả dụng. Hãy gửi yêu cầu mới để chuẩn bị lại.');
          return;
        }
        const body: StartOperatorTaskInput = {
          requestId: newPersonalCommandId(), kind: 'GOAL_TO_SKILLS',
          goal: roadmapGoal.trim() || `Thêm ${skill.title} vào My Roadmap`,
          consent: { accepted: true, profileVersion: operatorCapabilities.profileVersion, termsVersion: operatorCapabilities.termsVersion },
          append: { planId: target.data.id, expectedRevision: target.data.revision, skillRoadmapId },
        };
        pendingAppend = { turnId: currentAction.turnId, body };
        pendingAppendTask.current = pendingAppend;
      }
      const result = await personalApi<OperatorTaskView>('/api/learning-operator/tasks', {
        method: 'POST', body: JSON.stringify(pendingAppend.body),
      }, actorId);
      if (!alive.current) return;
      if (result.success && result.data && isOperatorTaskId(result.data.taskId)) {
        pendingAppendTask.current = null;
        setActionPending(false);
        setCompanionRoadmapAction(null);
        setOperatorConsent(false);
        router.push(`/my-roadmaps/operator?task=${encodeURIComponent(result.data.taskId)}`);
        return;
      }
      if (result.code >= 400 && result.code < 500) {
        pendingAppendTask.current = null;
        setActionPending(false);
      }
      setRoadmapDialogOpen(true);
      setError(operatorCommandRejectionMessage(result.code, result.data)
        ?? 'Chưa xác định được kết quả chuẩn bị. Hãy thử lại cùng yêu cầu này để kiểm tra trạng thái.');
    } catch {
      setRoadmapDialogOpen(true);
      setError('Chưa xác định được kết quả chuẩn bị. Hãy thử lại cùng yêu cầu này để kiểm tra trạng thái.');
    } finally {
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const handlePrepareClone = useCallback(async (conversationId: string, turnId: string, sourceRoadmapId: string, defaultTitle: string) => {
    if (!actorId || !conversationId || busy || commandLock.current) return;
    commandLock.current = true;
    setBusy(true); setError('');
    const pendingFlow: CompanionClonePending = {
      kind: 'PENDING', status: 'UNKNOWN', sourceTitle: defaultTitle, sourceRoadmapId, commandId: turnId, lookupOnly: true,
    };
    const lookupKey = `${conversationId}:${turnId}`;
    proposalChecks.current.add(lookupKey);
    clonePreviewRequestsInFlight.current.add(lookupKey);
    saveCloneFlow(conversationId, turnId, pendingFlow);
    let rejectedBeforeEffectCode: number | null = null;
    try {
      const res = await personalApi<PersonalRoadmapPreview>('/api/my-roadmaps/preview', {
        method: 'POST',
        body: JSON.stringify({ mode: 'CLONE', sourceRoadmapId, originatingTurnId: turnId }),
      }, actorId);
      if (!alive.current) {
        if (!res.success) rejectedBeforeEffectCode = res.code;
        return;
      }
      const preview = res.data;
      if (res.success && preview?.mode === 'CLONE' && preview.sourceRoadmapId === sourceRoadmapId
        && typeof preview.sourceFingerprint === 'string' && preview.sourceFingerprint && preview.proposalId) {
        saveCloneFlow(conversationId, turnId, {
          kind: 'PENDING', status: 'READY', sourceTitle: preview.title || defaultTitle,
          itemCount: preview.document.placements.length, groupCount: preview.document.groups.length,
          command: {
            // One Companion turn can create at most one clone, including across tabs and reloads.
            commandId: turnId, title: preview.title || defaultTitle, mode: 'CLONE',
            sourceRoadmapId: preview.sourceRoadmapId, sourceFingerprint: preview.sourceFingerprint,
            proposalId: preview.proposalId,
            selectedChoices: preview.initialSelectedChoices,
          },
        });
      } else {
        if (!res.success) rejectedBeforeEffectCode = res.code;
        setError('Không thể xác minh bản xem trước lộ trình. Hãy thử tải lại rồi chuẩn bị lại.');
      }
    } catch {
      setError('Không thể tải bản xem trước lộ trình. Hãy thử lại sau.');
    } finally {
      clonePreviewRequestsInFlight.current.delete(lookupKey);
      if (rejectedBeforeEffectCode !== null) {
        let latestFlow: CompanionCloneFlow | undefined = cloneFlowsRef.current[turnId];
        if (currentConversationId.current !== conversationId || !alive.current) {
          try { latestFlow = readCompanionCloneFlows(sessionStorage.getItem(cloneStorageKey(conversationId)))[turnId]; }
          catch { latestFlow = undefined; }
        }
        const markerMatches = latestFlow?.kind === 'PENDING' && latestFlow.status === 'UNKNOWN'
          && latestFlow.lookupOnly === true && latestFlow.commandId === turnId
          && latestFlow.sourceRoadmapId === sourceRoadmapId && !latestFlow.command && !latestFlow.proposalId;
        if (canClearClonePreviewMarker(rejectedBeforeEffectCode, markerMatches,
          clonePreviewRequestsInFlight.current.has(lookupKey))) {
          if (alive.current) saveCloneFlow(conversationId, turnId, null);
          else {
            try {
              const key = cloneStorageKey(conversationId);
              const flows = readCompanionCloneFlows(sessionStorage.getItem(key));
              delete flows[turnId];
              if (Object.keys(flows).length) sessionStorage.setItem(key, serializeCompanionCloneFlows(flows));
              else sessionStorage.removeItem(key);
            } catch { /* Storage failure keeps the existing guarded lookup state. */ }
          }
        }
      }
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  }, [actorId, busy, cloneStorageKey, saveCloneFlow]);

  const handleSelectComposedClone = async (turn: CompanionTurnView, sourceRoadmapId: string) => {
    const targetConversation = conversation;
    const targetConversationId = targetConversation?.conversationId ?? '';
    const requestKey = `${targetConversationId}:${turn.turnId}`;
    if (!actorId || !targetConversation || !targetConversationId || currentConversationId.current !== targetConversationId
      || busy || actionPending || activeTurnPending || hasPending || commandLock.current
      || composedSelectionRequestsInFlight.current.has(requestKey)) return;
    const generation = conversationGeneration.current;
    const stillCurrent = () => alive.current && conversationGeneration.current === generation
      && currentConversationId.current === targetConversationId;
    const candidate = companionComposedCloneCandidates(turn, targetConversationId).find(item => item.id === sourceRoadmapId);
    if (!candidate) {
      setError('Danh sách lộ trình đã thay đổi. Đang tải lại để bạn chọn từ kết quả mới nhất.');
      void refresh(targetConversationId, true);
      return;
    }

    const storageKeyForRequest = composedSelectionStorageKey(targetConversationId, turn.turnId);
    const priorRequest = readPendingComposedSelection(storageKeyForRequest);
    let request: SelectComposedActionV1 | null = priorRequest;
    if (priorRequest && (priorRequest.operation !== 'CLONE' || priorRequest.selection.originTurnId !== turn.turnId
      || priorRequest.selection.ref.kind !== 'PUBLIC_ROADMAP'
      || priorRequest.selection.ref.id !== sourceRoadmapId)) {
      setError('Lựa chọn trước chưa được xác minh. Hãy thử lại đúng lộ trình đã chọn trước khi chọn lộ trình khác.');
      void refresh(targetConversationId, true);
      return;
    }
    if (!request) {
      request = companionComposedCloneSelectionRequest(targetConversation, turn, sourceRoadmapId, newPersonalCommandId());
      if (!request) {
        setError('Lựa chọn lộ trình đã cũ. Đang tải lại kết quả mới nhất.');
        void refresh(targetConversationId, true);
        return;
      }
      if (!persistPendingComposedSelection(storageKeyForRequest, request)) {
        setError('Chưa thể giữ trạng thái lựa chọn an toàn. Hãy tải lại trang rồi thử lại.');
        return;
      }
    }

    composedSelectionRequestsInFlight.current.add(requestKey);
    commandLock.current = true;
    setBusy(true);
    setError('');
    let preview: { sourceRoadmapId: string; sourceTitle: string } | null = null;
    try {
      const result = await api<unknown>(`/conversations/${targetConversationId}/actions/roadmap`, {
        method: 'POST', body: JSON.stringify(request),
      });
      if (!stillCurrent()) return;
      if (!result.success) {
        setError(Number(result.code) === 409
          ? 'Danh sách lộ trình vừa thay đổi. Đang kiểm tra trạng thái; hãy thử lại cùng lựa chọn nếu lộ trình vẫn còn.'
          : Number(result.code) === 503
            ? 'Chưa xác minh được nguồn lộ trình. Hãy thử lại cùng lựa chọn sau khi tải lại trạng thái.'
            : 'Chưa xác minh được lựa chọn. Hãy tải lại trạng thái rồi thử lại cùng lộ trình.');
        void refresh(targetConversationId, true);
        return;
      }
      const parsed = selectComposedActionResultV1Schema.safeParse(result.data);
      const selected = parsed.success ? parsed.data.action : null;
      const selectedComposition = parsed.success ? parsed.data.composition : null;
      const selectedRef = selectedComposition?.selection?.ref;
      if (!parsed.success || selected?.lane !== 'NATIVE_CLONE' || selected.originatingTurnId !== turn.turnId
        || selected.sourceRoadmapId !== sourceRoadmapId || selectedComposition?.id !== turn.turnId
        || selectedComposition.origin.conversationId !== targetConversationId
        || selectedComposition.selection?.operation !== 'CLONE' || selectedRef?.kind !== 'PUBLIC_ROADMAP'
        || selectedRef.id !== sourceRoadmapId) {
        setError('Chưa xác minh được trạng thái lựa chọn. Hãy tải lại hội thoại trước khi tiếp tục.');
        void refresh(targetConversationId, true);
        return;
      }
      try { sessionStorage.removeItem(storageKeyForRequest); } catch { /* The server selection remains authoritative. */ }
      preview = { sourceRoadmapId: selected.sourceRoadmapId, sourceTitle: candidate.title };
    } catch {
      if (stillCurrent()) {
        setError('Chưa xác minh được lựa chọn. Hệ thống giữ nguyên yêu cầu; hãy tải lại trạng thái rồi thử lại cùng lộ trình.');
        void refresh(targetConversationId, true);
      }
    } finally {
      composedSelectionRequestsInFlight.current.delete(requestKey);
      commandLock.current = false;
      if (!preview && alive.current) setBusy(false);
    }

    if (preview && stillCurrent()) {
      await refresh(targetConversationId, true);
      if (stillCurrent()) {
        await handlePrepareClone(targetConversationId, turn.turnId, preview.sourceRoadmapId, preview.sourceTitle);
        if (stillCurrent()) await refresh(targetConversationId, true);
      } else if (alive.current) {
        setBusy(false);
      }
    } else if (preview && alive.current) {
      setBusy(false);
    }
  };

  const loadComposedAppendTargets = async (page = 1, append = false) => {
    if (!actorId || composedAppendPlansLoading || !currentConversationId.current) return;
    const actorConversationId = currentConversationId.current;
    const generation = conversationGeneration.current;
    const stillCurrent = () => alive.current && generation === conversationGeneration.current
      && currentConversationId.current === actorConversationId;
    setComposedAppendPlansLoading(true);
    setComposedAppendPlansError('');
    try {
      const result = await api<PersonalRoadmapListResult>(`/api/my-roadmaps?status=ACTIVE&page=${page}&pageSize=50`);
      if (!stillCurrent()) return;
      if (!result.success || !result.data || !Array.isArray(result.data.entries)) {
        setComposedAppendPlansError('Không tải được danh sách My Roadmap. Hãy thử tải lại.');
        return;
      }
      const activeEntries = result.data.entries.filter(entry => entry.status === 'ACTIVE');
      setComposedAppendPlans(current => ({ ...result.data!, entries: append
        ? [...(current?.entries ?? []), ...activeEntries.filter(entry => !current?.entries.some(item => item.id === entry.id))]
        : activeEntries }));
    } catch {
      if (stillCurrent()) setComposedAppendPlansError('Không tải được danh sách My Roadmap. Hãy thử tải lại.');
    } finally {
      if (stillCurrent()) setComposedAppendPlansLoading(false);
    }
  };

  const handleOpenComposedOperatorSelection = (turn: CompanionTurnView, candidateId: string, operation: 'CREATE' | 'APPEND') => {
    const currentConversation = conversation;
    const candidate = companionComposedCloneCandidates(turn, conversationId).find(item => item.id === candidateId);
    if (!actorId || !currentConversation || currentConversation.conversationId !== conversationId
      || currentConversationId.current !== conversationId || !candidate || operation === 'APPEND' && candidate.kind !== 'SKILL_BASED'
      || !operatorCapabilities?.enabled || !operatorCapabilities.termsVersion || !operatorCapabilities.profileVersion
      || busy || actionPending || activeTurnPending || hasPending || commandLock.current) return;
    setComposedOperatorSelection({ turnId: turn.turnId, candidateId, sourceTitle: candidate.title, operation });
    setComposedAppendPlans(null);
    setComposedAppendPlanId('');
    setComposedAppendPlansError('');
    setOperatorConsent(false);
    setConsentVersion('');
    setRoadmapDialogOpen(true);
    if (operation === 'APPEND') void loadComposedAppendTargets();
  };

  const handleSelectComposedOperatorAction = async () => {
    const selection = composedOperatorSelection;
    const targetConversation = conversation;
    if (!selection || !actorId || !targetConversation || targetConversation.conversationId !== conversationId
      || currentConversationId.current !== conversationId || !operatorCapabilities?.enabled
      || !operatorCapabilities.termsVersion || !operatorCapabilities.profileVersion
      || !operatorConsent || consentVersion !== versions || busy || actionPending || activeTurnPending || hasPending || commandLock.current) return;
    const generation = conversationGeneration.current;
    const stillCurrent = () => alive.current && generation === conversationGeneration.current
      && currentConversationId.current === conversationId;
    const turn = targetConversation.turns.find(item => item.turnId === selection.turnId);
    const candidate = turn && companionComposedCloneCandidates(turn, conversationId).find(item => item.id === selection.candidateId);
    if (!turn || !candidate || selection.operation === 'APPEND' && candidate.kind !== 'SKILL_BASED') {
      setError('Danh sách lộ trình đã thay đổi. Hãy tải lại hội thoại rồi chọn lại kết quả.');
      setRoadmapDialogOpen(false);
      void refresh(conversationId, true);
      return;
    }
    const requestKey = `${conversationId}:${selection.turnId}`;
    if (composedSelectionRequestsInFlight.current.has(requestKey)) return;
    const storageKeyForRequest = composedSelectionStorageKey(conversationId, selection.turnId);
    const priorRequest = readPendingComposedSelection(storageKeyForRequest);
    const consent = { termsVersion: operatorCapabilities.termsVersion, profileVersion: operatorCapabilities.profileVersion, accepted: true as const };
    if (priorRequest && (priorRequest.operation !== selection.operation
      || priorRequest.selection.originTurnId !== selection.turnId
      || priorRequest.selection.ref.id !== selection.candidateId
      || JSON.stringify(priorRequest.operatorConsent) !== JSON.stringify(consent)
      || selection.operation === 'APPEND' && (priorRequest.destination?.kind !== 'APPEND'
        || priorRequest.destination.planId !== composedAppendPlanId))) {
      setError('Lựa chọn trước chưa được xác minh. Hãy tiếp tục với cùng thao tác và My Roadmap đã chọn.');
      return;
    }

    composedSelectionRequestsInFlight.current.add(requestKey);
    commandLock.current = true;
    setBusy(true);
    setError('');
    let request: SelectComposedActionV1 | null = priorRequest;
    try {
      if (!request) {
        let destination: SelectComposedActionV1['destination'];
        if (selection.operation === 'APPEND') {
          if (!composedAppendPlanId) {
            setComposedAppendPlansError('Hãy chọn My Roadmap cần cập nhật.');
            return;
          }
          const target = await api<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(composedAppendPlanId)}`);
          if (!stillCurrent()) return;
          if (!target.success || !target.data || target.data.id !== composedAppendPlanId || target.data.status !== 'ACTIVE'
            || !Number.isSafeInteger(target.data.revision) || target.data.revision < 1) {
            setComposedAppendPlansError('My Roadmap đã thay đổi hoặc không còn khả dụng. Hãy tải lại danh sách để chọn lại.');
            void loadComposedAppendTargets();
            return;
          }
          destination = { kind: 'APPEND', planId: target.data.id, expectedRevision: target.data.revision };
        }
        request = companionComposedActionSelectionRequest(targetConversation, turn, selection.candidateId,
          newPersonalCommandId(), selection.operation, consent, destination);
        if (!request) {
          setError('Lựa chọn lộ trình đã cũ. Hãy tải lại hội thoại rồi thử lại.');
          void refresh(conversationId, true);
          return;
        }
        if (!persistPendingComposedSelection(storageKeyForRequest, request)) {
          setError('Chưa thể giữ trạng thái lựa chọn an toàn. Hãy tải lại trang rồi thử lại.');
          return;
        }
      }

      const result = await api<unknown>(`/conversations/${conversationId}/actions/roadmap`, {
        method: 'POST', body: JSON.stringify(request),
      });
      if (!stillCurrent()) return;
      if (!result.success) {
        setError(Number(result.code) === 409
          ? 'Lộ trình hoặc My Roadmap đã thay đổi. Hãy kiểm tra lại danh sách trước khi tiếp tục.'
          : Number(result.code) === 503
            ? 'Chưa xác minh được nguồn lộ trình. Hãy thử lại cùng thao tác sau khi tải lại trạng thái.'
            : 'Chưa xác minh được đề xuất. Hãy tải lại trạng thái rồi thử lại cùng thao tác.');
        void refresh(conversationId, true);
        return;
      }
      const parsed = selectComposedActionResultV1Schema.safeParse(result.data);
      const prepared = parsed.success && parsed.data.action.lane === 'OPERATOR' ? parsed.data.action.prepared : null;
      const selectedComposition = parsed.success ? parsed.data.composition : null;
      const selectedRef = selectedComposition?.selection?.ref;
      const expectedRefKind = selection.operation === 'APPEND' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP';
      const destinationMatches = selection.operation !== 'APPEND'
        || selectedComposition?.selection?.destination?.kind === 'APPEND'
          && selectedComposition.selection.destination.planId === request.destination?.planId
          && selectedComposition.selection.destination.expectedRevision === request.destination?.expectedRevision;
      if (!parsed.success || !prepared || !isOperatorTaskId(prepared.taskId)
        || prepared.conversationId !== conversationId || prepared.requestId !== request.requestId
        || selectedComposition?.id !== selection.turnId || selectedComposition.origin.conversationId !== conversationId
        || selectedComposition.selection?.operation !== selection.operation || selectedRef?.kind !== expectedRefKind
        || selectedRef.id !== selection.candidateId || !destinationMatches) {
        setError('Chưa xác minh được trạng thái đề xuất. Hãy tải lại hội thoại trước khi tiếp tục.');
        void refresh(conversationId, true);
        return;
      }
      try { sessionStorage.removeItem(storageKeyForRequest); } catch { /* Server task and receipt remain authoritative. */ }
      setRoadmapDialogOpen(false);
      setComposedOperatorSelection(null);
      setOperatorConsent(false);
      setConsentVersion('');
      router.push(`/my-roadmaps/operator?task=${encodeURIComponent(prepared.taskId)}`);
    } catch {
      if (stillCurrent()) {
        setError('Chưa xác minh được đề xuất. Hệ thống giữ nguyên yêu cầu; hãy tải lại trạng thái rồi thử lại cùng thao tác.');
        void refresh(conversationId, true);
      }
    } finally {
      composedSelectionRequestsInFlight.current.delete(requestKey);
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const handleCheckClone = async (conversationId: string, turnId: string, flow: CompanionClonePending) => {
    if (!actorId || !conversationId || busy || commandLock.current || currentConversationId.current !== conversationId) return;
    commandLock.current = true;
    setBusy(true);
    try {
      const lookupOnlyFlow = markCloneLookupOnly(flow);
      saveCloneFlow(conversationId, turnId, lookupOnlyFlow);
      const lookup = await lookupCloneProposal(turnId, lookupOnlyFlow);
      if (!alive.current || currentConversationId.current !== conversationId
        || cloneFlowsRef.current[turnId] !== lookupOnlyFlow) return;
      if (lookup.kind === 'FOUND') await applyCloneProposalView(conversationId, turnId, lookupOnlyFlow, lookup.proposal);
    } catch {
      if (alive.current && currentConversationId.current === conversationId) {
        saveCloneFlow(conversationId, turnId, markCloneLookupOnly(flow));
      }
    } finally {
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const revokeCompanionClones = async (conversationId: string): Promise<CompanionCloneRevocationResult> => {
    if (!actorId) return { ok: false };
    let currentConversation = conversation?.conversationId === conversationId ? conversation : null;
    const candidates: [string, CompanionCloneFlow][] = Object.entries(cloneFlowsRef.current);
    for (const turn of currentConversation?.turns ?? []) {
      const projectedFlow = cloneFlowFromPendingAction(turn.pendingAction, conversationId, turn.turnId);
      const destination = companionRoadmapDecisionForTurn(turn)?.destination;
      const sourceRoadmapId = projectedFlow?.sourceRoadmapId
        ?? (destination?.kind === 'CLONE' ? destination.sourceRoadmapId : undefined);
      if (!sourceRoadmapId || turn.status !== 'COMPLETED' && !projectedFlow
        || candidates.some(([candidateId]) => candidateId === turn.turnId)) continue;
      const sourceTitle = catalog?.dataset.roadmaps.find(roadmap => roadmap.id === sourceRoadmapId)?.title;
      candidates.push([turn.turnId, projectedFlow ?? { kind: 'PENDING', status: 'UNKNOWN', sourceTitle,
        sourceRoadmapId, commandId: turn.turnId, lookupOnly: true }]);
    }
    for (const [turnId, initialFlow] of candidates) {
      if (initialFlow.kind !== 'PENDING' || initialFlow.status === 'CANCELLED' || initialFlow.status === 'EXPIRED') continue;
      const persistedFlow = cloneFlowsRef.current[turnId];
      let flow: CompanionClonePending = persistedFlow?.kind === 'PENDING' ? persistedFlow : initialFlow;
      if (flow.status !== 'READY') {
        const lookup = await lookupCloneProposal(turnId, flow);
        if (lookup.kind === 'UNKNOWN') return { ok: false };
        if (lookup.kind === 'ABSENT') {
          const previewInFlight = clonePreviewRequestsInFlight.current.has(`${conversationId}:${turnId}`);
          if (isSafeCloneProposalAbsence(lookup, !!persistedFlow, previewInFlight)) continue;
          return { ok: false };
        }
        if (!persistedFlow) {
          flow = { ...flow, proposalId: lookup.proposal.proposalId };
          saveCloneFlow(conversationId, turnId, flow);
        }
        await applyCloneProposalView(conversationId, turnId, flow, lookup.proposal);
        const latestFlow = cloneFlowsRef.current[turnId];
        if (latestFlow?.kind === 'RECEIPT') continue;
        if (latestFlow?.kind === 'PENDING') flow = latestFlow;
        if (flow.status === 'CANCELLED' || flow.status === 'EXPIRED') continue;
        if (flow.status !== 'READY') return { ok: false };
      }
      const proposalId = flow.proposalId ?? flow.command?.proposalId;
      if (!proposalId || flow.lookupOnly) return { ok: false };
      saveCloneFlow(conversationId, turnId, { ...flow, status: 'UNKNOWN', proposalId, lookupOnly: true });
      const result = await personalApi<unknown>(
        '/api/my-roadmaps/proposals/' + encodeURIComponent(proposalId) + '/cancel',
        { method: 'POST', body: JSON.stringify({ requestId: proposalId }) }, actorId,
      );
      const proposal = result.success ? parseCloneProposalView(result.data) : null;
      if (!proposal || proposal.proposalId !== proposalId || proposal.originatingTurnId && proposal.originatingTurnId !== turnId) return { ok: false };
      await applyCloneProposalView(conversationId, turnId, { ...flow, status: 'UNKNOWN', proposalId, lookupOnly: true }, proposal);
      const afterCancelFlow = cloneFlowsRef.current[turnId];
      if (afterCancelFlow?.kind === 'RECEIPT') continue;
      if (afterCancelFlow?.kind !== 'PENDING' || afterCancelFlow.status !== 'CANCELLED' && afterCancelFlow.status !== 'EXPIRED') return { ok: false };
      if (currentConversation) {
        const cancelledTurn = await api('/conversations/' + conversationId + '/turns/' + turnId + '/cancel', {
          method: 'POST', body: JSON.stringify({ requestId: newPersonalCommandId(), expectedRevision: currentConversation.revision }),
        });
        const refreshed = await refresh(conversationId, true);
        const latest = conversationAfterCloneCancellation(currentConversation, refreshed);
        if (!cancelledTurn.success || !latest) return { ok: false };
        currentConversation = latest;
      }
    }
    return { ok: true, conversation: currentConversation };
  };

  const handleCancelClone = async (conversationId: string, turnId: string, flow: Extract<CompanionCloneFlow, { kind: 'PENDING' }>) => {
    if (flow.status !== 'READY' || !flow.command || !actorId || busy || commandLock.current) return;
    commandLock.current = true;
    setBusy(true);
    setError('');
    try {
      const cancelled = await revokeCompanionClones(conversationId);
      if (!cancelled.ok) setError(cloneCopy.cancelUnknown);
    } catch {
      setError(cloneCopy.cancelUnknown);
    } finally {
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const handleConfirmClone = async (conversationId: string, turnId: string, flow: Extract<CompanionCloneFlow, { kind: 'PENDING' }>) => {
    const command = flow.command;
    const proposalId = flow.proposalId ?? command?.proposalId;
    if (!actorId || flow.status !== 'READY' || !command || !proposalId || flow.lookupOnly || busy
      || commandLock.current || currentConversationId.current !== conversationId) return;
    commandLock.current = true;
    setBusy(true); setError('');
    const pendingFlow: CompanionClonePending = {
      ...flow, status: 'UNKNOWN', proposalId, lookupOnly: false,
      command: { ...command, proposalId, title: command.title.trim() },
    };
    saveCloneFlow(conversationId, turnId, pendingFlow);
    let nativeAttempted = false;
    try {
      const lookup = await lookupCloneProposal(turnId, pendingFlow);
      const status = lookup.kind === 'FOUND' ? lookup.proposal : null;
      if (!status) {
        setError(cloneCopy.proposalUnknown);
        return;
      }
      if (status.status !== 'READY' || Date.parse(status.expiresAt) <= Date.now()
        || !canRestoreCloneProposalCommand({ ...pendingFlow, lookupOnly: true }, status, turnId)) {
        await applyCloneProposalView(conversationId, turnId, pendingFlow, status);
        if (status.status !== 'CANCELLED' && status.status !== 'EXPIRED') setError(cloneCopy.proposalUnknown);
        return;
      }
      const submittedFlow: CompanionClonePending = { ...pendingFlow, lookupOnly: true };
      saveCloneFlow(conversationId, turnId, submittedFlow);
      nativeAttempted = true;
      const result = await personalApi<unknown>('/api/my-roadmaps', {
        method: 'POST', body: JSON.stringify(submittedFlow.command),
      }, actorId);
      if (!alive.current || currentConversationId.current !== conversationId) return;
      if (!result.success) {
        const failure = classifyCloneFailure(result);
        if (failure.kind === 'TITLE_CONFLICT') {
          saveCloneFlow(conversationId, turnId, {
            ...pendingFlow, status: 'READY', lookupOnly: false, titleConflict: true,
            command: { ...submittedFlow.command!, title: failure.suggestedTitle },
          });
          setError(cloneCopy.titleConflict);
          return;
        }
      }
      const afterSubmit = await lookupCloneProposal(turnId, submittedFlow);
      if (afterSubmit.kind === 'FOUND') await applyCloneProposalView(conversationId, turnId, submittedFlow, afterSubmit.proposal);
      if (cloneFlowsRef.current[turnId]?.kind === 'RECEIPT') setError('');
      else setError(cloneCopy.resultUnknown);
    } catch {
      if (nativeAttempted) saveCloneFlow(conversationId, turnId, { ...pendingFlow, status: 'UNKNOWN', lookupOnly: true });
      setError(cloneCopy.resultUnknown);
    } finally {
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const handleActionCardFeedback = useCallback((task: OperatorTaskView) => {
    contextSelectionVersion.current += 1;
    persistContextCleared(conversation?.conversationId ?? '', true);
    setSelectedContext(null);
    setContextEpoch(value => value + 1);
    setDraft('');
    setFeedbackTask(task);
    composer.current?.focus();
  }, [conversation?.conversationId, persistContextCleared]);

  const handlePracticeReveal = useCallback(async (turnId: string, questionId: string, stage: string) => {
    if (commandLock.current || !conversation || !capabilities?.features.practice) return;
    commandLock.current = true;
    setBusy(true);
    const id = conversation.conversationId;
    try {
      const response = await api(`/conversations/${id}/practice/${turnId}/reveal`, {
        method: 'POST',
        body: JSON.stringify({ requestId: newPersonalCommandId(), expectedRevision: conversation.revision, questionId, stage }),
      });
      if (!alive.current || currentConversationId.current !== id) return;
      if (!response.success) setError(response.message);
      await refresh(id);
    } finally {
      commandLock.current = false;
      if (alive.current) setBusy(false);
    }
  }, [conversation, capabilities?.features.practice, api, refresh]);

  const handleOpenRoadmapAction = useCallback((turn: CompanionTurnView, decision: Extract<CompanionActionDecision, { kind: 'PREPARE_ROADMAP' }>, cloneTitle: string | null) => {
    const clone = decision.destination.kind === 'CLONE' ? decision.destination : null;
    if (clone) {
      void handlePrepareClone(conversation?.conversationId ?? '', turn.turnId, clone.sourceRoadmapId, cloneTitle ?? 'Lộ trình');
      return;
    }
    if (!conversation) return;
    setCompanionRoadmapAction({ conversationId: conversation.conversationId, turnId: turn.turnId, decision });
    setRecoveryAction(null);
    setRequiresFreshPublicGoal(false);
    const priorBody = pendingAppendTask.current?.turnId === turn.turnId ? pendingAppendTask.current.body : undefined;
    const priorGoal = priorBody?.kind === 'GOAL_TO_SKILLS' ? priorBody.goal : undefined;
    const append = decision.destination.kind === 'APPEND';
    const createGoal = 'goal' in decision ? decision.goal : '';
    setRoadmapGoal(priorGoal ?? (append ? turn.inputText ?? '' : createGoal));
    setOperatorConsent(false);
    setRoadmapDialogOpen(true);
  }, [conversation, handlePrepareClone, setRequiresFreshPublicGoal, setRoadmapGoal, setRecoveryAction, setOperatorConsent, setRoadmapDialogOpen, setCompanionRoadmapAction]);

  const send = async (accepted = false) => {
    if (actionPending) return;
    if (!actorId || !draft.trim() || !capabilities?.enabled || commandLock.current || activeTurnPending) return;
    if (pendingWorkspaceSubmit && !pending.current) {
      setRetry(value => value + 1);
      return;
    }

    if (selectedImage && (!imagePolicy || !capabilities.features.images || !imageConsentAccepted || feedbackTask)) {
      setError(feedbackTask ? 'Góp ý lộ trình không hỗ trợ gửi ảnh.' : 'Vui lòng đọc và đồng ý riêng với thông tin xử lý ảnh trước khi gửi.');
      return;
    }
    const inputDraftSaved = await workspaceDraft.save({ ...workspaceContent, text: draft.trim() });
    if (!inputDraftSaved) { setError('Chưa lưu được bản nháp. Hãy thử lưu lại trước khi gửi.'); return; }

    // Feedback routing to operator task
    if (feedbackTask) {
      const previous = pendingFeedback.current;
      if (previous && previous.taskId !== feedbackTask.taskId) return;
      const command = previous ?? { taskId: feedbackTask.taskId, body: {
        requestId: newPersonalCommandId(), expectedTaskRevision: feedbackTask.revision, text: draft.trim(),
      } };
      pendingFeedback.current = command;
      commandLock.current = true; setBusy(true); setError('');
      try {
        const result = await personalApi<OperatorTaskView>(
          `/api/learning-operator/tasks/${feedbackTask.taskId}/messages`,
          { method: 'POST', body: JSON.stringify(command.body) },
          actorId
        );
        if (!alive.current) return;
        if (result.success && result.data) {
          pendingFeedback.current = null; setHasPendingFeedback(false);
          setFeedbackTask(null); setActionRead(value => value + 1);
          setDraft('');
          await workspaceDraft.clear();
        } else if (result.code >= 400 && result.code < 500) {
          pendingFeedback.current = null; setHasPendingFeedback(false);
          setError(result.message || 'Yêu cầu góp ý bị từ chối. Hãy kiểm tra trạng thái đề xuất.');
        } else {
          setHasPendingFeedback(true);
          setError('Chưa xác định kết quả. Gửi lại sẽ dùng cùng mã yêu cầu.');
        }
      } catch {
        setHasPendingFeedback(true);
        setError('Chưa xác định kết quả. Gửi lại sẽ dùng cùng mã yêu cầu.');
      } finally {
        try {
          const latest = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks/${command.taskId}`, undefined, actorId);
          if (latest.success && latest.data?.messages?.some(message => message.id === command.body.requestId)
            && pendingFeedback.current?.body.requestId === command.body.requestId) {
            pendingFeedback.current = null; setHasPendingFeedback(false); setFeedbackTask(null); setDraft(''); setError('');
            await workspaceDraft.clear();
          }
        } catch { /* Keep the exact command available for an explicit retry. */ }
        setActionRead(value => value + 1);
        commandLock.current = false;
        if (alive.current) { setBusy(false); composer.current?.focus(); }
      }
      return;
    }

    if (currentConversationId.current && !conversation) { setError('Đang khôi phục hội thoại. Hãy tải lại trạng thái trước khi gửi.'); return; }
    if (!accepted && consentVersion !== versions) { setConsentOpen(true); return; }
    commandLock.current = true; setBusy(true); setError(''); setConsentOpen(false);
    if (accepted) setConsentVersion(versions);
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    scrollToBottom('smooth');
    try {
      let current = conversation;
      if (conversationId && hasActiveCompanionClone(cloneFlowsRef.current, cloneDecisionTurnIds(conversation)) && !isCompanionAssent(draft)) {
        try {
          const revoked = await revokeCompanionClones(conversationId);
          if (!revoked.ok) {
            setError('Chưa xác minh được việc hủy đề xuất cũ. Hãy thử lại trước khi gửi yêu cầu mới.');
            return;
          }
          if (revoked.conversation) current = revoked.conversation;
        } catch {
          setError('Chưa xác minh được việc hủy đề xuất cũ. Hãy thử lại trước khi gửi yêu cầu mới.');
          return;
        }
      }
      if (!current) {
        creationId.current ||= newPersonalCommandId();
        const created = await api<{ conversationId: string; revision: number }>('/conversations', { method: 'POST', body: JSON.stringify({ requestId: creationId.current, consent: { termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion, accepted: true } }) });
        if (!alive.current) return;
        if (!created.success || !created.data || !isOperatorTaskId(created.data.conversationId)) { setError(created.message); return; }
        remember(created.data.conversationId, false);
        current = await refresh(created.data.conversationId);
        if (!current) return;
        void loadHistory();
      }
      if (current.status !== 'ACTIVE') return;
      let readyAttachmentId: string | undefined;
      if (selectedImage) {
        if (!imagePolicy) { setError('Chính sách xử lý ảnh hiện không khả dụng. Hãy gỡ ảnh hoặc gửi câu hỏi dạng chữ.'); return; }
        let attachmentId = selectedImage.attachmentId;
        let status: string | undefined;
        if (attachmentId) {
          const currentAttachment = await api<unknown>(`/conversations/${current.conversationId}/attachments/${attachmentId}`);
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
          const parsedStatus = companionAttachmentViewSchema.safeParse(currentAttachment.data);
          if (!currentAttachment.success || !parsedStatus.success) { setError(currentAttachment.message || 'Không kiểm tra được trạng thái ảnh. Bản nháp được giữ.'); return; }
          status = parsedStatus.data.status;
          if (status === 'READY') readyAttachmentId = attachmentId;
          else if (status !== 'ALLOCATED') { setError('Ảnh không còn sẵn sàng để gửi. Hãy gỡ ảnh và chọn lại.'); return; }
        } else {
          const allocated = await api<unknown>(`/conversations/${current.conversationId}/attachments`, {
            method: 'POST', body: JSON.stringify({
              requestId: selectedImage.requestId,
              filename: selectedImage.filename,
              mimeType: selectedImage.mimeType,
              size: selectedImage.size,
              consent: { termsVersion: imagePolicy.termsVersion, profileVersion: imagePolicy.profileVersion, accepted: true },
            }),
          });
          const parsedAllocation = initCompanionAttachmentResponseSchema.safeParse(allocated.data);
          if (!alive.current) {
            if (parsedAllocation.success && shouldRevokeLateAllocation(alive.current, allocated.success, parsedAllocation.success)) {
              void fetch(`${base}/conversations/${current.conversationId}/attachments/${parsedAllocation.data.attachmentId}`, {
                method: 'DELETE', headers: { 'x-expected-user-id': actorId }, credentials: 'same-origin', keepalive: true,
              }).catch(() => undefined);
            }
            return;
          }
          if (!allocated.success || !parsedAllocation.success) { setError(allocated.message || 'Không thể chuẩn bị ảnh. Bản nháp được giữ.'); return; }
          attachmentId = parsedAllocation.data.attachmentId;
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId)) {
            void api(`/conversations/${current.conversationId}/attachments/${attachmentId}`, { method: 'DELETE' });
            return;
          }
          const attached = { ...selectedImage, attachmentId };
          selectedImageRef.current = attached;
          setSelectedImage(attached);
        }
        if (!readyAttachmentId) {
          const uploadController = new AbortController();
          imageUploadController.current = uploadController;
          requests.current.add(uploadController);
          try {
            const uploaded = await fetch(`${base}/conversations/${current.conversationId}/attachments/${attachmentId}/upload`, {
              method: 'PUT', headers: { 'content-type': selectedImage.mimeType, 'x-expected-user-id': actorId },
              body: selectedImage.file, signal: uploadController.signal, credentials: 'same-origin', cache: 'no-store',
            });
            if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
            if (!uploaded.ok) {
              if (!alive.current) return;
              setError('Tải ảnh lên chưa hoàn tất. Bản nháp được giữ; hãy kiểm tra trạng thái ảnh trước khi thử lại.'); return;
            }
          } finally {
            requests.current.delete(uploadController);
            if (imageUploadController.current === uploadController) imageUploadController.current = null;
          }
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
          const completed = await api<unknown>(`/conversations/${current.conversationId}/attachments/${attachmentId}/complete`, {
            method: 'POST', body: JSON.stringify({ requestId: selectedImage.requestId }),
          });
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
          const parsedCompletion = companionAttachmentViewSchema.safeParse(completed.data);
          if (!completed.success || !parsedCompletion.success || parsedCompletion.data.status !== 'READY') {
            setError('Ảnh chưa sẵn sàng. Bản nháp được giữ; hãy kiểm tra trạng thái rồi thử lại.'); return;
          }
          if (!ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, attachmentId)) return;
          readyAttachmentId = attachmentId;
        }
      }
      if (selectedImage && !ownsActiveImageSend(alive.current, selectedImageRef.current, selectedImage.requestId, readyAttachmentId)) return;
      if (!pending.current) {
        pending.current = {
          requestId: newPersonalCommandId(),
          expectedRevision: current.revision,
          text: draft.trim(),
          mode: 'CHAT',
          ...(!readyAttachmentId && capabilities && agentBackupConsent(capabilities, accepted ? versions : consentVersion)
            ? { backupConsent: agentBackupConsent(capabilities, accepted ? versions : consentVersion) } : {}),
          ...(readyAttachmentId
            ? {
                imageRefs: [{ attachmentId: readyAttachmentId }],
                imageConsent: {
                  termsVersion: imagePolicy!.termsVersion,
                  profileVersion: imagePolicy!.profileVersion,
                  accepted: true,
                },
              }
            : selectedContext
              ? {
                  contextRefs: [selectedContext.ref],
                  contextSnapshot: [{
                    ref: selectedContext.ref,
                    contentHash: selectedContext.freshness.contentHash,
                    ...(selectedContext.freshness.roadmapRevision !== undefined
                      ? { roadmapRevision: selectedContext.freshness.roadmapRevision }
                      : {}),
                  }],
                }
              : {}),
        };
      }
      if (readyAttachmentId && pending.current.imageRefs?.length && pending.current.imageConsent) {
        try {
          sessionStorage.setItem(storageKey, serializeCompanionSessionHint({
            conversationId: current.conversationId,
            pendingImageTurn: pending.current as PendingImageTurn,
          }));
        } catch { /* Keep the in-memory idempotency key; the API remains authoritative. */ }
      }
      setImageTurnDispatching(Boolean(readyAttachmentId));
      const pendingTurnId = pending.current.requestId;
      const pendingDraftSaved = await workspaceDraft.save({ ...workspaceContent, text: draft.trim(), conversationId: current.conversationId,
        pendingSubmit: { requestId: pendingTurnId } });
      if (!pendingDraftSaved) { setError('Chưa lưu được trạng thái khôi phục. Hãy thử lại trước khi gửi câu hỏi.'); return; }
      const result = await api<CompanionTurnAccepted>(`/conversations/${current.conversationId}/turns`, { method: 'POST', body: JSON.stringify(pending.current) });
      if (!alive.current) return;
      const acceptedTurn = companionTurnAcceptedSchema.safeParse(result.data);
      if (result.success && acceptedTurn.success) {
        rememberAcceptedTurn(acceptedTurn.data.turnId);
        const submittedText = workspaceContent.text;
        pending.current = null; setDraft(currentText => currentText === submittedText ? '' : currentText); clearSelectedImage(false);
        await workspaceDraft.clear(workspaceDraft.editVersion, pendingTurnId);
        await refresh(current.conversationId); setRetry(value => value + 1);
        void loadHistory();
      } else {
        if (result.data && typeof result.data === 'object' && 'reason' in result.data && result.data.reason === 'CONSENT_STALE') {
          currentConversationId.current = ''; creationId.current = ''; pending.current = null; setAcceptedTurnId(null);
          setConversation(null); setConversationId(''); setConsentVersion('');
          try { sessionStorage.removeItem(storageKey); } catch {}
          router.replace('/my-roadmaps/operator', { scroll: false });
          setError('Điều khoản đã thay đổi. Câu hỏi được giữ; hãy gửi lại và đồng ý cho hội thoại mới.');
          return;
        }
        const reason = result.data && typeof result.data === 'object' && 'reason' in result.data ? String(result.data.reason) : '';
        const retryableImage = isRetryableImageTurnResponse(result.code, reason);
        const terminalImage = [400, 403].includes(result.code)
          || ['CONSENT_STALE', 'PROVIDER_POLICY_REQUIRED', 'PROVIDER_DISABLED', 'POLICY_NOT_APPROVED', 'STALE_TASK'].includes(reason);
        const clearPending = pending.current?.imageRefs?.length
          ? !retryableImage && terminalImage
          : [400, 403, 429].includes(result.code) || ['STALE_TASK', 'BUSY', 'QUOTA_EXCEEDED'].includes(reason);
        if (clearPending) {
          if (pending.current?.imageRefs?.length) clearPendingImageHint(current.conversationId);
          pending.current = null;
          setHasPending(false);
        } else if (pending.current?.imageRefs?.length) {
          setHasPending(true);
        }
        setError((turnReasons[reason] ?? 'Chưa thể xử lý câu hỏi này. Hãy thử lại sau hoặc mở nguồn học NexEdu.')
          + (pending.current ? ' Bản nháp được giữ; thử lại sẽ dùng cùng mã yêu cầu.' : ' Bản nháp được giữ để bạn chỉnh sửa hoặc thử lại.'));
        await refresh(current.conversationId);
      }
    } catch {
      if (alive.current) setError('Tải ảnh hoặc gửi yêu cầu bị gián đoạn. Bản nháp được giữ; hãy kiểm tra trạng thái trước khi thử lại.');
    } finally { commandLock.current = false; if (alive.current) { setImageTurnDispatching(false); setHasPending(Boolean(pending.current)); setBusy(false); composer.current?.focus(); } }
  };

  const newChat = () => {
    if (busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) return;
    clearSelectedImage();
    setConversation(null); setConversationId(''); setConsentVersion(''); setError(''); setDraft(''); setHasPending(false);
    setComposedOperatorSelection(null); setComposedAppendPlans(null); setComposedAppendPlanId(''); setComposedAppendPlansLoading(false); setComposedAppendPlansError('');
    contextSelectionVersion.current += 1;
    setFeedbackTask(null); setSelectedContext(null); setContextEpoch(value => value + 1);
    creationId.current = ''; pending.current = null;
    setPendingImageReplay(false);
    setAcceptedTurnId(null);
    currentConversationId.current = '';
    replaceCloneFlows({});
    turnPaginationConversation.current = '';
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    try { sessionStorage.removeItem(storageKey); } catch { /* Best effort hint cleanup. */ }
    router.replace('/my-roadmaps/operator', { scroll: false }); composer.current?.focus();
  };

  const appendAction = companionRoadmapAction?.decision.destination.kind === 'APPEND'
    ? companionRoadmapAction.decision.destination : null;
  const appendSkillTitle = appendAction
    ? catalog?.dataset.roadmaps.find(roadmap => roadmap.id === appendAction.skillRoadmapId)?.title ?? 'Skill đã chọn' : '';

  return (
    <PublicPageShell
      withFooter={false}
      className="h-dvh max-h-dvh overflow-hidden flex flex-col"
      mainClassName="w-full max-w-full px-2 py-2 sm:px-3 sm:py-3 flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <AgentWorkspaceNavigation mode="COMPANION" onBeforeSwitch={beforeWorkspaceSwitch} />
      <CompanionRoadmapHandoff actorId={actorId} catalog={catalog} flushCompanion={beforeWorkspaceSwitch} />
      <div className="relative flex flex-1 w-full rounded-2xl border border-border/60 bg-card/60 backdrop-blur-xl shadow-lg overflow-hidden h-full min-h-0">
        {/* Mobile Backdrop for Left Sidebar */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Left Sidebar */}
        <aside
          id="companion-history-sidebar"
          aria-hidden={!sidebarOpen}
          inert={!sidebarOpen}
          className={cn(
            'fixed inset-y-0 left-0 z-50 w-72 bg-card border-r border-border p-4 shadow-xl flex flex-col md:relative md:inset-auto md:z-auto md:shadow-none md:bg-card/40 md:backdrop-blur-md transition-all duration-200 shrink-0 h-full min-h-0',
            sidebarOpen ? 'translate-x-0 md:w-64 lg:w-72' : '-translate-x-full md:hidden'
          )}
        >
          {/* Logo & Header */}
          <div className="flex items-center justify-between pb-3 border-b border-border/40">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-sm">
                <Sparkles className="size-4" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-foreground">NexEdu AI</div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Trợ lý học tập</div>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-7 text-muted-foreground hover:text-foreground md:flex"
              aria-label="Đóng thanh bên"
              aria-expanded={sidebarOpen}
              aria-controls="companion-history-sidebar"
              onClick={() => setSidebarOpen(false)}
              title="Thu gọn thanh bên"
            >
              <PanelLeft className="size-4" />
            </Button>
          </div>

          {/* New Chat Button */}
          <div className="pt-3 pb-2">
            <Button
              variant="outline"
              className="w-full justify-start gap-2 h-9 text-xs font-semibold bg-background/60 hover:bg-secondary border-border/80 shadow-2xs text-foreground"
              onClick={() => {
                newChat();
                if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
              }}
              disabled={busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback}
            >
              <Plus className="size-4 text-primary" />
              <span>Trò chuyện mới</span>
            </Button>
          </div>

          {/* Conversation History */}
          <div className="flex-1 flex flex-col min-h-0 pt-2">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Lịch sử trò chuyện
              </span>
              {historyLoading && <Loader2 className="size-3 animate-spin text-muted-foreground" />}
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 py-1 pr-1 text-xs">
              {historyError && (
                <div role="alert" className="px-2 py-2 text-center text-muted-foreground">
                  <p>Không tải được lịch sử trò chuyện. Hãy thử tải lại.</p>
                  <Button type="button" variant="link" size="sm" disabled={historyLoading}
                    onClick={() => void loadHistory()}>Tải lại lịch sử</Button>
                </div>
              )}
              {!historyList.length && historyLoaded && !historyLoading ? (
                <p className="px-2 py-4 text-xs text-muted-foreground text-center">
                  Chưa có hội thoại nào được lưu.
                </p>
              ) : (
                historyList.map(item => {
                  const isActive = conversationId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'group flex items-center justify-between rounded-xl px-2.5 py-2 text-left transition-all',
                        isActive
                          ? 'bg-primary/10 text-primary font-medium border border-primary/20 shadow-2xs'
                          : 'text-foreground/80 hover:bg-muted/50 hover:text-foreground'
                      )}
                    >
                      <button
                        type="button"
                        className="flex-1 min-w-0 text-left"
                        onClick={() => {
                          if (busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) {
                            setError('Hãy khôi phục yêu cầu đang chờ trước khi đổi hội thoại.');
                            return;
                          }
                          remember(item.id);
                          if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
                        }}
                      >
                        <p className="truncate text-xs font-medium">{item.title}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {item.turnCount} lượt · {new Date(item.lastActivity).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa hội thoại ${item.title}`}
                        disabled={busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback}
                        onClick={(e) => {
                          e.stopPropagation();
                          confirmDeleteConversation(item.id);
                        }}
                        className="opacity-70 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-1 text-muted-foreground hover:text-destructive rounded transition-opacity"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
              {historyCursor && (
                <div className="pt-2 text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs w-full text-muted-foreground"
                    onClick={() => void loadHistory(historyCursor)}
                    disabled={historyLoading}
                  >
                    {historyLoading ? <Loader2 className="size-3 animate-spin mr-1" /> : null} Xem thêm
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* My Roadmaps Quick Links */}
          <div className="pt-3 border-t border-border/40 space-y-1">
            <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Lộ trình học tập
            </div>
            <Link
              href="/my-roadmaps"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground/80 hover:bg-muted/50 hover:text-foreground transition-colors"
            >
              <Compass className="size-3.5 text-primary" />
              <span>Lộ trình của tôi</span>
            </Link>
          </div>

          {/* Quick Links */}
          <div className="pt-2 pb-1 border-t border-border/40 space-y-1">
            <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Liên kết nhanh
            </div>
            <Link
              href="/roadmaps"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground/80 hover:bg-muted/50 hover:text-foreground transition-colors"
            >
              <Map className="size-3.5 text-primary" />
              <span>Khám phá Roadmap</span>
            </Link>
            <Link
              href="/my-roadmaps/new"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-foreground/80 hover:bg-muted/50 hover:text-foreground transition-colors"
            >
              <Plus className="size-3.5 text-primary" />
              <span>Tự tạo lộ trình</span>
            </Link>
          </div>
        </aside>

        {/* Central Chat Workspace */}
        <section className="flex-1 flex flex-col min-w-0 bg-background/50 relative h-full min-h-0 overflow-hidden">
          {/* Workspace Top Bar */}
          <header className="shrink-0 z-10 flex items-center justify-between border-b border-border/60 bg-card/80 px-4 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0">
              {!sidebarOpen && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  ref={sidebarToggleRef}
                  aria-expanded={sidebarOpen}
                  aria-controls="companion-history-sidebar"
                  aria-label="Mở thanh bên"
                  className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
                  onClick={() => setSidebarOpen(true)}
                  title="Mở thanh bên"
                >
                  <PanelLeft className="size-4" />
                </Button>
              )}
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Sparkles className="size-3.5" />
                </div>
                <div className="flex flex-col min-w-0">
                  <h1 className="text-sm font-semibold truncate text-foreground">NexEdu AI</h1>
                  <span className="text-[11px] text-muted-foreground truncate">
                    {conversation?.turns.length
                      ? `${conversation.turns.length} lượt hỏi đáp`
                      : 'Hỏi đáp công nghệ và tìm nguồn học NexEdu'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {returnTo && (
                <Link href={returnTo} className="hidden sm:inline-flex text-xs text-primary underline mr-2">
                  Quay lại bài học
                </Link>
              )}
              {!sidebarOpen && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Trò chuyện mới"
                  title="Bắt đầu cuộc trò chuyện mới"
                  className="size-8 text-muted-foreground hover:text-foreground"
                  onClick={newChat}
                  disabled={busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback}
                >
                  <Plus className="size-4" />
                </Button>
              )}
              {conversationId && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Xóa hội thoại hiện tại"
                  title="Xóa hội thoại này"
                  className="size-8 text-muted-foreground hover:text-destructive"
                  onClick={() => confirmDeleteConversation(conversationId)}
                  disabled={busy || actionPending || hasPendingFeedback}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </div>
          </header>

          {/* Central Scrollable Area with smart auto-scroll & floating button */}
          <div className="relative flex-1 min-h-0 flex flex-col">
            <div
              ref={transcriptContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto min-h-0 px-4 sm:px-6 py-6 scroll-smooth"
            >
              <div className="mx-auto max-w-4xl w-full flex flex-col gap-6 min-h-full">
              {!authReady ? (
                <p role="status" className="flex items-center gap-2 text-muted-foreground py-2 text-sm">
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-primary" /> Đang kiểm tra phiên đăng nhập…
                </p>
              ) : !actorId && (
                <Alert className="mb-2">
                  <AlertDescription>
                    <Link href="/login" className="underline font-medium">Đăng nhập bằng tài khoản học viên</Link> để trò chuyện cùng NexEdu AI.
                  </AlertDescription>
                </Alert>
              )}
              {loading && (
                <p role="status" className="flex items-center gap-2 text-muted-foreground py-2 text-sm">
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-primary" /> Đang kiểm tra trạng thái…
                </p>
              )}
              {!loading && capabilities && !capabilities.enabled && (
                <Alert className="mb-2">
                  <AlertDescription>Trợ lý AI hiện chưa thể trả lời. Bạn vẫn có thể khám phá nguồn học NexEdu bên dưới.</AlertDescription>
                </Alert>
              )}
              {!loading && capabilities?.enabled && !capabilities.features.actions && (
                <Alert className="mb-2">
                  <AlertDescription>Companion hỗ trợ hỏi đáp công nghệ và tra cứu Skill công khai. Để lập hoặc thay đổi My Roadmap, hãy dùng Agent Operator.</AlertDescription>
                </Alert>
              )}
              {capabilities?.developmentPreview && (
                <Alert className="mb-2">
                  <AlertDescription>Một số câu trả lời được soạn sẵn để minh họa. Liên kết học thêm được lấy từ NexEdu.</AlertDescription>
                </Alert>
              )}
              {error && (
                <Alert variant="destructive" className="mb-2">
                  <AlertDescription>
                    <span>{error}</span> <Button variant="link" size="sm" onClick={() => setRetry(value => value + 1)}>Tải lại trạng thái</Button>
                  </AlertDescription>
                </Alert>
              )}

              {/* Empty state greeting */}
              {!conversation?.turns.length && (
                <div className="my-auto flex flex-col items-center justify-center text-center py-4 sm:py-16 px-2 sm:px-4">
                  <div className="mb-3.5 sm:mb-5 flex size-12 sm:size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/25 to-primary/5 border border-primary/25 text-primary shadow-sm">
                    <Sparkles className="size-6 sm:size-8" />
                  </div>
                  <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-foreground">
                    Bạn muốn tìm hiểu điều gì hôm nay?
                  </h2>
                  <p className="mt-2.5 text-sm text-muted-foreground max-w-lg leading-relaxed">
                    Hỏi về một khái niệm công nghệ, hoặc tìm Roadmap và Skill trong catalog NexEdu.
                  </p>
                  <div className="mt-8 flex flex-wrap justify-center gap-2 max-w-xl">
                    {['Java là gì?', 'Java khác JavaScript thế nào?', 'Giải thích JOIN trong SQL'].map(text => (
                      <button
                        key={text}
                        type="button"
                        className="inline-flex items-center rounded-full border border-border/80 bg-card/70 px-4 py-2 text-xs text-foreground/80 hover:bg-secondary hover:text-foreground hover:border-primary/40 transition-all shadow-2xs backdrop-blur-sm"
                        onClick={() => { setDraft(text); composer.current?.focus(); }}
                      >
                        <span>{text}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Conversation Turns */}
              {turnCursor && (
                <div className="flex justify-center">
                  <Button type="button" variant="outline" size="sm" disabled={turnsLoading} loading={turnsLoading} onClick={() => void loadOlderTurns()}>
                    {turnsLoading ? 'Đang tải tin nhắn…' : 'Tải thêm tin nhắn'}
                  </Button>
                </div>
              )}
              {conversation?.turns.map(turn => (
                <CompanionTurnArticle
                  key={turn.turnId}
                  turn={turn}
                  actorId={actorId}
                  conversationId={conversationId}
                  conversation={conversation}
                  catalog={catalog}
                  operatorCapabilities={operatorCapabilities}
                  companionActionsEnabled={capabilities?.features.actions === true}
                  cloneFlows={cloneFlows}
                  busy={busy}
                  actionPending={actionPending}
                  activeTurnPending={activeTurnPending}
                  hasPending={hasPending}
                  feedbackTask={feedbackTask}
                  hasPendingFeedback={hasPendingFeedback}
                  unavailableImages={unavailableImages}
                  setUnavailableImages={setUnavailableImages}
                  saveCloneFlow={saveCloneFlow}
                  handleConfirmClone={handleConfirmClone}
                  handleCancelClone={handleCancelClone}
                  handleCheckClone={handleCheckClone}
                  handlePrepareClone={handlePrepareClone}
                  handleSelectComposedClone={handleSelectComposedClone}
                  handleOpenComposedOperatorSelection={handleOpenComposedOperatorSelection}
                  handlePrepareRoadmap={handlePrepareRoadmap}
                  setRecoveryAction={setRecoveryAction}
                  setRoadmapGoal={setRoadmapGoal}
                  setRequiresFreshPublicGoal={setRequiresFreshPublicGoal}
                  setOperatorConsent={setOperatorConsent}
                  setRoadmapDialogOpen={setRoadmapDialogOpen}
                  handleActionCardFeedback={handleActionCardFeedback}
                  handlePracticeReveal={handlePracticeReveal}
                  handleOpenRoadmapAction={handleOpenRoadmapAction}
                  actionRead={actionRead}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Floating 'Xuống tin nhắn mới nhất' button */}
          {!isAtBottom && (conversation?.turns.length || activeTurnPending) && (
            <div className="absolute bottom-4 right-6 z-20 pointer-events-none">
              <button
                type="button"
                onClick={() => scrollToBottom('smooth')}
                className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3.5 py-1.5 text-xs font-semibold shadow-md hover:bg-primary/90 transition-all duration-150 animate-in fade-in slide-in-from-bottom-2 focus-visible:outline-2 focus-visible:outline-ring"
                aria-label="Cuộn xuống tin nhắn mới nhất"
              >
                <ArrowDown className="size-3.5" />
                <span>Xuống tin nhắn mới nhất</span>
              </button>
            </div>
          )}
        </div>

        {/* Anchored Bottom Composer Bar */}
        <div className="shrink-0 z-20 w-full border-t border-border/60 bg-card/90 backdrop-blur-md p-3 sm:p-4">
            <div className="mx-auto max-w-4xl w-full space-y-2">
              {/* Selected Image Chip above composer */}
              {selectedImage && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-secondary/80 px-3 py-2 text-xs shadow-2xs">
                  <Image src={selectedImage.previewUrl} alt="Xem trước ảnh đã chọn" width={48} height={48} unoptimized className="size-12 rounded-md object-cover" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-medium text-foreground">{selectedImage.filename}</span>
                    <span className="text-[11px] text-muted-foreground">{(selectedImage.size / 1024).toFixed(1)} KB · Ảnh riêng tư, chỉ gửi sau khi bạn xác nhận.</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Gỡ ảnh đính kèm"
                    className="ml-auto rounded-full p-1 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
                    disabled={imageTurnDispatching}
                    onClick={() => clearSelectedImage()}
                  >
                    <X className="size-3" />
                  </button>
                  <label className="flex w-full items-start gap-2 border-t border-border/40 pt-2 text-[11px] leading-relaxed text-muted-foreground">
                    <input type="checkbox" checked={imageConsentAccepted} onChange={event => setImageConsentVersion(event.target.checked ? imagePolicyVersion : '')} className="mt-0.5 rounded border-border" />
                    <span>Tôi đồng ý gửi ảnh này và câu hỏi cho nhà cung cấp AI để phân tích mã nguồn, lỗi hoặc sơ đồ. Ảnh và nội dung suy ra được lưu tối đa 24 giờ; đồng ý này riêng với đồng ý trò chuyện.</span>
                  </label>
                </div>
              )}

              {selectedContext ? (
                <div role="status" className="flex min-w-0 items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5">
                  <BookOpen aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{selectedContext.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {selectedContext.ref.kind === 'MY_ROADMAP'
                        ? 'My Roadmap · Riêng tư'
                        : selectedContext.ref.kind === 'PUBLIC_ROADMAP'
                          ? 'Roadmap · Công khai'
                          : selectedContext.ref.kind === 'SKILL_ROADMAP'
                            ? 'Skill · Công khai'
                            : selectedContext.ref.kind === 'LESSON' ? 'Bài học · Theo quyền ghi danh' : 'Mục học · Công khai'} · {formatContextScope(selectedContext.ref.kind, selectedContext.scope)}
                    </p>
                    <p className="text-xs text-amber-800 dark:text-amber-300">
                      {selectedContext.providerDisposition === 'LOCAL_ONLY'
                        ? 'Chỉ dùng trong NexEdu; chưa gửi nội dung nguồn cho AI.'
                        : 'Đã chọn ngữ cảnh cho câu hỏi tiếp theo. Nội dung chưa được gửi tới AI.'}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="outline" disabled={busy || actionPending} onClick={() => setContextPanelOpen(true)}>Đổi</Button>
                  <Button type="button" size="icon" variant="ghost" aria-label={`Bỏ ${selectedContext.title}`}
                    disabled={busy || actionPending} onClick={() => {
                      contextSelectionVersion.current += 1;
                      persistContextCleared(conversationId, true);
                      setSelectedContext(null); setContextEpoch(value => value + 1);
                    }}>
                    <X aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              ) : actorId && !feedbackTask ? (
                <div className="pb-1">
                  <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 text-xs"
                    disabled={busy || actionPending || !!selectedImage} onClick={() => setContextPanelOpen(true)}>
                    <BookOpen aria-hidden="true" className="size-3.5 text-primary" /> Chọn Roadmap hoặc Skill để hỏi
                  </Button>
                </div>
              ) : null}

              {actionPending && !pendingActionRecovery && (
                <Button variant="outline" size="sm" className="mb-2 w-full text-xs" disabled={busy} onClick={() => void handlePrepareRoadmap(pendingAction.current?.body.goal ?? '')}>
                  Khôi phục cùng yêu cầu lộ trình
                </Button>
              )}

              {feedbackTask && (
                <div className="flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  <span className="truncate">
                    Đang góp ý điều chỉnh đề xuất: <strong>{feedbackTask.proposal?.title || 'Đề xuất lộ trình'}</strong>
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Hủy góp ý"
                    className="size-5"
                    disabled={hasPendingFeedback}
                    onClick={() => {
                      setFeedbackTask(null);
                      setDraft('');
                    }}
                  >
                    <X className="size-3" />
                  </Button>
                </div>
              )}

              <form
                onSubmit={event => { event.preventDefault(); void send(); }}
                className="rounded-2xl border border-border/80 bg-background/70 p-3 shadow-sm backdrop-blur-md transition-all focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10"
              >
                <label htmlFor="companion-question" className="sr-only">Câu hỏi về công nghệ</label>
                <Textarea
                  ref={composer}
                  id="companion-question"
                  placeholder={feedbackTask ? 'Nhập yêu cầu điều chỉnh lộ trình (ví dụ: bổ sung Docker, tập trung vào REST API)...' : 'Hỏi về công nghệ hoặc tìm Skill công khai trong NexEdu…'}
                  value={draft}
                  maxLength={4000}
                  disabled={busy || hasPending || hasPendingFeedback || !actorId || !workspaceDraft.loaded}
                  onChange={event => { workspaceDraft.markEdited(); setDraft(event.target.value); }}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                  className="min-h-[48px] max-h-36 resize-none border-0 bg-transparent px-1 py-1 text-sm shadow-none focus-visible:ring-0 placeholder:text-muted-foreground/60"
                />
                <AgentWorkspaceDraftStatus content={workspaceContent} status={workspaceContentChanged && workspaceDraft.status === 'saved' ? 'unsaved' : workspaceDraft.status}
                  remoteView={workspaceDraft.remoteView} onRetry={() => void workspaceDraft.retrySave(workspaceContent)}
                  onUseRemote={workspaceDraft.useRemote} onOverwrite={workspaceDraft.overwriteRemote} onClear={() => void workspaceDraft.clear()} />
                {pendingWorkspaceSubmit && <Button type="button" variant="link" size="sm" onClick={() => setRetry(value => value + 1)}>
                  Kiểm tra câu hỏi đã gửi
                </Button>}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-2.5">
                  <div className="flex items-center gap-1.5">
                    {imagePolicy && capabilities?.features.images && !feedbackTask && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const allowed = ['image/jpeg', 'image/png', 'image/webp'];
                            if (!allowed.includes(file.type)) {
                              setError('Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.');
                              return;
                            }
                            if (file.size < 1 || file.size > imagePolicy.maxBytes) {
                              setError('Ảnh phải lớn hơn 0 byte và không vượt quá 5MB.');
                              return;
                            }
                            setError('');
                            clearSelectedImage();
                            contextSelectionVersion.current += 1;
                            persistContextCleared(conversationId, true);
                            setSelectedContext(null);
                            setContextEpoch(v => v + 1);
                            setDraft('');
                            setError('Đã xóa câu hỏi và ngữ cảnh trước đó. Hãy nhập một câu hỏi công khai mới cho ảnh này.');
                            const image = {
                              file,
                              previewUrl: URL.createObjectURL(file),
                              filename: file.name,
                              size: file.size,
                              mimeType: file.type,
                              requestId: newPersonalCommandId(),
                            };
                            selectedImageRef.current = image;
                            setSelectedImage(image);
                            setImageConsentVersion('');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          title="Đính kèm ảnh (mã nguồn, lỗi, sơ đồ)"
                          aria-label="Đính kèm ảnh"
                          disabled={busy || activeTurnPending || hasPending}
                          onClick={() => fileInputRef.current?.click()}
                          className="size-8 text-muted-foreground hover:text-foreground"
                        >
                          <Paperclip className="size-4" />
                        </Button>
                      </>
                    )}

                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      {draft.length}/4.000
                    </span>

                    {activeTurn ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5 text-xs font-medium"
                        onClick={async () => {
                          if (!conversation || commandLock.current) return;
                          commandLock.current = true;
                          try {
                            const result = await api(`/conversations/${conversationId}/turns/${activeTurn.turnId}/cancel`, {
                              method: 'POST',
                              body: JSON.stringify({ requestId: newPersonalCommandId(), expectedRevision: conversation.revision }),
                            });
                            if (alive.current) {
                              if (!result.success) setError(result.message);
                              await refresh(conversationId);
                            }
                          } finally {
                            commandLock.current = false;
                          }
                        }}
                      >
                        <Square className="size-3.5 fill-current" /> Dừng
                      </Button>
                    ) : activeTurnPending ? (
                      <div role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                        <span>Đang khôi phục trạng thái lượt trả lời…</span>
                      </div>
                    ) : (
                      <Button
                        type="submit"
                        size="sm"
                        className="h-8 rounded-lg gap-1.5 px-3 text-xs font-medium"
                        disabled={actionPending || !capabilities?.enabled || !draft.trim() || busy || activeTurnPending || (!!conversationId && !conversation)}
                        loading={busy}
                      >
                        <ArrowUp className="size-3.5" />
                        {hasPendingFeedback || hasPending ? 'Thử lại' : feedbackTask ? 'Góp ý' : 'Gửi'}
                      </Button>
                    )}
                  </div>
                </div>
              </form>
              <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground/80">
                <span>AI có thể mắc lỗi. Không chia sẻ mật khẩu hay thông tin riêng tư.</span>
                {conversation && (
                  <button
                    type="button"
                    className="hover:underline hover:text-destructive transition-colors"
                    disabled={busy || actionPending || hasPendingFeedback}
                    onClick={() => setDeleteOpen(true)}
                  >
                    Xóa hội thoại này
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Optional Right Panel (Context / Action Details) */}
        {contextPanelOpen && (
          <>
            {/* Mobile Backdrop */}
            <div
              className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 lg:hidden"
              onClick={() => setContextPanelOpen(false)}
            />
            <aside className="fixed inset-y-0 right-0 z-50 w-80 sm:w-96 bg-card border-l border-border p-4 shadow-xl flex flex-col lg:relative lg:inset-auto lg:z-auto lg:shadow-none lg:bg-card/40 lg:backdrop-blur-md transition-all duration-200 shrink-0 h-full min-h-0">
              <div className="flex items-center justify-between pb-3 border-b border-border/40 shrink-0">
                <div className="flex items-center gap-2">
                  <BookOpen className="size-4 text-primary" />
                  <h2 className="text-sm font-semibold text-foreground">Nguồn cho câu hỏi</h2>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Đóng bảng ngữ cảnh"
                  className="size-7 text-muted-foreground hover:text-foreground"
                  onClick={() => setContextPanelOpen(false)}
                >
                  <X className="size-4" />
                </Button>
              </div>

              <div className="flex-1 overflow-y-auto min-h-0 py-3 space-y-4">
                {actorId && (
                  <CompanionContextPicker
                    key={contextEpoch}
                    actorId={actorId}
                    preselect={selectedImage ? undefined : preselect}
                    defaultOpen={true}
                    disabled={busy || activeTurnPending || hasPending || actionPending || !!selectedImage}
                    selectedContext={selectedContext}
                    initialCatalog={catalog}
                    onChange={async (context) => {
                      if (busy || commandLock.current) return;
                      contextSelectionVersion.current += 1;
                      if (conversationId && hasActiveCompanionClone(cloneFlowsRef.current, cloneDecisionTurnIds(conversation))) {
                        commandLock.current = true;
                        setBusy(true);
                        try {
                          const revoked = await revokeCompanionClones(conversationId);
                          if (!revoked.ok) {
                            setError('Chưa xác minh được việc hủy đề xuất cũ. Hãy thử lại trước khi đổi nguồn.');
                            return;
                          }
                        } catch {
                          setError('Chưa xác minh được việc hủy đề xuất cũ. Hãy thử lại trước khi đổi nguồn.');
                          return;
                        } finally {
                          commandLock.current = false;
                          if (alive.current) setBusy(false);
                        }
                      }
                      persistContextCleared(conversationId, !context);
                      setSelectedContext(context);
                      if (context) setContextPanelOpen(false);
                    }}
                  />
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* Prepare Roadmap Dialog */}
      <Dialog open={roadmapDialogOpen} onOpenChange={open => {
        setRoadmapDialogOpen(open);
        if (!open) {
          setRecoveryAction(null); setCompanionRoadmapAction(null); setComposedOperatorSelection(null);
          setComposedAppendPlans(null); setComposedAppendPlanId(''); setComposedAppendPlansError('');
        }
      }} aria-labelledby="companion-roadmap-title" aria-describedby="companion-roadmap-description">
        <DialogContent className="max-w-md">
          <DialogTitle id="companion-roadmap-title">{recoveryAction ? 'Khôi phục chuẩn bị My Roadmap'
            : composedOperatorSelection?.operation === 'APPEND' || appendAction ? 'Xem trước cập nhật My Roadmap'
              : composedOperatorSelection ? 'Chuẩn bị tạo My Roadmap' : 'Chuẩn bị My Roadmap'}</DialogTitle>
          <DialogDescription id="companion-roadmap-description" className="my-2 leading-6 text-sm text-muted-foreground">
            {recoveryAction
              ? 'Yêu cầu đã gửi trước đó đang chờ được tiếp tục. NexEdu sẽ dùng cùng mã yêu cầu, phiên bản và mục tiêu đã lưu; bạn cần đồng ý gửi lại mục tiêu này để khôi phục trạng thái.'
              : composedOperatorSelection
                ? composedOperatorSelection.operation === 'APPEND'
                  ? `NexEdu sẽ dùng Skill công khai ${composedOperatorSelection.sourceTitle} và My Roadmap bạn chọn để chuẩn bị đề xuất. Ghi chú riêng và tiến độ học không được gửi; bạn sẽ kiểm tra và xác nhận riêng trước khi lưu.`
                  : `NexEdu sẽ dùng lộ trình công khai ${composedOperatorSelection.sourceTitle} làm tham chiếu để chuẩn bị My Roadmap. Bạn sẽ kiểm tra và xác nhận riêng trước khi lưu.`
                : appendAction
                ? `NexEdu sẽ chuẩn bị đề xuất thêm Skill ${appendSkillTitle} vào My Roadmap đã chọn. Bạn sẽ xem chính xác các nội dung được thêm và xác nhận riêng trước khi lưu.`
                : 'AI sẽ phân tích mục tiêu của bạn và đối chiếu các Skill công khai trong NexEdu để đề xuất lộ trình. Bạn sẽ được xem trước các kỹ năng và xác nhận riêng trước khi lưu thành My Roadmap.'}
          </DialogDescription>
          {!recoveryAction && !appendAction && !composedOperatorSelection && !roadmapGoal.trim() && (
            <Alert>
              <AlertDescription>Bạn muốn học chủ đề nào? Hãy nhập một nghề nghiệp hoặc Skill công khai để chuẩn bị My Roadmap.</AlertDescription>
            </Alert>
          )}
          {requiresFreshPublicGoal && !composedOperatorSelection && (
            <Alert>
              <AlertDescription>Ảnh hoặc nguồn hội thoại đã chọn không được dùng để điền mục tiêu. Hãy nhập một mục tiêu nghề nghiệp hoặc Skill công khai mới để xem xét trước khi tiếp tục.</AlertDescription>
            </Alert>
          )}
          {composedOperatorSelection ? (
            <div className="my-3 grid gap-2 rounded-xl border border-border/70 bg-muted/10 p-3">
              <p className="text-xs font-medium text-foreground">Lộ trình đã chọn: {composedOperatorSelection.sourceTitle}</p>
              {composedOperatorSelection.operation === 'APPEND' && (
                <>
                  <label htmlFor="composed-append-target" className="text-xs font-medium text-foreground">My Roadmap cần cập nhật</label>
                  <select id="composed-append-target" value={composedAppendPlanId} disabled={busy || composedAppendPlansLoading}
                    onChange={event => setComposedAppendPlanId(event.target.value)}
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <option value="">Chọn My Roadmap</option>
                    {composedAppendPlans?.entries.map(plan => <option key={plan.id} value={plan.id}>{plan.title} · phiên bản {plan.revision}</option>)}
                  </select>
                  {composedAppendPlansLoading && <p role="status" className="text-xs text-muted-foreground">Đang tải My Roadmap…</p>}
                  {composedAppendPlansError && <div className="grid gap-2">
                    <p role="alert" className="text-xs text-destructive">{composedAppendPlansError}</p>
                    <Button type="button" size="sm" variant="outline" className="w-fit" disabled={composedAppendPlansLoading}
                      onClick={() => void loadComposedAppendTargets()}>Tải lại danh sách</Button>
                  </div>}
                  {composedAppendPlans && composedAppendPlans.entries.length < composedAppendPlans.total && !composedAppendPlansLoading && (
                    <Button type="button" size="sm" variant="link" className="w-fit px-0"
                      onClick={() => void loadComposedAppendTargets(composedAppendPlans.page + 1, true)}>Tải thêm My Roadmap</Button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 my-3">
              <label htmlFor="roadmap-goal-input" className="text-xs font-medium text-foreground">
                {appendAction ? 'Yêu cầu bạn đã gửi:' : 'Mục tiêu học tập của bạn:'}
              </label>
              <Textarea
                id="roadmap-goal-input"
                value={roadmapGoal}
                onChange={(e) => setRoadmapGoal(e.target.value)}
                placeholder="Ví dụ: Tôi muốn học lập trình Java Backend từ cơ bản đến nâng cao..."
                maxLength={4000}
                disabled={!!recoveryAction || !!appendAction}
                className="min-h-20"
              />
            </div>
          )}
          <div className="space-y-2 text-xs text-muted-foreground my-2">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={operatorConsent}
                onChange={event => setOperatorConsent(event.target.checked)}
                className="mt-0.5 rounded border-border"
              />
              <span>{recoveryAction
                ? 'Tôi đồng ý tiếp tục gửi mục tiêu đã hiển thị để khôi phục cùng yêu cầu lộ trình.'
                : composedOperatorSelection?.operation === 'APPEND'
                  ? `Tôi đồng ý dùng Skill ${composedOperatorSelection.sourceTitle} và My Roadmap đã chọn để chuẩn bị đề xuất; tôi sẽ kiểm tra và xác nhận riêng trước khi lưu.`
                  : composedOperatorSelection
                    ? `Tôi đồng ý dùng lộ trình công khai ${composedOperatorSelection.sourceTitle} để chuẩn bị đề xuất My Roadmap; tôi sẽ kiểm tra và xác nhận riêng trước khi lưu.`
                : appendAction
                  ? 'Tôi đồng ý dùng yêu cầu này để chuẩn bị đề xuất cập nhật My Roadmap. Tôi sẽ kiểm tra nội dung và xác nhận riêng trước khi lưu.'
                  : 'Tôi đồng ý dùng mục tiêu này để chuẩn bị đề xuất lộ trình. Tôi sẽ xem lại và xác nhận riêng trước khi lưu vào My Roadmap.'}</span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={consentVersion === versions}
                onChange={event => setConsentVersion(event.target.checked ? versions : '')}
                className="mt-0.5 rounded border-border"
              />
              <span>Tôi đồng ý với chính sách sử dụng dữ liệu của NexEdu AI. Không gửi mật khẩu hoặc thông tin riêng tư.</span>
            </label>
          </div>
          <DialogFooter className="mt-3">
            <Button variant="outline" size="sm" onClick={() => {
              setRoadmapDialogOpen(false); setRecoveryAction(null); setComposedOperatorSelection(null);
              setComposedAppendPlans(null); setComposedAppendPlanId(''); setComposedAppendPlansError('');
            }}>Hủy</Button>
            <Button
              size="sm"
              disabled={(!composedOperatorSelection && !roadmapGoal.trim()) || busy || !operatorConsent || !operatorCapabilities?.enabled
                || consentVersion !== versions || composedOperatorSelection?.operation === 'APPEND' && !composedAppendPlanId}
              loading={busy}
              onClick={() => composedOperatorSelection ? void handleSelectComposedOperatorAction()
                : appendAction ? void handlePrepareAppend() : void handlePrepareRoadmap(roadmapGoal, recoveryAction ?? undefined)}
            >
              <Sparkles className="size-4" /> {recoveryAction ? 'Khôi phục yêu cầu đã gửi'
                : composedOperatorSelection?.operation === 'APPEND' || appendAction ? 'Chuẩn bị cập nhật'
                  : composedOperatorSelection ? 'Chuẩn bị My Roadmap' : 'Bắt đầu chuẩn bị'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Simplified Consent Dialog */}
      <Dialog open={consentOpen} onOpenChange={setConsentOpen} aria-labelledby="companion-consent-title" aria-describedby="companion-consent-description">
        <DialogContent className="max-w-md">
          <DialogTitle id="companion-consent-title" className="text-base font-semibold">
            Bắt đầu trò chuyện với NexEdu AI
          </DialogTitle>
          <div id="companion-consent-description" className="my-3 space-y-2.5 text-sm leading-relaxed text-foreground/90">
            <p>
              NexEdu AI giúp bạn giải đáp kiến thức, khám phá tài nguyên học tập và chuẩn bị lộ trình phù hợp.
            </p>
            <p>
              Câu hỏi bạn gửi sẽ được xử lý bằng Google Gemini. AI có thể đưa ra thông tin chưa chính xác nên bạn cần kiểm tra những nội dung quan trọng.
            </p>
            {capabilities?.backupConsentProfile && <p>{capabilities.backupConsentProfile.disclosure}</p>}
            <p>
              Thông tin học tập riêng tư không được tự động gửi tới AI.
            </p>
          </div>

          {/* Expandable Privacy Section */}
          <div className="my-2 border-t border-border/40 pt-2">
            <button
              type="button"
              onClick={() => setPrivacyExpanded(prev => !prev)}
              className="flex items-center justify-between w-full py-1 text-xs font-medium text-primary hover:underline"
            >
              <span>Quyền riêng tư và cách sử dụng dữ liệu</span>
              <ChevronDown className={cn("size-3.5 transition-transform", privacyExpanded && "rotate-180")} />
            </button>

            {privacyExpanded && (
              <div className="mt-2 space-y-2 rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
                <p>
                  • <strong>Dữ liệu và đánh giá:</strong> Câu hỏi gửi đến AI được xử lý qua Google Gemini. Với các mô hình cơ bản của nhà cung cấp, Google có thể sử dụng dữ liệu để cải thiện sản phẩm và chuyên viên đánh giá có thể xem xét nội dung.
                </p>
                <p>
                  • <strong>Lưu trữ hội thoại:</strong> Nội dung cuộc trò chuyện được lưu trữ tạm thời tối đa 7 ngày để hỗ trợ quá trình học tập; metadata lưu tối đa 30 ngày.
                </p>
                <p>
                  • <strong>Quyền của bạn:</strong> Bạn có toàn quyền xóa lịch sử cuộc trò chuyện bất kỳ lúc nào qua nút &quot;Xóa hội thoại&quot;.
                </p>
                <p>
                  • <strong>Giới hạn an toàn:</strong> Không gửi mật khẩu, thông tin cá nhân định danh hoặc dữ liệu nhạy cảm.
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="mt-4 gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setConsentOpen(false)}>
              Để sau
            </Button>
            <Button size="sm" onClick={() => void send(true)} disabled={!capabilities?.enabled}>
              Đồng ý và tiếp tục
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => { setDeleteOpen(false); setDeleteTargetId(''); }}
        title="Xóa hội thoại này?"
        message="Câu hỏi và câu trả lời sẽ bị xóa, hội thoại này không thể nhận lượt mới. Các đề xuất My Roadmap đã xác nhận trước đó vẫn được lưu an toàn trong Lộ trình của tôi."
        variant="danger"
        confirmLabel="Xóa hội thoại"
        onConfirm={async () => {
          if (!deleteTargetId || busy || activeTurnPending || hasPending || actionPending || hasPendingFeedback) return false;
          const targetId = deleteTargetId;
          let result;
          try { result = await api(`/conversations/${targetId}`, { method: 'DELETE' }); }
          catch { throw new Error('Conversation deletion was not confirmed.'); }
          if (!alive.current) return false;
          if (!result.success) throw new Error('Conversation deletion was not confirmed.');
          setHistoryList(previous => previous.filter(item => item.id !== targetId));
          if (currentConversationId.current === targetId) {
            currentConversationId.current = '';
            turnPaginationConversation.current = '';
            setAcceptedTurnId(null);
            clearSelectedImage();
            setConversation(null);
            setConversationId('');
            setDraft('');
            setConsentVersion('');
            setHasPending(false); setActionPending(false); setPendingActionRecovery(false); setHasPendingFeedback(false);
            contextSelectionVersion.current += 1;
            setFeedbackTask(null); setSelectedContext(null); setContextEpoch(value => value + 1);
            pendingAction.current = null; pendingFeedback.current = null;
            pending.current = null;
            setPendingImageReplay(false);
            creationId.current = '';
            try { sessionStorage.removeItem(storageKey); } catch {}
            router.replace('/my-roadmaps/operator', { scroll: false });
          }
          setDeleteTargetId('');
          void loadHistory();
        }}
      />
    </PublicPageShell>
  );
}
