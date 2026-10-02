'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpen, CheckCircle2, Clock, PlayCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toast';
import { getMyEnrollmentsAction } from '@/app/actions/student';
import type { MyCourseSummary } from '@/app/actions/learning';
import { useAppSelector } from '@/lib/redux/hooks';

type Filter = 'all' | 'in-progress' | 'completed';

function formatDate(value?: string | null) {
  if (!value) return 'Chưa học';
  return new Date(value).toLocaleDateString('vi-VN');
}

export default function MyCoursesPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAppSelector((state) => state.auth);
  const [items, setItems] = useState<MyCourseSummary[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    let active = true;
    async function loadCourses() {
      setItems(null);
      setError(null);
      const res = await getMyEnrollmentsAction();
      if (!active) return;
      if (res.success && res.data) {
        setItems(res.data as MyCourseSummary[]);
        setError(null);
      } else {
        const message = res.message || 'Không thể tải danh sách khóa học.';
        setError(message);
        setItems(null);
        toast('error', 'Tải khóa học thất bại', message);
      }
    }
    void loadCourses();
    return () => { active = false; };
  }, [isAuthenticated, isLoading, retryKey, router]);

  const stats = useMemo(() => {
    const list = items ?? [];
    return {
      total: list.length,
      completed: list.filter((item) => item.completionOutcome === 'COMPLETED').length,
      inProgress: list.filter((item) => item.accessStatus === 'ACTIVE' && item.completionOutcome !== 'COMPLETED').length,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (items ?? []).filter((item) => {
      const matchesFilter =
        filter === 'all'
        || (filter === 'in-progress' && item.accessStatus === 'ACTIVE' && item.completionOutcome !== 'COMPLETED')
        || (filter === 'completed' && item.completionOutcome === 'COMPLETED');
      const matchesSearch = !query || Boolean(item.title?.toLowerCase().includes(query));
      return matchesFilter && matchesSearch;
    });
  }, [filter, items, search]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Học tập"
        title="Khóa học của tôi"
        description="Theo dõi trạng thái đang học, đã hoàn thành, tiến độ và lần học gần nhất của từng khóa."
        variant="workspace"
        actions={
          <Button asChild className="rounded-xl font-bold shadow-xs">
            <Link href="/courses">Khám phá khóa học</Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Tổng khóa học"
          value={items === null ? '...' : stats.total.toLocaleString('vi-VN')}
          hint="Đã ghi danh"
          icon={<BookOpen className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Đang học"
          value={items === null ? '...' : stats.inProgress.toLocaleString('vi-VN')}
          hint="Chưa hoàn thành 100%"
          icon={<Clock className="size-5" />}
          tone="primary"
        />
        <MetricCard
          label="Hoàn thành"
          value={items === null ? '...' : stats.completed.toLocaleString('vi-VN')}
          hint="Đủ điều kiện chứng chỉ"
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="gap-4 border-b border-white/50 pb-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-lg font-bold text-foreground">Danh sách khóa học</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Lọc theo trạng thái hoặc tìm nhanh theo tên khóa học.
            </CardDescription>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_180px] md:w-[500px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm khóa học..."
                className="rounded-xl pl-9"
              />
            </div>
            <Select
              value={filter}
              onChange={(event) => setFilter(event.target.value as Filter)}
              aria-label="Lọc khóa học theo tiến độ"
              options={[
                { label: 'Tất cả', value: 'all' },
                { label: 'Đang học', value: 'in-progress' },
                { label: 'Đã hoàn thành', value: 'completed' },
              ]}
            />
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {error && (
            <div className="mb-4 rounded-xl border border-amber-300/70 bg-amber-50/50 p-4 text-sm font-semibold text-amber-800">
              {error}
            </div>
          )}

          {error ? (
            <div role="alert" className="rounded-xl border border-amber-300/70 bg-amber-50/50 p-5 text-sm text-amber-900">
              <p className="font-semibold">Không thể tải danh sách khóa học.</p>
              <p className="mt-1">{error}</p>
              <Button type="button" variant="outline" className="mt-4 rounded-xl" onClick={() => setRetryKey((value) => value + 1)}>
                Thử tải lại
              </Button>
            </div>
          ) : items === null ? (
            <LoadingState title="Đang tải danh sách khóa học..." />
          ) : items.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="Bạn chưa có khóa học nào"
              description="Khám phá thư viện khóa học để bắt đầu lộ trình học tập của bạn."
              actionLabel="Khám phá khóa học"
              actionHref="/courses"
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              compact
              title="Không tìm thấy khóa học phù hợp"
              description="Thử đổi từ khóa tìm kiếm hoặc bộ lọc tiến độ."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filtered.map((item) => {
                const progress = item.progressPercent ?? 0;
                const isDone = item.completionOutcome === 'COMPLETED';
                const isRevoked = item.accessStatus === 'REVOKED' || item.completionOutcome === 'REVOKED';
                const isUnavailable = item.accessStatus === 'UNAVAILABLE';
                const href = `/learn/${item.id}`;
                return (
                  <Card
                    key={item.id}
                    className="glass-panel overflow-hidden rounded-2xl border-white/70 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass"
                  >
                    <CardContent className="space-y-4 p-5">
                      {item.thumbnail && (
                        <div className="-mx-5 -mt-5 h-36 overflow-hidden bg-muted">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={item.thumbnail} alt={item.title ?? 'Ảnh khóa học'} className="size-full object-cover" />
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-2 text-base font-bold text-foreground leading-snug">
                            {item.title || 'Khóa học đã ghi danh'}
                          </h3>
                          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                            <Clock className="size-3.5" />
                            {item.lastAccessedAt
                              ? `Lần học gần nhất: ${formatDate(item.lastAccessedAt)}`
                              : `Ghi danh: ${formatDate(item.enrolledAt)}`}
                          </p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                            isRevoked
                              ? 'bg-rose-100 text-rose-800'
                              : isUnavailable
                              ? 'bg-amber-100 text-amber-800'
                              : isDone
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-primary/10 text-primary'
                          }`}
                        >
                          {isRevoked ? (
                            <Clock className="size-3.5" />
                          ) : isDone ? (
                            <CheckCircle2 className="size-3.5" />
                          ) : (
                            <PlayCircle className="size-3.5" />
                          )}
                          {isRevoked ? 'Đã thu hồi' : isUnavailable ? (isDone ? 'Hoàn thành · nội dung không khả dụng' : 'Nội dung không khả dụng') : isDone ? 'Hoàn thành' : 'Đang học'}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs font-semibold text-muted-foreground">
                          <span>Tiến độ</span>
                          <span>
                            {item.progressPercent === null ? '— · Tiến độ chưa xác định' : `${progress}% · ${item.completedLessons ?? '—'}/${item.totalLessons ?? '—'} bài`}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${
                              isDone ? 'bg-emerald-500' : 'bg-primary'
                            }`}
                            style={{ width: `${Math.min(100, progress)}%` }}
                          />
                        </div>
                      </div>
                      {isRevoked || isUnavailable ? (
                        <Button disabled variant="outline" className="w-full rounded-xl font-bold">
                          {isRevoked ? 'Đã thu hồi' : 'Không khả dụng'}
                        </Button>
                      ) : (
                        <Button asChild className="w-full gap-2 rounded-xl font-bold shadow-xs">
                          <Link href={href}>
                            <PlayCircle className="size-4" />
                            {isDone ? 'Xem lại khóa học' : 'Tiếp tục học'}
                          </Link>
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
