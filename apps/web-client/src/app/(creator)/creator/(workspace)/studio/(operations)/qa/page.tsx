'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  User,
} from 'lucide-react';
import type { CreatorQaInboxDto, CreatorQaInboxQuestionDto } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { toast } from '@/components/ui/toast';
import { getCreatorQaInboxAction, answerQuestionAction } from '@/app/actions/qa';
import { scheduleTask } from '@/lib/schedule-task';
import { CreatorQuestionInsights } from '@/components/creator-content/creator-question-insights';

type QuestionStatus = 'all' | 'unanswered';
type DateFilterKind = 'all' | 'day' | 'month' | 'year';

function formatDate(value: string) {
  return new Date(value).toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function getDateFilterValue(kind: DateFilterKind, value: string) {
  if (kind === 'all' || !value) return undefined;
  if (kind === 'year') return /^\d{4}$/.test(value) ? value : undefined;
  if (kind === 'month') return /^\d{4}-\d{2}$/.test(value) ? value : undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

export default function CreatorQaInboxPage() {
  return (
    <Suspense fallback={<LoadingState title="Đang tải hộp thư Q&A..." />}>
      <CreatorQaInboxContent />
    </Suspense>
  );
}

function CreatorQaInboxContent() {
  const searchParams = useSearchParams();
  const requestedCourseId = searchParams.get('courseId')?.trim() || '';
  const requestedQuestionId = searchParams.get('questionId')?.trim() || '';
  return (
    <CreatorQaInboxState
      key={`${requestedCourseId}:${requestedQuestionId}`}
      requestedCourseId={requestedCourseId}
      requestedQuestionId={requestedQuestionId}
    />
  );
}

function CreatorQaInboxState({ requestedCourseId, requestedQuestionId }: { requestedCourseId: string; requestedQuestionId: string }) {
  const [data, setData] = useState<CreatorQaInboxDto | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState(requestedCourseId);
  const [status, setStatus] = useState<QuestionStatus>('all');
  const [dateFilterKind, setDateFilterKind] = useState<DateFilterKind>('all');
  const [dateFilterValue, setDateFilterValue] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [submittingQuestionId, setSubmittingQuestionId] = useState('');
  const answerRequestKeys = useRef(new Map<string, string>());
  const requestSequence = useRef(0);
  const notificationCourseSelected = useRef(Boolean(requestedCourseId));

  const loadInbox = useCallback(async () => {
    const requestId = ++requestSequence.current;
    setLoading(true);
    setErrorMessage('');
    try {
      const response = await getCreatorQaInboxAction({
        courseId: selectedCourseId || undefined,
        status,
        date: getDateFilterValue(dateFilterKind, dateFilterValue),
        page,
        questionId: requestedQuestionId || undefined,
      });
      if (requestId !== requestSequence.current) return;
      if (!response.success || !response.data) {
        setErrorMessage('Chưa tải được hộp thư Q&A. Vui lòng thử lại.');
        setData(null);
        return;
      }
      setData(response.data);
      if (requestedQuestionId && !notificationCourseSelected.current && response.data.pinnedQuestion) {
        notificationCourseSelected.current = true;
        setSelectedCourseId(response.data.pinnedQuestion.courseId);
      }
    } catch {
      if (requestId === requestSequence.current) {
        setErrorMessage('Chưa tải được hộp thư Q&A. Vui lòng thử lại.');
        setData(null);
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [dateFilterKind, dateFilterValue, page, requestedQuestionId, selectedCourseId, status]);

  useEffect(() => {
    return scheduleTask(() => void loadInbox());
  }, [loadInbox]);

  const courseOptions = useMemo(() => [
    { label: 'Tất cả khóa học', value: '' },
    ...(data?.courses ?? []).map((course) => ({ label: course.title, value: course.id })),
  ], [data?.courses]);

  const visibleQuestions = useMemo(() => {
    if (!data) return [];
    const pinnedId = data.pinnedQuestion?.id;
    return [
      ...(data.pinnedQuestion ? [data.pinnedQuestion] : []),
      ...data.questions.filter((question) => question.id !== pinnedId),
    ];
  }, [data]);

  const handleReply = async (question: CreatorQaInboxQuestionDto) => {
    const content = (replyDrafts[question.id] ?? '').trim();
    if (!content) {
      toast('error', 'Vui lòng nhập nội dung câu trả lời.');
      return;
    }

    const fingerprint = JSON.stringify([question.courseId, question.id, content]);
    const idempotencyKey = answerRequestKeys.current.get(fingerprint) || crypto.randomUUID();
    answerRequestKeys.current.set(fingerprint, idempotencyKey);
    setSubmittingQuestionId(question.id);
    try {
      const response = await answerQuestionAction(question.courseId, question.id, content, idempotencyKey);
      if (!response.success) {
        toast('error', response.code === 429
          ? 'Bạn vừa gửi quá nhiều yêu cầu. Hãy đợi một lúc rồi thử gửi lại.'
          : 'Chưa gửi được câu trả lời. Nội dung đang nhập vẫn được giữ. Vui lòng thử lại.');
        return;
      }
      answerRequestKeys.current.delete(fingerprint);
      setReplyDrafts((current) => ({ ...current, [question.id]: '' }));
      toast('success', 'Đã gửi câu trả lời thành công.');
      await loadInbox();
    } catch {
      toast('error', 'Chưa gửi được câu trả lời. Nội dung đang nhập vẫn được giữ. Vui lòng thử lại.');
    } finally {
      setSubmittingQuestionId('');
    }
  };

  const setDateKind = (kind: DateFilterKind) => {
    setDateFilterKind(kind);
    setDateFilterValue('');
    setPage(1);
  };

  const dateOptions = [
    { label: 'Mọi thời điểm', value: 'all' },
    { label: 'Theo ngày', value: 'day' },
    { label: 'Theo tháng', value: 'month' },
    { label: 'Theo năm', value: 'year' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Creator Studio"
        title="Hộp thư Hỏi & Đáp"
        description="Theo dõi câu hỏi mới và phản hồi học viên trong các khóa học của bạn."
        variant="workspace"
        actions={(
          <Button type="button" variant="outline" className="gap-2" onClick={() => void loadInbox()} disabled={loading}>
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        )}
      />

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardContent className="space-y-4 p-4 md:p-5">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-foreground" htmlFor="qa-course-filter">Khóa học</label>
              <SoftSelect
                id="qa-course-filter"
                aria-label="Lọc câu hỏi theo khóa học"
                className="w-full"
                size="sm"
                value={selectedCourseId}
                onValueChange={(value) => { setSelectedCourseId(value); setPage(1); }}
                disabled={loading && !data}
                options={courseOptions}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-foreground" htmlFor="qa-date-kind">Thời gian gửi câu hỏi</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <SoftSelect
                  id="qa-date-kind"
                  aria-label="Loại bộ lọc thời gian"
                  className="w-full sm:flex-1"
                  size="sm"
                  value={dateFilterKind}
                  onValueChange={(value) => setDateKind(value as DateFilterKind)}
                  options={dateOptions}
                />
                {dateFilterKind !== 'all' ? (
                  <div className="relative w-full sm:flex-1">
                    {dateFilterKind === 'year' ? <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /> : null}
                    <Input
                      aria-label={dateFilterKind === 'day' ? 'Chọn ngày' : dateFilterKind === 'month' ? 'Chọn tháng' : 'Nhập năm'}
                      className={dateFilterKind === 'year' ? 'h-9 pl-9' : 'h-9'}
                      type={dateFilterKind === 'day' ? 'date' : dateFilterKind === 'month' ? 'month' : 'number'}
                      min={dateFilterKind === 'year' ? 1000 : undefined}
                      max={dateFilterKind === 'year' ? 9999 : undefined}
                      inputMode={dateFilterKind === 'year' ? 'numeric' : undefined}
                      value={dateFilterValue}
                      onChange={(event) => { setDateFilterValue(event.target.value); setPage(1); }}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-4" role="group" aria-label="Chế độ danh sách câu hỏi">
            <Button type="button" variant={status === 'all' ? 'default' : 'outline'} aria-pressed={status === 'all'} onClick={() => { setStatus('all'); setPage(1); }}>
              <MessageSquare className="mr-2 size-4" />
              Danh sách câu hỏi
              <span className="ml-2 tabular-nums">{data?.counts.all ?? '—'}</span>
            </Button>
            <Button type="button" variant={status === 'unanswered' ? 'default' : 'outline'} aria-pressed={status === 'unanswered'} onClick={() => { setStatus('unanswered'); setPage(1); }}>
              <HelpCircle className="mr-2 size-4" />
              Cần xử lý
              <span className="ml-2 tabular-nums">{data?.counts.unanswered ?? '—'}</span>
            </Button>
            <p className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5" />
              Thời gian hiển thị theo giờ Việt Nam
            </p>
          </div>
        </CardContent>
      </Card>

      {loading && !data ? <LoadingState title="Đang tải danh sách câu hỏi..." /> : null}
      {errorMessage ? (
        <ErrorState
          role="alert"
          icon={HelpCircle}
          title="Chưa tải được hộp thư Q&A"
          description={errorMessage}
          onRetry={() => void loadInbox()}
          retryLabel="Thử tải lại"
        />
      ) : null}

      {!loading && !errorMessage && data && data.courses.length === 0 ? (
        <EmptyState icon={HelpCircle} title="Chưa có khóa học nào" description="Các câu hỏi sẽ xuất hiện khi học viên bắt đầu hỏi trong khóa học của bạn." actionLabel="Tạo khóa học" actionHref="/creator/studio/courses/create" />
      ) : null}

      {!loading && !errorMessage && data && data.courses.length > 0 && visibleQuestions.length === 0 ? (
        <EmptyState
          icon={status === 'unanswered' ? CheckCircle2 : MessageSquare}
          title={status === 'unanswered' ? 'Không còn câu hỏi cần xử lý' : 'Chưa có câu hỏi trong bộ lọc này'}
          description={status === 'unanswered' ? 'Các câu hỏi chưa được phản hồi từ Creator sẽ xuất hiện tại đây.' : 'Thử chọn khoảng thời gian khác hoặc xem tất cả khóa học.'}
        />
      ) : null}

      {!errorMessage && visibleQuestions.length > 0 ? (
        <section aria-label="Danh sách câu hỏi" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-sm font-semibold text-foreground">
              {status === 'unanswered' ? 'Câu hỏi cần xử lý' : 'Câu hỏi mới nhất'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {data?.pagination.total.toLocaleString('vi-VN') ?? 0} câu hỏi · Trang {data?.pagination.page ?? 1}/{Math.max(data?.pagination.totalPages ?? 0, 1)}
            </p>
          </div>
          <div className="overflow-hidden rounded-2xl border border-border/70 bg-white/70">
            {visibleQuestions.map((question, index) => (
              <QuestionThread
                key={question.id}
                question={question}
                isNotificationTarget={question.id === requestedQuestionId}
                isPinned={question.id === data?.pinnedQuestion?.id && question.id === requestedQuestionId}
                isLast={index === visibleQuestions.length - 1}
                replyDraft={replyDrafts[question.id] ?? ''}
                isSubmitting={submittingQuestionId === question.id}
                onReplyDraftChange={(value) => setReplyDrafts((current) => ({ ...current, [question.id]: value }))}
                onReply={() => void handleReply(question)}
              />
            ))}
          </div>
          <Pagination
            page={data?.pagination.page ?? 1}
            totalPages={data?.pagination.totalPages ?? 1}
            onPageChange={setPage}
          />
        </section>
      ) : null}
      <details className="rounded-xl border border-border bg-background p-4">
        <summary className="cursor-pointer font-semibold">Ghi chú riêng và FAQ</summary>
        <div className="mt-4"><CreatorQuestionInsights /></div>
      </details>
    </div>
  );
}

function QuestionThread({
  question,
  isNotificationTarget,
  isPinned,
  isLast,
  replyDraft,
  isSubmitting,
  onReplyDraftChange,
  onReply,
}: {
  question: CreatorQaInboxQuestionDto;
  isNotificationTarget: boolean;
  isPinned: boolean;
  isLast: boolean;
  replyDraft: string;
  isSubmitting: boolean;
  onReplyDraftChange: (value: string) => void;
  onReply: () => void;
}) {
  const creatorHasAnswered = question.answers.some((answer) => answer.isCreator ?? answer.isInstructor ?? false);
  return (
    <details
      id={`qa-question-${question.id}`}
      aria-current={isNotificationTarget ? 'true' : undefined}
      open={isNotificationTarget || undefined}
      className={`group ${!isLast ? 'border-b border-border/70' : ''}`}
    >
      <summary className="flex cursor-pointer list-none items-start gap-3 p-4 outline-none transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary md:items-center md:px-5 [&::-webkit-details-marker]:hidden">
        <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${creatorHasAnswered ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
              {creatorHasAnswered ? 'Đã phản hồi' : 'Cần xử lý'}
            </span>
            {isPinned ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">Mở từ thông báo</span> : null}
            <span className="truncate text-xs font-medium text-muted-foreground">{question.courseTitle || 'Khóa học'}</span>
          </div>
          <h3 className="mt-2 font-semibold leading-snug text-foreground">{question.title}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><User className="size-3.5" />{question.userName || 'Học viên'}</span>
            {question.lessonTitle ? <span>{question.lessonTitle}</span> : null}
            <time dateTime={question.createdAt}>{formatDate(question.createdAt)}</time>
          </p>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground">{question.answers.length} phản hồi</span>
      </summary>
      <div className="space-y-4 border-t border-border/60 bg-white/60 px-4 py-4 md:px-12">
        <p className="whitespace-pre-line rounded-xl border border-border/60 bg-white p-4 text-sm leading-relaxed text-foreground">{question.content}</p>

        {question.answers.length > 0 ? (
          <div className="space-y-3" aria-label="Các câu trả lời">
            {question.answers.map((answer) => {
              const isCreator = answer.isCreator ?? answer.isInstructor ?? false;
              return (
                <article key={answer.id} className={`rounded-xl border p-3.5 ${isCreator ? 'border-primary/20 bg-primary/5' : 'border-border/60 bg-muted/30'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><User className="size-3.5" />{answer.userName || (isCreator ? 'Creator' : 'Học viên')}{isCreator ? ' · Creator' : ''}</span>
                    <time dateTime={answer.createdAt} className="text-muted-foreground">{formatDate(answer.createdAt)}</time>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{answer.content}</p>
                </article>
              );
            })}
          </div>
        ) : null}

        <div className="space-y-2 border-t border-border/60 pt-4">
          <label className="text-sm font-semibold text-foreground" htmlFor={`reply-${question.id}`}>Trả lời học viên</label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Textarea
              id={`reply-${question.id}`}
              rows={3}
              maxLength={5000}
              placeholder="Nhập nội dung câu trả lời..."
              className="min-h-20 resize-y bg-white"
              value={replyDraft}
              onChange={(event) => onReplyDraftChange(event.target.value)}
            />
            <Button type="button" className="gap-2 sm:shrink-0" disabled={isSubmitting || !replyDraft.trim()} onClick={onReply}>
              {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Trả lời
            </Button>
          </div>
          {question.lessonId ? (
            <Button asChild type="button" variant="ghost" size="sm" className="px-0 text-primary">
              <Link href={`/learn/${encodeURIComponent(question.courseId)}/lesson/${encodeURIComponent(question.lessonId)}?questionId=${encodeURIComponent(question.id)}`} target="_blank" rel="noreferrer">
                Mở bài học liên quan
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
    </details>
  );
}
