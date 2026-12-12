'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import { useParams } from 'next/navigation';
import { answerQuestionAction, getQuestionAction, type QaQuestion } from '@/app/actions/qa';
import { useAppSelector } from '@/lib/redux/hooks';
import { withReturnIntent } from '@/lib/return-intent';
import { LearnerWorkspaceShell } from '@/components/dashboard/learner-workspace-shell';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { LearnerQaConversation } from '@/components/learning/lesson/learner-qa-conversation';
import { getLearnerQaContext } from '@/lib/learning/learner-qa-presentation';
import { scheduleTask } from '@/lib/schedule-task';

export default function QuestionThreadPage() {
  const params = useParams();
  const questionId = String(params.questionId);
  const { user, isAuthenticated, isLoading: authLoading } = useAppSelector((state) => state.auth);
  return (
    <QuestionThreadForOwner
      key={`${user?.id || 'anonymous'}:${questionId}`}
      ownerId={user?.id}
      authenticated={isAuthenticated}
      authLoading={authLoading}
      questionId={questionId}
    />
  );
}

function QuestionThreadForOwner({
  ownerId,
  authenticated,
  authLoading,
  questionId,
}: {
  ownerId?: string;
  authenticated: boolean;
  authLoading: boolean;
  questionId: string;
}) {
  const [question, setQuestion] = useState<QaQuestion | null>(null);
  const [questionOwnerId, setQuestionOwnerId] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [syncError, setSyncError] = useState('');
  const [permissionsFresh, setPermissionsFresh] = useState(false);
  const loadedPages = useRef(1);
  const currentOwnerId = useRef(ownerId);
  const requestVersion = useRef(0);
  const submittingRef = useRef(false);
  const answerRequestKeys = useRef(new Map<string, string>());

  useLayoutEffect(() => {
    currentOwnerId.current = ownerId;
  }, [ownerId]);

  const load = useCallback(async (background = false) => {
    const requestId = ++requestVersion.current;
    if (!background) { setLoading(true); setErrorMessage(''); }
    if (!authenticated || !ownerId) {
      setQuestion(null);
      setQuestionOwnerId(null);
      setLoading(false);
      return;
    }

    try {
      const pages = await Promise.all(Array.from({ length: loadedPages.current }, (_, index) => getQuestionAction(questionId, ownerId, { page: index + 1, limit: 20 })));
      const result = pages.find(page => !page.success || !page.data) ?? pages[0];
      if (requestId !== requestVersion.current || currentOwnerId.current !== ownerId) return;
      if (result.success && result.data) {
        setErrorMessage('');
        setSyncError('');
        setPermissionsFresh(true);
        const last = pages[pages.length - 1].data!;
        const answers = [...new Map(pages.flatMap(page => page.data?.answers ?? []).map(item => [item.id, item])).values()];
        setQuestion({ ...result.data, answers, answersPagination: last.answersPagination });
        setQuestionOwnerId(ownerId);
      } else {
        setPermissionsFresh(false);
        if (!background || result.code === 403 || result.code === 404) {
          setQuestion(null);
          setQuestionOwnerId(null);
          setErrorMessage(result.message || 'Không thể tải hội thoại.');
        } else setSyncError('Chưa cập nhật được hội thoại. Nội dung đã tải vẫn được giữ; hãy thử lại trước khi gửi.');
      }
    } catch {
      if (requestId === requestVersion.current && currentOwnerId.current === ownerId) {
        setPermissionsFresh(false);
        if (!background) setErrorMessage('Chưa tải được hội thoại. Hãy kiểm tra kết nối rồi thử lại.');
        else setSyncError('Chưa cập nhật được hội thoại. Hãy thử tải lại trước khi gửi.');
      }
    } finally {
      if (requestId === requestVersion.current && currentOwnerId.current === ownerId) setLoading(false);
    }
  }, [authenticated, ownerId, questionId]);

  useEffect(() => {
    if (authLoading) return;
    const cancel = scheduleTask(() => { void load(); });
    return () => {
      cancel();
      requestVersion.current += 1;
    };
  }, [authLoading, load]);

  useEffect(() => {
    if (authLoading || !authenticated || !ownerId) return;
    const refresh = () => { if (document.visibilityState === 'visible' && !submittingRef.current) void load(true); };
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [authLoading, authenticated, ownerId, load]);

  const submitAnswer = async () => {
    if (!permissionsFresh || !question || !question.permissions.canReply || questionOwnerId !== ownerId || !ownerId || !answer.trim() || submittingRef.current) return;
    const requestOwnerId = ownerId;
    const content = answer.trim();
    const fingerprint = JSON.stringify([question.courseId, question.id, requestOwnerId, content]);
    const idempotencyKey = answerRequestKeys.current.get(fingerprint) || crypto.randomUUID();
    answerRequestKeys.current.set(fingerprint, idempotencyKey);
    submittingRef.current = true;
    setBusy(true);
    setMessage(null);

    try {
      const result = await answerQuestionAction(question.courseId, question.id, content, idempotencyKey, requestOwnerId);
      if (currentOwnerId.current !== requestOwnerId) return;
      if (result.success) {
        answerRequestKeys.current.delete(fingerprint);
        setAnswer('');
        setMessage({ type: 'success', text: question.permissions.canFollowUp ? 'Đã gửi câu hỏi tiếp cho Creator.' : 'Đã gửi thông tin bổ sung cho Creator.' });
        await load(true);
      } else {
        setMessage({
          type: 'error',
          text: result.code >= 500
            ? 'Chưa xác minh được kết quả gửi nội dung. Bản nháp vẫn được giữ; tải lại hội thoại để kiểm tra trước khi gửi lại.'
            : result.message || 'Chưa gửi được nội dung. Bản nháp vẫn được giữ.',
        });
        if (result.code >= 500 || result.code === 403 || result.code === 409) await load(true);
      }
    } catch {
      if (currentOwnerId.current === requestOwnerId) {
        setMessage({ type: 'error', text: 'Chưa xác minh được kết quả gửi nội dung. Bản nháp vẫn được giữ; tải lại hội thoại để kiểm tra trước khi gửi lại.' });
        await load(true);
      }
    } finally {
      if (currentOwnerId.current === requestOwnerId) {
        submittingRef.current = false;
        setBusy(false);
      }
    }
  };

  const currentQuestion = questionOwnerId === ownerId ? question : null;
  async function loadMoreReplies() {
    const pagination = currentQuestion?.answersPagination;
    if (!pagination || busy || submittingRef.current || pagination.page >= pagination.totalPages) return;
    const requestOwnerId = ownerId;
    const requestId = ++requestVersion.current;
    submittingRef.current = true;
    setBusy(true);
    try {
      const result = await getQuestionAction(questionId, ownerId, { page: pagination.page + 1, limit: pagination.limit });
      if (currentOwnerId.current !== requestOwnerId || requestVersion.current !== requestId) return;
      if (!result.success || !result.data) {
        setMessage({ type: 'error', text: 'Chưa tải được phản hồi. Vui lòng thử lại.' });
        return;
      }
      const next = result.data;
      loadedPages.current = next.answersPagination?.page ?? loadedPages.current;
      setQuestion((current) => current ? { ...next, answers: [...new Map([...(current.answers ?? []), ...(next.answers ?? [])].map((item) => [item.id, item])).values()] } : next);
    } catch {
      if (currentOwnerId.current === requestOwnerId) setMessage({ type: 'error', text: 'Chưa tải được phản hồi. Vui lòng thử lại.' });
    } finally {
      if (currentOwnerId.current === requestOwnerId) { submittingRef.current = false; setBusy(false); }
    }
  }
  const backHref = '/dashboard/qa';

  return (
    <LearnerWorkspaceShell>
      <div className="mx-auto w-full min-w-0 max-w-5xl space-y-5">
      <PageHeader
        title={currentQuestion?.title || 'Chi tiết hỏi đáp bài học'}
        description={currentQuestion ? getLearnerQaContext(currentQuestion.creatorPathTitle, currentQuestion.courseTitle, currentQuestion.lessonTitle) : 'Trao đổi riêng với Creator về câu hỏi của bạn.'}
        variant="workspace"
        breadcrumb={(
          <Link href={backHref} className="inline-flex min-h-9 items-center gap-2 rounded-md text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            <ArrowLeft aria-hidden="true" className="size-4" /> Quay lại Hỏi đáp bài học
          </Link>
        )}
      />

      {message ? <StatusMessage type={message.type} message={message.text} /> : null}

      {authLoading || loading ? (
        <LoadingState title="Đang tải hội thoại…" />
      ) : !authenticated || !ownerId ? (
        <EmptyState
          icon={MessageCircle}
          title="Đăng nhập để xem hội thoại"
          description="Câu hỏi chỉ hiển thị cho học viên gửi câu hỏi và Creator phụ trách."
          action={(
            <Button asChild>
              <Link href={withReturnIntent('/login', backHref)}>Đăng nhập</Link>
            </Button>
          )}
        />
      ) : errorMessage ? (
        <ErrorState
          title="Không thể tải hội thoại"
          description={errorMessage}
          onRetry={() => void load()}
        />
      ) : currentQuestion ? (
        <>
          {syncError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm"><p>{syncError}</p><Button variant="outline" size="sm" disabled={busy} onClick={() => void load(true)}>Tải lại hội thoại</Button></div>}
          <LearnerQaConversation question={currentQuestion} draft={answer} busy={busy} permissionsFresh={permissionsFresh} onDraftChange={setAnswer} onSubmit={() => void submitAnswer()} onLoadMore={() => void loadMoreReplies()} />
        </>
      ) : (
        <ErrorState title="Không tìm thấy hội thoại" description="Hội thoại không còn khả dụng hoặc bạn không có quyền truy cập." />
      )}
      </div>
    </LearnerWorkspaceShell>
  );
}
