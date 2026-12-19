'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
} from 'lucide-react';
import {
  AGENT_RUNTIME_ERROR_MESSAGES,
  aiStudySessionViewV1Schema,
  aiUnifiedHistoryPageV1Schema,
  aiUnifiedTaskPageV1Schema,
  aiUnifiedArtifactViewV1Schema,
  aiUnifiedTaskRefV1Schema,
  type AiAnySourceRef,
  type AiCriterionArtifactViewV1,
  type AiStudySessionViewV1,
  type AiUnifiedArtifactViewV1,
  type AiUnifiedTaskRefV1,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { newPersonalCommandId, personalApi } from '../personal-client';
import { CompanionMarkdown, formatCompanionDisplayText, formatInlineText } from './companion-markdown';
import {
  clearStudySessionAnswerDrafts,
  readStudySessionAnswerDraft,
  studySessionAnswerDraftKey,
  writeStudySessionAnswerDraft,
} from './study-session-drafts';
import { unifiedWorkspaceActions, unifiedWorkspaceActionForTask } from './unified-workspace-actions';
import { personalizedStudyReviewGoal, workspaceLinkUnavailable, workspaceProjectionRetryDelay, type UnifiedWorkspaceFocus } from './agent-workspace-state';

function isSafeDisplayHref(href: string | undefined): href is string {
  return Boolean(href && (/^https?:\/\//iu.test(href) || /^\/(?!\/)/u.test(href)));
}

type FocusKind = Exclude<UnifiedWorkspaceFocus['kind'], 'workflow'>;
type ReadFocus = { kind: FocusKind; id: string };
type FocusReadback =
  | { kind: 'session'; data: AiStudySessionViewV1 }
  | { kind: 'job'; data: AiUnifiedTaskRefV1 }
  | { kind: 'artifact'; data: AiUnifiedArtifactViewV1 };

const endpoint = { session: 'sessions', job: 'tasks', artifact: 'artifacts' } as const;
const focusHeading = { session: 'Phiên ôn tập', job: 'Tác vụ phân tích', artifact: 'Kết quả phân tích' } as const;

export type UnifiedWorkspaceFocusRead =
  | { kind: 'success'; result: FocusReadback }
  | { kind: 'failure'; code: number };

export async function readUnifiedWorkspaceFocusOutcome(
  actorId: string,
  conversationId: string,
  focus: ReadFocus,
  signal: AbortSignal,
): Promise<UnifiedWorkspaceFocusRead> {
  const resourcePath = `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/${endpoint[focus.kind]}/${encodeURIComponent(focus.id)}`;
  const readResource = async () => personalApi<unknown>(resourcePath, { method: 'GET', signal }, actorId);
  let response = await readResource();
  if (signal.aborted) return { kind: 'failure', code: 0 };
  if (!response.success && response.code === 404) {
    const query = new URLSearchParams({ limit: '50', conversationId });
    const projectionPath = focus.kind === 'job'
      ? '/api/learning-companion/tasks'
      : '/api/learning-companion/history';
    if (focus.kind !== 'job') query.set('kind', focus.kind === 'session' ? 'STUDY_SESSION' : 'ARTIFACT');
    const projection = await personalApi<unknown>(`${projectionPath}?${query}`, { method: 'GET', signal }, actorId);
    if (signal.aborted) return { kind: 'failure', code: 0 };
    const page = projection.success
      ? focus.kind === 'job'
        ? aiUnifiedTaskPageV1Schema.safeParse(projection.data)
        : aiUnifiedHistoryPageV1Schema.safeParse(projection.data)
      : null;
    if (!page?.success) return { kind: 'failure', code: projection.code || 502 };
    const listed = page.data.items.find((item) => item.id === focus.id && item.conversationId === conversationId);
    if (!listed) return { kind: 'failure', code: 404 };
    if (focus.kind === 'job') return { kind: 'success', result: { kind: 'job', data: listed as AiUnifiedTaskRefV1 } };
    response = await readResource();
    if (signal.aborted) return { kind: 'failure', code: 0 };
  }
  if (!response.success) return { kind: 'failure', code: response.code };
  const matches = (data: { id: string; conversationId: string }) => data.id === focus.id && data.conversationId === conversationId;
  switch (focus.kind) {
    case 'session': {
      const view = aiStudySessionViewV1Schema.safeParse(response.data);
      return view.success && matches(view.data)
        ? { kind: 'success', result: { kind: focus.kind, data: view.data } }
        : { kind: 'failure', code: view.success ? 404 : 502 };
    }
    case 'job': {
      const view = aiUnifiedTaskRefV1Schema.safeParse(response.data);
      return view.success && matches(view.data)
        ? { kind: 'success', result: { kind: focus.kind, data: view.data } }
        : { kind: 'failure', code: view.success ? 404 : 502 };
    }
    case 'artifact': {
      const view = aiUnifiedArtifactViewV1Schema.safeParse(response.data);
      return view.success && matches(view.data)
        ? { kind: 'success', result: { kind: focus.kind, data: view.data } }
        : { kind: 'failure', code: view.success ? 404 : 502 };
    }
  }
}

export async function readUnifiedWorkspaceFocus(
  actorId: string,
  conversationId: string,
  focus: ReadFocus,
  signal: AbortSignal,
): Promise<FocusReadback | null> {
  const outcome = await readUnifiedWorkspaceFocusOutcome(actorId, conversationId, focus, signal);
  return outcome.kind === 'success' ? outcome.result : null;
}

export const unifiedTaskStatusText: Record<AiUnifiedTaskRefV1['status'], string> = {
  QUEUED: 'Yêu cầu đang chờ xử lý.',
  RUNNING: 'Đang phân tích.',
  COMPLETED: 'Đã hoàn tất.',
  FAILED: 'Chưa thể xử lý yêu cầu này.',
  CANCELLED: 'Đã ghi nhận yêu cầu dừng.',
  UNKNOWN: 'Chưa xác định được kết quả. Hãy kiểm tra lại yêu cầu này.',
  STALE: 'Yêu cầu cần được kiểm tra lại vì ngữ cảnh đã đổi.',
  EXPIRED: 'Yêu cầu đã hết hạn.',
};

const sessionStatusText: Record<AiStudySessionViewV1['status'], string> = {
  ACTIVE: 'Đang ôn tập.',
  COMPLETED: 'Đã hoàn tất phiên ôn tập.',
  CANCELLED: 'Đã dừng phiên ôn tập.',
  EXPIRED: 'Phiên ôn tập đã hết hạn.',
  REVOKED: 'Phiên ôn tập không còn khả dụng.',
};

export const canRespondToStudyStage = (stage: AiStudySessionViewV1['stage']) =>
  stage === 'QUESTION' || stage === 'FEEDBACK' || stage === 'REVEALED';

export const canRevealCoachExplanation = (session: AiStudySessionViewV1) =>
  session.sessionVersion === 2 && session.status === 'ACTIVE' && !session.pendingTurnId
  && (session.stage === 'QUESTION' || session.stage === 'FEEDBACK')
  && (session.currentQuestionAttemptCount ?? 0) >= 2 && Boolean(session.question);

export const studyResponseActionLabel = (stage: AiStudySessionViewV1['stage']) =>
  stage === 'REVEALED' ? 'Kết thúc & xem tổng kết' : 'Gửi câu trả lời';

export function studySummaryAction(session: AiStudySessionViewV1): { sessionId: string; summary: string } | null {
  return session.status === 'COMPLETED' && session.summary?.trim()
    ? { sessionId: session.id, summary: session.summary }
    : null;
}

export function studyQuizTopicResultLabel(topic: { correctCount: number; wrongCount: number; unansweredCount: number }): string {
  if (topic.wrongCount > 0) return 'Cần luyện thêm';
  if (topic.unansweredCount > 0) return 'Chưa kiểm tra đủ';
  return 'Đúng trong phiên này';
}

function StudyChoiceButton({
  label,
  trimmedChoice,
  letter,
  selected,
  busy,
  onSelect,
}: {
  label: string;
  trimmedChoice: string;
  letter: string;
  selected: boolean;
  busy: boolean;
  onSelect: (trimmedChoice: string, optionLabel: string, letter: string) => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={selected}
      onClick={() => onSelect(trimmedChoice, label, letter)}
      className={cn(
        'flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm leading-relaxed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        selected
          ? 'border-primary bg-primary/10 font-medium text-foreground shadow-2xs'
          : 'border-border/80 bg-background/80 text-foreground hover:border-primary/40 hover:bg-primary/5',
      )}
    >
      <span className="min-w-0 flex-1">{label}</span>
      {selected && <span className="shrink-0 text-xs font-semibold text-primary">Bạn chọn</span>}
    </button>
  );
}

type SafeFocusErrorStatus = 400 | 401 | 403 | 404 | 409 | 422 | 429 | 503;
const SAFE_FOCUS_ERROR_MESSAGES: Record<SafeFocusErrorStatus, string> = {
  400: 'Yêu cầu chưa hợp lệ. Hãy kiểm tra thông tin rồi thử lại.',
  401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Nội dung này không còn khả dụng.',
  409: 'Nội dung đã thay đổi. Hãy tải lại rồi thử lại.',
  422: 'Thông tin chưa hợp lệ. Hãy kiểm tra rồi thử lại.',
  429: 'Có quá nhiều yêu cầu. Vui lòng chờ rồi thử lại.',
  503: 'Dịch vụ tạm thời chưa khả dụng. Vui lòng thử lại sau.',
};
const isSafeFocusErrorStatus = (code: number): code is SafeFocusErrorStatus =>
  code === 400 || code === 401 || code === 403 || code === 404 || code === 409 || code === 422 || code === 429 || code === 503;

function studyDraftStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function safeFocusErrorMessage(error: { code: number; message: string; data?: unknown }): string {
  if (error.code === 400 && error.data && typeof error.data === 'object' && 'reason' in error.data) {
    const { reason } = error.data;
    if (reason === 'STUDY_TOPIC_REQUIRED' || reason === 'STUDY_TOPIC_UNSUPPORTED' || reason === 'STUDY_TOPIC_NEEDS_MAIN') {
      return AGENT_RUNTIME_ERROR_MESSAGES[reason].message;
    }
  }
  return isSafeFocusErrorStatus(error.code)
    ? SAFE_FOCUS_ERROR_MESSAGES[error.code]
    : 'Chưa thể thực hiện yêu cầu lúc này. Vui lòng thử lại.';
}

export function legacyFocusSourceLabel(source: AiAnySourceRef): string {
  return source.sourceOwner === 'EXTERNAL'
    ? source.normalizedUrl ?? source.publisherKey ?? 'Tài liệu tham khảo'
    : 'Nguồn NexEdu chưa thể xác minh';
}

const verdictBadgeLabel: Record<'SUPPORTED' | 'CONTRADICTED' | 'INSUFFICIENT' | 'CONFLICT', { label: string; className: string }> = {
  SUPPORTED: { label: 'Đạt kiểm chứng', className: 'border-success/40 bg-success/10 text-success' },
  CONTRADICTED: { label: 'Bị phủ định', className: 'border-destructive/40 bg-destructive/10 text-destructive' },
  INSUFFICIENT: { label: 'Chưa đủ căn cứ', className: 'border-warning/40 bg-warning/10 text-warning' },
  CONFLICT: { label: 'Có mâu thuẫn', className: 'border-warning/50 bg-warning/15 text-warning' },
};

const guardLabelVi: Record<'P_id' | 'P_exp' | 'P_span' | 'P_opt' | 'P_ver' | 'P_scope', string> = {
  P_id: 'Định danh nguồn',
  P_exp: 'Quyền sử dụng & hạn nguồn',
  P_span: 'Trích dẫn nguyên văn',
  P_opt: 'Khớp sản phẩm & phương án',
  P_ver: 'Khớp dải phiên bản',
  P_scope: 'Khớp nền tảng & chủ đề',
};

const guardStatusVi: Record<'PASS' | 'FAIL' | 'UNAVAILABLE' | 'NOT_REQUIRED', { label: string; className: string }> = {
  PASS: { label: 'Đạt', className: 'text-success' },
  FAIL: { label: 'Chưa đạt', className: 'text-destructive' },
  UNAVAILABLE: { label: 'Chưa xác định', className: 'text-muted-foreground' },
  NOT_REQUIRED: { label: 'Không bắt buộc', className: 'text-muted-foreground' },
};

function formatNaturalOptionLabel(
  optionId: string,
  optionLabels?: Record<string, string>,
  option?: AiCriterionArtifactViewV1['options'][number],
): string {
  const mapped = optionLabels?.[optionId]?.trim();
  if (mapped) return mapped;
  if (option) {
    const product = option.productId;
    return option.release ? `${product} ${option.release}` : (optionId.startsWith('OPT_') ? product : optionId);
  }
  return optionId;
}

export function CriterionVerificationSection({
  verification,
  optionLabels,
  defaultExpanded = false,
}: {
  verification: AiCriterionArtifactViewV1;
  optionLabels?: Record<string, string>;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const isRecommend = verification.decision.type === 'RECOMMEND';
  const evidenceMap = new Map(verification.evidence.map((item) => [item.id, item]));
  const criterionMap = new Map(verification.criteria.map((item) => [item.id, item]));
  const optionMap = new Map(verification.options.map((item) => [item.id, item]));
  const cellMap = new Map(verification.cells.map((cell) => [`${cell.optionId}\u0000${cell.criterionId}`, cell]));
  const labelFor = (optionId: string) => formatNaturalOptionLabel(optionId, optionLabels, optionMap.get(optionId));

  return (
    <div className="space-y-2.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        {expanded ? 'Ẩn bảng so sánh' : 'Xem bảng so sánh'}
      </Button>
      {expanded && (
        <section aria-label="Kiểm chứng bằng chứng theo tiêu chí" className="space-y-3 rounded-xl border border-border/70 bg-card/80 p-3.5 text-sm">
          <div
            role="status"
            className={cn(
              'space-y-1 rounded-lg border px-3 py-2.5',
              isRecommend ? 'border-success/40 bg-success/10' : 'border-warning/40 bg-warning/10',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-foreground">Kiểm chứng bằng chứng</p>
              <span
                className={cn(
                  'rounded-full border px-2 py-0.5 text-xs font-medium',
                  isRecommend ? 'border-success/40 bg-background/80 text-success' : 'border-warning/40 bg-background/80 text-warning',
                )}
              >
                {isRecommend ? 'Đạt toàn bộ tiêu chí bắt buộc' : 'Chưa xác minh đủ toàn bộ tiêu chí'}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-foreground/90">{verification.decision.summary}</p>
            {verification.decision.type === 'DEFER' && verification.decision.blockingCells.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Ô tiêu chí chưa thông qua:{' '}
                {verification.decision.blockingCells
                  .map((cell) => `${labelFor(cell.optionId)} · ${criterionMap.get(cell.criterionId)?.text ?? cell.criterionId}`)
                  .join('; ')}
              </p>
            )}
          </div>

          <p className="rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-xs text-muted-foreground">
            {verification.structuralNotice}
          </p>

          <div className="overflow-x-auto rounded-lg border border-border/70 bg-background/70">
            <table className="w-full min-w-[480px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border/70 bg-muted/40">
                  <th scope="col" className="px-3 py-2 font-semibold text-foreground">Phương án</th>
                  {verification.criteria.map((criterion) => (
                    <th key={criterion.id} scope="col" className="px-3 py-2 font-semibold text-foreground">
                      {criterion.text}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {verification.options.map((option) => (
                  <tr key={option.id} className="border-b border-border/60 last:border-b-0 align-top">
                    <th scope="row" className="whitespace-nowrap px-3 py-2.5 font-medium text-foreground">
                      {labelFor(option.id)}
                    </th>
                    {verification.criteria.map((criterion) => {
                      const cell = cellMap.get(`${option.id}\u0000${criterion.id}`);
                      if (!cell) {
                        return <td key={criterion.id} className="px-3 py-2.5 text-muted-foreground">—</td>;
                      }
                      const effective = verdictBadgeLabel[cell.effectiveVerdict];
                      const rawChanged = cell.rawVerdict !== cell.effectiveVerdict;
                      return (
                        <td key={criterion.id} className="min-w-[180px] space-y-1.5 px-3 py-2.5">
                          <span className={cn('inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium', effective.className)}>
                            {effective.label}
                          </span>
                          {rawChanged && (
                            <p className="text-[11px] text-muted-foreground">
                              Nhận định ban đầu: <span className="font-medium text-foreground">{verdictBadgeLabel[cell.rawVerdict].label}</span>
                              {' → '}{effective.label}
                            </p>
                          )}
                          {cell.reasonSummaries.length > 0 && (
                            <p className="text-[11px] text-muted-foreground">{cell.reasonSummaries[0]}</p>
                          )}
                          {(cell.anchors.length > 0 || cell.reasonSummaries.length > 1) && (
                            <details className="pt-0.5">
                              <summary className="cursor-pointer select-none text-[11px] font-medium text-primary hover:underline">
                                Chi tiết bằng chứng
                              </summary>
                              <div className="mt-1.5 space-y-2">
                                {cell.reasonSummaries.length > 1 && (
                                  <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                                    {cell.reasonSummaries.slice(1).map((reason, idx) => (
                                      <li key={idx}>{reason}</li>
                                    ))}
                                  </ul>
                                )}
                                {cell.anchors.map((anchor, anchorIdx) => {
                                  const source = evidenceMap.get(anchor.evidenceId);
                                  return (
                                    <div key={`${anchor.evidenceId}:${anchorIdx}`} className="space-y-1 rounded-md border border-border/60 bg-muted/30 p-2 text-xs">
                                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                                        <span className={cn('font-medium', anchor.relation === 'SUPPORTS' ? 'text-success' : 'text-destructive')}>
                                          {anchor.relation === 'SUPPORTS' ? 'Ủng hộ' : 'Phủ định'}
                                        </span>
                                        {source && (
                                          isSafeDisplayHref(source.url) ? (
                                            <a
                                              href={source.url}
                                              target={source.url.startsWith('http') ? '_blank' : undefined}
                                              rel={source.url.startsWith('http') ? 'noopener noreferrer' : undefined}
                                              className="truncate text-primary underline underline-offset-2 hover:text-primary/80"
                                            >
                                              {source.url}
                                            </a>
                                          ) : (
                                            <span className="truncate text-muted-foreground">{source.url}</span>
                                          )
                                        )}
                                      </div>
                                      <blockquote className="border-l-2 border-primary/40 pl-2 italic text-foreground/90">
                                        &ldquo;{anchor.quote}&rdquo;
                                      </blockquote>
                                      {source && (
                                        <div className="flex flex-wrap gap-1 text-[11px] text-muted-foreground">
                                          {source.productId && <span className="rounded bg-background px-1.5 py-0.5">{source.productId}</span>}
                                          {source.release && <span className="rounded bg-background px-1.5 py-0.5">phiên bản {source.release}</span>}
                                          {source.platform && <span className="rounded bg-background px-1.5 py-0.5">{source.platform}</span>}
                                          {source.topic && <span className="rounded bg-background px-1.5 py-0.5">{source.topic}</span>}
                                        </div>
                                      )}
                                      {anchor.checks.length > 0 && (
                                        <details className="pt-1">
                                          <summary className="cursor-pointer select-none text-[11px] font-medium text-primary hover:underline">
                                            Chi tiết 6 bước kiểm chứng ({anchor.checks.filter((c) => c.status === 'PASS').length}/{anchor.checks.length} đạt)
                                          </summary>
                                          <ul className="mt-1 space-y-0.5 text-[11px]">
                                            {anchor.checks.map((check) => {
                                              const statusInfo = guardStatusVi[check.status];
                                              return (
                                                <li key={check.guard} className="flex flex-col gap-0.5">
                                                  <span className="flex items-center justify-between gap-2">
                                                    <span className="text-foreground">{guardLabelVi[check.guard]}</span>
                                                    <span className={cn('font-medium', statusInfo.className)}>{statusInfo.label}</span>
                                                  </span>
                                                  {check.reasonSummary && <span className="text-muted-foreground">{check.reasonSummary}</span>}
                                                </li>
                                              );
                                            })}
                                          </ul>
                                        </details>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </details>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export function UnifiedWorkspaceFocusPanel({
  actorId, conversationId, kind, id, onClose, onSelectArtifact, onUseStudySummary,
  onPrepareRoadmapFromArtifact, onContinueStudy, onArtifactDeleted, expanded, canExpand, onToggleExpanded,
}: {
  actorId: string;
  conversationId: string;
  kind: FocusKind;
  id: string;
  onClose: () => void;
  onSelectArtifact: (id: string) => void;
  onUseStudySummary?: (summary: string, sessionId: string, label: string) => void;
  onPrepareRoadmapFromArtifact?: (summary: string, artifactId: string, label: string) => void;
  onContinueStudy?: (goal: string) => void;
  onArtifactDeleted?: () => void;
  expanded: boolean;
  canExpand: boolean;
  onToggleExpanded: () => void;
}) {
  const focusKey = `${kind}:${id}`;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const [request, setRequest] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; result: FocusReadback | null }>();
  const [failedReads, setFailedReads] = useState(0);
  const failedReadsRef = useRef(0);
  const [pollFailure, setPollFailure] = useState<'ACCESS' | 'NOT_FOUND' | 'RETRY' | null>(null);
  const [writing, setBusy] = useState(false);
  const [checkingAnswer, setCheckingAnswer] = useState<{ key: string; revision: number; rechecked: boolean }>();
  const verifyingAnswer = checkingAnswer?.key === focusKey;
  const busy = writing || verifyingAnswer;
  const [sessionAction, setSessionAction] = useState<string>();
  const submitting = useRef(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [responseText, setResponseText] = useState('');
  const [selectedChoice, setSelectedChoice] = useState('');
  const [selfExplanationText, setSelfExplanationText] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const view = loaded?.key === focusKey ? loaded.result : undefined;
  const feature = view?.kind === 'job' ? unifiedWorkspaceActionForTask(view.data.kind)
    : kind === 'session' ? 'study' : 'analysis';
  const FeatureIcon = unifiedWorkspaceActions[feature].Icon;
  const completedStudyAction = view?.kind === 'session' ? studySummaryAction(view.data) : null;
  const s = view?.kind === 'session' ? view.data : null;
  const currentQuestionId = view?.kind === 'session' ? view.data.question?.id : undefined;
  const isV2 = s?.sessionVersion === 2;
  const isBatchQuiz = s?.quizMode === 'BATCH_MCQ_V1';
  const analyzing = sessionAction === 'reveal' || Boolean(s?.pendingTurnId);
  const attemptCount = s?.currentQuestionAttemptCount ?? 0;
  const canRevealAtLimit = s ? !isBatchQuiz && canRevealCoachExplanation(s) : false;
  const canAdvanceNext = Boolean(s && !isBatchQuiz && isV2 && s.status === 'ACTIVE' && !s.pendingTurnId
    && (s.stage === 'FEEDBACK' || s.stage === 'REVEALED') && s.question?.id);
  const agendaTopics = [...new Set((s?.agenda ?? []).map((item) => item.topic.trim()).filter(Boolean))];
  const displayTitle = agendaTopics.length === 1 ? agendaTopics[0] : undefined;
  const evidenceLabel = s?.evidenceMode === 'CATALOG'
    ? 'Theo nguồn NexEdu'
    : s?.evidenceMode === 'GENERAL'
      ? 'Kiến thức nền tảng chung'
      : s?.evidenceMode === 'MIXED'
        ? 'Kết hợp nguồn & kiến thức chung'
        : undefined;
  const sessionDraftKey = view?.kind === 'session' && currentQuestionId
    ? studySessionAnswerDraftKey({ actorId, conversationId, sessionId: id, questionId: currentQuestionId, revision: view.data.revision })
    : undefined;
  const pendingFocusQuestionId = useRef<string | null>(null);
  const previousQuestionId = useRef<string | null>(null);

  useEffect(() => { headingRef.current?.focus(); }, [focusKey]);

  useEffect(() => {
    let current = true;
    void Promise.resolve().then(() => {
      if (!current) return;
      const storage = studyDraftStorage();
      const draft = sessionDraftKey && storage ? readStudySessionAnswerDraft(storage, sessionDraftKey) : null;
      setSelectedChoice(draft?.selectedChoice ?? '');
      setResponseText(draft?.responseText ?? '');
      setSelfExplanationText(draft?.selfExplanationText ?? '');
    });
    return () => { current = false; };
  }, [currentQuestionId, focusKey, sessionDraftKey]);

  useEffect(() => {
    if (view?.kind === 'session' && (view.data.status !== 'ACTIVE' || pollFailure === 'ACCESS' || pollFailure === 'NOT_FOUND')) {
      const storage = studyDraftStorage();
      if (storage) clearStudySessionAnswerDrafts(storage, actorId, id);
    }
  }, [actorId, id, pollFailure, view]);

  useEffect(() => {
    const previous = previousQuestionId.current;
    previousQuestionId.current = currentQuestionId ?? null;
    if (previous && currentQuestionId && previous !== currentQuestionId) {
      questionHeadingRef.current?.focus();
    }
  }, [currentQuestionId]);

  useEffect(() => {
    if (!pendingFocusQuestionId.current || pendingFocusQuestionId.current !== currentQuestionId) return;
    if (view?.kind !== 'session' || !view.data.currentAnswer) return;
    pendingFocusQuestionId.current = null;
    feedbackRef.current?.focus();
  }, [currentQuestionId, view]);

  const persistStudyDraft = (draft: { responseText?: string; selectedChoice?: string; selfExplanationText?: string }) => {
    const storage = studyDraftStorage();
    if (!sessionDraftKey || !storage) return;
    writeStudySessionAnswerDraft(storage, sessionDraftKey, {
      responseText: draft.responseText ?? responseText,
      selectedChoice: draft.selectedChoice ?? selectedChoice,
      selfExplanationText: draft.selfExplanationText ?? selfExplanationText,
    });
  };

  const handleStudyChoice = (trimmedChoice: string, optionLabel: string, letter: string) => {
    setSelectedChoice(trimmedChoice);
    if (isBatchQuiz && s) {
      persistStudyDraft({ selectedChoice: trimmedChoice });
      void runSessionAction('responses', s.revision, { response: letter });
    } else {
      setResponseText(optionLabel);
      persistStudyDraft({ selectedChoice: trimmedChoice, responseText: optionLabel });
    }
  };

  const shouldPollSession = view?.kind === 'session' && view.data.status === 'ACTIVE'
    && (Boolean(view.data.pendingTurnId) || (verifyingAnswer && !pollFailure));
  const shouldPollJob = view?.kind === 'job' && (view.data.status === 'QUEUED' || view.data.status === 'RUNNING');

  useEffect(() => {
    const onOnline = () => {
      if (shouldPollSession || shouldPollJob || pollFailure === 'RETRY') {
        failedReadsRef.current = 0;
        setFailedReads(0);
        setPollFailure(null);
        setRequest((value) => value + 1);
      }
    };
    const onFocus = () => {
      onOnline();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') onOnline();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [pollFailure, shouldPollJob, shouldPollSession]);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]);
    void readUnifiedWorkspaceFocusOutcome(actorId, conversationId, { kind, id }, signal).then((outcome) => {
      if (controller.signal.aborted) return;
      if (outcome.kind === 'failure') {
        if (outcome.code === 401 || outcome.code === 403) {
          failedReadsRef.current = 6;
          setFailedReads(6);
          setPollFailure('ACCESS');
          setLoaded({ key: focusKey, result: null });
        } else if (outcome.code === 404) {
          failedReadsRef.current = 6;
          setFailedReads(6);
          setPollFailure('NOT_FOUND');
          setLoaded({ key: focusKey, result: null });
        } else {
          const nextFailure = failedReadsRef.current + 1;
          failedReadsRef.current = nextFailure;
          setFailedReads(nextFailure);
          if (nextFailure >= 5) setPollFailure('RETRY');
        }
        return;
      }
      failedReadsRef.current = 0;
      setFailedReads(0);
      setPollFailure(null);
      const result = outcome.result;
      if (checkingAnswer?.key === focusKey && result?.kind === 'session') {
        // The first read after a lost response may precede the committed grade.
        if (result.data.revision > checkingAnswer.revision || (checkingAnswer.rechecked && result.data.revision === checkingAnswer.revision)) {
          setCheckingAnswer(undefined);
          if (result.data.revision > checkingAnswer.revision) setErrorMsg('');
        } else {
          setCheckingAnswer({ ...checkingAnswer, rechecked: true });
        }
      }
      {
        setLoaded((prev) => {
          if (result?.kind === 'session' && prev?.key === focusKey && prev.result?.kind === 'session'
            && result.data.revision < prev.result.data.revision) {
            return { ...prev };
          }
          return { key: focusKey, result };
        });
      }
    });
    return () => controller.abort();
  }, [actorId, conversationId, focusKey, id, kind, request]);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (!shouldPollSession && !shouldPollJob && failedReads === 0) return;
    const retryDelay = failedReads > 0 ? workspaceProjectionRetryDelay(failedReads) : null;
    if (failedReads > 0 && retryDelay === null) return;
    const timer = setTimeout(() => setRequest((value) => value + 1), retryDelay ?? (shouldPollSession ? 1800 : 3000));
    return () => clearTimeout(timer);
  }, [failedReads, loaded, shouldPollJob, shouldPollSession]);

  const retryFocusRead = () => {
    failedReadsRef.current = 0;
    setFailedReads(0);
    setPollFailure(null);
    setErrorMsg('');
    setRequest((value) => value + 1);
  };

  const runSessionAction = async (
    action: 'responses' | 'hints' | 'reveal' | 'next' | 'finish' | 'cancel',
    expectedRevision: number,
    payload?: Record<string, unknown>,
  ): Promise<boolean> => {
    if (busy || submitting.current) return false;
    if (action === 'responses' && currentQuestionId) pendingFocusQuestionId.current = currentQuestionId;
    submitting.current = true;
    setBusy(true);
    setSessionAction(action);
    setErrorMsg('');
    try {
      const schemaVersion = action === 'next' || action === 'finish' ? 2 : 1;
      const result = await personalApi<unknown>(
        `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/sessions/${encodeURIComponent(id)}/${action}`,
        {
          method: 'POST', signal: AbortSignal.timeout(30_000),
          body: JSON.stringify({ schemaVersion, requestId: newPersonalCommandId(), expectedRevision, ...payload }),
        },
        actorId,
      );
      if (!result.success) {
        if (action === 'responses') setCheckingAnswer({ key: focusKey, revision: expectedRevision, rechecked: false });
        setErrorMsg(safeFocusErrorMessage(result));
        setRequest(value => value + 1);
        return false;
      }
      const parsedSession = aiStudySessionViewV1Schema.safeParse(result.data);
      if (!parsedSession.success || parsedSession.data.id !== id || parsedSession.data.conversationId !== conversationId) {
        if (action === 'responses') setCheckingAnswer({ key: focusKey, revision: expectedRevision, rechecked: false });
        setErrorMsg('Chưa xác minh được kết quả. Vui lòng kiểm tra lại phiên ôn tập.');
        setRequest(value => value + 1);
        return false;
      }
      setLoaded({ key: focusKey, result: { kind: 'session', data: parsedSession.data } });
      if (action === 'responses') {
        if (currentQuestionId) pendingFocusQuestionId.current = currentQuestionId;
        const storage = studyDraftStorage();
        if (sessionDraftKey && storage) writeStudySessionAnswerDraft(storage, sessionDraftKey, { responseText: '', selectedChoice: '', selfExplanationText: '' });
        setResponseText('');
        setSelectedChoice('');
      }
      if (action === 'next' || action === 'finish') {
        const storage = studyDraftStorage();
        if (storage) clearStudySessionAnswerDrafts(storage, actorId, id);
        setSelfExplanationText('');
        setSelectedChoice('');
      }
      if (action === 'cancel') {
        const storage = studyDraftStorage();
        if (storage) clearStudySessionAnswerDrafts(storage, actorId, id);
      }
      return true;
    } finally {
      submitting.current = false;
      setSessionAction(undefined);
      setBusy(false);
    }
  };

  const runCancelJob = async (expectedRevision: number) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    const result = await personalApi<unknown>(
      `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/tasks/${encodeURIComponent(id)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ schemaVersion: 1, requestId: newPersonalCommandId(), expectedRevision }),
      },
      actorId,
    );
    setBusy(false);
    if (!result.success) {
      setErrorMsg(safeFocusErrorMessage(result));
      return;
    }
    setRequest((value) => value + 1);
  };

  const runDeleteArtifact = async (expectedRevision: number) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    const result = await personalApi<unknown>(
      `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/artifacts/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ schemaVersion: 1, requestId: newPersonalCommandId(), expectedRevision }),
      },
      actorId,
    );
    setBusy(false);
    if (!result.success) {
      setErrorMsg(safeFocusErrorMessage(result));
      return;
    }
    setDeleteConfirmOpen(false);
    setRequest((value) => value + 1);
    onArtifactDeleted?.();
  };

  return (
    <section aria-labelledby="unified-workspace-focus-title" className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 break-words">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="unified-workspace-focus-title" ref={headingRef} tabIndex={-1} className="text-h2 flex items-center gap-2">
            <FeatureIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
            {kind === 'job' ? unifiedWorkspaceActions[feature].label : focusHeading[kind]}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {canExpand && <Button type="button" size="sm" variant="outline" aria-pressed={expanded}
              aria-label={expanded ? 'Thu về chia đôi' : 'Mở rộng Workspace'} onClick={onToggleExpanded}>
              {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
              {expanded ? 'Thu về chia đôi' : 'Mở rộng Workspace'}
            </Button>}
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Quay lại hội thoại</Button>
          </div>
        </div>
        {errorMsg && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{errorMsg}</p>}
        {pollFailure && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span>{pollFailure === 'ACCESS' ? 'Bạn không còn quyền xem nội dung này.'
            : pollFailure === 'NOT_FOUND' ? 'Không tìm thấy nội dung trong hội thoại hoặc danh sách tác vụ.'
              : 'Chưa thể cập nhật trạng thái sau nhiều lần thử.'}</span>
          <Button type="button" size="sm" variant="outline" onClick={retryFocusRead}>Tải lại trạng thái</Button>
        </div>}
        {view === undefined && <p role="status" className="text-sm text-muted-foreground">Đang tải nội dung…</p>}
        {view === null && !pollFailure && <p role="alert" className="text-sm text-destructive">{workspaceLinkUnavailable}</p>}
        {view?.kind === 'job' && (
          <>
            <p role="status" className="text-sm text-muted-foreground">{unifiedTaskStatusText[view.data.status]}</p>
            <div className="flex flex-wrap gap-2">
              {view.data.artifactId && (
                <Button type="button" onClick={() => onSelectArtifact(view.data.artifactId!)}>Xem kết quả</Button>
              )}
              {(view.data.status === 'QUEUED' || view.data.status === 'RUNNING') && (
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void runCancelJob(view.data.revision)}>
                  Hủy tác vụ
                </Button>
              )}
            </div>
          </>
        )}
        {s && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <p role="status" className="text-sm text-muted-foreground">{s.status === 'ACTIVE' && s.currentQuestionIndex === 0 ? 'Đang chuẩn bị phiên ôn.' : sessionStatusText[s.status]}</p>
              {isV2 && s.questionTarget && s.currentQuestionIndex !== 0 && (
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                  Câu {Math.min(s.questionTarget, Math.max(1, s.currentQuestionIndex ?? 1))}/{s.questionTarget}
                </span>
              )}
              {isBatchQuiz && s.quizProgress && s.quizProgress.answeredCount > 0 && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-medium text-foreground">
                  Đúng {s.quizProgress.correctCount}/{s.quizProgress.answeredCount}
                </span>
              )}
            {evidenceLabel && (
                <span className="rounded-full border border-border bg-secondary/50 px-2.5 py-0.5 text-foreground">
                  {evidenceLabel}
                </span>
              )}
            </div>
            {isV2 && s.status === 'ACTIVE' && s.questionTarget && s.currentQuestionIndex !== 0 && s.stage !== 'SUMMARY' && (
              <p role="status" aria-label="Tiến độ phiên ôn" className="text-sm font-medium text-foreground">
                Đang ôn · Câu {Math.min(s.questionTarget, Math.max(1, s.currentQuestionIndex ?? 1))}/{s.questionTarget}
                {' · '}Đã trả lời {s.quizSummary?.answeredCount ?? s.quizProgress?.answeredCount ?? s.completedQuestionIds?.length ?? 0}/{s.questionTarget}
              </p>
            )}
            {displayTitle && <p className="text-lg font-semibold leading-snug text-foreground">{displayTitle}</p>}
            {s.goal && <div className="space-y-0.5"><p className="text-xs font-medium text-muted-foreground">Mục tiêu</p><p className="text-sm font-medium">{s.goal}</p></div>}
            {!!s.coverageNotes?.length && (
              <div className="rounded-lg border border-border/70 bg-secondary/30 px-3 py-2 text-xs text-muted-foreground">
                {s.coverageNotes.map((note, idx) => <p key={idx}>{note}</p>)}
              </div>
            )}
            {(s.stage === 'SUMMARY' || s.status === 'COMPLETED') && (
              <section aria-label="Tổng kết phiên ôn tập" className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-4">
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-primary">Tổng kết phiên ôn tập</h3>
                  {s.quizSummary ? (
                    <p role="status" className="text-sm font-medium text-foreground">
                      Đã trả lời {s.quizSummary.answeredCount}/{s.quizSummary.targetCount} câu · Đúng {s.quizSummary.correctCount}{s.quizSummary.answeredCount > 0 ? `/${s.quizSummary.answeredCount}` : ''}
                      {' · '}Cần xem lại {s.quizSummary.wrongCount} · Chưa làm {s.quizSummary.unansweredCount}
                    </p>
                  ) : s.quizProgress && (
                    <p role="status" className="text-sm font-medium text-foreground">
                      Đã trả lời {s.quizProgress.answeredCount}/{s.quizProgress.totalCount} câu · Đúng {s.quizProgress.correctCount}/{s.quizProgress.answeredCount}
                    </p>
                  )}
                </div>
                {s.quizSummary?.nextStep && (
                  <div className="space-y-3 text-sm leading-relaxed [overflow-wrap:anywhere]">
                    {!!s.quizSummary.reviewItems?.length && (
                      <p>Mỗi lựa chọn sai là một dấu hiệu cần kiểm tra lại. Một câu chưa đủ để kết luận bạn yếu ở phần này.</p>
                    )}
                    {s.quizSummary.reviewItems?.map((item, index) => (
                      <details key={item.questionNumber} open={index < 3} className="space-y-2 rounded-lg border border-border bg-card p-3">
                        <summary className="cursor-pointer font-semibold">Câu {item.questionNumber} · {item.focusConcept}</summary>
                        <p>{item.prompt}</p>
                        <p><strong>Bạn chọn</strong> · {item.selectedChoice}</p>
                        <p><strong>Đáp án đúng</strong> · {item.correctChoice}</p>
                        <p>{item.explanation}</p>
                        {!!item.sourceRefIds?.length && <p className="text-xs text-muted-foreground">Theo tài liệu NexEdu dùng cho câu {item.questionNumber}</p>}
                      </details>
                    ))}
                    <h4 className="font-semibold">{s.quizSummary.wrongCount || s.quizSummary.unansweredCount ? 'Nên ôn tiếp' : 'Bạn có thể dừng ở đây'}</h4>
                    <p>{s.quizSummary.nextStep}</p>
                  </div>
                )}
                {s.quizSummary && s.quizSummary.topics.length > 0 && (
                  <details open={!s.quizSummary.nextStep}>
                    <summary className="cursor-pointer text-sm font-medium">Kết quả theo chủ đề</summary>
                  <ul className="space-y-2">
                    {s.quizSummary.topics.map((topic) => (
                      <li key={topic.focusConcept} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border/70 bg-background/80 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1 break-words font-medium text-foreground">{topic.focusConcept}</span>
                        <span className="text-xs text-muted-foreground">
                          {studyQuizTopicResultLabel(topic)} · Đúng {topic.correctCount}{topic.answeredCount > 0 ? `/${topic.answeredCount}` : ''} · Cần xem lại {topic.wrongCount} · Chưa làm {topic.unansweredCount}
                        </span>
                      </li>
                    ))}
                  </ul>
                  </details>
                )}
                {s.quizSummary && !s.quizSummary.nextStep && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Kết quả phản ánh câu trả lời trong phiên này; một câu đúng chưa đủ để kết luận đã thành thạo.
                  </p>
                )}
                {s.summary && !s.quizSummary && <CompanionMarkdown text={s.summary} />}
                {s.quizSummary && onContinueStudy && (() => {
                  const wrongGoal = personalizedStudyReviewGoal(s.quizSummary.reviewItems?.map(item => ({
                    focusConcept: item.focusConcept, wrongCount: 1,
                  })) ?? s.quizSummary.topics, s.goal);
                  const unfinishedTopics = s.quizSummary.topics.filter((topic) => topic.unansweredCount > 0)
                    .map((topic) => topic.focusConcept.trim()).filter(Boolean).slice(0, 3);
                  const nextGoal = wrongGoal ?? (unfinishedTopics.length
                    ? `Ôn tiếp phần chưa hoàn thành về ${unfinishedTopics.join(', ')}`
                    : null);
                  return nextGoal ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => onContinueStudy(nextGoal)}>
                      {wrongGoal ? 'Ôn tiếp phần cần củng cố' : 'Ôn tiếp phần chưa hoàn thành'}
                    </Button>
                  ) : null;
                })()}
              </section>
            )}
            {s.question && s.stage !== 'SUMMARY' && s.status !== 'COMPLETED' && (
              <div className="space-y-3 rounded-xl border border-border bg-card/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 ref={questionHeadingRef} tabIndex={-1} className="font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {isV2 && s.questionTarget ? `Câu hỏi ${Math.min(s.questionTarget, Math.max(1, s.currentQuestionIndex ?? 1))}` : 'Câu hỏi'}
                  </h3>
                  {!isBatchQuiz && isV2 && s.status === 'ACTIVE' && (
                    <span className="text-[11px] text-muted-foreground">Lượt trả lời: {attemptCount}/2</span>
                  )}
                  {isBatchQuiz && s.currentAnswer?.focusConcept && (
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-foreground">
                      {s.currentAnswer.focusConcept}
                    </span>
                  )}
                </div>
                <CompanionMarkdown text={s.question.prompt} />
                {s.question.choices && s.question.choices.length > 0 && (() => {
                  const canSelectChoice = s.status === 'ACTIVE' && !s.pendingTurnId && canRespondToStudyStage(s.stage)
                    && (isBatchQuiz ? s.stage === 'QUESTION' : (!isV2 || (s.stage !== 'REVEALED' && attemptCount < 2)));
                  return (
                    <div role="group" aria-label="Các lựa chọn trắc nghiệm" aria-busy={sessionAction === 'responses'} className="grid gap-2 pt-1">
                      {canSelectChoice && <p className="text-sm text-muted-foreground">Chọn một đáp án để chấm ngay.</p>}
                      {s.question.choices.map((choice, index) => {
                        const letter = String.fromCharCode(65 + index);
                        const trimmedChoice = choice.trim();
                        const hasLetterPrefix = new RegExp(`^${letter}[.)\\s:]`, 'iu').test(trimmedChoice);
                        const optionLabel = hasLetterPrefix ? trimmedChoice : `${letter}. ${trimmedChoice}`;
                        const isSelected = isBatchQuiz && s.currentAnswer
                          ? s.currentAnswer.selectedIndex === index
                          : selectedChoice === trimmedChoice || responseText.trim() === trimmedChoice || responseText.trim() === optionLabel;
                        const isBatchCorrect = isBatchQuiz && s.currentAnswer ? s.currentAnswer.correctIndex === index : false;
                        const isBatchWrongSelected = isBatchQuiz && s.currentAnswer
                          ? s.currentAnswer.selectedIndex === index && !s.currentAnswer.isCorrect
                          : false;
                        if (!canSelectChoice) {
                          return (
                            <div
                              key={index}
                              aria-label={isBatchQuiz && s.currentAnswer
                                ? `${optionLabel}. ${isBatchCorrect ? (isSelected ? 'Bạn chọn, đúng' : 'Đáp án đúng') : isBatchWrongSelected ? 'Bạn chọn, chưa đúng' : ''}`
                                : undefined}
                              className={cn(
                                'flex flex-wrap items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed',
                                isBatchCorrect
                                  ? 'border-emerald-500 bg-emerald-500/10 font-medium text-foreground'
                                  : isBatchWrongSelected
                                    ? 'border-destructive bg-destructive/10 text-foreground'
                                    : isSelected
                                      ? 'border-primary/50 bg-primary/10 text-foreground'
                                      : 'border-border/70 bg-background/70 text-foreground',
                              )}
                            >
                              <span className="min-w-0 flex-1">{optionLabel}</span>
                              {isBatchQuiz && s.currentAnswer && (isBatchCorrect || isBatchWrongSelected) && (
                                <span className="font-semibold">
                                  {isBatchCorrect ? (isSelected ? 'Bạn chọn · Đúng' : 'Đáp án đúng') : 'Bạn chọn · Chưa đúng'}
                                </span>
                              )}
                            </div>
                          );
                        }
                        return <StudyChoiceButton
                          key={index}
                          label={optionLabel}
                          trimmedChoice={trimmedChoice}
                          letter={letter}
                          selected={isSelected}
                          busy={busy}
                          onSelect={handleStudyChoice}
                        />;
                      })}
                    </div>
                  );
                })()}
              </div>
            )}
            {verifyingAnswer && !pollFailure && <p role="status" className="text-sm text-muted-foreground">Đang tải lại kết quả chấm…</p>}
            {isBatchQuiz && sessionAction === 'responses' && (
              <p role="status" className="text-sm text-muted-foreground">Đang kiểm tra đáp án…</p>
            )}
            {s.feedback && s.stage !== 'SUMMARY' && (
              <div className={cn(
                'space-y-1.5 rounded-xl border p-4',
                isBatchQuiz && s.currentAnswer
                  ? s.currentAnswer.isCorrect
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-amber-500/40 bg-amber-500/10'
                  : 'border-border/80 bg-card/70',
              )} ref={feedbackRef} tabIndex={-1} aria-live="polite">
                <p className="text-xs font-semibold text-foreground">
                  {isBatchQuiz ? 'Kết quả chấm nhanh' : 'Nhận xét từ Study Coach'}
                </p>
                <CompanionMarkdown text={s.feedback} />
              </div>
            )}
            {s.hint && s.stage !== 'SUMMARY' && (
              <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">Gợi ý</p>
                <CompanionMarkdown text={s.hint} />
              </div>
            )}
            {s.explanation && s.stage !== 'SUMMARY' && (
              <div className="space-y-1.5 rounded-xl border border-primary/25 bg-primary/5 p-4">
                <p className="text-xs font-semibold text-primary">
                  {isBatchQuiz ? 'Giải thích ngắn' : 'Phân tích & giải thích đáp án'}
                </p>
                <CompanionMarkdown text={s.explanation} />
              </div>
            )}
            {isBatchQuiz && s.currentAnswer?.aiAnalysis && s.stage !== 'SUMMARY' && (
              <div className="space-y-1.5 rounded-xl border border-primary/35 bg-primary/10 p-4">
                <p className="text-xs font-semibold text-primary">Phân tích chuyên sâu từ AI</p>
                <CompanionMarkdown text={s.currentAnswer.aiAnalysis} />
              </div>
            )}
            {s.summary && !isBatchQuiz && s.stage !== 'SUMMARY' && (
              <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-4">
                <p className="text-xs font-semibold text-primary">Tổng kết phiên ôn tập</p>
                <CompanionMarkdown text={s.summary} />
                {isV2 && (
                  <p className="text-[11px] text-muted-foreground">
                    Tổng kết mang tính ôn tập hình thành để định hướng tự học, không phải điểm số chính thức.
                  </p>
                )}
              </div>
            )}
            {completedStudyAction && onUseStudySummary && (
              <Button type="button" size="sm" onClick={() => onUseStudySummary(completedStudyAction.summary, completedStudyAction.sessionId, s.goal || 'Phiên ôn tập')}>
                Dùng tổng kết để chuẩn bị lộ trình
              </Button>
            )}
            {s.pendingTurnId && (
              <p role="status" className="text-sm text-muted-foreground">
                {s.question && s.stage === 'REVEALED'
                  ? 'Đang nhờ AI phân tích chuyên sâu…'
                  : !s.question
                    ? 'Đang khởi tạo bộ câu hỏi ôn tập…'
                    : 'Đang xử lý yêu cầu…'}
              </p>
            )}
            {isBatchQuiz && s.status === 'ACTIVE' && s.stage === 'REVEALED' && s.question && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card/60 p-3">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || analyzing}
                  onClick={() => void runSessionAction('next', s.revision, { questionId: s.question!.id })}
                >
                  {(s.currentQuestionIndex ?? 1) >= (s.questionTarget ?? 1) ? 'Xem tổng kết' : 'Câu tiếp theo'}
                </Button>
                {!s.hasAiAnalysis && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    loading={analyzing}
                    aria-busy={analyzing}
                    onClick={() => void runSessionAction('reveal', s.revision)}
                  >
                    {analyzing ? 'Đang phân tích…' : 'Phân tích thêm bằng AI'}
                  </Button>
                )}
                {(s.currentQuestionIndex ?? 1) < (s.questionTarget ?? 1) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy || analyzing}
                    onClick={() => void runSessionAction('finish', s.revision, { questionId: s.question!.id })}
                  >
                    Kết thúc và tổng kết
                  </Button>
                )}
              </div>
            )}
            {canAdvanceNext && s.question && (
              <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <label htmlFor="study-session-self-explain" className="block text-xs font-medium text-foreground">
                  Tự giải thích lại bằng lời của bạn (tùy chọn, lưu làm ghi chú cá nhân)
                </label>
                <Textarea
                  id="study-session-self-explain"
                  value={selfExplanationText}
                  disabled={busy}
                  onChange={(e) => {
                    setSelfExplanationText(e.target.value);
                    persistStudyDraft({ selfExplanationText: e.target.value });
                  }}
                  placeholder="Tóm tắt ngắn điều bạn vừa rút ra trước khi sang câu tiếp theo..."
                  rows={2}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    loading={busy}
                    onClick={() => void runSessionAction('next', s.revision, {
                      questionId: s.question!.id,
                      ...(selfExplanationText.trim() ? { selfExplanation: selfExplanationText.trim() } : {}),
                    })}
                  >
                    {(s.currentQuestionIndex ?? 1) >= (s.questionTarget ?? 1) ? 'Hoàn thành & Tổng kết' : 'Tiếp câu khác'}
                  </Button>
                  {s.stage !== 'REVEALED' && !s.explanation && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void runSessionAction('reveal', s.revision)}
                    >
                      Phân tích &amp; giải thích đáp án
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void runSessionAction('finish', s.revision, { questionId: s.question!.id })}
                  >
                    Kết thúc &amp; Tổng kết
                  </Button>
                </div>
              </div>
            )}
            {!isBatchQuiz && s.status === 'ACTIVE' && !s.pendingTurnId && canRespondToStudyStage(s.stage)
              && (!isV2 || (s.stage !== 'REVEALED' && attemptCount < 2)) && (
              <div className="space-y-3 rounded-xl border border-border/80 bg-card/60 p-4">
                <label htmlFor="study-session-response" className="block text-xs font-medium text-foreground">
                  {s.stage === 'REVEALED'
                    ? 'Tự giải thích lại bằng lời của bạn'
                    : s.question?.choices?.length
                      ? 'Câu trả lời của bạn (chọn đáp án phía trên hoặc nhập lý giải thêm)'
                      : 'Câu trả lời của bạn'}
                </label>
                <Textarea
                  id="study-session-response"
                  value={responseText}
                  disabled={busy}
                  onChange={(e) => {
                    setResponseText(e.target.value);
                    persistStudyDraft({ responseText: e.target.value });
                  }}
                  placeholder={s.stage === 'REVEALED'
                    ? 'Nêu lại ý chính sau khi xem phần giải thích...'
                    : 'Nhập câu trả lời hoặc cách bạn giải thích khái niệm...'}
                  rows={3}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || !responseText.trim()}
                    loading={busy}
                    onClick={() => void runSessionAction('responses', s.revision, { response: responseText.trim() })}
                  >
                    {studyResponseActionLabel(s.stage)}
                  </Button>
                  {s.stage !== 'REVEALED' && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void runSessionAction('hints', s.revision)}
                      >
                        Gợi ý
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void runSessionAction('reveal', s.revision)}
                      >
                        Phân tích &amp; giải thích đáp án
                      </Button>
                    </>
                  )}
                  {isV2 && s.question && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void runSessionAction('finish', s.revision, { questionId: s.question!.id })}
                    >
                      Kết thúc &amp; Tổng kết
                    </Button>
                  )}
                </div>
              </div>
            )}
            {canRevealAtLimit && !canAdvanceNext && (
              <div className="rounded-xl border border-border/80 bg-card/60 p-4">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  loading={busy}
                  onClick={() => void runSessionAction('reveal', s.revision)}
                >
                  Phân tích &amp; giải thích đáp án
                </Button>
              </div>
            )}
            {s.status === 'ACTIVE' && !s.pendingTurnId && (
              <div className="border-t border-border/70 pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-destructive bg-background text-foreground hover:border-destructive hover:bg-destructive/10 hover:text-foreground"
                  disabled={busy}
                  onClick={() => setCancelConfirmOpen(true)}
                >
                  Hủy phiên ôn tập
                </Button>
              </div>
            )}
          </>
        )}
        {view?.kind === 'artifact' && (view.data.status === 'AVAILABLE' ? (
          <article className="space-y-4">
            <h3 className="text-h3">{view.data.title}</h3>
            {view.data.recommendation ? (
              <section aria-label="Đề xuất phân tích" className="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-primary">Đề xuất phân tích</span>
                  {view.data.recommendation.optionIds.map((optionId) => (
                    <span
                      key={optionId}
                      className="rounded-full border border-primary/30 bg-background/80 px-2.5 py-0.5 text-xs font-medium text-foreground"
                    >
                      {formatNaturalOptionLabel(
                        optionId,
                        view.data.optionLabels,
                        view.data.criterionVerification?.options.find((opt) => opt.id === optionId),
                      )}
                    </span>
                  ))}
                </div>
                <div className="leading-relaxed text-foreground">
                  <CompanionMarkdown
                    text={formatCompanionDisplayText(view.data.recommendation.summary, {
                      displaySources: view.data.displaySources ?? view.data.sources,
                    })}
                  />
                </div>
                {view.data.recommendation.conditions.length > 0 && (
                  <div className="space-y-1 border-t border-primary/15 pt-2 text-xs text-muted-foreground">
                    <p className="font-medium text-foreground/90">Điều kiện áp dụng cần lưu ý</p>
                    <ul className="list-disc space-y-0.5 pl-4">
                      {view.data.recommendation.conditions.map((cond, idx) => (
                        <li key={idx}>
                          {formatInlineText(formatCompanionDisplayText(cond.text, {
                            displaySources: view.data.displaySources ?? view.data.sources,
                          }))}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            ) : (
              <div className="text-sm text-muted-foreground">
                <CompanionMarkdown
                  text={formatCompanionDisplayText(view.data.summary ?? '', {
                    displaySources: view.data.displaySources ?? view.data.sources,
                  })}
                />
              </div>
            )}
            {view.data.body && (
              <CompanionMarkdown
                text={formatCompanionDisplayText(view.data.body, {
                  displaySources: view.data.displaySources ?? view.data.sources,
                })}
              />
            )}
            {view.data.criterionVerification && (
              <CriterionVerificationSection
                key={`${view.data.id}:${view.data.revision}`}
                verification={view.data.criterionVerification}
                optionLabels={view.data.optionLabels}
              />
            )}
            {!!(view.data.displaySources?.length || view.data.sources?.length) && (
              <section aria-label="Nguồn đã dùng" className="space-y-1.5 text-sm">
                <h4 className="font-semibold">Nguồn đã dùng</h4>
                <ol className="list-decimal space-y-1 pl-6">
                  {view.data.displaySources?.length
                    ? view.data.displaySources.map((source) => (
                        <li key={source.refId} className="leading-relaxed">
                          {isSafeDisplayHref(source.href) ? (
                            <a
                              href={source.href}
                              target={source.href.startsWith('http') ? '_blank' : undefined}
                              rel={source.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                              className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
                            >
                              {source.label}
                            </a>
                          ) : (
                            <span className="font-medium">{source.label}</span>
                          )}
                          {source.sectionLabel && (
                            <span className="text-xs text-muted-foreground"> — {source.sectionLabel}</span>
                          )}
                        </li>
                      ))
                    : view.data.sources!.map((source) => (
                        <li key={source.refId} className="text-xs text-muted-foreground">
                          {legacyFocusSourceLabel(source)}
                        </li>
                      ))}
                </ol>
              </section>
            )}
            {!!(view.data.displayLimitations?.length || view.data.limitations?.length) && (
              <section aria-label="Giới hạn cần lưu ý" className="space-y-1 text-sm">
                <h4 className="font-semibold">Giới hạn cần lưu ý</h4>
                <ul className="list-disc space-y-1 pl-6">
                  {view.data.displayLimitations?.length
                    ? view.data.displayLimitations.map((limitation, index) => (
                        <li key={index}>{limitation.text}</li>
                      ))
                    : view.data.limitations!.map((limitation, index) => (
                        <li key={index}>
                          {limitation === 'BUDGET'
                            ? 'Một phần nội dung chưa được đưa vào phân tích; kết quả có thể chưa bao phủ đầy đủ.'
                            : limitation === 'STALE'
                              ? 'Một phần nguồn đã thay đổi hoặc hết hiệu lực so với thời điểm đọc trước đó.'
                              : limitation === 'RIGHTS_REQUIRED'
                                ? 'Một phần nguồn bị giới hạn quyền sử dụng nên không được đưa vào phân tích.'
                                : limitation}
                        </li>
                      ))}
                </ul>
              </section>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {onPrepareRoadmapFromArtifact && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onPrepareRoadmapFromArtifact(view.data.summary ?? view.data.title ?? '', view.data.id, view.data.title ?? 'Kết quả phân tích')}
                >
                  Chuẩn bị lộ trình từ kết quả này
                </Button>
              )}
              {!deleteConfirmOpen ? (
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDeleteConfirmOpen(true)}>
                  Xóa kết quả
                </Button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs">
                  <span>Xác nhận xóa kết quả này?</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    loading={busy}
                    onClick={() => void runDeleteArtifact(view.data.revision)}
                  >
                    Xóa
                  </Button>
                  <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setDeleteConfirmOpen(false)}>
                    Hủy
                  </Button>
                </div>
              )}
            </div>
          </article>
        ) : view.data.status === 'UNAVAILABLE' ? (
          <div role="status" className="space-y-2 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
            <p className="font-medium text-foreground">Tạm thời chưa thể xác minh lại nguồn lúc này.</p>
            <p className="text-xs text-muted-foreground">
              Kết quả được tạm ẩn để đảm bảo tính chính xác. Tải lại trạng thái để đọc lại kết quả gốc.
            </p>
            <Button type="button" size="sm" variant="outline" disabled={busy} loading={busy} onClick={retryFocusRead}>
              Tải lại trạng thái
            </Button>
          </div>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">Kết quả này không còn khả dụng.</p>
        ))}
      </div>
      <ConfirmDialog
        isOpen={cancelConfirmOpen && view?.kind === 'session' && view.data.status === 'ACTIVE'}
        onClose={() => setCancelConfirmOpen(false)}
        title="Hủy phiên ôn tập?"
        message="Hủy phiên này sẽ mất tiến độ và không tạo tổng kết. Bạn có thể tiếp tục ôn hoặc quay lại hội thoại mà không hủy phiên."
        cancelLabel="Tiếp tục ôn"
        confirmLabel="Hủy phiên"
        loadingLabel="Đang hủy phiên…"
        cancelAutoFocus
        variant="danger"
        onConfirm={async () => {
          if (view?.kind !== 'session' || view.data.status !== 'ACTIVE') return false;
          return runSessionAction('cancel', view.data.revision);
        }}
      >
        {errorMsg && <p role="alert" className="text-sm text-destructive">{errorMsg}</p>}
      </ConfirmDialog>
    </section>
  );
}
