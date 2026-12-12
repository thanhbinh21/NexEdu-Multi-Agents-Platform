'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, Play, Save } from 'lucide-react';
import type { CreatorQaInboxQuestionDto, QaBusinessState } from '@lms/types';
import {
  answerQuestionAction, changeQaQuestionStateAction, getQuestionAction, getQaQuestionHistoryAction,
  getQaQuestionNoteAction, markQaQuestionReadAction, saveQaQuestionNoteAction,
  listQaReplyTemplatesAction, type QaQuestion, type QaActivity, type QaReplyTemplate,
} from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SoftSelect } from '@/components/ui/soft-select';
import { Textarea } from '@/components/ui/textarea';
import { ErrorState, Skeleton } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toast';
import { UserAvatar } from '@/components/ui/user-avatar';
import { QaMessageContent } from './qa-message-content';
import { QaReplyComposer } from './qa-reply-composer';
import { QaTemplateManager } from './qa-template-manager';
import { scheduleTask } from '@/lib/schedule-task';
import { cn } from '@/lib/utils';

const stateLabels = { PENDING: 'Cần xử lý', FOLLOW_UP: 'Hỏi tiếp', ANSWERED: 'Đã phản hồi', RESOLVED: 'Đã giải quyết', CLOSED: 'Đã đóng' };
const activityLabels: Record<string, string> = { CREATED: 'Đặt câu hỏi', QUESTION_CREATED: 'Đặt câu hỏi', OFFICIAL_ANSWER: 'Gửi phản hồi chính thức', ANSWERED: 'Gửi phản hồi chính thức', FOLLOW_UP: 'Hỏi tiếp', RESOLVED: 'Đánh dấu đã giải quyết', REOPENED: 'Mở lại câu hỏi', CLOSED: 'Đóng hội thoại', LOCKED: 'Khóa câu hỏi', UNLOCKED: 'Mở khóa câu hỏi', HIDDEN: 'Ẩn câu hỏi', UNHIDDEN: 'Hiện lại câu hỏi', FAQ_DRAFT_CREATED: 'Tạo bản nháp FAQ', STATE_CHANGED: 'Thay đổi trạng thái', LEARNER_COMMENT: 'Học viên gửi bình luận', MODERATION_LOCK: 'Admin khóa câu hỏi', MODERATION_UNLOCK: 'Admin mở khóa câu hỏi', MODERATION_HIDE: 'Admin ẩn câu hỏi', MODERATION_UNHIDE: 'Admin hiện lại câu hỏi', MODERATION_ANSWER_HIDE: 'Admin ẩn phản hồi', MODERATION_ANSWER_UNHIDE: 'Admin hiện lại phản hồi' };
const dateTime = (date: string) => new Date(date).toLocaleString('vi-VN');

export function QaConversationDetail({ questionId, summary, draft, onDraftChange, onBack, onChanged }: {
  questionId: string;
  summary: CreatorQaInboxQuestionDto | null;
  draft: string;
  onDraftChange: (value: string) => void;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [question, setQuestion] = useState<QaQuestion | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('conversation');
  const [note, setNote] = useState('');
  const [noteLoaded, setNoteLoaded] = useState(false);
  const [noteUpdatedAt, setNoteUpdatedAt] = useState<string | null>(null);
  const [noteError, setNoteError] = useState(false);
  const [history, setHistory] = useState<QaActivity[] | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [templates, setTemplates] = useState<QaReplyTemplate[]>([]);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const requestSequence = useRef(0);
  const submitting = useRef(false);
  const replyKeys = useRef(new Map<string, string>());
  const scroll = useRef<HTMLDivElement>(null);
  const changedRef = useRef(onChanged);
  useEffect(() => { changedRef.current = onChanged; }, [onChanged]);
  const invalidateRequests = useCallback(() => { requestSequence.current++; }, []);

  const reload = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setFailed(false);
    try {
      const response = await getQuestionAction(questionId);
      if (sequence !== requestSequence.current) return false;
      if (!response.success || !response.data) { setQuestion(null); setFailed(true); return false; }
      setQuestion(response.data);
      return response.data.lastActivityAt;
    } catch { if (sequence === requestSequence.current) { setQuestion(null); setFailed(true); } return false; }
    finally { if (sequence === requestSequence.current) setLoading(false); }
  }, [questionId]);

  useEffect(() => {
    const cancel = scheduleTask(() => {
      void reload().then((loaded) => { if (loaded) void markQaQuestionReadAction(questionId, loaded).then((result) => { if (result.success) changedRef.current(); }).catch(() => {}); });
      void listQaReplyTemplatesAction().then((result) => { if (result.success && result.data) setTemplates(result.data.items); }).catch(() => {});
    });
    return () => { cancel(); invalidateRequests(); };
  }, [questionId, reload, invalidateRequests]);

  const remoteActivity = summary?.lastActivityAt;
  const loadedActivity = question?.lastActivityAt;
  useEffect(() => {
    if (!remoteActivity || !loadedActivity || remoteActivity === loadedActivity) return;
    return scheduleTask(() => { setHistory(null); void reload(); });
  }, [remoteActivity, loadedActivity, reload]);

  const loadNote = useCallback(async () => {
    setNoteError(false);
    try { const response = await getQaQuestionNoteAction(questionId); if (!response.success || !response.data) { setNoteError(true); return; } setNote(response.data.note ?? ''); setNoteUpdatedAt(response.data.updatedAt ?? null); setNoteLoaded(true); }
    catch { setNoteError(true); }
  }, [questionId]);
  const loadHistory = useCallback(async () => {
    setHistoryError(false);
    try { const response = await getQaQuestionHistoryAction(questionId); if (!response.success || !response.data) { setHistoryError(true); return; } setHistory(response.data.items); }
    catch { setHistoryError(true); }
  }, [questionId]);
  useEffect(() => scheduleTask(() => { if (tab === 'note' && !noteLoaded) void loadNote(); if (tab === 'history' && history === null) void loadHistory(); }), [tab, noteLoaded, history, loadNote, loadHistory]);

  async function sendReply() {
    if (submitting.current || !question?.permissions?.canCreateOfficialAnswer || !draft.trim()) return;
    submitting.current = true;
    setBusy(true);
    const content = draft.trim();
    const key = replyKeys.current.get(content) ?? crypto.randomUUID();
    replyKeys.current.set(content, key);
    try {
      const response = await answerQuestionAction(question.courseId, questionId, content, key);
      if (!response.success) { toast('error', 'Chưa gửi được phản hồi. Nội dung đang soạn vẫn được giữ. Hãy kiểm tra trạng thái câu hỏi rồi thử lại.'); await reload(); return; }
      replyKeys.current.delete(content);
      onDraftChange('');
      setHistory(null);
      await reload();
      onChanged();
      window.dispatchEvent(new Event('creator:work-updated'));
      requestAnimationFrame(() => scroll.current?.scrollTo({ top: scroll.current.scrollHeight, behavior: 'smooth' }));
      toast('success', 'Đã gửi phản hồi.');
    } catch { toast('error', 'Chưa gửi được phản hồi. Nội dung đang soạn vẫn được giữ.'); }
    finally { submitting.current = false; setBusy(false); }
  }

  async function transition(state: string) {
    if (busy || state === question?.state) return;
    setBusy(true);
    try { const response = await changeQaQuestionStateAction(questionId, state as QaBusinessState); if (!response.success) { toast('error', 'Chưa thay đổi được trạng thái. Vui lòng thử lại.'); return; } setHistory(null); await reload(); onChanged(); window.dispatchEvent(new Event('creator:work-updated')); }
    catch { toast('error', 'Chưa thay đổi được trạng thái. Vui lòng thử lại.'); }
    finally { setBusy(false); }
  }

  async function saveNote() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try { const response = await saveQaQuestionNoteAction(questionId, note); if (!response.success) { toast('error', 'Chưa lưu được ghi chú. Nội dung đang nhập vẫn được giữ.'); return; } setNoteUpdatedAt(response.data?.updatedAt ?? null); toast('success', note.trim() ? 'Đã lưu ghi chú riêng.' : 'Đã xóa ghi chú riêng.'); }
    catch { toast('error', 'Chưa lưu được ghi chú. Nội dung đang nhập vẫn được giữ.'); }
    finally { submitting.current = false; setBusy(false); }
  }

  async function loadMoreReplies() {
    const pagination = question?.answersPagination;
    if (!question || !pagination || busy || pagination.page >= pagination.totalPages) return;
    setBusy(true);
    try {
      const response = await getQuestionAction(questionId, undefined, { page: pagination.page + 1, limit: pagination.limit });
      if (!response.success || !response.data) { toast('error', 'Chưa tải được phản hồi. Vui lòng thử lại.'); return; }
      const next = response.data;
      setQuestion((current) => current ? { ...next, answers: [...new Map([...(current.answers ?? []), ...(next.answers ?? [])].map((answer) => [answer.id, answer])).values()] } : next);
    } catch { toast('error', 'Chưa tải được phản hồi. Vui lòng thử lại.'); }
    finally { setBusy(false); }
  }

  if (failed) return <div className="p-4"><Button variant="ghost" onClick={onBack} className="mb-3 md:hidden"><ArrowLeft className="mr-2 size-4" />Danh sách</Button><ErrorState compact title="Không mở được hội thoại" description="Câu hỏi có thể không còn khả dụng hoặc bạn không còn quyền truy cập." onRetry={() => void reload()} /></div>;
  if (!question) return <div className="flex flex-col gap-4 p-4" role="status" aria-label="Đang tải hội thoại"><Skeleton className="h-16" /><Skeleton className="h-28 w-4/5" /><Skeleton className="ml-auto h-24 w-4/5" />{summary ? <p className="text-sm text-muted-foreground">{summary.title}</p> : null}</div>;

  const permissions = question.permissions;
  const stateOptions = [{ value: question.state, label: stateLabels[question.state] }];
  if (permissions?.canResolve && question.state !== 'RESOLVED') stateOptions.push({ value: 'RESOLVED', label: 'Đánh dấu đã giải quyết' });
  if (permissions?.canClose && question.state !== 'CLOSED') stateOptions.push({ value: 'CLOSED', label: 'Đóng hội thoại' });
  if (permissions?.canReopen) stateOptions.push({ value: question.state === 'CLOSED' ? 'PENDING' : 'FOLLOW_UP', label: 'Mở lại câu hỏi' });
  const disabledReason = question.lockedAt ? 'Câu hỏi này đã được khóa và không thể tiếp tục trao đổi.' : question.effectiveQaEnabled === false ? (question.creatorPathId ? 'Chức năng hỏi đáp hiện đang được tắt cho lộ trình này.' : 'Chức năng hỏi đáp hiện đang được tắt cho nội dung này.') : question.state === 'CLOSED' ? 'Hội thoại đã đóng.' : !permissions?.canCreateOfficialAnswer ? 'Bạn không thể gửi phản hồi trong hội thoại này.' : undefined;
  const rawLessonRouteId = question.lessonId?.startsWith('lesson:') ? question.lessonId.slice('lesson:'.length) : question.lessonId;
  const lessonRouteId = rawLessonRouteId && /^[A-Za-z0-9_-]{1,160}$/.test(rawLessonRouteId) ? rawLessonRouteId : null;
  const lessonHref = lessonRouteId && question.courseVersionId
    && /^[0-9a-f-]{36}$/i.test(question.courseId)
    && /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(question.id)
    ? `/learn/${question.courseId}/lesson/${encodeURIComponent(lessonRouteId)}?${new URLSearchParams({ questionId: question.id, creatorQaPreview: '1' }).toString()}`
    : '';
  const official = question.answers?.find((answer) => answer.isOfficialAnswer);
  const faqParams = new URLSearchParams({ creatorPathRevision: String(question.creatorPathRevision ?? ''), question: question.title, sourceQuestionId: questionId, ...(official ? { sourceAnswerId: official.id } : {}) });
  const tabs = [{ value: 'conversation', label: 'Hội thoại' }, ...(permissions?.canManagePrivateNotes ? [{ value: 'note', label: 'Ghi chú riêng' }] : []), ...(permissions?.canReadHistory ? [{ value: 'history', label: 'Lịch sử' }] : [])];

  return <>
    <header className="shrink-0 border-b border-border/50 p-2">
      <Button type="button" variant="ghost" size="sm" onClick={onBack} className="mb-2 md:hidden"><ArrowLeft className="mr-1 size-4" />Danh sách</Button>
      <div className="flex flex-col items-start gap-3 sm:flex-row"><div className="min-w-0 flex-1"><h2 className="break-words text-base font-bold">{question.title}</h2><p className="mt-1 text-xs text-muted-foreground">{question.userName || 'Học viên'} · {dateTime(question.createdAt)}</p></div><SoftSelect aria-label="Trạng thái hội thoại" className="w-full shrink-0 sm:w-44" size="sm" value={question.state} options={stateOptions} onValueChange={(state) => void transition(state)} disabled={busy || stateOptions.length < 2} /></div>
      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-primary/5 px-2 py-1 text-xs"><span className="min-w-0 flex-1 truncate">{question.courseTitle || 'Khóa học'}{question.lessonTitle ? ` · ${question.lessonTitle}` : ''}</span>{question.courseVersionId ? <span className="hidden text-muted-foreground xl:inline" title={question.courseVersionId}>Phiên bản được hỏi</span> : null}{lessonHref ? <Button asChild size="sm" variant="outline" className="h-6 gap-1 text-xs"><Link href={lessonHref} target="_blank" rel="noreferrer">{question.videoTimestampSeconds != null ? <Play className="size-3" /> : <BookOpen className="size-3" />}{question.videoTimestampSeconds != null ? `Xem ${Math.floor(question.videoTimestampSeconds / 60)}:${String(Math.floor(question.videoTimestampSeconds % 60)).padStart(2, '0')}` : 'Xem bài học'}</Link></Button> : null}</div>
    </header>
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 px-3" role="group" aria-label="Chi tiết hội thoại">{tabs.map((item) => <Button key={item.value} type="button" size="sm" variant="ghost" aria-pressed={tab === item.value} className={cn('rounded-none border-b-2 border-transparent px-2', tab === item.value && 'border-primary text-primary')} onClick={() => setTab(item.value)}>{item.label}</Button>)}{permissions?.canCreateFaq && official && question.creatorPathId && question.creatorPathRevision ? <Button asChild variant="ghost" size="sm" className="ml-auto text-xs"><Link href={`/creator/studio/learning-paths/${encodeURIComponent(question.creatorPathId!)}/faqs?${faqParams}`}>Đưa vào FAQ</Link></Button> : null}</div>
    <div ref={scroll} className="flex min-h-48 min-w-0 flex-1 md:min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-4" aria-busy={loading}>
      {tab === 'conversation' ? <><Message name={question.userName || 'Học viên'} content={question.content} createdAt={question.createdAt} />{question.answers?.map((answer) => <Message key={answer.id} name={answer.userName || (answer.isOfficialAnswer ? 'Creator' : 'Học viên')} official={answer.isOfficialAnswer} content={answer.content} createdAt={answer.createdAt} />)}{question.answersPagination && question.answersPagination.page < question.answersPagination.totalPages ? <Button type="button" variant="outline" size="sm" loading={busy} onClick={() => void loadMoreReplies()}>Xem thêm phản hồi</Button> : null}</> : null}
      {tab === 'note' ? noteError ? <ErrorState compact title="Chưa tải được ghi chú" onRetry={() => void loadNote()} /> : !noteLoaded ? <Skeleton className="h-32" /> : <div className="flex flex-col gap-3"><p className="text-xs text-muted-foreground">Chỉ bạn xem được ghi chú này. Ghi chú không được gửi cho học viên hoặc đưa vào FAQ.</p><label htmlFor={`private-note-${questionId}`} className="text-sm font-semibold">Ghi chú riêng</label>{noteUpdatedAt ? <p className="text-xs text-muted-foreground">Bạn · Cập nhật {dateTime(noteUpdatedAt)}</p> : null}<Textarea id={`private-note-${questionId}`} rows={7} value={note} onChange={(event) => setNote(event.target.value)} maxLength={4000} /><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy || !note} onClick={() => setNote('')}>Xóa nội dung</Button><Button type="button" loading={busy} onClick={() => void saveNote()}><Save className="mr-2 size-4" />Lưu ghi chú</Button></div></div> : null}
      {tab === 'history' ? historyError ? <ErrorState compact title="Chưa tải được lịch sử" onRetry={() => void loadHistory()} /> : history === null ? <Skeleton className="h-32" /> : history.length ? <ol className="flex flex-col gap-4">{history.map((activity) => <li key={activity.id} className="border-b border-border/50 pb-3 text-sm"><p className="font-medium">{activityLabels[activity.action] || 'Cập nhật hội thoại'}</p><p className="mt-1 text-xs text-muted-foreground">{activity.actorName || 'Người dùng'} · {dateTime(activity.createdAt)}</p>{activity.fromState && activity.toState ? <p className="mt-1 text-xs">{stateLabels[activity.fromState]} → {stateLabels[activity.toState]}</p> : null}</li>)}</ol> : <p className="text-sm text-muted-foreground">Chưa có sự kiện lịch sử được ghi nhận.</p> : null}
    </div>
    {tab === 'conversation' ? <QaReplyComposer questionId={questionId} value={draft} onChange={onDraftChange} onSubmit={() => void sendReply()} busy={busy} disabledReason={disabledReason} templates={templates.map((template) => ({ ...template, name: template.title }))} onManageTemplates={() => setTemplatesOpen(true)} /> : null}
    <QaTemplateManager open={templatesOpen} onClose={() => setTemplatesOpen(false)} templates={templates} onChanged={setTemplates} />
  </>;
}

function Message({ name, content, createdAt, official }: { name: string; content: string; createdAt: string; official?: boolean }) {
  return <article className={cn('flex w-[92%] min-w-0 shrink-0 flex-col gap-1 sm:w-4/5', official && 'ml-auto items-end')}><div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"><UserAvatar alt={name} size="xs" /><span className="font-medium">{name}</span>{official ? <Badge variant="secondary" className="text-[10px]">Creator · Phản hồi chính thức</Badge> : null}</div><div className={cn('w-full rounded-xl border px-3 py-2.5', official ? 'border-primary/20 bg-primary/10' : 'border-border/60 bg-background/80')}><QaMessageContent content={content} /></div><time className="text-[10px] text-muted-foreground" dateTime={createdAt}>{dateTime(createdAt)}</time></article>;
}

