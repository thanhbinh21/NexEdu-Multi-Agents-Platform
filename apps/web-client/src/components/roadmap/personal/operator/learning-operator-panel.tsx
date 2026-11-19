'use client';

import { InferenceRecoveryStatus } from './inference-recovery-status';
import { agentBackupConsent, agentConsentVersion, moveOperatorSkill, readOperatorProposalDraft } from './learning-operator-state';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bot,
  CheckCircle2,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { ApiResponse, OperatorTaskView, OwnerEditOperationV1, PersonalRoadmapEditPreviewV1,
  PersonalRoadmapListEntry, PersonalRoadmapListResult, PersonalRoadmapResolutions, PersonalRoadmapView, RoadmapDataset,
  StartOperatorTaskInput } from '@lms/types';
import { operatorTaskListSchema } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { cn } from '@/lib/utils';
import { usePersonalActorId } from '../editor/personal-draft-provider';
import { useAppSelector } from '@/lib/redux/hooks';
import { useHydrated } from '@/hooks/use-hydrated';
import { PersonalRoadmapGraph } from '../learning/personal-roadmap-graph';
import { newPersonalCommandId, notifyPersonalRoadmapMutation, personalApi } from '../personal-client';
import { canComposeOperatorGoal, canConfirmOperatorTask, canEditOwnedRoadmap, canResumeOperatorTask, canSendOperatorFeedback, isOperatorAuthContextChanged, isOperatorTaskActive, operatorAutoPollDelay, operatorCommandErrorMessage, operatorCommandHasTask, operatorCommandRejectionMessage, operatorStorageKey, operatorTaskNeedsRecovery, operatorTraceSummary, operatorVisibleStatus, readOperatorRecovery, type OperatorCapabilities, type OperatorPendingCommand } from './learning-operator-state';
import { searchCareerCatalog } from '../catalog/personal-career-catalog-search';
import { useAgentWorkspaceDraft, type WorkspaceDraftContent } from './use-agent-workspace-draft';
import { AgentWorkspaceDraftStatus } from './agent-workspace-draft-status';
import { AgentWorkspaceNavigation } from './agent-workspace-navigation';

const statusLabels: Record<OperatorTaskView['status'] | 'UNKNOWN', string> = {
  QUEUED: 'Đang xếp hàng', RUNNING: 'Đang xử lý', WAITING_INPUT: 'Cần bạn bổ sung thông tin',
  WAITING_CONFIRMATION: 'Chờ bạn xác nhận', APPLY_QUEUED: 'Đã nhận xác nhận', VERIFYING: 'Đang kiểm tra kết quả',
  COMPLETED: 'Đã hoàn tất', PARTIAL: 'Cần kiểm tra kết quả', FAILED: 'Không thể hoàn tất', CANCELLED: 'Đã dừng', EXPIRED: 'Yêu cầu đã hết hạn',
  UNKNOWN: 'Chưa xác định kết quả',
};

const outcomeMessages: Record<string, string> = {
  CANCELLED: 'Yêu cầu đã được dừng theo thao tác của bạn.',
  NO_PROGRESS: 'Không tìm thấy thêm tiến triển phù hợp cho yêu cầu này.',
  OUTSIDE_SCOPE: 'Thao tác nằm ngoài phạm vi đã chọn. Hãy kiểm tra lại lộ trình và nội dung cần thay đổi trước khi chuẩn bị bản xem trước mới.',
  NO_MATCHING_SKILL: 'Chưa tìm thấy Skill công khai phù hợp. Bạn có thể diễn đạt cụ thể hơn hoặc thử một chủ đề công nghệ khác.',
  UNSUPPORTED_COVERAGE: 'Chưa thể chuẩn bị bản xem trước cho nội dung này. Hãy chọn phạm vi hẹp hơn hoặc tiếp tục quản lý My Roadmap thủ công.',
  ALREADY_PRESENT: 'Skill này đã có trong My Roadmap nên không có thay đổi nào được lưu. Bạn có thể chọn Skill khác.',
  TIMEOUT: 'Yêu cầu hết thời gian xử lý. Chưa có lộ trình nào được xác minh là đã lưu.',
  BUDGET_EXHAUSTED: 'Yêu cầu chạm giới hạn xử lý. Không có lộ trình nào được lưu.',
  INVALID_INPUT: 'Yêu cầu không hợp lệ. Hãy chỉnh mục tiêu rồi thử lại.',
  BUSY: 'Đang có yêu cầu xử lý. Mở mục Yêu cầu lộ trình đang có để tiếp tục.',
  QUOTA_EXCEEDED: 'Yêu cầu đã chạm giới hạn xử lý cho phép. Hãy kiểm tra trạng thái trước khi tiếp tục.',
  UNAVAILABLE: 'AI đang tạm thời chưa khả dụng. Chưa có xác nhận hoàn tất; bạn có thể quay lại sau để tiếp tục yêu cầu này.',
  CAPACITY_UNAVAILABLE: 'AI đang tạm thời chưa khả dụng. Chưa có xác nhận hoàn tất; bạn có thể quay lại sau để tiếp tục yêu cầu này.',
  PROVIDER_RATE_LIMITED: 'Lượt xử lý đang tạm giới hạn. Hãy kiểm tra trạng thái trước khi tiếp tục.',
  PROVIDER_TIMEOUT: 'Yêu cầu xử lý đã hết thời gian chờ. Hãy kiểm tra trạng thái; chưa thể xác minh kết quả đã lưu.',
  PROVIDER_NETWORK_ERROR: 'Không thể xử lý yêu cầu lúc này. Hãy kiểm tra trạng thái trước khi tiếp tục.',
  STALE_TASK: 'Yêu cầu đã thay đổi. Hãy tải trạng thái mới trước khi tiếp tục.',
  STALE_PROPOSAL: 'Đề xuất đã thay đổi. Hãy kiểm tra bản xem trước mới trước khi xác nhận.',
  UNKNOWN_OUTCOME: 'Chưa xác định được kết quả thao tác. Hãy kiểm tra trạng thái trước khi thử lại.',
  INTEGRITY_FAILURE: 'Không thể xác minh tính toàn vẹn của kết quả. Hãy kiểm tra trạng thái trước khi tiếp tục.',
};

type ActiveOperatorTask = { taskId: string; kind: string; status: string; revision: number; acceptedAt: string; updatedAt: string; expiresAt: string };

function ActiveOperatorTasks({ actorId, currentTaskId }: { actorId: string | null; currentTaskId: string }) {
  const [items, setItems] = useState<ActiveOperatorTask[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(actorId));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!actorId) return;
    const request = new AbortController();
    void personalApi<{ items: ActiveOperatorTask[]; nextCursor?: string }>(
      `/api/learning-operator/tasks?active=true${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      { signal: request.signal }, actorId,
    ).then(result => {
      if (request.signal.aborted) return;
      const parsed = result.success ? operatorTaskListSchema.safeParse(result.data) : null;
      if (!parsed?.success) { setError('Chưa tải được các yêu cầu đang xử lý.'); return; }
      setItems(previous => cursor ? [...previous, ...parsed.data.items.filter(item => !previous.some(row => row.taskId === item.taskId))] : parsed.data.items);
      setNextCursor(parsed.data.nextCursor ?? null);
      setError('');
    }).catch(() => { if (!request.signal.aborted) setError('Chưa tải được các yêu cầu đang xử lý.'); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [actorId, cursor]);

  if (!actorId) return null;
  return <Card aria-labelledby="active-operator-tasks-title" className="border-primary/15">
    <CardHeader className="pb-2"><CardTitle id="active-operator-tasks-title" className="text-base">Yêu cầu lộ trình đang có</CardTitle></CardHeader>
    <CardContent className="grid gap-3">
      {loading && <p role="status" className="text-sm text-muted-foreground">Đang tải yêu cầu…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!loading && !error && !items.length && <p className="text-sm text-muted-foreground">Bạn chưa có yêu cầu cần tiếp tục.</p>}
      {items.map(item => <div key={item.taskId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
        <div><p className="text-sm font-medium">{item.kind === 'GOAL_TO_SKILLS' ? 'Lập lộ trình học' : 'Yêu cầu trợ lý'}</p>
          <p className="text-xs text-muted-foreground">{statusLabels[item.status as keyof typeof statusLabels] ?? 'Cần kiểm tra trạng thái'}</p></div>
        <Button asChild size="sm" variant="outline" disabled={currentTaskId === item.taskId}>
          <Link href={`/my-roadmaps/operator?view=tasks&task=${encodeURIComponent(item.taskId)}`}>{currentTaskId === item.taskId ? 'Đang mở' : 'Tiếp tục yêu cầu'}</Link>
        </Button>
      </div>)}
      {nextCursor && <Button type="button" variant="ghost" size="sm" className="justify-self-start" disabled={loading}
        onClick={() => { setLoading(true); setCursor(nextCursor); }}>Tải yêu cầu cũ hơn</Button>}
    </CardContent>
  </Card>;
}

const SAMPLE_GOALS = [
  { label: 'Học SQL cơ bản đến nâng cao', goal: 'Tôi muốn học SQL từ cơ bản đến nâng cao để quản lý và truy vấn cơ sở dữ liệu quan hệ.' },
  { label: 'Lộ trình Python cho người mới', goal: 'Tôi muốn học lập trình Python từ con số 0 để phục vụ phân tích dữ liệu và phát triển phần mềm.' },
  { label: 'Frontend React & TypeScript', goal: 'Tôi muốn xây dựng nền tảng vững chắc về Frontend với React và TypeScript để ứng tuyển vị trí Web Developer.' },
  { label: 'Backend với Java Spring Boot', goal: 'Tôi muốn phát triển ứng dụng Backend chuyên nghiệp với Java, Spring Boot và RESTful API.' },
  { label: 'DevOps & Docker căn bản', goal: 'Tôi muốn tìm hiểu về văn hóa DevOps, container hóa ứng dụng với Docker và triển khai thực tế.' },
];

const editConfirmationLabels = {
  REMOVE_PLACEMENTS: 'Xác nhận xóa mục khỏi My Roadmap',
  RENAME_TITLE: 'Xác nhận đổi tên My Roadmap',
  REORDER_PLACEMENTS: 'Xác nhận sắp xếp lại mục',
};

function EditPreview({ edit, dataset, labels }: {
  edit: PersonalRoadmapEditPreviewV1; dataset: RoadmapDataset | null; labels: Record<string, string>;
}) {
  const operation = edit.operation;
  const removedLabels = operation.kind === 'REMOVE_PLACEMENTS' ? Object.fromEntries(operation.removedPlacements.map(row =>
    [row.placementId, dataset?.items.find(item => item.id === row.itemId)?.title ?? row.itemId])) : {};
  const label = (id: string) => labels[id] ?? removedLabels[id] ?? id;
  return <Alert variant={operation.kind === 'REMOVE_PLACEMENTS' ? 'warning' : 'info'}>
    <AlertTitle>{edit.title} · phiên bản {edit.revision}</AlertTitle>
    <AlertDescription className="flex flex-col gap-3">
      {operation.kind === 'RENAME_TITLE' && <p>Tên hiện tại: <strong>{operation.beforeTitle}</strong><br />Tên mới: <strong>{operation.afterTitle}</strong></p>}
      {operation.kind === 'REORDER_PLACEMENTS' && <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="text-left">Chỉ đổi thứ tự trong nhóm đã chọn; không chuyển nhóm hoặc thay điều kiện học.</caption>
          <thead><tr><th scope="col">Mục học</th><th scope="col">Trước</th><th scope="col">Sau</th></tr></thead>
          <tbody>{operation.after.map(row => <tr key={row.placementId}><th scope="row" className="font-medium">{label(row.placementId)}</th>
            <td>{(operation.before.find(before => before.placementId === row.placementId)?.order ?? row.order) + 1}</td><td>{row.order + 1}</td></tr>)}</tbody>
        </table>
      </div>}
      {operation.kind === 'REMOVE_PLACEMENTS' && <>
        <p>Chỉ xóa {operation.removedPlacements.length} mục dưới đây khỏi lộ trình này. Không có thao tác hoàn tác tự động.</p>
        <ul aria-label="Các mục sẽ bị xóa" className="flex flex-col gap-1">
          {operation.removedPlacements.map(row => <li key={row.placementId}>{label(row.placementId)} · vị trí {row.order + 1}</li>)}
        </ul>
        <details><summary className="cursor-pointer font-medium">Chi tiết tác động</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {operation.removedRelations.map(row => <li key={row.id}>Bỏ liên kết {label(row.fromPlacementId)} → {label(row.toPlacementId)}</li>)}
            {operation.removedChoiceCandidates.map(row => <li key={`${row.choiceSetId}:${row.candidateId}`}>Bỏ lựa chọn {row.candidateId} trong nhóm {row.choiceSetId}</li>)}
            {operation.archivedResourceSelections.map(row => <li key={row.selectionId}>Lưu trữ lựa chọn tài nguyên {row.resourceId} của {label(row.placementId)}</li>)}
            {operation.orderChanges.map(row => <li key={row.placementId}>{label(row.placementId)}: vị trí {row.beforeOrder + 1} → {row.afterOrder + 1}</li>)}
          </ul>
        </details>
        <p>Giữ tiến độ học, ghi chú và lịch sử tài nguyên. Con trỏ, mục bỏ qua và lựa chọn đã xóa sẽ không còn xuất hiện trong lộ trình đang học.</p>
      </>}
      {operation.noOp && <p role="status">Nội dung đã giống đề xuất. Không cần lưu thay đổi.</p>}
    </AlertDescription>
  </Alert>;
}

export function LearningOperatorPanel({ initialTaskId, dataset }: { initialTaskId?: string; dataset: RoadmapDataset | null }) {
  const actorId = usePersonalActorId();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const authReady = hydrated && !authLoading;
  if (!authReady) return <PublicPageShell><PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" /></PublicPageShell>;
  return <LearningOperatorPanelForActor key={actorId ?? 'guest'} actorId={actorId} initialTaskId={initialTaskId} dataset={dataset} />;
}

function LearningOperatorPanelForActor({ actorId, initialTaskId, dataset }: { actorId: string | null; initialTaskId?: string; dataset: RoadmapDataset | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [capabilities, setCapabilities] = useState<OperatorCapabilities | null>(null);
  const [taskId, setTaskId] = useState(initialTaskId ?? '');
  const [task, setTask] = useState<OperatorTaskView | null>(null);
  const [composer, setComposer] = useState('');
  const [skillQuery, setSkillQuery] = useState('');
  const [title, setTitle] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedSkillRoadmapIds, setSelectedSkillRoadmapIds] = useState<string[]>([]);
  const [acceptedConsentVersion, setAcceptedConsentVersion] = useState('');
  const consent = !!acceptedConsentVersion && acceptedConsentVersion === agentConsentVersion(capabilities);
  const [editFormManualOpen, setEditFormOpen] = useState<boolean | null>(null);
  const [ownedEditPlans, setOwnedEditPlans] = useState<PersonalRoadmapListEntry[]>([]);
  const [ownedEditPlansLoaded, setOwnedEditPlansLoaded] = useState(false);
  const [ownedEditPlanPage, setOwnedEditPlanPage] = useState(1);
  const [ownedEditPlansTotal, setOwnedEditPlansTotal] = useState(0);
  const [ownedEditPlan, setOwnedEditPlan] = useState<PersonalRoadmapView | null>(null);
  const [ownedEditPlanId, setOwnedEditPlanId] = useState('');
  const [ownedEditPlanLoading, setOwnedEditPlanLoading] = useState(false);
  const [ownedEditModeManual, setOwnedEditMode] = useState<OwnerEditOperationV1 | null | undefined>(undefined);
  const [ownedEditAssistedManual, setOwnedEditAssisted] = useState<boolean | undefined>(undefined);
  const [ownedEditGoal, setOwnedEditGoal] = useState('');
  const [ownedEditPlacementIds, setOwnedEditPlacementIds] = useState<string[]>([]);
  const [ownedEditTitle, setOwnedEditTitle] = useState('');
  const [ownedEditGroupId, setOwnedEditGroupId] = useState('');
  const [ownedEditOrder, setOwnedEditOrder] = useState<string[]>([]);
  const [ownedEditConsent, setOwnedEditConsent] = useState(false);
  const [ownedEditError, setOwnedEditError] = useState('');
  const [ownedEditLoading, setOwnedEditLoading] = useState(false);
  const [loading, setLoading] = useState(!!actorId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [commandError, setCommandError] = useState('');
  const [pending, setPending] = useState<OperatorPendingCommand | null>(null);
  const [capabilityRetry, setCapabilityRetry] = useState(0);
  const [requestRecoveryId, setRequestRecoveryId] = useState('');
  const [recoveryRetry, setRecoveryRetry] = useState(0);
  const [recoveryNotFound, setRecoveryNotFound] = useState(false);
  const [taskLookupTerminal, setTaskLookupTerminal] = useState(false);
  const [recoveryExhausted, setRecoveryExhausted] = useState(false);
  const [sessionChanged, setSessionChanged] = useState(false);
  const [activeIndexRevision, refreshActiveIndex] = useState(0);
  const taskIdRef = useRef(initialTaskId ?? '');
  const initialTaskIdRef = useRef(initialTaskId);
  const restoredProposalEdit = useRef<Extract<WorkspaceDraftContent, { mode: 'OPERATOR' }>['proposalEdit']>(undefined);
  const restoreWorkspaceDraft = useCallback((content: Extract<WorkspaceDraftContent, { mode: 'OPERATOR' }> | null) => {
    if (initialTaskIdRef.current && content?.taskId && content.taskId !== initialTaskIdRef.current) return;
    setComposer(content?.text ?? '');
    setSelectedSkillRoadmapIds(content?.selectedSkillRoadmapIds ?? []);
    restoredProposalEdit.current = content?.proposalEdit;
    const current = task;
    if (current?.proposal) {
      const edit = readOperatorProposalDraft(JSON.stringify(content?.proposalEdit ?? null), current);
      setTitle(edit?.title ?? current.proposal.title ?? '');
      setSelectedSkills(edit?.skillRoadmapIds ?? current.proposal.skillRoadmapIds);
    }
    if (content?.taskId && !initialTaskIdRef.current && !taskIdRef.current) {
      taskIdRef.current = content.taskId;
      setTaskId(content.taskId);
      router.replace(`/my-roadmaps/operator?view=tasks&task=${encodeURIComponent(content.taskId)}`);
    }
    if (content?.pendingSubmit?.requestId) setRequestRecoveryId(content.pendingSubmit.requestId);
  }, [router, task]);
  const workspaceDraft = useAgentWorkspaceDraft('OPERATOR', actorId, restoreWorkspaceDraft);
  const { save: saveWorkspaceDraft, status: workspaceDraftStatus } = workspaceDraft;
  const proposalEdit = useMemo(() => task?.status === 'WAITING_CONFIRMATION' && task.proposal && title.trim() && selectedSkills.length
    && (title !== task.proposal.title || selectedSkills.join('|') !== task.proposal.skillRoadmapIds.join('|'))
    ? { taskId: task.taskId, taskRevision: task.revision, operationId: task.proposal.operationId,
      proposalRevision: task.proposal.revision, title: title.trim(), skillRoadmapIds: selectedSkills } : undefined, [task, title, selectedSkills]);
  const workspaceProposalEdit = proposalEdit ?? (!task && workspaceDraft.view?.content?.mode === 'OPERATOR'
    ? workspaceDraft.view.content.proposalEdit : undefined);
  const workspaceContent = useMemo<Extract<WorkspaceDraftContent, { mode: 'OPERATOR' }>>(() => ({ mode: 'OPERATOR', text: composer,
    ...(selectedSkillRoadmapIds.length ? { selectedSkillRoadmapIds } : {}),
    ...(taskId ? { taskId } : {}),
    ...(workspaceProposalEdit ? { proposalEdit: workspaceProposalEdit } : {}),
    ...(requestRecoveryId && workspaceDraft.view?.content?.mode === 'OPERATOR' && workspaceDraft.view.content.pendingSubmit?.requestId === requestRecoveryId
      ? { pendingSubmit: workspaceDraft.view.content.pendingSubmit } : {}) }), [composer, selectedSkillRoadmapIds, taskId, requestRecoveryId, workspaceDraft.view, workspaceProposalEdit]);
  const workspaceContentChanged = !!workspaceDraft.loaded && JSON.stringify(workspaceContent) !== JSON.stringify(workspaceDraft.view?.content ?? null)
    && (!!workspaceContent.text || !!workspaceContent.taskId || !!workspaceContent.selectedSkillRoadmapIds?.length || !!workspaceContent.pendingSubmit);
  const beforeWorkspaceSwitch = useCallback(async () => {
    if (!workspaceContentChanged) return true;
    const saved = await saveWorkspaceDraft(workspaceContent);
    if (!saved) setCommandError('Chưa lưu được bản nháp. Hãy giải quyết trạng thái lưu trước khi chuyển chế độ.');
    return saved;
  }, [workspaceContentChanged, workspaceContent, saveWorkspaceDraft]);
  const generation = useRef(0);
  const actorRef = useRef(actorId);
  const sessionInvalidated = useRef(false);
  const notifiedReceipts = useRef(new Set<string>());
  const requests = useRef(new Set<AbortController>());
  const taskRef = useRef<OperatorTaskView | null>(null);
  const proposalRevisionRef = useRef('');
  const commandInFlight = useRef<string | null>(null);
  const pendingCommandRef = useRef<OperatorPendingCommand | null>(null);
  const recoveryPollRef = useRef({ taskId: '', attempts: 0 });
  const refreshInFlight = useRef(false);
  const editHandoffReadStarted = useRef(false);

  useEffect(() => {
    if (!workspaceContentChanged || ['conflict', 'saving', 'error'].includes(workspaceDraftStatus)) return;
    const timer = setTimeout(() => { void saveWorkspaceDraft(workspaceContent); }, 500);
    return () => clearTimeout(timer);
  }, [workspaceContentChanged, workspaceContent, workspaceDraftStatus, saveWorkspaceDraft]);

  const rememberTask = useCallback((id: string) => {
    setRequestRecoveryId(''); setRecoveryNotFound(false); setTaskLookupTerminal(false);
    taskIdRef.current = id;
    setTaskId(id);
    router.replace(`/my-roadmaps/operator?task=${encodeURIComponent(id)}`);
    if (!actorId) return;
    try { window.sessionStorage.setItem(operatorStorageKey(actorId), JSON.stringify({ taskId: id })); } catch { /* Task URL remains the durable recovery path. */ }
  }, [actorId, router]);

  const invalidateSession = useCallback(() => {
    if (sessionInvalidated.current) return;
    sessionInvalidated.current = true;
    generation.current += 1;
    for (const request of requests.current) request.abort();
    requests.current.clear();
    taskRef.current = null; taskIdRef.current = ''; pendingCommandRef.current = null;
    commandInFlight.current = null; proposalRevisionRef.current = '';
    setCapabilities(null); setTask(null); setTaskId(''); setComposer(''); setSelectedSkillRoadmapIds([]); setSkillQuery('');
    setTitle(''); setSelectedSkills([]); setPending(null); setAcceptedConsentVersion(''); setBusy(false);
    setError(''); setCommandError(''); setRequestRecoveryId(''); setRecoveryNotFound(false);
    setEditFormOpen(false); setOwnedEditPlans([]); setOwnedEditPlansLoaded(false); setOwnedEditPlansTotal(0);
    setOwnedEditPlan(null); setOwnedEditPlanId(''); setOwnedEditPlacementIds([]); setOwnedEditTitle('');
    setOwnedEditGroupId(''); setOwnedEditOrder([]); setOwnedEditConsent(false); setOwnedEditMode(undefined); setOwnedEditAssisted(undefined);
    setOwnedEditError(''); setOwnedEditLoading(false); setOwnedEditPlanLoading(false);
    setTaskLookupTerminal(false); setRecoveryExhausted(false); setLoading(false); setSessionChanged(true);
    router.replace('/my-roadmaps/operator?view=tasks');
  }, [router]);

  useEffect(() => {
    const actorRequests = requests.current;
    return () => {
      generation.current += 1;
      for (const request of actorRequests) request.abort();
      actorRequests.clear();
    };
  }, []);

  useEffect(() => {
    initialTaskIdRef.current = initialTaskId;
    const nextTaskId = initialTaskId ?? '';
    if (nextTaskId !== taskIdRef.current) {
      taskIdRef.current = nextTaskId;
      taskRef.current = null;
      proposalRevisionRef.current = '';
      pendingCommandRef.current = null;
      commandInFlight.current = null;
      setTask(null); setPending(null); setCommandError(''); setError(''); setComposer(''); setSelectedSkillRoadmapIds([]); setTitle(''); setSelectedSkills([]); setSkillQuery(''); setTaskLookupTerminal(false); setRequestRecoveryId(''); setRecoveryNotFound(false);
      setRecoveryExhausted(false); recoveryPollRef.current = { taskId: nextTaskId, attempts: 0 };
      setTaskId(nextTaskId); setLoading(!!nextTaskId);
    }
  }, [initialTaskId]);

  useEffect(() => {
    if (!actorId) return;
    const actor = actorId;
    const run = generation.current;
    const request = new AbortController();
    const capabilityRequests = requests.current;
    capabilityRequests.add(request);
    let active = true;
    void personalApi<OperatorCapabilities>('/api/learning-operator/capabilities', { signal: request.signal }, actor).then((result) => {
      if (!active || actorRef.current !== actor || generation.current !== run) return;
      if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
      if (result.success && result.data) {
        setCapabilities(result.data);
        if (!initialTaskIdRef.current && !taskIdRef.current) {
          try {
            const key = operatorStorageKey(actor);
            const raw = window.sessionStorage.getItem(key);
            const recovered = readOperatorRecovery(raw);
            if (raw && !recovered) window.sessionStorage.removeItem(key);
            if (recovered?.taskId) { taskIdRef.current = recovered.taskId; setTaskId(recovered.taskId); router.replace(`/my-roadmaps/operator?task=${encodeURIComponent(recovered.taskId)}`); }
            else if (recovered?.requestId) { setRequestRecoveryId(recovered.requestId); setRecoveryNotFound(false); }
          } catch { /* URL recovery remains available when session storage is blocked. */ }
        }
        setError('');
      } else { setCapabilities(null); setError('Không tải được quyền sử dụng. Hãy thử lại sau.'); }
      setLoading(false);
    }).catch(() => { if (active && actorRef.current === actor && generation.current === run) { setError('Không tải được trạng thái trợ lý.'); setLoading(false); } }).finally(() => capabilityRequests.delete(request));
    return () => { active = false; request.abort(); capabilityRequests.delete(request); };
  }, [actorId, capabilityRetry, router, invalidateSession]);

  function retryCapabilities() {
    setLoading(true);
    setCapabilityRetry((count) => count + 1);
  }

  const applyTaskView = useCallback((view: OperatorTaskView) => {
    if (view.taskId !== taskIdRef.current) return;
    const current = taskRef.current;
    if (current?.taskId === view.taskId && view.revision < current.revision) return;
    taskRef.current = view;
    setTask(view);
    const proposalKey = view.proposal ? `${view.revision}:${view.proposal.operationId}:${view.proposal.revision}` : '';
    if (proposalKey !== proposalRevisionRef.current) {
      proposalRevisionRef.current = proposalKey;
      const edit = restoredProposalEdit.current;
      const draft = edit?.taskId === view.taskId ? readOperatorProposalDraft(JSON.stringify(edit), view) : null;
      restoredProposalEdit.current = undefined;
      setTitle(draft?.title ?? view.proposal?.title ?? '');
      setSelectedSkills(draft?.skillRoadmapIds ?? view.proposal?.skillRoadmapIds ?? []);
    }
    const expectedRevision = pendingCommandRef.current?.body.expectedTaskRevision;
    if (typeof expectedRevision === 'number' && view.revision > expectedRevision) {
      pendingCommandRef.current = null;
      setPending(null);
      setCommandError('');
    }
    if (!isOperatorTaskActive(view) && !operatorTaskNeedsRecovery(view)) {
      pendingCommandRef.current = null;
      setPending(null);
    }
  }, []);

  const loadTask = useCallback(async (actor: string, id: string, run: number, signal?: AbortSignal): Promise<boolean> => {
    const request = new AbortController();
    const abort = () => request.abort();
    signal?.addEventListener('abort', abort, { once: true });
    requests.current.add(request);
    let result: ApiResponse<OperatorTaskView>;
    try {
      result = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks/${encodeURIComponent(id)}`, { signal: request.signal }, actor);
    } finally {
      signal?.removeEventListener('abort', abort);
      requests.current.delete(request);
    }
    if (signal?.aborted) return false;
    if (actorRef.current !== actor || generation.current !== run) return false;
    if (id !== taskIdRef.current) return false;
    if (isOperatorAuthContextChanged(result)) { invalidateSession(); return false; }
    if (!result.success || !result.data) {
      setError(operatorCommandErrorMessage(result.code, result.data)); setLoading(false);
      setTaskLookupTerminal(result.code === 403 || result.code === 404);
      return false;
    }
    setTaskLookupTerminal(false);
    applyTaskView(result.data); setError(''); setLoading(false);
    return true;
  }, [applyTaskView, invalidateSession]);

  const refreshTask = useCallback(async () => {
    if (!actorId || !taskId || refreshInFlight.current || commandInFlight.current || sessionInvalidated.current) return;
    const actor = actorId;
    const id = taskId;
    const run = generation.current;
    refreshInFlight.current = true;
    setLoading(true);
    try { await loadTask(actor, id, run); }
    finally { refreshInFlight.current = false; setLoading(false); }
  }, [actorId, taskId, loadTask]);

  useEffect(() => {
    if (!actorId || !taskId || taskLookupTerminal || recoveryExhausted) return;
    const actor = actorId;
    const run = generation.current;
    let timer: ReturnType<typeof setTimeout>;
    let currentRequest: AbortController | null = null;
    let attempt = 0;
    let failedReads = 0;
    let active = true;
    if (recoveryPollRef.current.taskId !== taskId) recoveryPollRef.current = { taskId, attempts: 0 };
    const loadedTask = taskRef.current;
    const waitingForInput = !!loadedTask && !operatorTaskNeedsRecovery(loadedTask)
      && (loadedTask.status === 'WAITING_INPUT' || loadedTask.status === 'WAITING_CONFIRMATION');
    if (waitingForInput) {
      const onWake = () => { if (document.visibilityState === 'visible') void refreshTask(); };
      window.addEventListener('focus', onWake);
      document.addEventListener('visibilitychange', onWake);
      return () => { active = false; window.removeEventListener('focus', onWake); document.removeEventListener('visibilitychange', onWake); };
    }
    const poll = async () => {
      if (!active || document.visibilityState !== 'visible') { timer = setTimeout(poll, 1000); return; }
      currentRequest = new AbortController();
      const readSucceeded = await loadTask(actor, taskId, run, currentRequest.signal);
      currentRequest = null;
      if (!active || actorRef.current !== actor || generation.current !== run) return;
      failedReads = readSucceeded ? 0 : failedReads + 1;
      const current = taskRef.current;
      const readbackUnresolved = current ? operatorTaskNeedsRecovery(current) : false;
      if (current && !isOperatorTaskActive(current) && !readbackUnresolved) return;
      if (readbackUnresolved) {
        recoveryPollRef.current.attempts += 1;
        if (recoveryPollRef.current.attempts >= 10) { setRecoveryExhausted(true); return; }
      } else if (current) {
        recoveryPollRef.current.attempts = 0;
        setRecoveryExhausted(false);
      }
      const delay = readbackUnresolved ? 15_000 : operatorAutoPollDelay(current, attempt++, failedReads);
      if (delay !== null) timer = setTimeout(poll, delay);
    };
    if (!loadedTask) void poll();
    else {
      const delay = operatorAutoPollDelay(loadedTask, 0);
      if (delay !== null) timer = setTimeout(poll, delay);
    }
    return () => { active = false; clearTimeout(timer); currentRequest?.abort(); };
  }, [actorId, taskId, loadTask, refreshTask, task?.status, taskLookupTerminal, recoveryExhausted]);

  useEffect(() => {
    if (!actorId || !requestRecoveryId || taskId || recoveryNotFound) return;
    const actor = actorId;
    const run = generation.current;
    const request = new AbortController();
    const recoveryRequests = requests.current;
    recoveryRequests.add(request);
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lookup = async (attempt: number) => {
      if (!active) return;
      if (attempt > 0) await new Promise<void>((resolve) => { timer = setTimeout(resolve, Math.min(4000, 1000 * 2 ** (attempt - 1))); });
      if (!active) return;
      const result = await personalApi<OperatorTaskView>(`/api/learning-operator/tasks?requestId=${encodeURIComponent(requestRecoveryId)}`, { signal: request.signal }, actor);
      if (!active || actorRef.current !== actor || generation.current !== run) return;
      if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
      if (result.success && result.data) {
        setRequestRecoveryId(''); setRecoveryNotFound(false);
        rememberTask(result.data.taskId);
        applyTaskView(result.data);
        setError(''); setLoading(false);
        return;
      }
      if (result.code === 404) {
        setRecoveryNotFound(true); setLoading(false);
        return;
      }
      if (result.code === 403 || attempt >= 3) {
        setError(result.code === 403 ? 'Không thể khôi phục yêu cầu với tài khoản hiện tại.' : 'Chưa thể kiểm tra yêu cầu đã gửi. Hãy thử lại hoặc tạo yêu cầu mới.');
        setLoading(false);
        return;
      }
      return lookup(attempt + 1);
    };
    void lookup(0).catch(() => {
      if (active && actorRef.current === actor && generation.current === run) { setError('Chưa thể kiểm tra yêu cầu đã gửi. Hãy thử lại hoặc tạo yêu cầu mới.'); setLoading(false); }
    }).finally(() => recoveryRequests.delete(request));
    return () => { active = false; if (timer) clearTimeout(timer); request.abort(); recoveryRequests.delete(request); };
  }, [actorId, requestRecoveryId, recoveryRetry, taskId, recoveryNotFound, applyTaskView, rememberTask, invalidateSession]);

  function startAnotherTask() {
    if (actorId) {
      try { window.sessionStorage.removeItem(operatorStorageKey(actorId)); } catch { /* URL is still cleared below. */ }
    }
    taskIdRef.current = '';
    taskRef.current = null;
    pendingCommandRef.current = null;
    proposalRevisionRef.current = '';
    setTaskId(''); setTask(null); setPending(null); setError(''); setCommandError(''); setRequestRecoveryId(''); setRecoveryNotFound(false); setTaskLookupTerminal(false); setRecoveryExhausted(false);
    setComposer(''); setTitle(''); setSelectedSkills([]); setSelectedSkillRoadmapIds([]); setSkillQuery(''); setAcceptedConsentVersion('');
    router.replace('/my-roadmaps/operator?view=tasks');
  }

  async function send(command: OperatorPendingCommand, actor: string, run: number) {
    if (sessionInvalidated.current) return;
    if (commandInFlight.current) return;
    if (pendingCommandRef.current && pendingCommandRef.current !== command && !command.path.endsWith('/cancel')) return;
    const requestId = typeof command.body.requestId === 'string' ? command.body.requestId : '';
    const clearAcceptedDraft = () => {
      if (command.submittedDraft !== undefined) setComposer(current => {
        if (current !== command.submittedDraft) return current;
        if (command.path === '/api/learning-operator/tasks') setSelectedSkillRoadmapIds([]);
        return '';
      });
    };
    commandInFlight.current = requestId || 'command';
    pendingCommandRef.current = command;
    setBusy(true); setError(''); setCommandError(''); setPending(command);
    const request = new AbortController();
    requests.current.add(request);
    const result = await personalApi<OperatorTaskView | { taskId: string; revision: number; status: string }>(command.path, { method: 'POST', body: JSON.stringify(command.body), signal: request.signal }, actor);
    requests.current.delete(request);
    if (commandInFlight.current === (requestId || 'command')) commandInFlight.current = null;
    if (actorRef.current !== actor || generation.current !== run) return;
    if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
    setBusy(false);
    if (!result.success || !result.data) {
      if (result.data && typeof result.data === 'object' && 'reason' in result.data && result.data.reason === 'BUSY') {
        refreshActiveIndex(count => count + 1);
      }
      const rejection = operatorCommandRejectionMessage(result.code, result.data);
      if (!rejection) { setCommandError(operatorCommandErrorMessage(result.code, result.data)); return; }
      pendingCommandRef.current = null; setPending(null); setCommandError(rejection);
      if (command.path === '/api/learning-operator/tasks' && requestId) {
        try {
          const key = operatorStorageKey(actor);
          if (readOperatorRecovery(window.sessionStorage.getItem(key))?.requestId === requestId) window.sessionStorage.removeItem(key);
        } catch { /* A definitive rejection does not need request-id recovery. */ }
      }
      if (taskIdRef.current) void loadTask(actor, taskIdRef.current, run);
      return;
    }
    pendingCommandRef.current = null; setPending(null);
    const data = result.data;
    if (command.path === '/api/learning-operator/tasks' && requestId) void workspaceDraft.clear(workspaceDraft.editVersion, requestId);
    if (command.path.endsWith('/messages') || command.path === '/api/learning-operator/tasks') clearAcceptedDraft();
    if (!operatorCommandHasTask(data)) {
      if (command.path.endsWith('/messages')) {
        void loadTask(actor, data.taskId, run);
        return;
      }
      rememberTask(data.taskId);
      taskRef.current = null; setTask(null);
      void loadTask(actor, data.taskId, run);
      return;
    }
    if (command.path === '/api/learning-operator/tasks') rememberTask(data.taskId);
    applyTaskView(data);
    void loadTask(actor, data.taskId, run);
  }

  function command(path: string, body: Record<string, unknown>, submittedDraft?: string) {
    if (!actorId) return;
    void send({ path, body, ...(submittedDraft === undefined ? {} : { submittedDraft }) }, actorId, generation.current);
  }

  async function startGoal() {
    if (sessionInvalidated.current || !actorId || !capabilities || !composer.trim() || !consent) return;
    if (!capabilities.termsVersion) { setCommandError('Chưa có phiên bản đồng ý hợp lệ cho cấu hình hiện tại.'); return; }
    const requestId = newPersonalCommandId();
    const body: StartOperatorTaskInput = {
      requestId, kind: 'GOAL_TO_SKILLS', goal: composer.trim(),
      ...(selectedSkillRoadmapIds.length ? { selectedSkillRoadmapIds } : {}),
      consent: { accepted: true, profileVersion: capabilities.profileVersion, termsVersion: capabilities.termsVersion },
      ...(agentBackupConsent(capabilities, acceptedConsentVersion)
        ? { backupConsent: agentBackupConsent(capabilities, acceptedConsentVersion) } : {}),
    };
    const draftSaved = await workspaceDraft.save({ ...workspaceContent, text: composer.trim(), pendingSubmit: { requestId } });
    if (!draftSaved) { setCommandError('Chưa lưu được mã khôi phục yêu cầu. Hãy thử lưu bản nháp rồi gửi lại.'); return; }
    try { window.sessionStorage.setItem(operatorStorageKey(actorId), JSON.stringify({ requestId: body.requestId })); } catch { /* The requestId remains in memory and can be retried while this tab stays open. */ }
    await send({ path: '/api/learning-operator/tasks', body: body as unknown as Record<string, unknown>, submittedDraft: composer }, actorId, generation.current);
  }

  const loadOwnedEditPlans = useCallback(async (page = 1, append = false) => {
    if (!actorId || ownedEditLoading || sessionInvalidated.current) return;
    const actor = actorId;
    const run = generation.current;
    const request = new AbortController();
    requests.current.add(request);
    editHandoffReadStarted.current = true;
    setOwnedEditLoading(true);
    setOwnedEditError('');
    try {
      const result = await personalApi<PersonalRoadmapListResult>(`/api/my-roadmaps?status=ACTIVE&page=${page}&pageSize=50`, { signal: request.signal }, actor);
      if (actorRef.current !== actor || generation.current !== run || sessionInvalidated.current) return;
      if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
      if (!result.success || !result.data || !Array.isArray(result.data.entries)) {
        setOwnedEditPlansLoaded(false);
        setOwnedEditError('Không tải được danh sách My Roadmap. Hãy thử tải lại.');
        return;
      }
      const entries = result.data.entries.filter(entry => entry.status === 'ACTIVE');
      setOwnedEditPlans(current => append ? [...current, ...entries.filter(entry => !current.some(row => row.id === entry.id))] : entries);
      setOwnedEditPlansLoaded(true);
      setOwnedEditPlanPage(result.data.page);
      setOwnedEditPlansTotal(result.data.total);
    } catch {
      if (actorRef.current === actor && generation.current === run && !sessionInvalidated.current) {
        setOwnedEditPlansLoaded(false); setOwnedEditError('Không tải được danh sách My Roadmap. Hãy thử tải lại.');
      }
    } finally {
      requests.current.delete(request);
      if (generation.current === run && !sessionInvalidated.current) setOwnedEditLoading(false);
    }
  }, [actorId, ownedEditLoading, invalidateSession]);

  const editRequested = searchParams.get('edit') === '1' && searchParams.get('view') === 'tasks'
    && canEditOwnedRoadmap(capabilities);
  const assistedEditRequested = searchParams.get('assisted') === '1';
  const requestedEditMode = searchParams.get('operation');
  const requestedValidEditMode: OwnerEditOperationV1 | null = editRequested && !initialTaskId
    && (requestedEditMode === 'REMOVE_PLACEMENTS' || requestedEditMode === 'RENAME_TITLE' || requestedEditMode === 'REORDER_PLACEMENTS')
    ? requestedEditMode : null;
  const editFormOpen = editFormManualOpen ?? (editRequested && !initialTaskId);
  const ownedEditMode = ownedEditModeManual !== undefined ? ownedEditModeManual : requestedValidEditMode;
  const ownedEditAssisted = ownedEditAssistedManual ?? (editRequested && !initialTaskId && assistedEditRequested);
  useEffect(() => {
    if (!editRequested || initialTaskId) return;
    if (actorId && !editHandoffReadStarted.current) void loadOwnedEditPlans();
  }, [actorId, editRequested, initialTaskId, loadOwnedEditPlans]);

  async function loadOwnedEditPlan(planId: string) {
    if (!actorId || !planId || sessionInvalidated.current) { setOwnedEditPlan(null); return; }
    const actor = actorId;
    const run = generation.current;
    const request = new AbortController();
    requests.current.add(request);
    setOwnedEditPlanId(planId);
    setOwnedEditPlan(null);
    setOwnedEditPlacementIds([]);
    setOwnedEditLoading(true);
    setOwnedEditPlanLoading(true);
    setOwnedEditError('');
    try {
      const result = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, { signal: request.signal }, actor);
      if (actorRef.current !== actor || generation.current !== run || sessionInvalidated.current) return;
      if (isOperatorAuthContextChanged(result)) { invalidateSession(); return; }
      if (!result.success || !result.data || result.data.id !== planId || result.data.status !== 'ACTIVE'
        || !Number.isSafeInteger(result.data.revision) || result.data.revision < 1) {
        setOwnedEditPlansLoaded(false);
        setOwnedEditError('My Roadmap đã thay đổi hoặc không còn khả dụng. Tải lại danh sách để chọn lại.');
        return;
      }
      const data = result.data;
      setOwnedEditPlan(data);
      setOwnedEditTitle(data.title);
      const group = data.document.groups.find(row => data.document.placements.some(placement => placement.groupId === row.id));
      setOwnedEditGroupId(group?.id ?? '');
      setOwnedEditOrder(group ? data.document.placements.filter(placement => placement.groupId === group.id)
        .sort((left, right) => left.order - right.order).map(placement => placement.id) : []);
    } catch {
      if (actorRef.current === actor && generation.current === run && !sessionInvalidated.current) {
        setOwnedEditPlansLoaded(false); setOwnedEditError('Không tải được My Roadmap đã chọn. Hãy thử tải lại danh sách.');
      }
    } finally {
      requests.current.delete(request);
      if (generation.current === run && !sessionInvalidated.current) { setOwnedEditPlanLoading(false); setOwnedEditLoading(false); }
    }
  }

  async function startOwnedRoadmapEdit() {
    if (sessionInvalidated.current || !actorId || !capabilities?.enabled || !capabilities.termsVersion || !capabilities.profileVersion
      || !ownedEditMode || !ownedEditPlan || ownedEditPlan.id !== ownedEditPlanId || !ownedEditConsent || busy || pending) return;
    if (ownedEditAssisted && ownedEditGoal.trim().length < 2) return;
    if (!ownedEditAssisted && (ownedEditMode === 'REMOVE_PLACEMENTS' && !ownedEditPlacementIds.length
      || ownedEditMode === 'RENAME_TITLE' && !ownedEditTitle.trim()
      || ownedEditMode === 'REORDER_PLACEMENTS' && !ownedEditOrder.length)) return;
    const consent = { accepted: true as const, profileVersion: capabilities.profileVersion, termsVersion: capabilities.termsVersion };
    const common = { requestId: newPersonalCommandId(), kind: 'EDIT_OWNED_ROADMAP' as const,
      operations: [ownedEditMode], consent };
    let body: StartOperatorTaskInput;
    if (ownedEditAssisted) {
      body = { ...common, goal: ownedEditGoal.trim(), target: { planId: ownedEditPlan.id, expectedRevision: ownedEditPlan.revision } };
    } else if (ownedEditMode === 'REMOVE_PLACEMENTS') {
      body = { ...common, recipe: { mode: ownedEditMode, planId: ownedEditPlan.id, expectedRevision: ownedEditPlan.revision,
        placementIds: ownedEditPlacementIds } };
    } else if (ownedEditMode === 'RENAME_TITLE') {
      body = { ...common, recipe: { mode: ownedEditMode, planId: ownedEditPlan.id, expectedRevision: ownedEditPlan.revision,
        title: ownedEditTitle.trim() } };
    } else {
      body = { ...common, recipe: { mode: ownedEditMode, planId: ownedEditPlan.id, expectedRevision: ownedEditPlan.revision,
        groupId: ownedEditGroupId, placementIdsInOrder: ownedEditOrder } };
    }
    try { window.sessionStorage.setItem(operatorStorageKey(actorId), JSON.stringify({ requestId: body.requestId })); }
    catch { /* The request id stays in the in-memory command for recovery. */ }
    await send({ path: '/api/learning-operator/tasks', body: body as unknown as Record<string, unknown> }, actorId, generation.current);
  }

  function ownedEditPlacementLabel(placementId: string, index?: number) {
    const placement = ownedEditPlan?.document.placements.find(row => row.id === placementId);
    if (!placement || !ownedEditPlan) return placementId;
    const groupTitle = ownedEditPlan.document.groups.find(group => group.id === placement.groupId)?.title ?? 'Nhóm đã chọn';
    const ref = placement.ref;
    const itemTitle = ref.kind === 'CANONICAL'
      ? dataset?.items.find(item => item.id === ref.itemId)?.title ?? (placement.context || ref.itemId)
      : ownedEditPlan.document.privateItems.find(item => item.id === ref.privateItemId)?.title ?? (placement.context || 'Mục cá nhân');
    return `${itemTitle} · ${groupTitle} · vị trí ${(index ?? placement.order) + 1}`;
  }

  function moveOwnedEditPlacement(index: number, direction: -1 | 1) {
    setOwnedEditOrder(current => moveOperatorSkill(current, index, direction));
  }

  function editProposal(nextTitle: string, skillRoadmapIds: string[]) {
    if (!actorId || !task?.proposal || actorRef.current !== actorId || sessionInvalidated.current) return;
    setTitle(nextTitle);
    setSelectedSkills(skillRoadmapIds);
    workspaceDraft.markEdited();
  }

  function sendMessage() {
    if (!actorId || !task || !composer.trim() || !canSendOperatorFeedback(task) || proposalEdited) return;
    command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/messages`, {
      requestId: newPersonalCommandId(), expectedTaskRevision: task.revision, text: composer.trim(),
    }, composer);
  }

  function reviseProposal() {
    if (!actorId || !task || !task.proposal) return;
    const body = { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision,
      ...(title.trim() !== task.proposal.title ? { title: title.trim() } : {}),
      ...(selectedSkills.join('|') !== task.proposal.skillRoadmapIds.join('|') ? { skillRoadmapIds: selectedSkills } : {}) };
    if (Object.keys(body).length <= 2) return;
    command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/proposal`, body);
  }

  const retry = () => { if (actorId && pendingCommandRef.current) void send(pendingCommandRef.current, actorId, generation.current); };
  const outcome = task?.outcome;
  const completeReadback = outcome && 'kind' in outcome && typeof outcome.kind === 'string' && outcome.kind === 'COMPLETE';
  const verifiedApplied = outcome && 'kind' in outcome && typeof outcome.kind === 'string'
    && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(outcome.kind);
  const planId = outcome && 'planId' in outcome && typeof outcome.planId === 'string' ? outcome.planId : undefined;
  const outcomeLabel = outcome && 'kind' in outcome && typeof outcome.kind === 'string'
    ? outcome.kind : outcome && 'reason' in outcome && typeof outcome.reason === 'string' ? outcome.reason : '';
  const outcomeMessage = outcomeMessages[outcomeLabel.toUpperCase()] ?? (outcomeLabel ? 'Yêu cầu đã kết thúc mà chưa có lộ trình nào được xác minh là đã lưu.' : 'Kiểm tra trạng thái trước khi tiếp tục.');
  const documentData = task?.proposal?.document;
  const proposalEdited = !!task?.proposal && (title.trim() !== (task.proposal.title ?? '')
    || selectedSkills.join('|') !== task.proposal.skillRoadmapIds.join('|'));
  const canEditProposal = task?.status === 'WAITING_CONFIRMATION' && capabilities?.enabled && !busy && !pending && !taskLookupTerminal;
  const skillResults = useMemo(() => dataset && capabilities
    ? searchCareerCatalog(dataset, skillQuery, 8, { includeItems: false }) : [],
  [dataset, capabilities, skillQuery]);
  const selectedSkillLabels = new Map((dataset?.roadmaps ?? []).map((roadmap) => [roadmap.id, roadmap.title]));
  const previewLabels = Object.fromEntries((documentData?.placements ?? []).map((placement) => {
    const ref = placement.ref;
    return [placement.id, ref.kind === 'CANONICAL'
      ? dataset?.items.find((item) => item.id === ref.itemId)?.title ?? placement.context
      : documentData?.privateItems.find((item) => item.id === ref.privateItemId)?.title ?? placement.context];
  }));
  const previewResolutions: PersonalRoadmapResolutions[] = [...new Set((documentData?.placements ?? []).flatMap((placement) => placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []))]
    .map((itemId) => { const item = dataset?.items.find((candidate) => candidate.id === itemId); return item ? { itemId, state: 'AVAILABLE', title: item.title } : { itemId, state: 'UNAVAILABLE' }; });
  const previewCatalogComplete = !!dataset
    && !!task?.proposal
    && [...task.proposal.skillRoadmapIds, ...selectedSkills].every((id) => dataset.roadmaps.some((roadmap) => roadmap.id === id && (roadmap.status === 'SUPPORTED' || roadmap.status === 'PREVIEW')))
    && previewResolutions.every((resolution) => resolution.state === 'AVAILABLE');

  function openPreviewItem(placementId: string) {
    const placement = documentData?.placements.find((item) => item.id === placementId);
    const ref = placement?.ref;
    if (!placement || !ref || ref.kind !== 'CANONICAL') return;
    const roadmap = (dataset?.roadmaps ?? []).find((candidate) => task?.proposal?.skillRoadmapIds.includes(candidate.id)
      && candidate.placements.some((item) => item.itemId === ref.itemId))
      ?? (dataset?.roadmaps ?? []).find((candidate) => candidate.placements.some((item) => item.itemId === ref.itemId));
    window.open(roadmap
      ? `/roadmaps/${encodeURIComponent(roadmap.slug)}/items/${encodeURIComponent(ref.itemId)}`
      : '/roadmaps', '_blank', 'noopener,noreferrer');
  }

  useEffect(() => {
    if (!actorId || !task?.proposal || !verifiedApplied) return;
    const verifiedPlanId = planId ?? task.proposal.archive?.planId;
    const kind = 'lifecycle';
    if (!verifiedPlanId) return;
    const key = `${actorId}:${task.proposal.operationId}:${task.proposal.revision}`;
    if (notifiedReceipts.current.has(key)) return;
    notifiedReceipts.current.add(key);
    notifyPersonalRoadmapMutation(actorId, { kind, planId: verifiedPlanId });
  }, [actorId, task, verifiedApplied, planId]);

  const isOutsideScope = outcomeLabel.toUpperCase() === 'OUTSIDE_SCOPE';

  if (sessionChanged) return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8 min-h-[calc(100vh-14rem)]"><PublicState variant="error" title="Phiên đăng nhập đã thay đổi" description="Đã ẩn dữ liệu của phiên cũ và dừng gửi thao tác từ trang này. Yêu cầu đã gửi có thể vẫn đang được máy chủ xử lý; tải lại trang để tiếp tục với tài khoản hiện tại." action={<Button onClick={() => window.location.reload()}>Tải lại trang</Button>} /></PublicPageShell>;

  return (
    <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8 min-h-[calc(100vh-14rem)]">
      <PublicPageHeader
        eyebrow="Trợ lý học tập AI NexEdu"
        title="Cùng xây dựng lộ trình học"
        description="Trao đổi với trợ lý để khám phá Skill công khai, xem trước lộ trình và điều chỉnh bằng tin nhắn."
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="rounded-xl">
              <Link href="/my-roadmaps">Lộ trình của tôi</Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="rounded-xl">
              <Link href="/roadmaps">Khám phá catalog</Link>
            </Button>
          </div>
        }
      />
      <AgentWorkspaceNavigation mode="OPERATOR" onBeforeSwitch={beforeWorkspaceSwitch} />
      <ActiveOperatorTasks key={activeIndexRevision} actorId={actorId} currentTaskId={taskId} />
      {loading && !capabilities && !taskId && !requestRecoveryId ? (
        <PublicState variant="loading" title="Đang kiểm tra quyền sử dụng" />
      ) : !actorId ? (
        <PublicState
          variant="error"
          title="Cần đăng nhập"
          description="Đăng nhập để tạo và lưu lộ trình cá nhân."
          action={
            <Button asChild className="rounded-xl font-bold shadow-md shadow-primary/20">
              <Link href={`/login?returnTo=${encodeURIComponent(taskId ? `/my-roadmaps/operator?task=${taskId}` : '/my-roadmaps/operator')}`}>
                Đăng nhập
              </Link>
            </Button>
          }
        />
      ) : error && !capabilities && !taskId && !requestRecoveryId ? (
        <PublicState
          variant="error"
          title="Chưa tải được trạng thái"
          description={error}
          action={<Button variant="outline" onClick={retryCapabilities}>Tải lại</Button>}
        />
      ) : !capabilities?.enabled && !taskId && !requestRecoveryId ? (
        <Card>
          <CardHeader><CardTitle>Trợ lý chưa thể lập lộ trình</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            <label htmlFor="operator-composer">Mục tiêu học tập</label>
            <Textarea id="operator-composer" maxLength={4000} value={composer} disabled={!workspaceDraft.loaded}
              onChange={event => { workspaceDraft.markEdited(); setComposer(event.target.value); }} />
            <AgentWorkspaceDraftStatus content={workspaceContent} status={workspaceDraftStatus}
              remoteView={workspaceDraft.remoteView} onRetry={() => void workspaceDraft.retrySave(workspaceContent)}
              onUseRemote={workspaceDraft.useRemote} onOverwrite={workspaceDraft.overwriteRemote} onClear={() => void workspaceDraft.clear()} />
            <Button asChild variant="outline" className="justify-self-start"><Link href="/my-roadmaps/new">Tạo lộ trình thủ công</Link></Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {requestRecoveryId && (
            <Alert variant="warning" className="rounded-2xl border-amber-300 bg-amber-50/80">
              <AlertTitle>{recoveryNotFound ? 'Chưa tìm thấy yêu cầu đã gửi' : 'Đang khôi phục yêu cầu đã gửi'}</AlertTitle>
              <AlertDescription>
                {recoveryNotFound
                  ? 'Máy chủ chưa thấy tác vụ cho mã này. Yêu cầu gửi trước đó có thể vẫn đang được tiếp nhận; tra lại trước khi quyết định tạo yêu cầu khác.'
                  : 'Chỉ dùng mã yêu cầu để kiểm tra xem máy chủ đã nhận tác vụ chưa. Nếu kiểm tra tạm thời thất bại, có thể thử lại; trang chưa gửi yêu cầu mới.'}
              </AlertDescription>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => { setError(''); setLoading(true); setRecoveryNotFound(false); setRecoveryRetry((count) => count + 1); }}>
                  Tra lại yêu cầu
                </Button>
              </div>
            </Alert>
          )}

          {!taskId && !requestRecoveryId && canComposeOperatorGoal(capabilities) && (
            <Card className="glass-panel overflow-hidden border-primary/20 shadow-md">
              <CardHeader className="bg-gradient-to-r from-primary/5 via-primary/[0.02] to-transparent border-b border-border/40 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg text-foreground">
                    <Sparkles className="size-5 text-primary" aria-hidden="true" />
                    Trợ lý học tập AI NexEdu
                  </CardTitle>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                    <Bot className="size-3.5" />
                    Trợ lý AI sẵn sàng
                  </span>
                </div>
              </CardHeader>
              <CardContent className="grid gap-5 pt-5">
                <div className="max-w-[90%] rounded-2xl rounded-tl-sm border border-border/60 bg-muted/30 p-4 text-sm leading-relaxed text-foreground" role="status">
                  Chào bạn! Mình có thể giúp tìm kỹ năng công nghệ trong catalog NexEdu, xây dựng bản xem trước và điều chỉnh lộ trình cùng bạn. Bạn có thể bắt đầu bằng một kỹ năng hoặc hỏi mình có thể hỗ trợ gì.
                </div>
                <div className="flex flex-wrap gap-2" aria-label="Gợi ý tin nhắn">
                  {SAMPLE_GOALS.slice(0, 4).map((item) => (
                    <button key={item.label} type="button" disabled={busy || !!pending} onClick={() => setComposer(item.goal)}
                      className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-primary/15 hover:border-primary/40 transition-colors text-left">
                      {item.label}
                    </button>
                  ))}
                </div>

                <details className="rounded-xl border border-border/60 bg-muted/20 p-4 text-sm">
                  <summary className="cursor-pointer font-medium text-foreground/90">Cách xử lý thông tin và giới hạn</summary>
                  <div className="mt-3 grid gap-2 border-t border-border/40 pt-3 text-xs leading-relaxed text-muted-foreground">
                    <p>Tin nhắn trong tác vụ được lưu để bạn có thể xem lại, tiếp tục hoặc khôi phục cuộc trò chuyện.</p>
                    <p>{capabilities.disclosure ?? 'Tin nhắn được dùng để tìm Skill công khai và chuẩn bị đề xuất để bạn xem lại.'}</p>
                    <p>Đề xuất tối đa {capabilities.bounds.skills} Skill. Bạn xem lại và xác nhận trước khi tạo lộ trình trong My Roadmap.</p>
                    {!capabilities.providerEnabled && <p>Đề xuất được chuẩn bị theo quy tắc học tập có sẵn; bạn sẽ xem lại trước khi xác nhận.</p>}
                  </div>
                </details>

                <label className="flex items-start gap-3 text-sm cursor-pointer">
                  <input type="checkbox" className="mt-1 size-4 accent-primary rounded cursor-pointer" checked={consent}
                    disabled={busy || !!pending} onChange={(event) => setAcceptedConsentVersion(event.target.checked ? agentConsentVersion(capabilities) : '')} />
                  <span className="text-muted-foreground">Tôi đồng ý gửi nội dung cuộc trò chuyện, gồm các tin nhắn tiếp theo trong tác vụ, cho Trợ lý AI để tìm Skill công khai và chuẩn bị đề xuất. Tôi sẽ xem lại và xác nhận riêng trước khi tạo My Roadmap.</span>
                </label>
                {capabilities.backupConsentProfile && <p className="text-xs text-muted-foreground">{capabilities.backupConsentProfile.disclosure}</p>}

                <form className="sticky bottom-0 -mx-6 grid gap-3 border-t border-border/60 bg-background/95 px-6 py-4 backdrop-blur" onSubmit={(event) => { event.preventDefault(); void startGoal(); }}>
                  <label htmlFor="operator-composer" className="sr-only">Tin nhắn cho Trợ lý học tập AI</label>
                  <Textarea
                    id="operator-composer"
                    name="message"
                    maxLength={4000}
                    rows={3}
                    value={composer}
                    onChange={(event) => { workspaceDraft.markEdited(); setComposer(event.target.value); }}
                    autoComplete="off"
                    placeholder="Nhắn tin cho Trợ lý AI… Ví dụ: Tôi muốn học Java từ con số 0."
                    className="min-h-20 resize-y rounded-xl"
                  />
                  {!!dataset?.roadmaps.some(roadmap => roadmap.kind === 'SKILL_BASED' && roadmap.status === 'SUPPORTED') && (
                    <fieldset className="grid gap-2 rounded-xl border border-border/60 p-3">
                      <legend className="px-1 text-xs font-semibold">Skill công khai muốn tham khảo (tùy chọn, tối đa 3)</legend>
                      <p className="text-xs text-muted-foreground">Bạn chọn nguồn để trợ lý kiểm tra khi gửi mục tiêu. Quyền đọc lại nguồn được xác minh ở máy chủ.</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {dataset.roadmaps.filter(roadmap => roadmap.kind === 'SKILL_BASED' && roadmap.status === 'SUPPORTED').map(roadmap => {
                          const checked = selectedSkillRoadmapIds.includes(roadmap.id);
                          return <label key={roadmap.id} className="flex min-w-0 items-start gap-2 rounded-lg border border-border/50 p-2 text-sm">
                            <input type="checkbox" checked={checked} disabled={busy || !!pending || !checked && selectedSkillRoadmapIds.length >= 3}
                              onChange={event => setSelectedSkillRoadmapIds(current => event.target.checked
                                ? [...current, roadmap.id] : current.filter(id => id !== roadmap.id))} />
                            <span className="min-w-0"><span className="block font-medium">{roadmap.title}</span><span className="block truncate text-xs text-muted-foreground">{roadmap.id}</span></span>
                          </label>;
                        })}
                      </div>
                    </fieldset>
                  )}
                  <AgentWorkspaceDraftStatus content={workspaceContent} status={workspaceContentChanged && workspaceDraft.status === 'saved' ? 'unsaved' : workspaceDraft.status}
                    remoteView={workspaceDraft.remoteView} onRetry={() => void workspaceDraft.retrySave(workspaceContent)}
                    onUseRemote={workspaceDraft.useRemote} onOverwrite={workspaceDraft.overwriteRemote} onClear={() => void workspaceDraft.clear()} />
                {(commandError || error) && (
                  <p role="alert" className="text-sm text-destructive rounded-lg bg-destructive/10 p-3">
                    {commandError || error}
                    {pending && <> <Button variant="link" onClick={retry}>Thử lại cùng yêu cầu</Button></>}
                  </p>
                )}

                <Button
                  type="submit"
                  disabled={busy || !!pending || !composer.trim() || !consent || !capabilities.termsVersion}
                  loading={busy}
                  className="h-11 justify-self-end rounded-xl font-bold shadow-md shadow-primary/20 gap-2"
                >
                  <Sparkles className="size-4" />
                  {busy ? 'Đang gửi…' : 'Gửi tin nhắn'}
                </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {!taskId && !requestRecoveryId && canEditOwnedRoadmap(capabilities) && (
            <section className="grid gap-3">
              <Button type="button" variant="outline" className="w-fit rounded-xl" aria-expanded={editFormOpen}
                onClick={() => {
                  const next = !editFormOpen;
                  setEditFormOpen(next);
                  if (next && !ownedEditPlansLoaded) void loadOwnedEditPlans();
                }}>
                {editFormOpen ? 'Đóng chỉnh sửa My Roadmap' : 'Chỉnh sửa My Roadmap'}
              </Button>
              {editFormOpen && (
                <Card className="glass-panel border-primary/20 shadow-md">
                  <CardHeader className="border-b border-border/40 pb-4">
                    <CardTitle className="text-lg">Chuẩn bị thao tác trên My Roadmap</CardTitle>
                    <p className="text-sm text-muted-foreground">Chọn lộ trình và chỉ rõ nội dung cần thay đổi. Chưa có nội dung nào được lưu trước khi bạn kiểm tra và xác nhận bản xem trước.</p>
                  </CardHeader>
                  <CardContent className="grid gap-4 pt-5">
                    {ownedEditLoading && !ownedEditPlan ? <p role="status" className="text-sm text-muted-foreground">Đang tải lộ trình của bạn…</p> : null}
                    {ownedEditPlansLoaded && !ownedEditPlans.length && !ownedEditLoading ? (
                      <p className="text-sm text-muted-foreground">Chưa có My Roadmap đang hoạt động để chỉnh sửa.</p>
                    ) : null}
                    {ownedEditPlans.length > 0 && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label htmlFor="operator-edit-plan" className="grid gap-2 text-sm font-medium">
                          My Roadmap cần chỉnh sửa
                          <select id="operator-edit-plan" value={ownedEditPlanId} disabled={busy || ownedEditLoading}
                            onChange={event => void loadOwnedEditPlan(event.target.value)}
                            className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm font-normal shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            <option value="">Chọn My Roadmap</option>
                            {ownedEditPlans.map(plan => <option key={plan.id} value={plan.id}>{plan.title} · phiên bản {plan.revision}</option>)}
                          </select>
                        </label>
                        <label htmlFor="operator-edit-mode" className="grid gap-2 text-sm font-medium">
                          Thao tác
                          <select id="operator-edit-mode" value={ownedEditMode ?? ''} disabled={busy || ownedEditLoading || !ownedEditPlan}
                            onChange={event => {
                              const mode = event.target.value ? event.target.value as OwnerEditOperationV1 : null;
                              setOwnedEditMode(mode);
                              setOwnedEditPlacementIds([]);
                              if (mode === 'RENAME_TITLE' && ownedEditPlan) setOwnedEditTitle(ownedEditPlan.title);
                              if (mode === 'REORDER_PLACEMENTS' && ownedEditPlan) {
                                const group = ownedEditPlan.document.groups.find(row => ownedEditPlan.document.placements.some(placement => placement.groupId === row.id));
                                setOwnedEditGroupId(group?.id ?? '');
                                setOwnedEditOrder(group ? ownedEditPlan.document.placements.filter(placement => placement.groupId === group.id)
                                  .sort((left, right) => left.order - right.order).map(placement => placement.id) : []);
                              }
                            }}
                            className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm font-normal shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            <option value="">Chọn thao tác cụ thể</option>
                            <option value="REMOVE_PLACEMENTS">Xóa mục đã chọn</option>
                            <option value="RENAME_TITLE">Đổi tên lộ trình</option>
                            <option value="REORDER_PLACEMENTS">Sắp xếp mục trong một nhóm</option>
                          </select>
                        </label>
                      </div>
                    )}
                    {ownedEditPlans.length > 0 && ownedEditPlans.length < ownedEditPlansTotal && !ownedEditLoading && (
                      <Button type="button" variant="link" className="w-fit px-0" onClick={() => void loadOwnedEditPlans(ownedEditPlanPage + 1, true)}>
                        Tải thêm lộ trình
                      </Button>
                    )}
                    {ownedEditPlanLoading && <p role="status" className="text-sm text-muted-foreground">Đang tải phiên bản hiện tại…</p>}
                    {ownedEditPlan && (
                      <div className="grid gap-4 rounded-xl border border-border/70 bg-muted/10 p-4">
                        <p className="text-sm font-medium">{ownedEditPlan.title} · phiên bản {ownedEditPlan.revision}</p>
                        {!ownedEditAssisted && ownedEditMode === 'REMOVE_PLACEMENTS' && (
                          <fieldset className="grid gap-2" disabled={busy || ownedEditLoading}>
                            <legend className="text-sm font-medium">Chọn chính xác mục cần xóa (tối đa 20)</legend>
                            <div className="grid max-h-64 gap-2 overflow-y-auto">
                              {ownedEditPlan.document.placements.map((placement, index) => {
                                const selected = ownedEditPlacementIds.includes(placement.id);
                                return <label key={placement.id} className="flex min-h-11 items-start gap-3 rounded-lg border border-border/60 bg-background/70 p-3 text-sm">
                                  <input type="checkbox" aria-label={ownedEditPlacementLabel(placement.id)} checked={selected}
                                    disabled={!selected && ownedEditPlacementIds.length >= 20}
                                    onChange={() => setOwnedEditPlacementIds(current => selected
                                      ? current.filter(id => id !== placement.id) : [...current, placement.id])}
                                    className="mt-1 size-4 shrink-0 accent-primary" />
                                  <span>{ownedEditPlacementLabel(placement.id, index)}</span>
                                </label>;
                              })}
                            </div>
                          </fieldset>
                        )}
                        {!ownedEditAssisted && ownedEditMode === 'RENAME_TITLE' && (
                          <label htmlFor="operator-edit-title" className="grid gap-2 text-sm font-medium">
                            Tên My Roadmap mới
                            <Input id="operator-edit-title" value={ownedEditTitle} maxLength={200} autoComplete="off"
                              disabled={busy || ownedEditLoading} onChange={event => setOwnedEditTitle(event.target.value)} />
                          </label>
                        )}
                        {!ownedEditAssisted && ownedEditMode === 'REORDER_PLACEMENTS' && (
                          <div className="grid gap-3">
                            <label htmlFor="operator-edit-group" className="grid gap-2 text-sm font-medium">
                              Nhóm cần sắp xếp
                              <select id="operator-edit-group" value={ownedEditGroupId} disabled={busy || ownedEditLoading}
                                onChange={event => {
                                  const groupId = event.target.value;
                                  setOwnedEditGroupId(groupId);
                                  setOwnedEditOrder(ownedEditPlan.document.placements.filter(placement => placement.groupId === groupId)
                                    .sort((left, right) => left.order - right.order).map(placement => placement.id));
                                }}
                                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm font-normal shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                {ownedEditPlan.document.groups.filter(group => ownedEditPlan.document.placements.some(placement => placement.groupId === group.id))
                                  .map(group => <option key={group.id} value={group.id}>{group.title}</option>)}
                              </select>
                            </label>
                            <ol aria-label="Thứ tự mục trong nhóm" className="grid gap-2">
                              {ownedEditOrder.map((placementId, index) => (
                                <li key={placementId} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/70 p-3 text-sm">
                                  <span>{index + 1}. {ownedEditPlacementLabel(placementId, index)}</span>
                                  <span className="flex shrink-0 gap-1">
                                    <Button type="button" variant="outline" size="sm" aria-label={`Di chuyển ${ownedEditPlacementLabel(placementId, index)} lên`}
                                      disabled={busy || index === 0} onClick={() => moveOwnedEditPlacement(index, -1)}>Lên</Button>
                                    <Button type="button" variant="outline" size="sm" aria-label={`Di chuyển ${ownedEditPlacementLabel(placementId, index)} xuống`}
                                      disabled={busy || index === ownedEditOrder.length - 1} onClick={() => moveOwnedEditPlacement(index, 1)}>Xuống</Button>
                                  </span>
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </div>
                    )}
                    {ownedEditPlan && (
                      <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/10 p-4">
                        <label className="flex items-start gap-3 text-sm cursor-pointer">
                          <input id="operator-edit-assisted" type="checkbox" className="mt-1 size-4 accent-primary"
                            checked={ownedEditAssisted} disabled={busy || !!pending}
                            onChange={event => setOwnedEditAssisted(event.target.checked)} />
                          <span className="font-medium">Nhờ trợ lý chuẩn bị từ mô tả của tôi</span>
                        </label>
                        {ownedEditAssisted && (
                          <>
                            <p className="text-xs leading-relaxed text-muted-foreground">Trợ lý sẽ dùng mô tả và các tên mục trong phiên bản My Roadmap đã chọn để chuẩn bị đề xuất. Ghi chú riêng và tiến độ học không được gửi. Bạn vẫn kiểm tra và xác nhận bản xem trước riêng trước khi lưu.</p>
                            <label htmlFor="operator-edit-goal" className="grid gap-2 text-sm font-medium">
                              Mô tả thật chính xác thay đổi cần chuẩn bị
                              <Textarea id="operator-edit-goal" value={ownedEditGoal} maxLength={4000} rows={3}
                                disabled={busy || !!pending} onChange={event => setOwnedEditGoal(event.target.value)} />
                            </label>
                          </>
                        )}
                      </div>
                    )}
                    {ownedEditError && <div className="flex flex-col items-start gap-2">
                      <p role="alert" className="text-sm text-destructive">{ownedEditError}</p>
                      <Button type="button" variant="outline" disabled={ownedEditLoading} onClick={() => void loadOwnedEditPlans()}>
                        Tải lại danh sách My Roadmap
                      </Button>
                    </div>}
                    {(commandError || error) && <p role="alert" className="text-sm text-destructive">{commandError || error}</p>}
                    {ownedEditPlan && (
                      <>
                        <label className="flex items-start gap-3 text-sm cursor-pointer">
                          <input type="checkbox" className="mt-1 size-4 accent-primary" checked={ownedEditConsent}
                            disabled={busy || !!pending} onChange={event => setOwnedEditConsent(event.target.checked)} />
                          <span className="text-muted-foreground">{ownedEditAssisted
                            ? 'Tôi đồng ý dùng mô tả và tên mục trong My Roadmap đã chọn để trợ lý chuẩn bị đề xuất; tôi sẽ kiểm tra và xác nhận riêng trước khi lưu.'
                            : 'Tôi đồng ý với điều khoản hiện hành và xác nhận thao tác chỉ áp dụng cho My Roadmap cùng các mục đã chọn.'}</span>
                        </label>
                        <Button type="button" className="w-fit rounded-xl" disabled={busy || !!pending || ownedEditLoading || !ownedEditConsent
                          || !capabilities.termsVersion || !ownedEditPlan || !ownedEditAssisted && ownedEditMode === 'REMOVE_PLACEMENTS' && !ownedEditPlacementIds.length
                          || !ownedEditAssisted && ownedEditMode === 'RENAME_TITLE' && !ownedEditTitle.trim()
                          || !ownedEditAssisted && ownedEditMode === 'REORDER_PLACEMENTS' && (!ownedEditGroupId || !ownedEditOrder.length)
                          || ownedEditAssisted && ownedEditGoal.trim().length < 2}
                          loading={busy} onClick={() => void startOwnedRoadmapEdit()}>
                          {ownedEditAssisted ? 'Nhờ trợ lý chuẩn bị xem trước' : 'Chuẩn bị bản xem trước'}
                        </Button>
                      </>
                    )}
                  </CardContent>
                </Card>
              )}
            </section>
          )}

          {taskId && capabilities && !capabilities.enabled && (
            <Alert variant="warning">
              <AlertTitle>Operator hiện đã tắt</AlertTitle>
              <AlertDescription>
                Trang vẫn đọc trạng thái và cho phép dừng hoặc khôi phục yêu cầu hiện có. Có thể dùng lộ trình thủ công trong thời gian này.
              </AlertDescription>
            </Alert>
          )}

          {taskId && error && !capabilities && (
            <Alert variant="warning">
              <AlertTitle>Chưa tải được quyền và cấu hình</AlertTitle>
              <AlertDescription>
                {error} <Button variant="link" onClick={retryCapabilities}>Thử tải lại</Button>
              </AlertDescription>
            </Alert>
          )}

          {taskId && (
            <Card className="glass-panel border-primary/20 shadow-md overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-primary/5 via-primary/[0.02] to-transparent border-b border-border/40 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Bot className="size-5 text-primary" />
                    Cuộc trò chuyện
                  </CardTitle>
                  {task && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                      <span className={cn('size-2 rounded-full bg-primary', isOperatorTaskActive(task) && operatorVisibleStatus(task) !== 'UNKNOWN' && 'motion-safe:animate-ping')} aria-hidden="true" />
                      {statusLabels[operatorVisibleStatus(task)]}
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent className="grid gap-5 pt-5">
                {task ? (
                  <>
                    <p role="status" className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
                      {statusLabels[operatorVisibleStatus(task)]}
                    </p>
                    <InferenceRecoveryStatus recovery={task.harness?.inferenceRecovery} />
                    {(task.status === 'WAITING_INPUT' || task.status === 'WAITING_CONFIRMATION') && (
                      <Button className="w-fit" variant="outline" size="sm" disabled={loading || busy} loading={loading} onClick={() => void refreshTask()}>
                        <RefreshCw className="size-3.5 mr-1.5" />
                        Kiểm tra trạng thái
                      </Button>
                    )}

                    {task.kind === 'GOAL_TO_SKILLS' && (
                      <section aria-label="Cuộc trò chuyện với Trợ lý AI">
                        <div role="log" aria-live="polite" aria-relevant="additions text" aria-label="Tin nhắn">
                        <ol className="grid gap-3 py-2">
                          {(task.messages?.length ? task.messages : task.reviewedGoal ? [{ id: task.taskId, role: 'user' as const, text: task.reviewedGoal, createdAt: '' }] : []).map((message) => (
                            <li key={message.id} className={cn('flex', message.role === 'user' ? 'justify-end' : 'justify-start')}>
                              <div className={cn('max-w-[90%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[82%]',
                                message.role === 'user' ? 'rounded-tr-sm bg-primary/10 text-foreground' : 'rounded-tl-sm border border-border/60 bg-muted/30 text-foreground')}>
                                {message.role === 'assistant' && <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary"><Bot className="size-3.5" aria-hidden="true" /> Trợ lý AI</span>}
                                {message.text}
                              </div>
                            </li>
                          ))}
                        </ol>
                        </div>
                      </section>
                    )}

                    {task.executionMode === 'OPERATOR' && task.toolTrace.length > 0 && (
                      <details className="rounded-xl border border-border/70 bg-muted/10 p-4 text-sm">
                        <summary className="cursor-pointer font-medium flex items-center justify-between">
                          <span className="flex items-center gap-2">
                            <Layers className="size-4 text-primary" />
                            Các bước đã thực hiện ({task.toolTrace.length})
                          </span>
                          <span className="text-xs text-muted-foreground">Chi tiết xử lý</span>
                        </summary>
                        <ol className="mt-3 grid gap-2 border-t border-border/40 pt-3 text-xs text-muted-foreground">
                          {task.toolTrace.map((trace, index) => (
                            <li key={`${index}-${trace.name}`} className="flex items-center gap-2">
                              <span className="size-1.5 rounded-full bg-primary/60 shrink-0" />
                              {operatorTraceSummary(trace)}
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}

                    {task.proposal && (
                      <section className="grid gap-5" aria-labelledby="operator-preview-heading">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-3">
                          <div>
                            <h2 id="operator-preview-heading" className="text-base sm:text-lg font-bold text-foreground">
                              {task.proposal.append ? 'Kiểm tra nội dung thêm vào My Roadmap' : task.kind === 'ARCHIVE_CREATED_PLAN' ? 'Kiểm tra yêu cầu lưu trữ' : 'Xem trước đề xuất'}
                            </h2>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {task.proposal.append
                                ? 'Chỉ các mục dưới đây sẽ được thêm sau khi bạn xác nhận chính xác bản xem trước này.'
                                : task.kind === 'ARCHIVE_CREATED_PLAN'
                                ? 'Yêu cầu chỉ áp dụng cho lộ trình do yêu cầu này tạo ra.'
                                : 'Đề xuất chỉ đọc cho đến khi bạn xác nhận. Mọi chỉnh sửa sẽ được máy chủ xem trước lại.'}
                            </p>
                          </div>
                          {task.kind === 'GOAL_TO_SKILLS' && !task.proposal.append && (
                            <span className="rounded-full bg-primary/10 text-primary border border-primary/20 px-3 py-1 text-xs font-semibold">
                              {selectedSkills.length} Skill được chọn
                            </span>
                          )}
                        </div>

                        {task.proposal.append && (
                          <Alert>
                            <AlertTitle>{task.proposal.append.title} · phiên bản {task.proposal.append.revision}</AlertTitle>
                            <AlertDescription className="grid gap-2">
                              <p>Skill công khai: <strong>{task.proposal.append.skillTitle}</strong></p>
                              <p>
                                Sẽ thêm {task.proposal.append.addedItems.length} mục.
                                {task.proposal.append.skippedExistingCount > 0
                                  ? ` ${task.proposal.append.skippedExistingCount} mục đã có sẵn sẽ được giữ nguyên.`
                                  : ' Không có mục trùng cần bỏ qua.'}
                              </p>
                              <ul aria-label="Nội dung sẽ được thêm" className="grid gap-1 border-t border-border/50 pt-2">
                                {task.proposal.append.addedItems.map((item) => (
                                  <li key={item.itemId}><span className="font-medium">{item.title}</span><span className="text-muted-foreground"> · {item.groupTitle}</span></li>
                                ))}
                              </ul>
                            </AlertDescription>
                          </Alert>
                        )}

                        {task.proposal.edit && <EditPreview edit={task.proposal.edit} dataset={dataset} labels={previewLabels} />}

                        {task.kind === 'GOAL_TO_SKILLS' && !task.proposal.append && (
                          <>
                            <details className="rounded-xl border border-border/70 bg-muted/10 p-4 text-sm">
                              <summary className="cursor-pointer font-medium">Chỉnh sửa thủ công (tùy chọn)</summary>
                              <div className="mt-4 grid gap-4">
                            <label htmlFor="operator-title" className="grid gap-2 text-sm font-medium">
                              Tên lộ trình
                              <Input
                                id="operator-title"
                                maxLength={200}
                                value={title}
                                onChange={(event) => editProposal(event.target.value, selectedSkills)}
                                disabled={!canEditProposal}
                                className="rounded-xl h-10"
                              />
                            </label>

                            <fieldset disabled={taskLookupTerminal} className="grid gap-3 disabled:opacity-70" aria-labelledby="operator-skills-heading">
                              <legend id="operator-skills-heading" className="text-sm font-medium">
                                Skill được chọn (tối đa {capabilities?.bounds.skills ?? 3})
                              </legend>
                              <ol className="grid list-decimal gap-2 pl-5">
                                {selectedSkills.map((id, index) => (
                                  <li key={id} className="min-w-0 rounded-xl border border-border bg-card p-3 shadow-2xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="min-w-0 break-words text-sm font-medium">{selectedSkillLabels.get(id) ?? id}</span>
                                      <div className="flex flex-wrap gap-1">
                                        <Button type="button" size="icon" variant="ghost" disabled={!canEditProposal || index === 0}
                                          aria-label={`Học ${selectedSkillLabels.get(id) ?? id} sớm hơn`}
                                          onClick={() => editProposal(title, moveOperatorSkill(selectedSkills, index, -1))}>
                                          <ArrowUp aria-hidden="true" />
                                        </Button>
                                        <Button type="button" size="icon" variant="ghost" disabled={!canEditProposal || index === selectedSkills.length - 1}
                                          aria-label={`Học ${selectedSkillLabels.get(id) ?? id} muộn hơn`}
                                          onClick={() => editProposal(title, moveOperatorSkill(selectedSkills, index, 1))}>
                                          <ArrowDown aria-hidden="true" />
                                        </Button>
                                        <Button type="button" size="sm" variant="outline" disabled={!canEditProposal}
                                          onClick={() => editProposal(title, selectedSkills.filter((item) => item !== id))}>
                                          Bỏ chọn<span className="sr-only"> {selectedSkillLabels.get(id) ?? id}</span>
                                        </Button>
                                      </div>
                                    </div>
                                  </li>
                                ))}
                              </ol>
                              {!dataset && (
                                <p role="alert" className="text-sm text-destructive">
                                  Chưa tải được catalog công khai; không thể thêm hoặc thay thế Skill.
                                </p>
                              )}

                              <label htmlFor="operator-skill-search" className="grid gap-2 text-sm font-medium pt-2">
                                Tìm Skill để bổ sung hoặc thay thế
                                <Input
                                  id="operator-skill-search"
                                  value={skillQuery}
                                  onChange={(event) => setSkillQuery(event.target.value)}
                                  autoComplete="off"
                                  maxLength={100}
                                  disabled={!canEditProposal || !dataset}
                                  placeholder="Ví dụ: SQL, Docker"
                                  className="rounded-xl h-10"
                                />
                              </label>
                              {skillQuery.trim().length >= 2 && (
                                <ul aria-label="Kết quả Skill công khai" className="grid gap-2">
                                  {skillResults.map((result) => {
                                    const selected = selectedSkills.includes(result.id);
                                    const unavailableAtLimit = !selected && selectedSkills.length >= (capabilities?.bounds.skills ?? 3);
                                    const source = dataset?.roadmaps.find((roadmap) => roadmap.id === result.id);
                                    return (
                                      <li key={result.id} className="flex flex-wrap items-center gap-x-3 rounded-xl border border-border bg-card px-3">
                                        <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-between gap-3 py-2 text-left text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
                                          <span className="flex min-w-0 items-start gap-3">
                                            <input
                                              type="checkbox"
                                              aria-label={result.label}
                                              checked={selected}
                                              disabled={!canEditProposal || unavailableAtLimit}
                                              onChange={() => editProposal(title, selected ? selectedSkills.filter((id) => id !== result.id) : [...selectedSkills, result.id])}
                                              className="mt-1 size-4 shrink-0 accent-primary"
                                            />
                                            <span className="min-w-0">
                                              <span className="block font-medium">{result.label}</span>
                                              <span className="block text-xs text-muted-foreground">{result.detail}</span>
                                            </span>
                                          </span>
                                          <span aria-hidden="true" className="text-xs font-semibold text-primary">{selected ? 'Đã chọn' : 'Chọn'}</span>
                                        </label>
                                        {source && <Link href={`/roadmaps/${encodeURIComponent(source.slug)}`} target="_blank" rel="noopener noreferrer"
                                          className="inline-flex min-h-11 items-center text-xs font-medium text-primary underline underline-offset-2"
                                          aria-label={`Mở ${result.label} (tab mới)`}>Xem chi tiết</Link>}
                                      </li>
                                    );
                                  })}
                                  {!skillResults.length && (
                                    <li className="text-sm text-muted-foreground p-2">Không tìm thấy Skill công khai trong phạm vi hiện tại.</li>
                                  )}
                                </ul>
                              )}
                              <p className="text-xs text-muted-foreground">Các roadmap kỹ năng đã xuất bản trong Catalog hiện tại sẽ xuất hiện. Mọi thay đổi cần được máy chủ xem trước lại.</p>
                            </fieldset>
                                <div className="flex flex-wrap gap-2">
                                  <Button type="button" variant="outline" disabled={!canEditProposal || !title.trim() || selectedSkills.length === 0 || !proposalEdited}
                                    loading={busy} onClick={reviseProposal}>Cập nhật bản xem trước</Button>
                                  {proposalEdited && <Button type="button" variant="ghost" disabled={!canEditProposal}
                                    onClick={() => editProposal(task.proposal!.title ?? '', task.proposal!.skillRoadmapIds)}>Bỏ thay đổi</Button>}
                                </div>
                              </div>
                            </details>
                            {proposalEdited && <p role="status" className="text-sm text-muted-foreground">
                              Cập nhật bản xem trước hoặc bỏ thay đổi trước khi nhắn tiếp hay xác nhận.
                            </p>}

                            {!previewCatalogComplete && (
                              <Alert variant="warning">
                                <AlertTitle>Chưa thể kiểm tra đầy đủ catalog công khai</AlertTitle>
                                <AlertDescription>
                                  Thiếu catalog hoặc một số Skill/nội dung không còn được phân giải. Hãy thử tải lại sau khi catalog khả dụng; không thể xác nhận khi tên và phạm vi của bản xem trước chưa được kiểm tra đầy đủ.
                                </AlertDescription>
                              </Alert>
                            )}

                            {dataset && (
                              <section aria-label="Phạm vi Skill từ catalog công khai" className="grid gap-3 rounded-2xl border border-border/80 bg-muted/10 p-4">
                                <h3 className="font-semibold text-sm">Phạm vi Skill và nội dung cần lưu ý</h3>
                                {task.proposal.skillRoadmapIds.map((id) => {
                                  const roadmap = dataset.roadmaps.find((item) => item.id === id);
                                  if (!roadmap) return <p key={id} className="text-sm text-destructive">Không tìm thấy Skill {id} trong catalog công khai.</p>;
                                  const gaps = roadmap.coverageManifest.requirements.filter((requirement) => requirement.status === 'MISSING' || requirement.status === 'PARTIAL');
                                  return (
                                    <article key={id} className="grid gap-2 border-t border-border/60 pt-3 text-sm">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h4 className="font-medium text-foreground">{roadmap.title}</h4>
                                        <Link href={`/roadmaps/${encodeURIComponent(roadmap.slug)}`} target="_blank" rel="noopener noreferrer"
                                          className="text-xs font-medium text-primary underline underline-offset-2">Mở {roadmap.title}<span className="sr-only"> (tab mới)</span></Link>
                                      </div>
                                      <p className="text-xs text-muted-foreground"><strong className="text-foreground">Đối tượng:</strong> {roadmap.scope.audience}</p>
                                      <p className="text-xs text-muted-foreground"><strong className="text-foreground">Trong phạm vi:</strong> {roadmap.scope.inScope.join(' · ') || 'Chưa mô tả'}</p>
                                      <p className="text-xs text-muted-foreground"><strong className="text-foreground">Ngoài phạm vi:</strong> {roadmap.scope.outOfScope.join(' · ') || 'Chưa nêu'}</p>
                                      {roadmap.scope.entryAssumptions.length > 0 && (
                                        <p className="text-xs text-muted-foreground"><strong className="text-foreground">Giả định đầu vào:</strong> {roadmap.scope.entryAssumptions.join(' · ')}</p>
                                      )}
                                      <div className="text-xs text-muted-foreground">
                                        <strong className="text-foreground">Khoảng trống công khai:</strong> {gaps.length ? gaps.map((gap) => `${gap.topic} (${gap.status})`).join(' · ') : 'Catalog không đánh dấu chủ đề MISSING/PARTIAL.'}
                                      </div>
                                    </article>
                                  );
                                })}
                                <p className="text-xs text-muted-foreground">Đây là phạm vi và mức bao phủ do catalog công khai công bố, không phải tiến độ học cá nhân.</p>
                              </section>
                            )}

                            {documentData && (
                              <PersonalRoadmapGraph
                                document={documentData}
                                labels={previewLabels}
                                savedPlacementIds={new Set(documentData.placements.map((placement) => placement.id))}
                                resolutions={previewResolutions}
                                onOpen={openPreviewItem}
                                layout="sections"
                              />
                            )}
                          </>
                        )}

                        {task.proposal.reasonClaims?.length ? (
                          <details className="rounded-xl border border-border/70 p-4 text-sm">
                            <summary className="cursor-pointer font-medium">Căn cứ lựa chọn</summary>
                            <ul className="mt-3 grid gap-2">
                              {task.proposal.reasonClaims.map((claim, index) => (
                                <li key={`${claim.text}-${index}`}>
                                  <p>{claim.text}</p>
                                  <p className="text-xs text-muted-foreground">Nguồn: {claim.sourceRefs.join(', ')}</p>
                                </li>
                              ))}
                            </ul>
                          </details>
                        ) : null}

                        {task.proposal.archive && (
                          <Alert variant="warning">
                            <AlertTitle>Xác nhận lưu trữ lộ trình đã tạo</AlertTitle>
                            <AlertDescription>
                              <p>{task.proposal.archive.title} · phiên bản {task.proposal.archive.revision}</p>
                              <p className="mt-1">Lộ trình được lưu trữ qua thao tác của chủ sở hữu và có thể khôi phục từ danh sách đã lưu trữ.</p>
                              <ul className="mt-3 grid gap-1">
                                {([
                                  ['documentChanged', 'Nội dung lộ trình đã được chỉnh sửa'],
                                  ['localStateChanged', 'Ghi chú hoặc trạng thái cá nhân đã thay đổi'],
                                  ['learningProgressChanged', 'Tiến độ học đã thay đổi'],
                                  ['titleChanged', 'Tên lộ trình đã thay đổi'],
                                ] as const).map(([key, label]) => (
                                  <li key={key}>{label}: <strong>{task.proposal!.archive!.changesSinceCreate[key] ? 'Có' : 'Không'}</strong></li>
                                ))}
                              </ul>
                            </AlertDescription>
                          </Alert>
                        )}

                        {task.status === 'WAITING_CONFIRMATION' && (
                          <div className="flex flex-wrap items-center gap-3 pt-2">
                            {capabilities && !capabilities.allowApply && (
                              <p role="status" className="w-full text-sm text-muted-foreground">
                                {task.kind === 'ARCHIVE_CREATED_PLAN' ? 'Chính sách hiện tại chưa cho phép lưu trữ lộ trình này.' : 'Chính sách hiện tại chưa cho phép lưu lộ trình từ đề xuất này.'}
                              </p>
                            )}
                            <Button
                              variant={task.proposal.edit?.operation.kind === 'REMOVE_PLACEMENTS' ? 'destructive' : 'default'}
                              className="rounded-xl font-bold shadow-md shadow-primary/20"
                              disabled={busy || !!pending || !capabilities?.enabled || taskLookupTerminal || !canConfirmOperatorTask(task, capabilities?.allowApply === true) || task.kind === 'GOAL_TO_SKILLS' && !task.proposal.append && (!previewCatalogComplete || proposalEdited)}
                              loading={busy}
                              onClick={() => command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/confirm`, {
                                requestId: newPersonalCommandId(),
                                expectedTaskRevision: task.revision,
                                operationId: task.proposal!.operationId,
                                proposalRevision: task.proposal!.revision,
                                recipeHash: task.proposal!.recipeHash,
                                effectiveHash: task.proposal!.effectiveHash,
                              })}
                            >
                              {task.proposal.edit ? editConfirmationLabels[task.proposal.edit.operation.kind] : task.proposal.append ? 'Xác nhận thêm Skill' : task.kind === 'ARCHIVE_CREATED_PLAN' ? 'Xác nhận lưu trữ' : 'Xác nhận và lưu lộ trình'}
                            </Button>
                          </div>
                        )}
                      </section>
                    )}

                    {task.kind === 'EDIT_OWNED_ROADMAP' && completeReadback && planId && (
                      <Alert variant="success"><AlertTitle>Đã cập nhật và kiểm tra My Roadmap.</AlertTitle>
                        <AlertDescription><Link href={`/my-roadmaps/${encodeURIComponent(planId)}`} className="underline">Mở lộ trình đã cập nhật</Link></AlertDescription>
                      </Alert>
                    )}

                    {task.kind === 'GOAL_TO_SKILLS' && completeReadback && planId && (
                      <div role="status" className="grid gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-5 shadow-xs">
                        <p className="flex items-center gap-2 font-bold text-base text-primary">
                          <CheckCircle2 className="size-5" aria-hidden="true" />
                          Đã lưu và kiểm tra lộ trình cá nhân.
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Lộ trình học đã được khởi tạo thành công vào không gian học tập của bạn. Bạn có thể bắt đầu học ngay bây giờ!
                        </p>
                        <div className="flex flex-wrap gap-2.5 pt-2">
                          <Button asChild className="rounded-xl font-bold shadow-md shadow-primary/20">
                            <Link href={`/my-roadmaps/${encodeURIComponent(planId)}`}>
                              Mở lộ trình
                              <ArrowRight className="ml-1.5 size-4" />
                            </Link>
                          </Button>
                          {capabilities?.supportedKinds?.includes('ARCHIVE_CREATED_PLAN') && <Button variant="outline" className="rounded-xl" disabled={busy || !capabilities?.enabled || taskLookupTerminal} onClick={() => command('/api/learning-operator/tasks', { requestId: newPersonalCommandId(), kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId: task.taskId })}>
                            Lưu trữ lộ trình đã tạo
                          </Button>}
                          <Button variant="ghost" className="rounded-xl" onClick={startAnotherTask}>
                            Tạo yêu cầu mới
                          </Button>
                        </div>
                      </div>
                    )}

                    {task.kind === 'ARCHIVE_CREATED_PLAN' && completeReadback && (
                      <div role="status" className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm">
                        <p className="font-medium">Đã lưu trữ lộ trình này. Bạn có thể khôi phục từ danh sách lộ trình đã lưu trữ.</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button asChild variant="outline" className="rounded-xl">
                            <Link href="/my-roadmaps?status=ARCHIVED">Mở danh sách đã lưu trữ</Link>
                          </Button>
                          <Button variant="outline" className="rounded-xl" onClick={startAnotherTask}>
                            Tạo yêu cầu mới
                          </Button>
                        </div>
                      </div>
                    )}

                    {(outcome && !completeReadback || operatorTaskNeedsRecovery(task)) && (
                      <Alert variant="warning" className="rounded-2xl border-amber-300 bg-amber-50/70 text-amber-950">
                        <AlertTitle>
                          {verifiedApplied
                            ? 'Đã áp dụng nhưng dữ liệu đã thay đổi sau đó'
                            : operatorTaskNeedsRecovery(task)
                              ? 'Chưa xác minh đầy đủ kết quả'
                              : isOutsideScope
                                ? 'Mục tiêu ngoài phạm vi catalog công khai'
                                : 'Yêu cầu chưa lưu lộ trình'}
                        </AlertTitle>
                        <AlertDescription className="space-y-3">
                          <p>
                            {verifiedApplied
                              ? 'Lộ trình đã được áp dụng nhưng dữ liệu thay đổi sau đó; hãy kiểm tra bản hiện tại.'
                              : outcomeMessage}
                          </p>
                          {isOutsideScope && (
                            <div className="rounded-xl border border-amber-200/80 bg-white/80 p-3 text-xs space-y-2">
                              <p className="font-semibold text-amber-900">Gợi ý bắt đầu lại:</p>
                              <div className="flex flex-wrap gap-1.5">
                                {SAMPLE_GOALS.slice(0, 3).map((item) => (
                                  <button
                                    key={item.label}
                                    type="button"
                                    onClick={() => {
                                      startAnotherTask();
                                      setComposer(item.goal);
                                    }}
                                    className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
                                  >
                                    {item.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          {verifiedApplied && planId && (
                            <Button asChild variant="outline" className="mt-2 rounded-xl">
                              <Link href={`/my-roadmaps/${encodeURIComponent(planId)}`}>Mở lộ trình đã lưu</Link>
                            </Button>
                          )}
                        </AlertDescription>
                      </Alert>
                    )}

                    {operatorTaskNeedsRecovery(task) && (
                      <>
                        {task.outcome && 'reason' in task.outcome && task.outcome.reason === 'NO_EFFECT_FENCED' && (
                          <p role="status" className="text-sm text-muted-foreground">
                            Thao tác trước chưa tạo thay đổi. Bạn có thể tiếp tục đúng thao tác đã xác nhận.
                          </p>
                        )}
                        <p role="status" hidden={!!(task.outcome && 'reason' in task.outcome && task.outcome.reason === 'NO_EFFECT_FENCED')}
                          className="text-sm text-muted-foreground">
                          {recoveryExhausted ? 'Đã dừng việc tự động kiểm tra sau nhiều lần. Có thể kiểm tra lại thủ công khi cần.' : 'Đang kiểm tra kết quả để xác minh trạng thái cuối.'}
                        </p>
                        <Button
                          variant="outline"
                          className="rounded-xl"
                          disabled={loading || busy}
                          loading={loading}
                          onClick={() => {
                            recoveryPollRef.current = { taskId: task.taskId, attempts: 0 };
                            setRecoveryExhausted(false);
                            void refreshTask();
                          }}
                        >
                          Kiểm tra trạng thái lại
                        </Button>
                      </>
                    )}

                    {(operatorTaskNeedsRecovery(task) || canResumeOperatorTask(task)) && (
                      <Button variant="outline" className="w-fit rounded-xl" disabled={busy || !!pending || taskLookupTerminal}
                        loading={busy} onClick={() => command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/recover`, {
                          requestId: newPersonalCommandId(), expectedTaskRevision: task.revision,
                        })}>
                        {canResumeOperatorTask(task)
                          ? task.outcome && 'reason' in task.outcome && task.outcome.reason === 'NO_EFFECT_FENCED'
                            ? 'Tiếp tục thao tác đã xác nhận' : 'Tiếp tục yêu cầu an toàn'
                          : 'Kiểm tra lại kết quả'}
                      </Button>
                    )}

                    {task.kind === 'GOAL_TO_SKILLS' && task.executionMode === 'OPERATOR' && ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(task.status) && (
                      <form className="sticky bottom-0 -mx-6 grid gap-3 border-t border-border/60 bg-background/95 px-6 py-4 backdrop-blur"
                        aria-label="Gửi tin nhắn cho Trợ lý AI" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}>
                        <label htmlFor="operator-message" className="sr-only">Tin nhắn cho Trợ lý AI</label>
                        <Textarea id="operator-message" name="message" maxLength={4000} rows={2} value={composer} onChange={(event) => { workspaceDraft.markEdited(); setComposer(event.target.value); }} autoComplete="off"
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); sendMessage(); }
                          }}
                          disabled={!capabilities?.enabled || taskLookupTerminal}
                          placeholder={!canSendOperatorFeedback(task) ? 'Bạn có thể soạn tin nhắn trong lúc chờ…' : task.status === 'WAITING_CONFIRMATION' ? 'Nhắn điều bạn muốn thay đổi, hoặc hỏi về đề xuất…' : 'Trả lời Trợ lý AI…'}
                          className="min-h-16 resize-y rounded-xl" />
                        <Button type="submit" className="justify-self-end rounded-xl" disabled={busy || !!pending || !capabilities?.enabled || taskLookupTerminal || !canSendOperatorFeedback(task) || !composer.trim() || proposalEdited} loading={busy}>
                          Gửi tin nhắn
                        </Button>
                      </form>
                    )}

                    {isOperatorTaskActive(task) && (
                      <Button
                        variant="outline"
                        className="w-fit rounded-xl"
                        disabled={busy || taskLookupTerminal}
                        onClick={() => command(`/api/learning-operator/tasks/${encodeURIComponent(task.taskId)}/cancel`, { requestId: newPersonalCommandId(), expectedTaskRevision: task.revision })}
                      >
                        Dừng yêu cầu
                      </Button>
                    )}

                    {!isOperatorTaskActive(task) && !operatorTaskNeedsRecovery(task) && ['PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(task.status) && (
                      <Button variant="outline" className="w-fit rounded-xl font-semibold" disabled={!capabilities?.enabled} onClick={startAnotherTask}>
                        Bắt đầu yêu cầu mới
                      </Button>
                    )}

                    {(commandError || error) && (
                      <p role="alert" className="text-sm text-destructive rounded-lg bg-destructive/10 p-3">
                        {commandError || error} {pending && <Button variant="link" onClick={retry}>Thử lại cùng yêu cầu</Button>} {taskLookupTerminal && (
                          <>
                            <Button variant="link" onClick={() => { setError(''); if (actorId) void loadTask(actorId, task.taskId, generation.current); }}>Thử đọc lại</Button>
                            <Button variant="link" onClick={startAnotherTask}>Tạo yêu cầu mới</Button>
                          </>
                        )}
                      </p>
                    )}
                  </>
                ) : loading ? (
                  <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Đang khôi phục tiến trình…
                  </p>
                ) : (
                  <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
                    <AlertCircle aria-hidden="true" />
                    {error || 'Không tìm thấy yêu cầu.'}
                    {taskLookupTerminal && actorId && (
                      <Button variant="link" onClick={() => { setError(''); void loadTask(actorId, taskId, generation.current); }}>Thử đọc lại</Button>
                    )}
                    <Button variant="link" onClick={startAnotherTask}>Tạo yêu cầu mới</Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2.5 pt-2">
        <Button asChild variant="outline" className="rounded-xl">
          <Link href="/my-roadmaps/new">Tạo lộ trình thủ công</Link>
        </Button>
        <Button asChild variant="ghost" className="rounded-xl">
          <Link href="/my-roadmaps">Danh sách lộ trình</Link>
        </Button>
      </div>
    </PublicPageShell>
  );
}
