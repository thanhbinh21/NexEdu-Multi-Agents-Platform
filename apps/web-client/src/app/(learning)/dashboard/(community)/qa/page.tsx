'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronRight, Clock3, MessageCircle, RefreshCw } from 'lucide-react';
import { listMyQuestionsAction, type QaQuestion, type QaQuestionList } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { StatusMessage } from '@/components/ui/status-message';
import { scheduleTask } from '@/lib/schedule-task';
import { getLearnerQaContext, learnerQaStates } from '@/lib/learning/learner-qa-presentation';
import { useAppSelector } from '@/lib/redux/hooks';

type QaStatus = QaQuestionList['status'];

const STATUS_OPTIONS: Array<{ value: QaStatus; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'open', label: 'Chờ Creator phản hồi' },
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
      } else {
        setErrorMessage(result.message || 'Không thể tải danh sách câu hỏi.');
      }
    } catch {
      if (requestId === requestVersion.current) {
        setErrorMessage('Không kết nối được dịch vụ Hỏi đáp. Kiểm tra kết nối rồi thử tải lại.');
      }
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
        description={
          <>
            Theo dõi câu hỏi và phản hồi trực tiếp từ Creator trong từng bài giảng. Cần hỗ trợ tài khoản, đơn hàng hoặc lỗi hệ thống? Chuyển sang{' '}
            <Link href="/dashboard/support" className="font-semibold text-primary underline underline-offset-2">
              Hỗ trợ nền tảng
            </Link>
            .
          </>
        }
        variant="workspace"
        actions={
          <Button
            variant="outline"
            className="rounded-xl"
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
          icon={<MessageCircle className="size-4" />}
          tone="default"
        />
        <MetricCard
          label="Đã có trả lời"
          value={loading && !currentData ? '...' : stats.answered.toString()}
          hint="Trên trang hiện tại"
          icon={<CheckCircle2 className="size-4" />}
          tone="success"
        />
        <MetricCard
          label="Đang chờ phản hồi"
          value={loading && !currentData ? '...' : stats.waiting.toString()}
          hint="Trên trang hiện tại"
          icon={<Clock3 className="size-4" />}
          tone="primary"
        />
      </div>

      {errorMessage && currentData && <StatusMessage type="error" message={errorMessage} />}

      {/* Unified Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200/85 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc trạng thái câu hỏi">
          {STATUS_OPTIONS.map((option) => (
            <Button
              key={option.value}
              type="button"
              size="sm"
              variant={status === option.value ? 'default' : 'ghost'}
              className="h-8 rounded-lg px-3 text-xs font-medium"
              onClick={() => { setStatus(option.value); setPage(1); }}
              aria-pressed={status === option.value}
            >
              {option.label}
            </Button>
          ))}
        </div>
        <span className="px-2 text-xs text-slate-500 tabular-nums">
          {currentData
            ? `${questions.length} câu trên trang ${currentData.pagination.page} · ${currentData.pagination.total} câu phù hợp`
            : 'Danh sách theo trạng thái đã chọn'}
        </span>
      </div>

      {/* Unified Thread Inbox Container */}
      <section aria-label="Thread của bạn">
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
          <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="divide-y divide-slate-100">
              {questions.map((question: QaQuestion) => (
                <Link
                  key={question.id}
                  href={`/qa/${encodeURIComponent(question.id)}`}
                  className="group flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 transition-colors group-hover:text-primary">
                        {question.title}
                      </p>
                    </div>
                    <p className="line-clamp-1 text-sm text-slate-600">{question.content}</p>
                    <p className="text-xs text-slate-500">
                      {getLearnerQaContext(question.creatorPathTitle, question.courseTitle, question.lessonTitle) || 'Bài học'}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 md:justify-end">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        question.isAnswered
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {learnerQaStates[question.state].label}
                      {question.lockedAt ? ' · Đã khóa' : !question.effectiveQaEnabled ? ' · Chỉ xem' : ''}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {new Date(question.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                    <ChevronRight className="size-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {!loading && currentData && currentData.pagination.totalPages > 1 && (
          <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/85 bg-white px-4 py-2.5" aria-label="Phân trang câu hỏi">
            <p className="text-xs text-slate-500 tabular-nums">
              Trang {currentData.pagination.page} / {currentData.pagination.totalPages}
            </p>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                Trang trước
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={page >= currentData.pagination.totalPages} onClick={() => setPage((current) => Math.min(currentData.pagination.totalPages, current + 1))}>
                Trang sau
              </Button>
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}
