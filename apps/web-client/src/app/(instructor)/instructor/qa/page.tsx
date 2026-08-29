'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Filter,
  HelpCircle,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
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
  const [courses, setCourses] = useState<CourseDto[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [questions, setQuestions] = useState<QaQuestion[]>([]);
  const [filterUnanswered, setFilterUnanswered] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [replyContentByQuestion, setReplyContentByQuestion] = useState<Record<string, string>>({});
  const [submittingQuestionId, setSubmittingQuestionId] = useState('');

  // Load instructor courses
  useEffect(() => {
    async function loadCourses() {
      setLoading(true);
      const res = await getInstructorCoursesAction();
      if (res.success && res.data) {
        setCourses(res.data);
        if (res.data.length > 0) {
          setSelectedCourseId(res.data[0].id);
        }
      } else {
        setErrorMessage(res.message || 'Không thể tải danh sách khóa học.');
      }
      setLoading(false);
    }
    void loadCourses();
  }, []);

  // Load Q&A questions for selected course
  const loadQuestions = useCallback(async (courseId: string, unanswered: boolean) => {
    if (!courseId) return;
    setLoadingQuestions(true);
    setErrorMessage('');
    const res = await listQuestionsAction(courseId, undefined, unanswered);
    if (res.success && res.data) {
      setQuestions(res.data);
    } else {
      setErrorMessage(res.message || 'Không thể tải danh sách câu hỏi Q&A.');
    }
    setLoadingQuestions(false);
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

  const handleSendReply = async (questionId: string) => {
    const content = (replyContentByQuestion[questionId] || '').trim();
    if (!content) {
      toast('error', 'Vui lòng nhập nội dung câu trả lời');
      return;
    }

    setSubmittingQuestionId(questionId);
    const res = await answerQuestionAction(selectedCourseId, questionId, content);
    setSubmittingQuestionId('');

    if (res.success) {
      toast('success', 'Đã gửi câu trả lời thành công');
      setReplyContentByQuestion((prev) => ({ ...prev, [questionId]: '' }));
      await loadQuestions(selectedCourseId, filterUnanswered);
    } else {
      toast('error', res.message || 'Không thể gửi câu trả lời');
    }
  };

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);
  const unansweredCount = questions.filter((q) => !q.answers || q.answers.length === 0).length;

  return (
    <div className="workspace-page space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-primary">
            <MessageSquare className="size-3.5" />
            Q&A Hub
          </div>
          <h1 className="workspace-page-title mt-1">Hộp thư Hỏi & Đáp (Q&A)</h1>
          <p className="workspace-page-description">
            Theo dõi và giải đáp thắc mắc của học viên theo từng khóa học.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="rounded-xl font-semibold gap-2"
            onClick={() => loadQuestions(selectedCourseId, filterUnanswered)}
            disabled={loading || loadingQuestions || !selectedCourseId}
          >
            <RefreshCw className={`size-4 ${loadingQuestions ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        </div>
      </div>

      {errorMessage && <StatusMessage type="error" message={errorMessage} />}

      {/* Course Selector & Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-white/60 bg-white/50 p-4 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground shrink-0">
            Khóa học:
          </span>
          <select
            aria-label="Chọn khóa học để xem Q&A"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 min-w-48 max-w-xs truncate"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            disabled={loading || courses.length === 0}
          >
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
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
        {loading || loadingQuestions ? (
          <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="mb-3 size-8 animate-spin text-primary" />
            <p className="text-sm font-medium">Đang tải danh sách câu hỏi...</p>
          </div>
        ) : courses.length === 0 ? (
          <Card className="rounded-2xl border-white/60 bg-white/50 p-12 text-center">
            <HelpCircle className="mx-auto mb-3 size-12 text-muted-foreground/40" />
            <h3 className="text-base font-bold">Chưa có khóa học nào</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Bạn cần tạo khóa học để nhận câu hỏi từ học viên.
            </p>
          </Card>
        ) : questions.length === 0 ? (
          <Card className="rounded-2xl border-white/60 bg-white/50 p-12 text-center">
            <CheckCircle2 className="mx-auto mb-3 size-12 text-emerald-500/50" />
            <h3 className="text-base font-bold">
              {filterUnanswered ? 'Không có câu hỏi nào chưa trả lời!' : 'Chưa có câu hỏi nào trong khóa học này'}
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              {filterUnanswered
                ? 'Tất cả câu hỏi của học viên đều đã được phản hồi.'
                : 'Khi học viên đặt câu hỏi trong các bài học, câu hỏi sẽ xuất hiện tại đây.'}
            </p>
          </Card>
        ) : (
          questions.map((q) => {
            const hasAnswers = q.answers && q.answers.length > 0;
            const replyText = replyContentByQuestion[q.id] || '';

            return (
              <Card
                key={q.id}
                className={`rounded-2xl border border-white/60 bg-white/60 backdrop-blur-md shadow-sm transition-all ${
                  !hasAnswers ? 'border-amber-300/80 bg-amber-50/30' : ''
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
                      {q.answers.map((ans) => (
                        <div
                          key={ans.id}
                          className={`rounded-xl p-3 text-sm space-y-1 ${
                            ans.isInstructor
                              ? 'bg-primary/10 border border-primary/20'
                              : 'bg-slate-50 border border-slate-200/60'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-foreground flex items-center gap-1.5">
                              <User className="size-3.5" />
                              {ans.userName || (ans.isInstructor ? 'Giảng viên' : 'Học viên')}
                              {ans.isInstructor && (
                                <span className="rounded bg-primary/20 px-1.5 py-0.2 text-[10px] font-bold text-primary">
                                  Giảng viên
                                </span>
                              )}
                            </span>
                            <span className="text-muted-foreground text-[11px]">
                              {new Date(ans.createdAt).toLocaleString('vi-VN')}
                            </span>
                          </div>
                          <p className="text-foreground/90 whitespace-pre-line pl-5">{ans.content}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Reply Form */}
                  <div className="space-y-2 border-t border-border/40 pt-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Phản hồi với tư cách Giảng viên:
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
