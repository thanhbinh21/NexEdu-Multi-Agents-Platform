'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, MessageCircle, RefreshCw } from 'lucide-react';
import { listMyQuestionsAction, type QaQuestion, type QaQuestionList } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { scheduleTask } from '@/lib/schedule-task';

type QaStatus = QaQuestionList['status'];

const STATUS_OPTIONS: Array<{ value: QaStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'open', label: 'Chưa có trả lời' },
  { value: 'answered', label: 'Đã có trả lời' },
];

export default function DashboardQaPage() {
  const [status, setStatus] = useState<QaStatus>('all');
  const [data, setData] = useState<QaQuestionList | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    const result = await listMyQuestionsAction(status, 1, 20);
    if (result.success && result.data) setData(result.data);
    else setErrorMessage(result.message || 'Không thể tải danh sách câu hỏi.');
    setLoading(false);
  }, [status]);

  useEffect(() => scheduleTask(() => { void load(); }), [load]);

  const questions = data?.items || [];
  const stats = useMemo(() => {
    const total = data?.pagination.total ?? 0;
    const answered = questions.filter((q) => q.isAnswered).length;
    const waiting = questions.filter((q) => !q.isAnswered).length;
    return { total, answered, waiting };
  }, [data?.pagination.total, questions]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Hỏi đáp học tập"
        title="Hỏi đáp của tôi"
        description="Tất cả thread trao đổi được lưu lại để bạn tiếp tục theo dõi tiến trình học từ đúng ngữ cảnh bài học."
        variant="workspace"
        actions={
          <Button
            variant="outline"
            className="rounded-xl font-bold bg-white/70 shadow-xs"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw className={`mr-2 size-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Tổng câu hỏi"
          value={loading && !data ? '...' : stats.total.toString()}
          hint="Thread đã gửi"
          icon={<MessageCircle className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Đã có trả lời"
          value={loading && !data ? '...' : stats.answered.toString()}
          hint="Đã được phản hồi"
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Đang chờ phản hồi"
          value={loading && !data ? '...' : stats.waiting.toString()}
          hint="Đang chờ giải đáp"
          icon={<Clock3 className="size-5" />}
          tone="primary"
        />
      </div>

      {errorMessage && <StatusMessage type="error" message={errorMessage} />}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc trạng thái câu hỏi">
        {STATUS_OPTIONS.map((option) => (
          <Button
            key={option.value}
            type="button"
            variant={status === option.value ? 'default' : 'outline'}
            className="rounded-xl font-semibold shadow-xs"
            onClick={() => setStatus(option.value)}
            role="tab"
            aria-selected={status === option.value}
          >
            {option.label}
          </Button>
        ))}
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Thread của bạn</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            {data ? `${data.pagination.total} câu hỏi` : 'Đang tải dữ liệu'}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {loading ? (
            <LoadingState title="Đang tải câu hỏi..." />
          ) : questions.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              title="Chưa có thread phù hợp"
              description="Bạn có thể đặt câu hỏi trực tiếp ngay trong từng bài giảng của khóa học."
              actionLabel="Xem khóa học của tôi"
              actionHref="/dashboard/courses"
            />
          ) : (
            <div className="space-y-3">
              {questions.map((question: QaQuestion) => (
                <Link
                  key={question.id}
                  href={`/qa/${encodeURIComponent(question.id)}`}
                  className="block glass-panel rounded-xl border-white/70 p-4 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass"
                >
                  <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-foreground">{question.title}</p>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{question.content}</p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                        question.isAnswered ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {question.isAnswered ? 'Đã trả lời' : 'Đang chờ'}
                    </span>
                  </div>
                  <p className="mt-3 text-xs font-semibold text-muted-foreground">
                    {question.courseTitle || 'Khóa học'}
                    {question.lessonTitle ? ` · ${question.lessonTitle}` : ''} ·{' '}
                    {new Date(question.createdAt).toLocaleDateString('vi-VN')}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
