'use client';

import { useEffect, useRef, useState } from 'react';
import {
  aiStudySessionViewV1Schema,
  aiUnifiedArtifactViewV1Schema,
  aiUnifiedTaskRefV1Schema,
  type AiStudySessionViewV1,
  type AiUnifiedArtifactViewV1,
  type AiUnifiedTaskRefV1,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { newPersonalCommandId, personalApi } from '../personal-client';
import { CompanionMarkdown } from './companion-markdown';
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

export const studyResponseActionLabel = (stage: AiStudySessionViewV1['stage']) =>
  stage === 'REVEALED' ? 'Kết thúc & xem tổng kết' : 'Gửi câu trả lời';

export function studySummaryAction(session: AiStudySessionViewV1): { sessionId: string; summary: string } | null {
  return session.status === 'COMPLETED' && session.summary?.trim()
    ? { sessionId: session.id, summary: session.summary }
    : null;
}

const safeFocusError = (code: number, message: string) =>
  code < 500 && message ? message : 'Chưa thể thực hiện yêu cầu lúc này. Vui lòng thử lại.';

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
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [request, setRequest] = useState(0);
  const [loaded, setLoaded] = useState<{ request: number; result: FocusReadback | null }>();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [responseText, setResponseText] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const view = loaded?.request === request ? loaded.result : undefined;
  const completedStudyAction = view?.kind === 'session' ? studySummaryAction(view.data) : null;

  useEffect(() => { headingRef.current?.focus(); }, []);

  useEffect(() => {
    const recheck = () => setRequest((value) => value + 1);
    window.addEventListener('focus', recheck);
    window.addEventListener('online', recheck);
    return () => {
      window.removeEventListener('focus', recheck);
      window.removeEventListener('online', recheck);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void readUnifiedWorkspaceFocus(actorId, conversationId, { kind, id }, controller.signal).then((result) => {
      if (!controller.signal.aborted) setLoaded({ request, result });
    });
    return () => controller.abort();
  }, [actorId, conversationId, id, kind, request]);

  const shouldPollSession = view?.kind === 'session' && view.data.status === 'ACTIVE' && Boolean(view.data.pendingTurnId);
  const shouldPollJob = view?.kind === 'job' && (view.data.status === 'QUEUED' || view.data.status === 'RUNNING');
  useEffect(() => {
    if (!shouldPollSession && !shouldPollJob) return;
    const timer = setTimeout(() => setRequest((value) => value + 1), shouldPollSession ? 2500 : 3000);
    return () => clearTimeout(timer);
  }, [request, shouldPollJob, shouldPollSession]);

  const runSessionAction = async (
    action: 'responses' | 'hints' | 'reveal' | 'cancel',
    expectedRevision: number,
    payload?: Record<string, unknown>,
  ) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    const result = await personalApi<unknown>(
      `/api/learning-companion/conversations/${encodeURIComponent(conversationId)}/sessions/${encodeURIComponent(id)}/${action}`,
      {
        method: 'POST',
        body: JSON.stringify({ schemaVersion: 1, requestId: newPersonalCommandId(), expectedRevision, ...payload }),
      },
      actorId,
    );
    setBusy(false);
    if (!result.success) {
      setErrorMsg(safeFocusError(result.code, result.message));
      return;
    }
    if (action === 'responses') setResponseText('');
    setRequest((value) => value + 1);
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
      setErrorMsg(safeFocusError(result.code, result.message));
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
      setErrorMsg(safeFocusError(result.code, result.message));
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
        {view?.kind === 'session' && (
          <>
            <p role="status" className="text-sm text-muted-foreground">{sessionStatusText[view.data.status]}</p>
            {view.data.goal && <p className="text-sm font-medium">{view.data.goal}</p>}
            {view.data.question && (
              <div className="space-y-2 rounded-xl border border-border p-4">
                <h3 className="font-semibold">Câu hỏi</h3>
                <CompanionMarkdown text={view.data.question.prompt} />
                {view.data.question.choices && <ol className="list-decimal space-y-1 pl-6 text-sm">
                  {view.data.question.choices.map((choice, index) => <li key={index}>{choice}</li>)}
                </ol>}
              </div>
            )}
            {view.data.feedback && <CompanionMarkdown text={view.data.feedback} />}
            {view.data.hint && <CompanionMarkdown text={view.data.hint} />}
            {view.data.explanation && <CompanionMarkdown text={view.data.explanation} />}
            {view.data.summary && <CompanionMarkdown text={view.data.summary} />}
            {completedStudyAction && onUseStudySummary && (
              <Button type="button" size="sm" onClick={() => onUseStudySummary(completedStudyAction.summary, completedStudyAction.sessionId, view.data.goal || 'Phiên ôn tập')}>
                Dùng tổng kết để chuẩn bị lộ trình
              </Button>
            )}
            {view.data.pendingTurnId && <p role="status" className="text-sm text-muted-foreground">Đang xử lý câu trả lời…</p>}
            {view.data.status === 'ACTIVE' && !view.data.pendingTurnId && canRespondToStudyStage(view.data.stage) && (
              <div className="space-y-3 rounded-xl border border-border/80 bg-card/60 p-4">
                <label htmlFor="study-session-response" className="block text-xs font-medium text-foreground">
                  {view.data.stage === 'REVEALED' ? 'Tự giải thích lại bằng lời của bạn' : 'Câu trả lời của bạn'}
                </label>
                <Textarea
                  id="study-session-response"
                  value={responseText}
                  disabled={busy}
                  onChange={(e) => setResponseText(e.target.value)}
                  placeholder={view.data.stage === 'REVEALED'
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
                    onClick={() => void runSessionAction('responses', view.data.revision, { response: responseText.trim() })}
                  >
                    {studyResponseActionLabel(view.data.stage)}
                  </Button>
                  {view.data.stage !== 'REVEALED' && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void runSessionAction('hints', view.data.revision)}
                      >
                        Gợi ý
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void runSessionAction('reveal', view.data.revision)}
                      >
                        Xem giải thích
                      </Button>
                    </>
                  )}
                </div>
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void runSessionAction('cancel', view.data.revision)}
                  >
                    Thoát phần ôn
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
        {view?.kind === 'artifact' && (view.data.status === 'AVAILABLE' ? (
          <article className="space-y-3">
            <h3 className="text-h3">{view.data.title}</h3>
            <p className="text-sm text-muted-foreground">{view.data.summary}</p>
            {view.data.body && <CompanionMarkdown text={view.data.body} />}
            {!!view.data.sources?.length && <section aria-label="Nguồn đã dùng" className="space-y-1 text-sm">
              <h4 className="font-semibold">Nguồn đã dùng</h4>
              <ul className="list-disc pl-6">
                {view.data.sources.map((source) => <li key={source.refId}>{source.sectionLocator}</li>)}
              </ul>
            </section>}
            {!!view.data.limitations?.length && <section aria-label="Giới hạn của kết quả" className="space-y-1 text-sm">
              <h4 className="font-semibold">Giới hạn của kết quả</h4>
              <ul className="list-disc pl-6">
                {view.data.limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}
              </ul>
            </section>}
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
                <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs">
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
        ) : <p role="status" className="text-sm text-muted-foreground">Kết quả này không còn khả dụng.</p>)}
        {view !== undefined && (
          <Button type="button" size="sm" variant="ghost" className="self-start" onClick={() => setRequest((value) => value + 1)}>Kiểm tra lại</Button>
        )}
      </div>
    </section>
  );
}
