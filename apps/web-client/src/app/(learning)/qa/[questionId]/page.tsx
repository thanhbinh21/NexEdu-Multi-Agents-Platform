'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, MessageCircle, Send } from 'lucide-react';
import { useParams } from 'next/navigation';
import { answerQuestionAction, getQuestionAction, type QaQuestion } from '@/app/actions/qa';
import { useAppSelector } from '@/lib/redux/hooks';
import { withReturnIntent } from '@/lib/return-intent';
import { PublicPageShell } from '@/components/shared/public-page';
import { LearnerWorkspaceShell } from '@/components/dashboard/learner-workspace-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { Textarea } from '@/components/ui/textarea';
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
  const currentOwnerId = useRef(ownerId);
  const requestVersion = useRef(0);
  const submittingRef = useRef(false);
  const answerRequestKeys = useRef(new Map<string, string>());

  useLayoutEffect(() => {
    currentOwnerId.current = ownerId;
  }, [ownerId]);

  const load = useCallback(async () => {
    const requestId = ++requestVersion.current;
    setLoading(true);
    setErrorMessage('');
    if (!authenticated || !ownerId) {
      setQuestion(null);
      setQuestionOwnerId(null);
      setLoading(false);
      return;
    }

    try {
      const result = await getQuestionAction(questionId, ownerId);
      if (requestId !== requestVersion.current || currentOwnerId.current !== ownerId) return;
      if (result.success && result.data) {
        setQuestion(result.data);
        setQuestionOwnerId(ownerId);
      } else {
        setErrorMessage(result.message || 'Không thể tải thread Hỏi đáp.');
      }
    } catch {
      if (requestId === requestVersion.current && currentOwnerId.current === ownerId) {
        setErrorMessage('Không kết nối được dịch vụ Hỏi đáp. Kiểm tra kết nối rồi thử tải lại.');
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

  const submitAnswer = async () => {
    if (!question || questionOwnerId !== ownerId || !ownerId || !answer.trim() || submittingRef.current) return;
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
        setMessage({ type: 'success', text: 'Đã gửi trả lời.' });
        await load();
      } else {
        setMessage({
          type: 'error',
          text: result.code >= 500
            ? 'Chưa xác minh được kết quả gửi trả lời. Bản nháp vẫn được giữ; tải lại thread để kiểm tra trước khi gửi lại.'
            : result.message || 'Không thể gửi trả lời. Bản nháp vẫn được giữ.',
        });
        if (result.code >= 500) await load();
      }
    } catch {
      if (currentOwnerId.current === requestOwnerId) {
        setMessage({ type: 'error', text: 'Chưa xác minh được kết quả gửi trả lời. Bản nháp vẫn được giữ; tải lại thread để kiểm tra trước khi gửi lại.' });
        await load();
      }
    } finally {
      if (currentOwnerId.current === requestOwnerId) {
        submittingRef.current = false;
        setBusy(false);
      }
    }
  };

  const currentQuestion = questionOwnerId === ownerId ? question : null;
  const backHref = '/dashboard/qa';

  return (
    <LearnerWorkspaceShell>
      <div className="max-w-4xl space-y-5">
      <PageHeader
        title={currentQuestion?.title || 'Chi tiết hỏi đáp bài học'}
        description={currentQuestion ? [currentQuestion.courseTitle, currentQuestion.lessonTitle].filter(Boolean).join(' · ') : 'Trao đổi với Creator trong ngữ cảnh bài giảng.'}
        variant="workspace"
        breadcrumb={(
          <Link href={backHref} className="inline-flex min-h-9 items-center gap-2 rounded-md text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            <ArrowLeft aria-hidden="true" className="size-4" /> Quay lại Hỏi đáp bài học
          </Link>
        )}
      />

      {message ? <StatusMessage type={message.type} message={message.text} /> : null}

      {authLoading || loading ? (
        <LoadingState title="Đang tải thread..." />
      ) : !authenticated || !ownerId ? (
        <EmptyState
          icon={MessageCircle}
          title="Đăng nhập để xem thread"
          description="Câu hỏi và trả lời chỉ hiển thị cho tài khoản có quyền truy cập khóa học này."
          action={(
            <Button asChild>
              <Link href={withReturnIntent('/login', backHref)}>Đăng nhập</Link>
            </Button>
          )}
        />
      ) : errorMessage ? (
        <ErrorState
          title="Không thể tải thread"
          description={errorMessage}
          onRetry={() => void load()}
        />
      ) : currentQuestion ? (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader>
            <CardDescription>{currentQuestion.courseTitle || 'Khóa học'}{currentQuestion.lessonTitle ? ` · ${currentQuestion.lessonTitle}` : ''}</CardDescription>
            <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">{currentQuestion.content}</p>
            <p className="text-xs text-muted-foreground">{currentQuestion.userName || 'Bạn'} · {new Date(currentQuestion.createdAt).toLocaleString('vi-VN')}</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {currentQuestion.answers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">Chưa có trả lời. Thread sẽ giữ nguyên để bạn quay lại sau.</p>
            ) : (
              <section className="space-y-3" aria-label="Các câu trả lời">
                {currentQuestion.answers.map((item) => {
                  const isCreator = item.isCreator ?? item.isInstructor ?? false;
                  return (
                    <article key={item.id} className={`rounded-xl p-4 text-sm ${isCreator ? 'border border-primary/20 bg-primary/5' : 'bg-slate-50'}`}>
                      <p className="font-bold">{isCreator ? 'Creator' : item.userName || 'Học viên'}</p>
                      <p className="mt-1 whitespace-pre-wrap leading-6 text-foreground">{item.content}</p>
                      <p className="mt-2 text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString('vi-VN')}</p>
                    </article>
                  );
                })}
              </section>
            )}
            <form className="space-y-3 border-t border-border/60 pt-4" onSubmit={(event) => { event.preventDefault(); void submitAnswer(); }}>
              <label htmlFor="qa-answer" className="text-sm font-semibold">Trả lời</label>
              <Textarea
                id="qa-answer"
                className="min-h-24"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                maxLength={5000}
                disabled={busy}
                placeholder="Viết câu trả lời..."
              />
              <Button type="submit" disabled={busy || !answer.trim()}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {busy ? 'Đang gửi...' : 'Gửi trả lời'}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <ErrorState title="Không tìm thấy thread" description="Thread có thể đã bị ẩn hoặc tài khoản hiện tại không có quyền xem." />
      )}
      </div>
    </LearnerWorkspaceShell>
  );
}
