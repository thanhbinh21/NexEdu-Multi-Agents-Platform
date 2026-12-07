'use client';

import { useEffect, useRef, useState } from 'react';
import {
  aiStudySessionViewV1Schema,
  aiUnifiedArtifactViewV1Schema,
  aiUnifiedTaskRefV1Schema,
  type AiAnySourceRef,
  type AiStudySessionViewV1,
  type AiUnifiedArtifactViewV1,
  type AiUnifiedTaskRefV1,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { newPersonalCommandId, personalApi } from '../personal-client';
import { CompanionMarkdown, formatCompanionDisplayText } from './companion-markdown';
import { workspaceLinkUnavailable, type UnifiedWorkspaceFocus } from './agent-workspace-state';

type FocusKind = Exclude<UnifiedWorkspaceFocus['kind'], 'workflow'>;
type ReadFocus = { kind: FocusKind; id: string };
type FocusReadback =
  | { kind: 'session'; data: AiStudySessionViewV1 }
  | { kind: 'job'; data: AiUnifiedTaskRefV1 }
  | { kind: 'artifact'; data: AiUnifiedArtifactViewV1 };

const endpoint = { session: 'sessions', job: 'tasks', artifact: 'artifacts' } as const;
const focusHeading = { session: 'Phiên ôn tập', job: 'Tác vụ phân tích', artifact: 'Kết quả học tập' } as const;

export async function readUnifiedWorkspaceFocus(
  actorId: string,
  conversationId: string,
  focus: ReadFocus,
  signal: AbortSignal,
): Promise<FocusReadback | null> {
  const result = await personalApi<unknown>(
    `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/${endpoint[focus.kind]}/${encodeURIComponent(focus.id)}`,
    { method: 'GET', signal },
    actorId,
  );
  if (!result.success || signal.aborted) return null;
  const matches = (data: { id: string; conversationId: string }) => data.id === focus.id && data.conversationId === conversationId;
  switch (focus.kind) {
    case 'session': {
      const view = aiStudySessionViewV1Schema.safeParse(result.data);
      return view.success && matches(view.data) ? { kind: focus.kind, data: view.data } : null;
    }
    case 'job': {
      const view = aiUnifiedTaskRefV1Schema.safeParse(result.data);
      return view.success && matches(view.data) ? { kind: focus.kind, data: view.data } : null;
    }
    case 'artifact': {
      const view = aiUnifiedArtifactViewV1Schema.safeParse(result.data);
      return view.success && matches(view.data) ? { kind: focus.kind, data: view.data } : null;
    }
  }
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

export function safeFocusErrorMessage(error: { code: number; message: string }): string {
  return isSafeFocusErrorStatus(error.code)
    ? SAFE_FOCUS_ERROR_MESSAGES[error.code]
    : 'Chưa thể thực hiện yêu cầu lúc này. Vui lòng thử lại.';
}

export function legacyFocusSourceLabel(source: AiAnySourceRef): string {
  return source.sourceOwner === 'EXTERNAL'
    ? source.normalizedUrl ?? source.publisherKey ?? 'Tài liệu tham khảo'
    : 'Nguồn NexEdu chưa thể xác minh';
}

export function UnifiedWorkspaceFocusPanel({
  actorId, conversationId, kind, id, onClose, onSelectArtifact, onUseStudySummary,
  onPrepareRoadmapFromArtifact, onArtifactDeleted,
}: {
  actorId: string;
  conversationId: string;
  kind: FocusKind;
  id: string;
  onClose: () => void;
  onSelectArtifact: (id: string) => void;
  onUseStudySummary?: (summary: string, sessionId: string, label: string) => void;
  onPrepareRoadmapFromArtifact?: (summary: string, artifactId: string, label: string) => void;
  onArtifactDeleted?: () => void;
}) {
  const focusKey = `${kind}:${id}`;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [request, setRequest] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; result: FocusReadback | null }>();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [responseText, setResponseText] = useState('');
  const [selectedChoice, setSelectedChoice] = useState('');
  const [selfExplanationText, setSelfExplanationText] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const view = loaded?.key === focusKey ? loaded.result : undefined;
  const completedStudyAction = view?.kind === 'session' ? studySummaryAction(view.data) : null;
  const currentQuestionId = view?.kind === 'session' ? view.data.question?.id : undefined;

  useEffect(() => { headingRef.current?.focus(); }, [focusKey]);

  useEffect(() => {
    setSelectedChoice('');
  }, [currentQuestionId, focusKey]);

  const shouldPollSession = view?.kind === 'session' && view.data.status === 'ACTIVE' && Boolean(view.data.pendingTurnId);
  const shouldPollJob = view?.kind === 'job' && (view.data.status === 'QUEUED' || view.data.status === 'RUNNING');

  useEffect(() => {
    const onOnline = () => setRequest((value) => value + 1);
    const onFocus = () => {
      if (shouldPollSession || shouldPollJob) setRequest((value) => value + 1);
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [shouldPollJob, shouldPollSession]);

  useEffect(() => {
    const controller = new AbortController();
    void readUnifiedWorkspaceFocus(actorId, conversationId, { kind, id }, controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        setLoaded((prev) => {
          if (result === null && prev?.key === focusKey && prev.result !== null) {
            return prev;
          }
          return { key: focusKey, result };
        });
      }
    });
    return () => controller.abort();
  }, [actorId, conversationId, focusKey, id, kind, request]);

  useEffect(() => {
    if (!shouldPollSession && !shouldPollJob) return;
    const timer = setTimeout(() => setRequest((value) => value + 1), shouldPollSession ? 1800 : 3000);
    return () => clearTimeout(timer);
  }, [request, shouldPollJob, shouldPollSession]);

  const runSessionAction = async (
    action: 'responses' | 'hints' | 'reveal' | 'next' | 'finish' | 'cancel',
    expectedRevision: number,
    payload?: Record<string, unknown>,
  ) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    const schemaVersion = action === 'next' || action === 'finish' ? 2 : 1;
    const result = await personalApi<unknown>(
      `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/sessions/${encodeURIComponent(id)}/${action}`,
      {
        method: 'POST',
        body: JSON.stringify({ schemaVersion, requestId: newPersonalCommandId(), expectedRevision, ...payload }),
      },
      actorId,
    );
    setBusy(false);
    if (!result.success) {
      setErrorMsg(safeFocusErrorMessage(result));
      return;
    }
    const parsedSession = aiStudySessionViewV1Schema.safeParse(result.data);
    if (parsedSession.success && parsedSession.data.id === id && parsedSession.data.conversationId === conversationId) {
      setLoaded({ key: focusKey, result: { kind: 'session', data: parsedSession.data } });
    }
    if (action === 'responses') {
      setResponseText('');
      setSelectedChoice('');
    }
    if (action === 'next' || action === 'finish') {
      setSelfExplanationText('');
      setSelectedChoice('');
    }
    if (!parsedSession.success || parsedSession.data.pendingTurnId) {
      setRequest((value) => value + 1);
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
          <h2 id="unified-workspace-focus-title" ref={headingRef} tabIndex={-1} className="text-h2">{focusHeading[kind]}</h2>
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Quay lại hội thoại</Button>
        </div>
        {errorMsg && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{errorMsg}</p>}
        {view === undefined && <p role="status" className="text-sm text-muted-foreground">Đang tải nội dung…</p>}
        {view === null && <p role="alert" className="text-sm text-destructive">{workspaceLinkUnavailable}</p>}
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
        {view?.kind === 'session' && (() => {
          const s = view.data;
          const isV2 = s.sessionVersion === 2;
          const isBatchQuiz = s.quizMode === 'BATCH_MCQ_V1';
          const attemptCount = s.currentQuestionAttemptCount ?? 0;
          const canRevealAtLimit = !isBatchQuiz && canRevealCoachExplanation(s);
          const canAdvanceNext = !isBatchQuiz && isV2 && s.status === 'ACTIVE' && !s.pendingTurnId
            && (s.stage === 'FEEDBACK' || s.stage === 'REVEALED') && Boolean(s.question?.id);
          const evidenceLabel = s.evidenceMode === 'CATALOG'
            ? 'Theo nguồn NexEdu'
            : s.evidenceMode === 'GENERAL'
              ? 'Kiến thức nền tảng chung'
              : s.evidenceMode === 'MIXED'
                ? 'Kết hợp nguồn & kiến thức chung'
                : undefined;
          return (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <p role="status" className="text-sm text-muted-foreground">{sessionStatusText[s.status]}</p>
              {isV2 && s.questionTarget && (
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                  Câu {Math.min(s.questionTarget, Math.max(1, s.currentQuestionIndex ?? 1))}/{s.questionTarget}
                </span>
              )}
              {isBatchQuiz && s.quizProgress && s.quizProgress.answeredCount > 0 && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-400">
                  Đúng {s.quizProgress.correctCount}/{s.quizProgress.answeredCount}
                </span>
              )}
              {evidenceLabel && (
                <span className="rounded-full border border-border bg-secondary/50 px-2.5 py-0.5 text-muted-foreground">
                  {evidenceLabel}
                </span>
              )}
            </div>
            {s.goal && <p className="text-sm font-medium">{s.goal}</p>}
            {!!s.coverageNotes?.length && (
              <div className="rounded-lg border border-border/70 bg-secondary/30 px-3 py-2 text-xs text-muted-foreground">
                {s.coverageNotes.map((note, idx) => <p key={idx}>{note}</p>)}
              </div>
            )}
            {s.question && (
              <div className="space-y-3 rounded-xl border border-border bg-card/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">
                    {isV2 && s.questionTarget ? `Câu hỏi ${Math.min(s.questionTarget, Math.max(1, s.currentQuestionIndex ?? 1))}` : 'Câu hỏi'}
                  </h3>
                  {!isBatchQuiz && isV2 && s.status === 'ACTIVE' && (
                    <span className="text-[11px] text-muted-foreground">Lượt trả lời: {attemptCount}/2</span>
                  )}
                  {isBatchQuiz && s.currentAnswer?.focusConcept && (
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                      {s.currentAnswer.focusConcept}
                    </span>
                  )}
                </div>
                <CompanionMarkdown text={s.question.prompt} />
                {s.question.choices && s.question.choices.length > 0 && (() => {
                  const canSelectChoice = s.status === 'ACTIVE' && !s.pendingTurnId && canRespondToStudyStage(s.stage)
                    && (isBatchQuiz ? s.stage === 'QUESTION' : (!isV2 || (s.stage !== 'REVEALED' && attemptCount < 2)));
                  return (
                    <div role="group" aria-label="Các lựa chọn trắc nghiệm" className="grid gap-2 pt-1">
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
                              className={cn(
                                'rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed',
                                isBatchCorrect
                                  ? 'border-emerald-500 bg-emerald-500/10 font-medium text-foreground'
                                  : isBatchWrongSelected
                                    ? 'border-destructive bg-destructive/10 text-foreground'
                                    : isSelected
                                      ? 'border-primary/50 bg-primary/10 text-foreground'
                                      : 'border-border/70 bg-background/70 text-foreground',
                              )}
                            >
                              {optionLabel}
                            </div>
                          );
                        }
                        return (
                          <button
                            key={index}
                            type="button"
                            disabled={busy}
                            aria-pressed={isSelected}
                            onClick={() => {
                              setSelectedChoice(trimmedChoice);
                              if (isBatchQuiz) {
                                void runSessionAction('responses', s.revision, { response: letter });
                              } else {
                                setResponseText(optionLabel);
                              }
                            }}
                            className={cn(
                              'flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm leading-relaxed transition-colors',
                              isSelected
                                ? 'border-primary bg-primary/10 font-medium text-foreground shadow-2xs'
                                : 'border-border/80 bg-background/80 text-foreground hover:border-primary/40 hover:bg-primary/5',
                            )}
                          >
                            {optionLabel}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}
            {s.feedback && (
              <div className={cn(
                'space-y-1.5 rounded-xl border p-4',
                isBatchQuiz && s.currentAnswer
                  ? s.currentAnswer.isCorrect
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-amber-500/40 bg-amber-500/10'
                  : 'border-border/80 bg-card/70',
              )}>
                <p className={cn(
                  'text-xs font-semibold',
                  isBatchQuiz && s.currentAnswer
                    ? s.currentAnswer.isCorrect
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                    : 'text-primary',
                )}>
                  {isBatchQuiz ? 'Kết quả chấm nhanh' : 'Nhận xét từ Study Coach'}
                </p>
                <CompanionMarkdown text={s.feedback} />
              </div>
            )}
            {s.hint && (
              <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">Gợi ý</p>
                <CompanionMarkdown text={s.hint} />
              </div>
            )}
            {s.explanation && (
              <div className="space-y-1.5 rounded-xl border border-primary/25 bg-primary/5 p-4">
                <p className="text-xs font-semibold text-primary">
                  {isBatchQuiz ? 'Giải thích ngắn' : 'Phân tích & giải thích đáp án'}
                </p>
                <CompanionMarkdown text={s.explanation} />
              </div>
            )}
            {isBatchQuiz && s.currentAnswer?.aiAnalysis && (
              <div className="space-y-1.5 rounded-xl border border-primary/35 bg-primary/10 p-4">
                <p className="text-xs font-semibold text-primary">Phân tích chuyên sâu từ AI</p>
                <CompanionMarkdown text={s.currentAnswer.aiAnalysis} />
              </div>
            )}
            {s.summary && (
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
            {isBatchQuiz && s.status === 'ACTIVE' && s.stage === 'QUESTION' && !s.pendingTurnId && (
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void runSessionAction('cancel', s.revision)}
                >
                  Thoát phần ôn
                </Button>
              </div>
            )}
            {isBatchQuiz && s.status === 'ACTIVE' && s.stage === 'REVEALED' && s.question && !s.pendingTurnId && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card/60 p-3">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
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
                    onClick={() => void runSessionAction('reveal', s.revision)}
                  >
                    Phân tích thêm bằng AI
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void runSessionAction('finish', s.revision, { questionId: s.question!.id })}
                >
                  Kết thúc &amp; Tổng kết
                </Button>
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
                  onChange={(e) => setSelfExplanationText(e.target.value)}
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
                  onChange={(e) => setResponseText(e.target.value)}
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
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void runSessionAction('cancel', s.revision)}
                  >
                    Thoát phần ôn
                  </Button>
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
          </>
          );
        })()}
        {view?.kind === 'artifact' && (view.data.status === 'AVAILABLE' ? (
          <article className="space-y-3">
            <h3 className="text-h3">{view.data.title}</h3>
            <p className="text-sm text-muted-foreground">{view.data.summary}</p>
            {view.data.body && (
              <CompanionMarkdown
                text={formatCompanionDisplayText(view.data.body, {
                  displaySources: view.data.displaySources ?? view.data.sources,
                })}
              />
            )}
            {!!(view.data.displaySources?.length || view.data.sources?.length) && (
              <section aria-label="Nguồn đã dùng" className="space-y-1.5 text-sm">
                <h4 className="font-semibold">Nguồn đã dùng</h4>
                <ol className="list-decimal space-y-1 pl-6">
                  {view.data.displaySources?.length
                    ? view.data.displaySources.map((source) => (
                        <li key={source.refId} className="leading-relaxed">
                          {source.href ? (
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
              <section aria-label="Giới hạn của kết quả" className="space-y-1 text-sm">
                <h4 className="font-semibold">Giới hạn của kết quả</h4>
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
                  onClick={() => onPrepareRoadmapFromArtifact(view.data.summary ?? view.data.title ?? '', view.data.id, view.data.title ?? 'Kết quả học tập')}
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
              Kết quả được tạm ẩn để đảm bảo tính chính xác. Bấm &ldquo;Kiểm tra lại&rdquo; để thử đọc lại kết quả gốc.
            </p>
          </div>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">Kết quả này không còn khả dụng.</p>
        ))}
        {view !== undefined && (
          <Button type="button" size="sm" variant="ghost" className="self-start" onClick={() => setRequest((value) => value + 1)}>Kiểm tra lại</Button>
        )}
      </div>
    </section>
  );
}
