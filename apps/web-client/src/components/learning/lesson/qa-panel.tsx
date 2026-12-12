'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock3, Loader2, LockKeyhole, MessageCircle, Search, Send, Video } from 'lucide-react';
import {
  answerQuestionAction, changeQaQuestionStateAction, createQuestionAction, getQuestionAction,
  listMyQuestionsAction, listQuestionsAction, type QaListStatus, type QaQuestion, type QaQuestionList,
} from '@/app/actions/qa';
import { listCreatorPathFaqsAction, reportCreatorPathFaqAction, type CreatorPathFaqDto } from '@/app/actions/course-faq';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { Textarea } from '@/components/ui/textarea';
import { useAppSelector } from '@/lib/redux/hooks';
import { scheduleTask } from '@/lib/schedule-task';
import { getLearnerQaComposerCopy, getLearnerQaContext, learnerQaStates } from '@/lib/learning/learner-qa-presentation';

type QaScope = 'LESSON' | 'COURSE';
type QaTab = 'all' | 'mine';
type UserMessage = { type: 'success' | 'error'; text: string };

const PAGE_SIZE = 20;
const STATUS_OPTIONS: Array<{ value: QaListStatus; label: string }> = [
  { value: 'all', label: 'Mọi trạng thái' },
  { value: 'pending', label: 'Chờ phản hồi' },
  { value: 'answered', label: 'Đã phản hồi' },
  { value: 'follow_up', label: 'Hỏi tiếp' },
  { value: 'resolved', label: 'Đã giải quyết' },
  { value: 'closed', label: 'Đã đóng' },
];
const STATE_LABELS: Record<QaQuestion['state'], string> = {
  PENDING: learnerQaStates.PENDING.label, ANSWERED: learnerQaStates.ANSWERED.label, FOLLOW_UP: learnerQaStates.FOLLOW_UP.label,
  RESOLVED: learnerQaStates.RESOLVED.label, CLOSED: learnerQaStates.CLOSED.label,
};
const STATE_STYLES: Record<QaQuestion['state'], string> = {
  PENDING: 'border-amber-200 bg-amber-50 text-amber-800',
  ANSWERED: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  FOLLOW_UP: 'border-sky-200 bg-sky-50 text-sky-800',
  RESOLVED: 'border-slate-200 bg-slate-100 text-slate-700',
  CLOSED: 'border-slate-200 bg-slate-100 text-slate-600',
};

function formatTimestamp(seconds: number): string {
  const value = Math.max(0, Math.floor(seconds));
  return String(Math.floor(value / 60)) + ':' + String(value % 60).padStart(2, '0');
}
function mergeQuestions(previous: QaQuestion[], incoming: QaQuestion[]): QaQuestion[] {
  const items = new Map(previous.map((question) => [question.id, question]));
  incoming.forEach((question) => items.set(question.id, question));
  return Array.from(items.values());
}
function mergeAnswers(previous: QaQuestion['answers'] = [], incoming: QaQuestion['answers'] = []) {
  const items = new Map(previous.map((answer) => [answer.id, answer]));
  incoming.forEach((answer) => items.set(answer.id, answer));
  return Array.from(items.values()).sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

export function getQaQuestionListState(
  list: Partial<Pick<QaQuestionList, 'permissions' | 'effectiveQaEnabled'>> | null,
  supportEnabled: boolean,
  permissionsFresh = Boolean(list),
) {
  const effectiveQaEnabled = list?.effectiveQaEnabled ?? supportEnabled;
  const availability = list?.effectiveQaEnabled === false
    ? 'disabled'
    : effectiveQaEnabled ? 'enabled' : 'unknown';
  return { availability, effectiveQaEnabled, canAsk: Boolean(permissionsFresh && list?.permissions?.canAsk && effectiveQaEnabled) };
}

function getQaOfficialRoleLabel(creatorPathId?: string, contentMode = false) {
  return creatorPathId ? 'Chủ lộ trình' : contentMode ? 'Chủ nội dung' : 'Creator';
}

export function getQaReplyCopy({
  permissions, creatorPathId, contentMode,
}: {
  permissions: Pick<QaQuestion['permissions'], 'canFollowUp' | 'canCreateOfficialAnswer'>;
  creatorPathId?: string;
  contentMode: boolean;
}) {
  if (permissions.canFollowUp) {
    return getLearnerQaComposerCopy(true);
  }
  if (permissions.canCreateOfficialAnswer) {
    return {
      label: 'Phản hồi chính thức · ' + getQaOfficialRoleLabel(creatorPathId, contentMode),
      placeholder: 'Viết phản hồi chính thức cho học viên...',
      submitLabel: 'Gửi phản hồi chính thức',
    };
  }
  return getLearnerQaComposerCopy(false);
}

export function getQaAnswerBadgeLabel(
  answer: { isOfficialAnswer: boolean; isQuestionAuthor?: boolean },
  context: { creatorPathId?: string; contentMode: boolean },
) {
  if (answer.isOfficialAnswer) {
    return getQaOfficialRoleLabel(context.creatorPathId, context.contentMode) + ' · Phản hồi chính thức';
  }
  return answer.isQuestionAuthor ? 'Hỏi tiếp' : 'Phản hồi';
}

export function QaPanel({
  courseId, lessonId, supportEnabled, contentMode = false, courseVersionId,
  creatorPathId, creatorPathRevision, currentTimeSec, isVideoLesson = false,
  initialQuestionId, initialTimestampSeconds, onSeekVideo,
}: QaPanelProps) {
  const ownerId = useAppSelector((state) => state.auth.user?.id);
  const contextKey = JSON.stringify([
    ownerId ?? null, courseId, courseVersionId ?? null, creatorPathId ?? null,
    creatorPathRevision ?? null, lessonId, contentMode,
  ]);
  return <QaPanelContent
    key={contextKey}
    ownerId={ownerId}
    courseId={courseId}
    lessonId={lessonId}
    supportEnabled={supportEnabled}
    contentMode={contentMode}
    courseVersionId={courseVersionId}
    creatorPathId={creatorPathId}
    creatorPathRevision={creatorPathRevision}
    currentTimeSec={currentTimeSec}
    isVideoLesson={isVideoLesson}
    initialQuestionId={initialQuestionId}
    initialTimestampSeconds={initialTimestampSeconds}
    onSeekVideo={onSeekVideo}
  />;
}

type QaPanelProps = {
  courseId: string;
  lessonId: string;
  supportEnabled: boolean;
  contentMode?: boolean;
  courseVersionId?: string;
  creatorPathId?: string;
  creatorPathRevision?: number;
  currentTimeSec?: number;
  isVideoLesson?: boolean;
  initialQuestionId?: string;
  initialTimestampSeconds?: number;
  onSeekVideo?: (seconds: number) => void;
};

function QaPanelContent({
  courseId, lessonId, supportEnabled, contentMode = false, courseVersionId,
  creatorPathId, creatorPathRevision, currentTimeSec, isVideoLesson = false,
  initialQuestionId, initialTimestampSeconds, onSeekVideo, ownerId,
}: QaPanelProps & { ownerId?: string }) {
  const questionFormId = useId();
  const [questions, setQuestions] = useState<QaQuestion[]>([]);
  const [questionList, setQuestionList] = useState<QaQuestionList | null>(null);
  const [selectedQuestionId, setSelectedQuestionId] = useState('');
  const [selectedQuestion, setSelectedQuestion] = useState<QaQuestion | null>(null);
  const [faqs, setFaqs] = useState<CreatorPathFaqDto[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<QaScope>('LESSON');
  const [tab, setTab] = useState<QaTab>('mine');
  const [status, setStatus] = useState<QaListStatus>('all');
  const [reportReasons, setReportReasons] = useState<Record<string, string>>({});
  const [showQuestionForm, setShowQuestionForm] = useState(false);
  const questionTitleRef = useRef<HTMLInputElement>(null);
  const [attachTimestamp, setAttachTimestamp] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [message, setMessage] = useState<UserMessage | null>(null);
  const [page, setPage] = useState(1);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [replyPageLoading, setReplyPageLoading] = useState(false);
  const [faqLoading, setFaqLoading] = useState(true);
  const [faqLoadError, setFaqLoadError] = useState('');
  const [totalQuestions, setTotalQuestions] = useState(0);
  const requestKeys = useRef(new Map<string, string>());
  const listVersion = useRef(0);
  const detailVersion = useRef(0);
  const selectedIdRef = useRef('');
  const autoSelectedId = useRef('');

  const loadFaqs = useCallback(async () => {
    if (!creatorPathId) { setFaqs([]); setFaqLoadError(''); setFaqLoading(false); return; }
    setFaqLoading(true);
    setFaqLoadError('');
    try {
      const result = await listCreatorPathFaqsAction(creatorPathId, creatorPathRevision, courseId);
      if (result.success && result.data) setFaqs(result.data);
      else setFaqLoadError('Không thể tải FAQ. Hãy thử lại.');
    } catch {
      setFaqLoadError('Không thể tải FAQ. Hãy thử lại.');
    } finally {
      setFaqLoading(false);
    }
  }, [creatorPathId, creatorPathRevision, courseId]);

  const loadQuestions = useCallback(async (requestedPage = 1, append = false, background = false) => {
    const requestId = ++listVersion.current;
    if (!append && !background) {
      setListLoading(true);
      setListError('');
      selectedIdRef.current = '';
      detailVersion.current += 1;
      setSelectedQuestionId('');
      setSelectedQuestion(null);
      setDetailLoading(false);
      setDetailError('');
    }
    try {
      const scopedLesson = scope === 'LESSON' ? lessonId : undefined;
      const response = tab === 'mine'
        ? await listMyQuestionsAction(status, requestedPage, PAGE_SIZE, ownerId, {
            query: search, courseId, courseVersionId, creatorPathId, creatorPathRevision, lessonId: scopedLesson,
          })
        : await listQuestionsAction(courseId, scopedLesson, false, {
            query: search, courseVersionId, creatorPathId, creatorPathRevision,
            status, page: requestedPage, limit: PAGE_SIZE, expectedUserId: ownerId,
          });
      if (requestId !== listVersion.current) return;
      if (!response.success || !response.data) {
        setListError(response.message || 'Không thể tải câu hỏi. Hãy thử lại.');
        return;
      }
      const loaded = response.data;
      setQuestionList(loaded);
      setQuestions((current) => append ? mergeQuestions(current, loaded.items) : loaded.items);
      setTotalQuestions(response.data.pagination.total);
      setPage(response.data.pagination.page);
    } catch {
      if (requestId === listVersion.current) setListError('Không thể tải câu hỏi. Hãy thử lại.');
    } finally {
      if (requestId === listVersion.current) setListLoading(false);
    }
  }, [courseId, courseVersionId, creatorPathId, creatorPathRevision, lessonId, ownerId, scope, search, status, tab]);

  const loadQuestionDetail = useCallback(async (questionId: string, requestedPage = 1, append = false, background = false) => {
    const requestId = ++detailVersion.current;
    if (!append && !background) {
      setDetailLoading(true);
      setDetailError('');
      setSelectedQuestion(null);
    } else if (append) setReplyPageLoading(true);
    try {
      const response = await getQuestionAction(questionId, ownerId, { page: requestedPage, limit: PAGE_SIZE });
      if (requestId !== detailVersion.current || selectedIdRef.current !== questionId) return;
      if (!response.success || !response.data) {
        setDetailError(response.message || 'Không thể tải hội thoại. Hãy thử lại.');
        return;
      }
      const loaded = response.data;
      setSelectedQuestion((current) => {
        if (!append || !current || current.id !== questionId) return loaded;
        return { ...loaded, answers: mergeAnswers(current.answers, loaded.answers), answersPagination: loaded.answersPagination };
      });
    } catch {
      if (requestId === detailVersion.current && selectedIdRef.current === questionId) setDetailError('Không thể tải hội thoại. Hãy thử lại.');
    } finally {
      if (requestId === detailVersion.current && selectedIdRef.current === questionId) {
        setDetailLoading(false);
        setReplyPageLoading(false);
      }
    }
  }, [ownerId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);
  useEffect(() => {
    const cancel = scheduleTask(() => { void loadQuestions(1, false); });
    return () => {
      cancel();
      listVersion.current += 1;
      detailVersion.current += 1;
    };
  }, [loadQuestions]);
  useEffect(() => scheduleTask(() => void loadFaqs()), [loadFaqs]);
  useEffect(() => scheduleTask(() => {
    setReplyDrafts({});
    setTitle('');
    setContent('');
    requestKeys.current.clear();
  }), [ownerId]);
  useEffect(() => {
    if (!initialQuestionId || !questionList || autoSelectedId.current === initialQuestionId) return;
    autoSelectedId.current = initialQuestionId;
    selectedIdRef.current = initialQuestionId;
    setSelectedQuestionId(initialQuestionId);
    void loadQuestionDetail(initialQuestionId);
  }, [initialQuestionId, loadQuestionDetail, questionList]);
  useEffect(() => {
    if (initialQuestionId && initialTimestampSeconds !== undefined) onSeekVideo?.(initialTimestampSeconds);
  }, [initialQuestionId, initialTimestampSeconds, onSeekVideo]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible' || busyAction) return;
      if (selectedIdRef.current) void loadQuestionDetail(selectedIdRef.current, 1, false, true);
      else void loadQuestions(1, false, true);
    };
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [loadQuestionDetail, loadQuestions, busyAction]);

  const permissionsFresh = Boolean(questionList) && !listLoading && !listError;
  const { availability, effectiveQaEnabled, canAsk } = getQaQuestionListState(questionList, supportEnabled, permissionsFresh);
  const canAskWithCurrentContext = Boolean(questionList?.permissions?.canAsk && effectiveQaEnabled);
  const selectedCanReply = Boolean(selectedQuestion?.permissions.canReply && selectedQuestion.effectiveQaEnabled && !selectedQuestion.lockedAt);
  const selectedCanFollowUp = Boolean(selectedQuestion?.permissions.canFollowUp && selectedQuestion.effectiveQaEnabled && !selectedQuestion.lockedAt);
  const canReply = Boolean(permissionsFresh && selectedCanReply);
  const canFollowUp = Boolean(permissionsFresh && selectedCanFollowUp);
  const showReplyComposer = selectedCanReply || selectedCanFollowUp;
  const replyCopy = getQaReplyCopy({
    permissions: {
      canFollowUp: Boolean(selectedQuestion?.permissions.canFollowUp),
      canCreateOfficialAnswer: Boolean(selectedQuestion?.permissions.canCreateOfficialAnswer),
    },
    creatorPathId,
    contentMode,
  });
  const canLoadMoreQuestions = Boolean(questionList && page < questionList.pagination.totalPages);
  const canLoadMoreAnswers = Boolean(selectedQuestion?.answersPagination && selectedQuestion.answersPagination.page < selectedQuestion.answersPagination.totalPages);

  const selectQuestion = (questionId: string) => {
    selectedIdRef.current = questionId;
    setSelectedQuestionId(questionId);
    setMessage(null);
    void loadQuestionDetail(questionId);
  };
  const toggleQuestionForm = () => {
    if (showQuestionForm) {
      setShowQuestionForm(false);
      return;
    }
    setShowQuestionForm(true);
    window.requestAnimationFrame(() => questionTitleRef.current?.focus());
  };
  const refreshAfterMutation = async (questionId?: string) => {
    await loadQuestions(1, false);
    if (questionId) {
      selectedIdRef.current = questionId;
      setSelectedQuestionId(questionId);
      await loadQuestionDetail(questionId);
    }
  };

  const submitQuestion = async () => {
    if (!title.trim() || !content.trim() || !canAsk || busyAction) return;
    const timestamp = attachTimestamp && isVideoLesson && Number.isFinite(currentTimeSec) ? Math.max(0, Math.floor(currentTimeSec!)) : undefined;
    const input = {
      title: title.trim(), content: content.trim(), lessonId, courseVersionId, creatorPathId,
      creatorPathRevision, videoTimestampSeconds: timestamp,
    };
    const fingerprint = JSON.stringify(['question', ownerId, courseId, input]);
    const idempotencyKey = requestKeys.current.get(fingerprint) || crypto.randomUUID();
    requestKeys.current.set(fingerprint, idempotencyKey);
    setBusyAction('create');
    setMessage(null);
    try {
      const response = await createQuestionAction(courseId, { ...input, idempotencyKey }, ownerId);
      if (!response.success) {
        setMessage({
          type: 'error',
          text: response.code >= 500
            ? 'Chưa xác minh được trạng thái gửi câu hỏi. Bản nháp vẫn được giữ; hãy tải lại danh sách trước khi gửi lại.'
            : response.message || 'Không thể gửi câu hỏi. Bản nháp vẫn được giữ.',
        });
        if (response.code >= 500) await loadQuestions(1, false);
        return;
      }
      requestKeys.current.delete(fingerprint);
      setTitle('');
      setContent('');
      setAttachTimestamp(false);
      setShowQuestionForm(false);
      setMessage({ type: 'success', text: 'Đã gửi câu hỏi.' });
      await refreshAfterMutation(response.data?.id);
    } catch {
      setMessage({ type: 'error', text: 'Chưa xác minh được trạng thái gửi câu hỏi. Bản nháp vẫn được giữ; hãy tải lại danh sách trước khi gửi lại.' });
      await loadQuestions(1, false);
    } finally {
      setBusyAction('');
    }
  };

  const submitReply = async () => {
    if (!selectedQuestion || !ownerId || busyAction || (!canReply && !canFollowUp)) return;
    const draft = replyDrafts[selectedQuestion.id]?.trim();
    if (!draft) return;
    const id = selectedQuestion.id;
    const fingerprint = JSON.stringify(['answer', ownerId, selectedQuestion.courseId, id, draft]);
    const idempotencyKey = requestKeys.current.get(fingerprint) || crypto.randomUUID();
    requestKeys.current.set(fingerprint, idempotencyKey);
    setBusyAction('reply:' + id);
    setMessage(null);
    try {
      const response = await answerQuestionAction(selectedQuestion.courseId, id, draft, idempotencyKey, ownerId);
      if (!response.success) {
        setMessage({
          type: 'error',
          text: response.code >= 500
            ? 'Chưa xác minh được trạng thái gửi phản hồi. Bản nháp vẫn được giữ; hãy tải lại hội thoại trước khi gửi lại.'
            : response.message || 'Không thể gửi phản hồi. Bản nháp vẫn được giữ.',
        });
        if (response.code >= 500) await loadQuestionDetail(id);
        return;
      }
      requestKeys.current.delete(fingerprint);
      setReplyDrafts((current) => ({ ...current, [id]: '' }));
      setMessage({ type: 'success', text: canFollowUp ? 'Đã gửi câu hỏi tiếp.' : 'Đã gửi phản hồi.' });
      await refreshAfterMutation(id);
    } catch {
      setMessage({ type: 'error', text: 'Chưa xác minh được trạng thái gửi phản hồi. Bản nháp vẫn được giữ; hãy tải lại hội thoại trước khi gửi lại.' });
      await loadQuestionDetail(id);
    } finally {
      setBusyAction('');
    }
  };

  const transition = async (nextState: 'RESOLVED' | 'FOLLOW_UP') => {
    if (!selectedQuestion || !permissionsFresh || busyAction) return;
    const id = selectedQuestion.id;
    setBusyAction('state:' + id);
    try {
      const response = await changeQaQuestionStateAction(id, nextState);
      if (!response.success) {
        setMessage({ type: 'error', text: response.message || 'Không thể cập nhật trạng thái câu hỏi.' });
        return;
      }
      setMessage({ type: 'success', text: nextState === 'RESOLVED' ? 'Đã đánh dấu câu hỏi đã giải quyết.' : 'Đã mở lại câu hỏi.' });
      await refreshAfterMutation(id);
    } catch {
      setMessage({ type: 'error', text: 'Không thể cập nhật trạng thái câu hỏi. Hãy tải lại hội thoại.' });
    } finally {
      setBusyAction('');
    }
  };

  const reportFaq = async (faqId: string) => {
    const reason = reportReasons[faqId]?.trim();
    if (!reason || busyAction || !creatorPathId) return;
    setBusyAction('faq:' + faqId);
    try {
      const response = await reportCreatorPathFaqAction(creatorPathId, faqId, { reason, idempotencyKey: crypto.randomUUID() });
      setMessage(response.success
        ? { type: 'success', text: 'Đã gửi báo cáo FAQ.' }
        : { type: 'error', text: 'Chưa gửi được báo cáo FAQ. Hãy thử lại.' });
      if (response.success) setReportReasons((current) => ({ ...current, [faqId]: '' }));
    } catch {
      setMessage({ type: 'error', text: 'Chưa gửi được báo cáo FAQ. Hãy thử lại.' });
    } finally {
      setBusyAction('');
    }
  };

  if (contentMode && availability === 'disabled' && faqLoading && !questionList) return null;
  if (contentMode && availability === 'disabled' && faqs.length === 0 && questions.length === 0 && !faqLoadError && !listError && !listLoading) return null;

  return (
    <section className="@container/qa scroll-mt-24 space-y-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4" aria-labelledby="course-learning-support-title" aria-busy={listLoading}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="course-learning-support-title" className="flex items-center gap-2 text-base font-bold text-slate-800"><MessageCircle className="size-5 text-primary" />{contentMode ? 'Hỏi đáp và FAQ' : 'Hỏi đáp bài học'}</h2>
          <p className="mt-1 text-xs text-muted-foreground">Trao đổi riêng với Creator về bài học của bạn và xem câu hỏi thường gặp.</p>
        </div>
        {canAskWithCurrentContext ? <Button type="button" onClick={toggleQuestionForm} disabled={!permissionsFresh || busyAction === 'create'} aria-expanded={showQuestionForm}>{showQuestionForm ? 'Hủy' : 'Đặt câu hỏi'}</Button> : null}
      </header>

      {faqLoadError ? <p role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{faqLoadError}<Button type="button" size="sm" variant="outline" onClick={() => void loadFaqs()}>Thử lại</Button></p> : null}
      {faqs.length ? (
        <div className="space-y-3" aria-labelledby="course-faq-heading">
          <div className="flex items-center justify-between gap-3"><h3 id="course-faq-heading" className="font-semibold text-slate-800">FAQ của lộ trình</h3><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{faqs.length}</span></div>
          <div className="space-y-3">{faqs.map((faq) => (
            <article key={faq.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <p className="mb-1 text-xs text-muted-foreground">{faq.targetContentId ? 'Content đang học' : 'Toàn lộ trình'}</p>
              <h4 className="font-semibold text-slate-800">{faq.question}</h4><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{faq.answer}</p>
              <details className="mt-3 border-t border-slate-200 pt-3"><summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Báo cáo câu trả lời</summary>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row"><Input aria-label={'Lý do báo cáo FAQ ' + faq.question} value={reportReasons[faq.id] || ''} onChange={(event) => setReportReasons((current) => ({ ...current, [faq.id]: event.target.value }))} maxLength={2000} placeholder="Mô tả vấn đề cần xem xét" /><Button type="button" size="sm" variant="outline" disabled={!reportReasons[faq.id]?.trim() || busyAction === 'faq:' + faq.id} onClick={() => void reportFaq(faq.id)}>Gửi báo cáo</Button></div>
              </details>
            </article>
          ))}</div>
        </div>
      ) : null}

      {availability === 'disabled' ? <div role="status" aria-label="Trạng thái hỏi đáp" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700"><p className="font-semibold">Chức năng hỏi đáp hiện đang được tắt.</p><p className="mt-1 text-muted-foreground">Bạn có thể xem lịch sử còn được phép truy cập; không thể gửi câu hỏi mới hoặc phản hồi.</p></div> : null}

      {showQuestionForm && canAskWithCurrentContext ? (
        <form className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4" onSubmit={(event) => { event.preventDefault(); void submitQuestion(); }}>
          <div><h3 className="font-semibold text-slate-800">Đặt câu hỏi cho Creator</h3><p className="mt-1 text-xs text-muted-foreground">Mô tả điều bạn muốn làm rõ trong bài học.</p></div>
          <div className="space-y-1.5">
            <label htmlFor={`${questionFormId}-title`} className="block text-sm font-semibold text-slate-700">Tiêu đề câu hỏi</label>
            <Input id={`${questionFormId}-title`} ref={questionTitleRef} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ví dụ: Khi nào nên dùng vòng lặp này?" maxLength={200} disabled={!permissionsFresh || busyAction === 'create'} className="border-slate-200 bg-white text-sm shadow-none" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${questionFormId}-content`} className="block text-sm font-semibold text-slate-700">Nội dung câu hỏi</label>
            <Textarea id={`${questionFormId}-content`} className="min-h-32 border-slate-200 bg-white shadow-none" value={content} onChange={(event) => setContent(event.target.value)} placeholder="Nêu phần bạn chưa rõ và điều bạn đã thử." maxLength={5000} rows={5} disabled={!permissionsFresh || busyAction === 'create'} />
          </div>
          {isVideoLesson ? <label className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" className="size-4 accent-primary" checked={attachTimestamp} onChange={(event) => setAttachTimestamp(event.target.checked)} disabled={!permissionsFresh || busyAction === 'create'} /><span>Đính kèm thời điểm video</span><span className="rounded-md bg-slate-50 px-2 py-0.5 font-mono text-xs">{formatTimestamp(currentTimeSec ?? 0)}</span></label> : null}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <p aria-live="polite" className="text-xs tabular-nums text-muted-foreground">Tiêu đề {title.length}/200 <span aria-hidden="true">·</span> Nội dung {content.length}/5000</p>
            <Button type="submit" disabled={!permissionsFresh || busyAction === 'create' || !title.trim() || !content.trim()}>{busyAction === 'create' ? 'Đang gửi...' : 'Gửi câu hỏi'}</Button>
          </div>
        </form>
      ) : null}

      <div className={'grid gap-3 ' + (questions.length > 0 || selectedQuestionId ? '@min-[52rem]/qa:grid-cols-[minmax(20rem,0.85fr)_minmax(0,1.15fr)]' : '')}>
        <div className={(selectedQuestionId ? 'hidden @min-[52rem]/qa:block ' : 'block ') + 'min-w-0 rounded-lg border border-slate-200 bg-white'}>
          <div className="border-b border-slate-200 p-3">
            <div className="flex flex-col gap-2" role="tablist" aria-label="Phạm vi câu hỏi">
              <button type="button" role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')} className={'min-h-10 break-words whitespace-normal rounded-lg px-2 py-2 text-center text-sm font-semibold leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ' + (tab === 'mine' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-slate-50')}>Câu hỏi của tôi</button>
            </div>
            <form className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()); }}>
              <div className="relative min-w-0"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input aria-label={'Tìm câu hỏi trong ' + (contentMode ? 'Content' : 'khóa học')} className="pl-9" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} maxLength={120} placeholder="Tìm câu hỏi..." /></div>
              <Button type="submit" variant="outline" disabled={listLoading}><Search className="mr-2 size-4" />Tìm</Button>
            </form>
            <div className="mt-2 grid grid-cols-1 gap-2 @min-[28rem]/qa:grid-cols-2">
              <SoftSelect aria-label="Phạm vi tìm kiếm" size="sm" value={scope} onValueChange={(value) => setScope(value as QaScope)} options={[{ value: 'LESSON', label: 'Bài học này' }, { value: 'COURSE', label: contentMode ? 'Toàn Content' : 'Toàn khóa học' }]} />
              <SoftSelect aria-label="Trạng thái câu hỏi" size="sm" value={status} onValueChange={(value) => setStatus(value as QaListStatus)} options={STATUS_OPTIONS} />
            </div>
            <p className="mt-2 flex min-h-4 items-center gap-1.5 text-xs text-muted-foreground">{listLoading ? <><Loader2 className="size-3.5 animate-spin" aria-hidden="true" />Đang cập nhật câu hỏi...</> : totalQuestions + ' câu hỏi'}</p>
          </div>
          {listError && !questionList ? <div className="p-4"><ErrorState title="Không thể tải câu hỏi" description={listError} onRetry={() => void loadQuestions(1, false)} /></div> : !questionList && listLoading ? (
            <div role="status" className="flex min-h-14 items-center gap-2 px-4 py-5 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Đang tải câu hỏi...</div>
          ) : (
            <>
              {listError ? <p role="alert" className="m-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">Chưa cập nhật được danh sách. Nội dung đang hiển thị chưa thay đổi.<Button type="button" size="sm" variant="outline" onClick={() => void loadQuestions(1, false)}>Thử lại</Button></p> : null}
          {questions.length === 0 && listLoading ? (
            <div role="status" className="flex min-h-14 items-center gap-2 px-4 py-5 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Đang cập nhật danh sách câu hỏi...</div>
          ) : questions.length === 0 ? (
            <div role="status" className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <MessageCircle className="size-5 text-primary/70" aria-hidden="true" />
              <p className="text-sm font-semibold text-foreground">{search ? 'Không tìm thấy câu hỏi phù hợp' : tab === 'mine' ? 'Bạn chưa có câu hỏi trong phạm vi này' : 'Chưa có câu hỏi trong phạm vi này'}</p>
              <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{search ? 'Thử từ khóa khác hoặc xóa bộ lọc để xem thêm câu hỏi.' : tab === 'mine' ? 'Các câu hỏi bạn gửi trong phạm vi đã chọn sẽ xuất hiện tại đây.' : 'Câu hỏi trong phạm vi này sẽ xuất hiện tại đây.'}</p>
              {search ? <Button type="button" size="sm" variant="ghost" onClick={() => { setSearchInput(''); setSearch(''); setStatus('all'); }}>Xóa bộ lọc</Button> : null}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">{questions.map((question) => (
              <button key={question.id} type="button" aria-current={selectedQuestionId === question.id ? 'true' : undefined} onClick={() => selectQuestion(question.id)} className={'block w-full min-w-0 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ' + (selectedQuestionId === question.id ? 'bg-primary/5 shadow-[inset_3px_0_0_hsl(var(--primary))]' : 'hover:bg-slate-50')}>
                <div className="flex min-w-0 items-start justify-between gap-2"><span className="line-clamp-2 min-w-0 break-words text-sm font-semibold text-foreground">{question.title || question.content}</span><span className={'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ' + STATE_STYLES[question.state]}>{STATE_LABELS[question.state]}</span></div>
                {question.title ? <p className="mt-1 line-clamp-2 break-words text-xs text-muted-foreground">{question.content}</p> : null}
                <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                  <span className="truncate font-medium">{question.userName || (tab === 'mine' ? 'Bạn' : 'Học viên')}</span><span>{new Date(question.lastActivityAt || question.createdAt).toLocaleString('vi-VN')}</span><span>{question.answerCount} phản hồi</span>
                  {question.isUnread ? <span className="font-semibold text-primary">Chưa đọc</span> : null}
                  {question.lockedAt ? <span className="inline-flex items-center gap-1"><LockKeyhole className="size-3" />Đã khóa</span> : null}
                  {question.videoTimestampSeconds !== null ? <span className="inline-flex items-center gap-1"><Video className="size-3" />{formatTimestamp(question.videoTimestampSeconds)}</span> : null}
                </div>
              </button>
            ))}
            {canLoadMoreQuestions ? <div className="p-3"><Button type="button" variant="outline" className="w-full" disabled={listLoading} onClick={() => void loadQuestions(page + 1, true)}>{listLoading ? 'Đang tải...' : 'Tải thêm câu hỏi'}</Button></div> : null}</div>
          )}
            </>
          )}
        </div>

        {selectedQuestionId || questions.length > 0 ? <div className={(selectedQuestionId ? 'block ' : 'hidden @min-[52rem]/qa:block ') + 'min-w-0 rounded-lg border border-slate-200 bg-white'}>
          {selectedQuestionId ? (
            <>
              <div className="flex items-start gap-3 border-b border-slate-200 p-4 sm:p-5">
                <Button type="button" variant="ghost" size="sm" className="shrink-0 px-2 @min-[52rem]/qa:hidden" onClick={() => { selectedIdRef.current = ''; setSelectedQuestionId(''); setSelectedQuestion(null); }} aria-label="Quay lại danh sách câu hỏi"><ArrowLeft className="size-4" /></Button>
                <div className="min-w-0 flex-1">
                  {detailLoading ? <LoadingState title="Đang tải hội thoại..." /> : detailError ? <ErrorState title="Không thể tải hội thoại" description={detailError} onRetry={() => void loadQuestionDetail(selectedQuestionId)} /> : selectedQuestion ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 break-words text-base font-bold text-foreground">{selectedQuestion.title || 'Câu hỏi trong bài học'}</h3><span className={'rounded-full border px-2.5 py-1 text-xs font-semibold ' + STATE_STYLES[selectedQuestion.state]}>{STATE_LABELS[selectedQuestion.state]}</span></div>
                      <p className="mt-1 text-xs text-muted-foreground">{getLearnerQaContext(selectedQuestion.creatorPathTitle, selectedQuestion.courseTitle, selectedQuestion.lessonTitle) || 'Bài học'}</p>
                      <p className="mt-2 text-xs text-muted-foreground">{selectedQuestion.userName || 'Học viên'} · {new Date(selectedQuestion.createdAt).toLocaleString('vi-VN')}</p>
                    </>
                  ) : null}
                </div>
              </div>
              {selectedQuestion ? (
                <div className="space-y-4 p-4 sm:p-5">
                  {selectedQuestion.lockedAt ? <p role="status" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900"><LockKeyhole className="mt-0.5 size-4 shrink-0" />Câu hỏi này đã được khóa và không thể tiếp tục trao đổi.</p> : !selectedQuestion.effectiveQaEnabled ? <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700">Chức năng hỏi đáp hiện đang được tắt. Bạn vẫn có thể xem lịch sử trao đổi.</p> : null}
                  <article className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"><p className="whitespace-pre-wrap break-words text-sm leading-6 text-foreground">{selectedQuestion.content}</p><p className="mt-3 text-xs text-muted-foreground">{selectedQuestion.userName || 'Học viên'} · {new Date(selectedQuestion.createdAt).toLocaleString('vi-VN')}</p>{selectedQuestion.videoTimestampSeconds !== null ? <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => onSeekVideo?.(selectedQuestion.videoTimestampSeconds!)} disabled={!onSeekVideo}><Video className="mr-2 size-4" />Xem {formatTimestamp(selectedQuestion.videoTimestampSeconds)}</Button> : null}</article>
                  <div className="space-y-3" aria-label="Hội thoại">
                    {(selectedQuestion.answers ?? []).map((answer) => (
                      <article key={answer.id} className={'rounded-lg border p-4 ' + (answer.isOfficialAnswer ? 'ml-0 border-primary/20 bg-primary/5 sm:ml-8' : 'border-slate-200 bg-white')}>
                        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-foreground">{answer.userName || (answer.isOfficialAnswer ? 'Creator' : 'Học viên')}</p><span className={'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ' + (answer.isOfficialAnswer ? 'bg-primary/10 font-bold text-primary' : answer.isQuestionAuthor ? 'bg-sky-50 text-sky-800' : 'bg-slate-100 text-slate-700')}>{answer.isOfficialAnswer ? <CheckCircle2 className="size-3.5" /> : null}{getQaAnswerBadgeLabel(answer, { creatorPathId, contentMode })}</span></div>
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground">{answer.content}</p><p className="mt-2 text-xs text-muted-foreground">{new Date(answer.createdAt).toLocaleString('vi-VN')}</p>
                        {answer.videoTimestampSeconds != null ? <Button type="button" variant="ghost" size="sm" className="mt-2 px-2" onClick={() => onSeekVideo?.(answer.videoTimestampSeconds!)} disabled={!onSeekVideo}><Video className="mr-2 size-4" />Xem {formatTimestamp(answer.videoTimestampSeconds)}</Button> : null}
                      </article>
                    ))}
                    {selectedQuestion.answerCount === 0 ? <p className="rounded-lg border border-dashed border-slate-300 px-4 py-5 text-center text-sm text-muted-foreground">Chưa có phản hồi. Bạn và Creator có thể trao đổi riêng tại đây.</p> : null}
                    {canLoadMoreAnswers ? <Button type="button" variant="outline" className="w-full" disabled={replyPageLoading} onClick={() => void loadQuestionDetail(selectedQuestion.id, (selectedQuestion.answersPagination?.page ?? 1) + 1, true)}>{replyPageLoading ? 'Đang tải phản hồi...' : 'Xem thêm phản hồi'}</Button> : null}
                  </div>
                  {(selectedQuestion.permissions.canResolve && selectedQuestion.state !== 'RESOLVED' && selectedQuestion.state !== 'CLOSED') || (selectedQuestion.permissions.canReopen && (selectedQuestion.state === 'RESOLVED' || selectedQuestion.state === 'CLOSED')) ? (
                    <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                      {selectedQuestion.permissions.canResolve && selectedQuestion.state !== 'RESOLVED' && selectedQuestion.state !== 'CLOSED' ? <Button type="button" variant="outline" disabled={!permissionsFresh || busyAction === 'state:' + selectedQuestion.id} onClick={() => void transition('RESOLVED')}><CheckCircle2 className="mr-2 size-4" />Đánh dấu đã giải quyết</Button> : null}
                      {selectedQuestion.permissions.canReopen && (selectedQuestion.state === 'RESOLVED' || selectedQuestion.state === 'CLOSED') ? <Button type="button" variant="outline" disabled={!permissionsFresh || busyAction === 'state:' + selectedQuestion.id} onClick={() => void transition('FOLLOW_UP')}>Mở lại câu hỏi</Button> : null}
                    </div>
                  ) : null}
                  {showReplyComposer ? (
                    <form className="space-y-3 border-t border-slate-200 pt-4" onSubmit={(event) => { event.preventDefault(); void submitReply(); }}>
                      <label htmlFor={'qa-reply-' + selectedQuestion.id} className="text-sm font-semibold">{replyCopy.label}</label>
                      <Textarea id={'qa-reply-' + selectedQuestion.id} className="min-h-24" value={replyDrafts[selectedQuestion.id] || ''} onChange={(event) => setReplyDrafts((current) => ({ ...current, [selectedQuestion.id]: event.target.value }))} maxLength={5000} disabled={!permissionsFresh || busyAction === 'reply:' + selectedQuestion.id} placeholder={replyCopy.placeholder} />
                      <div className="flex flex-wrap items-center justify-between gap-3"><p className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Clock3 className="size-3.5" />Enter xuống dòng · gửi bằng nút bên cạnh</p><Button type="submit" disabled={!permissionsFresh || (!canFollowUp && !canReply) || busyAction === 'reply:' + selectedQuestion.id || !replyDrafts[selectedQuestion.id]?.trim()}><Send className="mr-2 size-4" />{busyAction === 'reply:' + selectedQuestion.id ? 'Đang gửi...' : replyCopy.submitLabel}</Button></div>
                    </form>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : <div className="hidden min-h-56 flex-col items-center justify-center gap-2 px-5 py-8 text-center @min-[52rem]/qa:flex"><MessageCircle className="size-5 text-primary/70" aria-hidden="true" /><p className="text-sm font-semibold text-foreground">Chọn một câu hỏi</p><p className="text-xs text-muted-foreground">Nội dung trao đổi sẽ hiện tại đây.</p></div>}
        </div> : null}
      </div>
      {message ? <p role={message.type === 'error' ? 'alert' : 'status'} className={'rounded-lg px-3 py-2 text-sm ' + (message.type === 'error' ? 'border border-rose-200 bg-rose-50 text-rose-800' : 'border border-emerald-200 bg-emerald-50 text-emerald-800')}>{message.text}</p> : null}
    </section>
  );
}
