'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Filter,
  HelpCircle,
  Loader2,
  RefreshCw,
  Send,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toast';
import { resolveQaInboxState } from '@/lib/creator/qa-inbox-state';
import {
  getInstructorCoursesAction,
  type CourseDto,
} from '@/app/actions/instructor';
import {
  listQuestionsAction,
  answerQuestionAction,
  type QaQuestion,
} from '@/app/actions/qa';

export default function InstructorQaInboxPage() {
  return (
    <Suspense fallback={<LoadingState title="Đang tải hộp thư Q&A..." />}>
      <InstructorQaInboxContent />
    </Suspense>
  );
}

function InstructorQaInboxContent() {
  const searchParams = useSearchParams();
  const requestedCourseId = searchParams.get('courseId')?.trim() || '';
  const requestedQuestionId = searchParams.get('questionId')?.trim() || '';
  const [courses, setCourses] = useState<CourseDto[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [questions, setQuestions] = useState<QaQuestion[]>([]);
  const [questionsCourseId, setQuestionsCourseId] = useState('');
  const [filterUnanswered, setFilterUnanswered] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [replyContentByQuestion, setReplyContentByQuestion] = useState<Record<string, string>>({});
  const [submittingQuestionId, setSubmittingQuestionId] = useState('');
  const answerRequestKeys = useRef(new Map<string, string>());
  const appliedCourseQuery = useRef<string | null>(null);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await getInstructorCoursesAction();
      if (res.success && res.data) {
        setCourses(res.data);
      } else {
        setErrorMessage(res.message || 'Không thể tải danh sách khóa học.');
      }
    } catch {
      setErrorMessage('Không thể tải danh sách khóa học. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (courses.length === 0 || appliedCourseQuery.current === requestedCourseId) return;

    appliedCourseQuery.current = requestedCourseId;
    const requestedCourse = courses.find((course) => course.id === requestedCourseId);
    setSelectedCourseId(requestedCourse?.id || courses[0].id);
  }, [courses, requestedCourseId]);

  // Load Q&A questions for selected course
  const loadQuestions = useCallback(async (courseId: string, unanswered: boolean) => {
    if (!courseId) return;
    setLoadingQuestions(true);
    setErrorMessage('');
    try {
      const res = await listQuestionsAction(courseId, undefined, unanswered);
      if (res.success && res.data) {
        setQuestions(res.data);
        setQuestionsCourseId(courseId);
      } else {
        setQuestionsCourseId('');
        setErrorMessage(res.message || 'Không thể tải danh sách câu hỏi Q&A.');
      }
    } catch {
      setQuestionsCourseId('');
      setErrorMessage('Không thể tải danh sách câu hỏi Q&A. Vui lòng thử lại.');
    } finally {
      setLoadingQuestions(false);
    }
  }, []);

  useEffect(() => {
    if (selectedCourseId) {
      const timerId = window.setTimeout(() => {
        void loadQuestions(selectedCourseId, filterUnanswered);
      }, 0);
      return () => window.clearTimeout(timerId);
    }
    return undefined;
  }, [selectedCourseId, filterUnanswered, loadQuestions]);

  useEffect(() => {
    if (!requestedQuestionId || loadingQuestions || !selectedCourseId || questionsCourseId !== selectedCourseId) return;
    const target = document.getElementById(`qa-question-${requestedQuestionId}`);
    if (!target) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
    target.focus({ preventScroll: true });
  }, [loadingQuestions, questions, questionsCourseId, requestedQuestionId, selectedCourseId]);

  const handleSendReply = async (questionId: string) => {
    const content = (replyContentByQuestion[questionId] || '').trim();
    if (!content) {
      toast('error', 'Vui lòng nhập nội dung câu trả lời');
      return;
    }

    setSubmittingQuestionId(questionId);
    const fingerprint = JSON.stringify([selectedCourseId, questionId, content]);
    const idempotencyKey = answerRequestKeys.current.get(fingerprint) || crypto.randomUUID();
    answerRequestKeys.current.set(fingerprint, idempotencyKey);
    const res = await answerQuestionAction(selectedCourseId, questionId, content, idempotencyKey);
    setSubmittingQuestionId('');

    if (res.success) {
      answerRequestKeys.current.delete(fingerprint);
      toast('success', 'Đã gửi câu trả lời thành công');
      setReplyContentByQuestion((prev) => ({ ...prev, [questionId]: '' }));
      await loadQuestions(selectedCourseId, filterUnanswered);
    } else {
      toast('error', res.message || 'Không thể gửi câu trả lời');
    }
  };

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);
  const unansweredCount = questions.filter((q) => !q.answers || q.answers.length === 0).length;
  const inboxState = resolveQaInboxState({
    loading: loading || loadingQuestions,
    errorMessage,
    courseCount: courses.length,
    questionCount: questions.length,
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Q&A Hub"
        title="Hộp thư Hỏi & Đáp"
        description="Theo dõi và giải đáp thắc mắc của học viên theo từng khóa học."
        variant="workspace"
        actions={
          <Button
            variant="outline"
            className="rounded-xl font-semibold gap-2 bg-white/70 shadow-xs"
            onClick={() => loadQuestions(selectedCourseId, filterUnanswered)}
            disabled={loading || loadingQuestions || !selectedCourseId}
          >
            <RefreshCw className={`size-4 ${loadingQuestions ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        }
      />

      {/* Course Selector & Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-white/70 bg-white/60 p-4 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground shrink-0">
            Khóa học:
          </span>
          <Select
            aria-label="Chọn khóa học để xem Q&A"
            className="min-w-48 max-w-xs truncate"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            disabled={loading || courses.length === 0}
            options={courses.map((course) => ({
              label: course.title,
              value: course.id,
            }))}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={filterUnanswered ? 'default' : 'outline'}
            size="sm"
            className="rounded-xl text-xs font-semibold gap-1.5"
            onClick={() => setFilterUnanswered((prev) => !prev)}
          >
            <Filter className="size-3.5" />
            {filterUnanswered ? 'Đang lọc: Chưa trả lời' : 'Lọc: Chưa trả lời'}
            {unansweredCount > 0 && (
              <span className="ml-1 rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] text-white">
                {unansweredCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      {/* Questions list */}
      <div className="space-y-4">
        {inboxState === 'loading' ? (
          <LoadingState title="Đang tải danh sách câu hỏi..." />
        ) : inboxState === 'error' ? (
          <ErrorState
            role="alert"
            icon={HelpCircle}
            title="Chưa tải được hộp thư Q&A"
            description={errorMessage}
            onRetry={() => {
              if (selectedCourseId) void loadQuestions(selectedCourseId, filterUnanswered);
              else void loadCourses();
            }}
            retryLabel="Thử tải lại"
          />
        ) : inboxState === 'no-courses' ? (
          <EmptyState
            icon={HelpCircle}
            title="Chưa có khóa học nào"
            description="Bạn cần tạo khóa học để nhận câu hỏi từ học viên."
            actionLabel="Tạo khóa học"
            actionHref="/creator/studio/courses/create"
          />
        ) : inboxState === 'empty' ? (
          <EmptyState
            icon={CheckCircle2}
            title={filterUnanswered ? 'Không có câu hỏi nào chưa trả lời!' : 'Chưa có câu hỏi nào trong khóa học này'}
            description={
              filterUnanswered
                ? 'Tất cả câu hỏi của học viên đều đã được phản hồi.'
                : 'Khi học viên đặt câu hỏi trong các bài học, câu hỏi sẽ xuất hiện tại đây.'
            }
          />
        ) : (
          questions.map((q) => {
            const hasAnswers = q.answers && q.answers.length > 0;
            const replyText = replyContentByQuestion[q.id] || '';
            const isNotificationTarget = q.id === requestedQuestionId;

            return (
              <Card
                key={q.id}
                id={`qa-question-${q.id}`}
                tabIndex={isNotificationTarget ? -1 : undefined}
                aria-current={isNotificationTarget ? 'true' : undefined}
                className={`rounded-2xl border border-white/60 bg-white/60 backdrop-blur-md shadow-sm transition-all ${
                  !hasAnswers ? 'border-amber-300/80 bg-amber-50/30' : ''
                } ${
                  isNotificationTarget ? 'ring-2 ring-primary ring-offset-2' : ''
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {!hasAnswers ? (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            Chưa trả lời
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Đã có {q.answers.length} phản hồi
                          </span>
                        )}
                        {q.lessonId && (
                          <span className="rounded-md bg-secondary/80 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            Bài học ID: {q.lessonId.slice(0, 8)}...
                          </span>
                        )}
                      </div>
                      <CardTitle className="text-base font-bold leading-tight">{q.title}</CardTitle>
                      <CardDescription className="text-xs">
                        Người hỏi: <span className="font-semibold text-foreground">{q.userName || 'Học viên'}</span> •{' '}
                        {new Date(q.createdAt).toLocaleString('vi-VN')}
                      </CardDescription>
                    </div>

                    {q.lessonId && selectedCourse && (
                      <Link
                        href={`/learn/${selectedCourse.id}/lesson/${q.lessonId}?questionId=${q.id}`}
                        target="_blank"
                      >
                        <Button variant="outline" size="sm" className="rounded-xl text-xs shrink-0 font-semibold">
                          Mở bài học
                        </Button>
                      </Link>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-foreground/90 whitespace-pre-line rounded-xl bg-white/70 p-3.5 border border-slate-100">
                    {q.content}
                  </p>

                  {/* Answers thread */}
                  {hasAnswers && (
                    <div className="space-y-2.5 border-t border-border/40 pt-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Các câu trả lời ({q.answers.length}):
                      </p>
                      {q.answers.map((ans) => {
                        const isCreator = ans.isCreator ?? ans.isInstructor ?? false;
                        return (
                          <div
                            key={ans.id}
                            className={`rounded-xl p-3 text-sm space-y-1 ${
                              isCreator
                                ? 'bg-primary/10 border border-primary/20'
                                : 'bg-slate-50 border border-slate-200/60'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-foreground flex items-center gap-1.5">
                                <User className="size-3.5" />
                                {ans.userName || (isCreator ? 'Creator' : 'Học viên')}
                                {isCreator && (
                                  <span className="rounded bg-primary/20 px-1.5 py-0.2 text-[10px] font-bold text-primary">
                                    Creator
                                  </span>
                                )}
                              </span>
                              <span className="text-muted-foreground text-[11px]">
                                {new Date(ans.createdAt).toLocaleString('vi-VN')}
                              </span>
                            </div>
                            <p className="text-foreground/90 whitespace-pre-line pl-5">{ans.content}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Reply Form */}
                  <div className="space-y-2 border-t border-border/40 pt-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Phản hồi với tư cách Creator:
                    </p>
                    <div className="flex gap-2">
                      <Textarea
                        rows={2}
                        placeholder="Nhập câu trả lời giải đáp cho học viên..."
                        className="rounded-xl resize-none text-sm bg-white"
                        value={replyText}
                        onChange={(e) =>
                          setReplyContentByQuestion((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                      />
                      <Button
                        className="rounded-xl font-bold gap-1.5 self-end shrink-0 shadow-md"
                        disabled={submittingQuestionId === q.id || !replyText.trim()}
                        onClick={() => handleSendReply(q.id)}
                      >
                        {submittingQuestionId === q.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Send className="size-4" />
                        )}
                        Trả lời
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
