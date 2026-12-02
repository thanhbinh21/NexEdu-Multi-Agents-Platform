'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock3, MessageCircle, RefreshCw } from 'lucide-react';
import { listMyQuestionsAction, type QaQuestion, type QaQuestionList } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { scheduleTask } from '@/lib/schedule-task';
import { useAppSelector } from '@/lib/redux/hooks';

type QaStatus = QaQuestionList['status'];

const STATUS_OPTIONS: Array<{ value: QaStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'open', label: 'Chưa có trả lời' },
  { value: 'answered', label: 'Đã có trả lời' },
  { value: 'follow_up', label: 'Hỏi tiếp' },
  { value: 'resolved', label: 'Đã giải quyết' },
  { value: 'closed', label: 'Đã đóng' },
];

export default function DashboardQaPage() {
  const { user } = useAppSelector((state) => state.auth);
  const ownerId = user?.id;
  const [status, setStatus] = useState<QaStatus>('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<QaQuestionList | null>(null);
  const [dataOwnerId, setDataOwnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const requestVersion = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestVersion.current;
    setLoading(true);
    setErrorMessage('');
    if (!ownerId) {
      setData(null);
      setDataOwnerId(null);
      setLoading(false);
      return;
    }
    try {
      const result = await listMyQuestionsAction(status, page, 20, ownerId);
      if (requestId !== requestVersion.current) return;
      if (result.success && result.data) {
        setData(result.data);
        setDataOwnerId(ownerId);
      }
      else setErrorMessage(result.message || 'Không thể tải danh sách câu hỏi.');
    } catch {
      if (requestId === requestVersion.current) setErrorMessage('Không kết nối được dịch vụ Hỏi đáp. Kiểm tra kết nối rồi thử tải lại.');
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [ownerId, page, status]);

  useEffect(() => {
    const cancel = scheduleTask(() => { void load(); });
    return () => {
      cancel();
      requestVersion.current += 1;
    };
  }, [load]);

  const currentData = dataOwnerId === ownerId && data?.status === status && data.pagination.page === page ? data : null;
  const questions = useMemo(() => currentData?.items || [], [currentData]);
  const stats = useMemo(() => {
    const total = currentData?.pagination.total ?? 0;
    const answered = questions.filter((q) => q.state === 'ANSWERED').length;
    const waiting = questions.filter((q) => q.state === 'PENDING' || q.state === 'FOLLOW_UP').length;
    return { total, answered, waiting };
  }, [currentData?.pagination.total, questions]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Trao đổi với Creator"
        title="Hỏi đáp bài học"
        description={<>Theo dõi câu hỏi và phản hồi trực tiếp từ Creator trong từng bài giảng. Cần hỗ trợ tài khoản, đơn hàng hoặc lỗi hệ thống? Chuyển sang <Link href="/dashboard/support" className="font-semibold text-primary underline underline-offset-2">Hỗ trợ nền tảng</Link>.</>}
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
          value={loading && !currentData ? '...' : stats.total.toString()}
          hint={currentData ? (currentData.pagination.totalPages > 0 ? `${currentData.pagination.page}/${currentData.pagination.totalPages} trang` : 'Chưa có câu hỏi') : 'Thread đã gửi'}
          icon={<MessageCircle className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Đã có trả lời"
          value={loading && !currentData ? '...' : stats.answered.toString()}
          hint="Trên trang hiện tại"
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Đang chờ phản hồi"
          value={loading && !currentData ? '...' : stats.waiting.toString()}
          hint="Trên trang hiện tại"
          icon={<Clock3 className="size-5" />}
          tone="primary"
        />
      </div>

      {errorMessage && currentData && <StatusMessage type="error" message={errorMessage} />}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc trạng thái câu hỏi">
        {STATUS_OPTIONS.map((option) => (
          <Button
            key={option.value}
            type="button"
            variant={status === option.value ? 'default' : 'outline'}
            className="rounded-xl font-semibold shadow-xs"
            onClick={() => { setStatus(option.value); setPage(1); }}
            aria-pressed={status === option.value}
          >
            {option.label}
          </Button>
        ))}
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Thread của bạn</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            {currentData ? `${questions.length} câu trên trang ${currentData.pagination.page} · ${currentData.pagination.total} câu phù hợp` : 'Danh sách theo trạng thái đã chọn'}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {loading ? (
            <LoadingState title="Đang tải câu hỏi..." />
          ) : errorMessage && !currentData ? (
            <ErrorState
              title="Không thể tải danh sách câu hỏi"
              description={errorMessage}
              onRetry={() => void load()}
            />
          ) : questions.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              title="Chưa có thread phù hợp"
              description="Bạn có thể đặt câu hỏi trực tiếp ngay trong từng bài giảng của khóa học."
              actionLabel="Xem khóa học của tôi"
              actionHref="/dashboard/creator-paths"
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
                      {{ PENDING: 'Cần xử lý', ANSWERED: 'Đã phản hồi', FOLLOW_UP: 'Hỏi tiếp', RESOLVED: 'Đã giải quyết', CLOSED: 'Đã đóng' }[question.state]}
                      {question.lockedAt ? ' · Đã khóa' : !question.effectiveQaEnabled ? ' · Chỉ xem' : ''}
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
          {!loading && currentData && currentData.pagination.totalPages > 1 && (
            <nav className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4" aria-label="Phân trang câu hỏi">
              <p className="text-sm text-muted-foreground">Trang {currentData.pagination.page} / {currentData.pagination.totalPages}</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                  Trang trước
                </Button>
                <Button type="button" variant="outline" disabled={page >= currentData.pagination.totalPages} onClick={() => setPage((current) => Math.min(currentData.pagination.totalPages, current + 1))}>
                  Trang sau
                </Button>
              </div>
            </nav>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
