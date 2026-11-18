'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, RefreshCw, Search } from 'lucide-react';
import type { CreatorLearningPathAdminListItemDto, CreatorLearningPathAdminListDto } from '@lms/types';
import { listAdminCreatorPaths, type AdminCreatorPathListQuery } from '@/app/actions/admin/creator-paths';
import { scheduleTask } from '@/lib/schedule-task';
import { Button, LinkButton } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusMessage } from '@/components/ui/status-message';

const PAGE_SIZE = 10;
const INITIAL_SUMMARY = { publishedCount: 0, hiddenCount: 0, openFeedbackCount: 0 };

type LifecycleFilter = '' | CreatorLearningPathAdminListItemDto['status'];
type ModerationFilter = '' | 'VISIBLE' | 'HIDDEN';
type FeedbackFilter = '' | 'WAITING_CREATOR' | 'WAITING_ADMIN' | 'RESOLVED';

const LIFECYCLE_STATUSES: CreatorLearningPathAdminListItemDto['status'][] = [
  'DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'REJECTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED',
];

function queryValue<T extends string>(value: string | null, allowed: readonly T[]): T | '' {
  return value && allowed.includes(value as T) ? value as T : '';
}

function queryPage(value: string | null): number {
  if (!value || !/^\d+$/u.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 && page <= 100_000 ? page : 1;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCreatorPathListItem(value: unknown): value is CreatorLearningPathAdminListItemDto {
  if (!isRecord(value)) return false;
  const validStatuses = ['DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'REJECTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED', 'DELETED'];
  return typeof value.id === 'string'
    && typeof value.title === 'string'
    && (typeof value.creatorName === 'string' || value.creatorName === null)
    && typeof value.contentCount === 'number'
    && (value.learningMode === 'FREE' || value.learningMode === 'SEQUENTIAL')
    && (typeof value.priceVnd === 'number' || value.priceVnd === null)
    && typeof value.status === 'string' && validStatuses.includes(value.status)
    && (typeof value.publicRevision === 'number' || value.publicRevision === null)
    && (value.moderationStatus === 'VISIBLE' || value.moderationStatus === 'HIDDEN')
    && typeof value.moderationVersion === 'number'
    && (typeof value.publishedAt === 'string' || value.publishedAt === null)
    && (typeof value.archivedAt === 'string' || value.archivedAt === null)
    && (typeof value.adminHiddenAt === 'string' || value.adminHiddenAt === null)
    && typeof value.openFeedbackCount === 'number';
}

function isAdminCreatorPathList(value: unknown): value is CreatorLearningPathAdminListDto {
  if (!isRecord(value) || !Array.isArray(value.items) || !value.items.every(isCreatorPathListItem)) return false;
  if (!isRecord(value.pagination) || !isRecord(value.summary)) return false;
  const pagination = value.pagination;
  const summary = value.summary;
  return ['page', 'limit', 'total', 'totalPages'].every((key) => typeof pagination[key] === 'number')
    && ['publishedCount', 'hiddenCount', 'openFeedbackCount'].every((key) => typeof summary[key] === 'number');
}

function listHref(params: URLSearchParams): string {
  params.set('tab', 'creatorPaths');
  return `/admin/courses?${params.toString()}`;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return 'Chưa ghi nhận';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa ghi nhận';
  return date.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatPrice(value: number | null): string {
  if (value === null) return 'Chưa có dữ liệu giá';
  if (value === 0) return 'Miễn phí';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value);
}

function lifecycleLabel(status: CreatorLearningPathAdminListItemDto['status']): string {
  switch (status) {
    case 'DRAFT': return 'Có bản nháp mới';
    case 'SUBMITTED': return 'Bản mới đang chờ duyệt';
    case 'CHANGES_REQUESTED': return 'Bản mới cần chỉnh sửa';
    case 'REJECTED': return 'Bản gửi mới đã từ chối';
    case 'APPROVED': return 'Bản mới đã duyệt';
    case 'PUBLISHED': return 'Creator đang xuất bản';
    case 'ARCHIVED': return 'Creator đã lưu trữ';
    case 'DELETED': return 'Creator đã xóa';
  }
}

function pathHref(pathId: string): string {
  return `/admin/courses/creator-paths/${encodeURIComponent(pathId)}`;
}

function PathStatus({ path }: { path: CreatorLearningPathAdminListItemDto }) {
  const creatorArchived = path.archivedAt !== null;
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap gap-1.5">
        <StatusBadge
          status={path.moderationStatus === 'HIDDEN' ? 'ARCHIVED' : 'ACTIVE'}
          customLabel={path.moderationStatus === 'HIDDEN' ? 'Admin đã ẩn' : 'Admin không ẩn'}
          size="sm"
        />
        <StatusBadge
          status={creatorArchived ? 'ARCHIVED' : 'PUBLISHED'}
          customLabel={creatorArchived ? (path.status === 'DELETED' ? 'Creator đã xóa' : 'Creator đã lưu trữ') : 'Bản xuất bản còn hiệu lực'}
          size="sm"
        />
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        Bản xuất bản v{path.publicRevision ?? '—'} · {lifecycleLabel(path.status)}
      </p>
    </div>
  );
}

function TableRow({ path, href }: { path: CreatorLearningPathAdminListItemDto; href: string }) {
  return (
    <tr className="border-b border-border/60 last:border-0 hover:bg-primary/[0.035]">
      <td className="max-w-[18rem] px-4 py-3 align-top">
        <Link href={href} className="block rounded-md font-semibold text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="line-clamp-2 break-words">{path.title}</span>
          <span className="mt-1 block text-xs font-normal text-muted-foreground">Mở bản xuất bản và trao đổi</span>
        </Link>
      </td>
      <td className="max-w-44 px-4 py-3 align-top text-sm text-foreground">
        <span className="line-clamp-2 break-words">{path.creatorName?.trim() || 'Creator chưa cập nhật tên'}</span>
      </td>
      <td className="px-4 py-3 align-top text-sm tabular-nums text-foreground">{path.contentCount}</td>
      <td className="px-4 py-3 align-top text-sm text-foreground">{path.learningMode === 'SEQUENTIAL' ? 'Tuần tự' : 'Tự do'}</td>
      <td className="whitespace-nowrap px-4 py-3 align-top text-sm font-medium text-foreground">{formatPrice(path.priceVnd)}</td>
      <td className="whitespace-nowrap px-4 py-3 align-top text-sm text-muted-foreground">{formatDate(path.publishedAt)}</td>
      <td className="max-w-56 px-4 py-3 align-top"><PathStatus path={path} /></td>
      <td className="px-4 py-3 align-top text-sm tabular-nums text-foreground">
        {path.openFeedbackCount > 0 ? (
          <span className="font-semibold text-primary">{path.openFeedbackCount} đang mở</span>
        ) : (
          <span className="text-muted-foreground">Không có</span>
        )}
      </td>
      <td className="px-4 py-3 align-top text-right">
        <LinkButton href={href} variant="outline" size="sm" className="whitespace-nowrap">
          Chi tiết
        </LinkButton>
      </td>
    </tr>
  );
}

function CreatorPathCard({ path, href }: { path: CreatorLearningPathAdminListItemDto; href: string }) {
  return (
    <article className="rounded-xl border border-border/70 bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-semibold leading-6 text-foreground">{path.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{path.creatorName?.trim() || 'Creator chưa cập nhật tên'}</p>
        </div>
        <LinkButton href={href} variant="outline" size="sm" className="shrink-0">Chi tiết</LinkButton>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5"><PathStatus path={path} /></div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border/60 pt-3 text-sm">
        <div><dt className="text-xs text-muted-foreground">Nội dung</dt><dd className="mt-0.5 font-medium text-foreground">{path.contentCount} mục</dd></div>
        <div><dt className="text-xs text-muted-foreground">Chế độ · giá</dt><dd className="mt-0.5 break-words font-medium text-foreground">{path.learningMode === 'SEQUENTIAL' ? 'Tuần tự' : 'Tự do'} · {formatPrice(path.priceVnd)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Ngày xuất bản</dt><dd className="mt-0.5 text-foreground">{formatDate(path.publishedAt)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Góp ý đang mở</dt><dd className="mt-0.5 text-foreground">{path.openFeedbackCount}</dd></div>
      </dl>
    </article>
  );
}

function Summary({ summary }: { summary: CreatorLearningPathAdminListDto['summary'] }) {
  return (
    <section aria-label="Tổng quan toàn bộ lộ trình">
      <p className="mb-2 text-xs font-semibold text-muted-foreground">Toàn bộ lộ trình đã xuất bản hoặc có lịch sử · không đổi theo bộ lọc</p>
      <dl className="grid grid-cols-1 divide-y divide-border/60 rounded-xl border border-border/70 bg-muted/20 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3"><dt className="text-xs font-medium text-muted-foreground">Đã xuất bản</dt><dd className="mt-1 text-xl font-bold tabular-nums text-foreground">{summary.publishedCount}</dd></div>
        <div className="px-4 py-3"><dt className="text-xs font-medium text-muted-foreground">Admin đã ẩn</dt><dd className="mt-1 text-xl font-bold tabular-nums text-foreground">{summary.hiddenCount}</dd></div>
        <div className="px-4 py-3"><dt className="text-xs font-medium text-muted-foreground">Góp ý đang mở</dt><dd className="mt-1 text-xl font-bold tabular-nums text-foreground">{summary.openFeedbackCount}</dd></div>
      </dl>
    </section>
  );
}

export function CreatorPathsList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams?.toString() ?? '';
  const params = new URLSearchParams(query);
  const search = params.get('pathSearch') ?? '';
  const lifecycle = queryValue(params.get('pathStatus'), LIFECYCLE_STATUSES) as LifecycleFilter;
  const moderation = queryValue(params.get('pathModeration'), ['VISIBLE', 'HIDDEN'] as const) as ModerationFilter;
  const feedback = queryValue(params.get('pathFeedback'), ['WAITING_CREATOR', 'WAITING_ADMIN', 'RESOLVED'] as const) as FeedbackFilter;
  const publishedFrom = params.get('pathFrom') ?? '';
  const publishedTo = params.get('pathTo') ?? '';
  const page = queryPage(params.get('pathPage'));
  const returnTo = listHref(new URLSearchParams(query));
  const [items, setItems] = useState<CreatorLearningPathAdminListItemDto[]>([]);
  const [pagination, setPagination] = useState<CreatorLearningPathAdminListDto['pagination'] | null>(null);
  const [summary, setSummary] = useState(INITIAL_SUMMARY);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const hasLoaded = useRef(false);

  const dateRangeError = publishedFrom && publishedTo && publishedFrom > publishedTo
    ? 'Ngày bắt đầu không được sau ngày kết thúc.'
    : null;

  const loadPaths = useCallback(async (isActive: () => boolean) => {
    if (dateRangeError) {
      if (isActive()) {
        setError(dateRangeError);
        setRefreshing(false);
        setInitialLoading(false);
      }
      return;
    }

    if (!hasLoaded.current) setInitialLoading(true);
    else setRefreshing(true);
    setError(null);

    const query: AdminCreatorPathListQuery = {
      page,
      limit: PAGE_SIZE,
      ...(search ? { search } : {}),
      ...(lifecycle ? { status: lifecycle } : {}),
      ...(moderation ? { moderationStatus: moderation } : {}),
      ...(feedback ? { feedbackStatus: feedback } : {}),
      ...(publishedFrom ? { publishedFrom } : {}),
      ...(publishedTo ? { publishedTo } : {}),
    };

    try {
      const result = await listAdminCreatorPaths(query);
      if (!isActive()) return;
      if (!result.success || !result.data) {
        setError(result.message || 'Không tải được danh sách lộ trình. Hãy thử tải lại.');
        return;
      }
      if (!isAdminCreatorPathList(result.data)) {
        setError('Danh sách lộ trình chưa tải đúng định dạng. Hãy tải lại sau ít phút.');
        return;
      }
      setItems(result.data.items);
      setPagination(result.data.pagination);
      setSummary(result.data.summary);
    } catch {
      if (isActive()) setError('Không kết nối được để tải danh sách lộ trình. Hãy thử tải lại.');
    } finally {
      if (isActive()) {
        hasLoaded.current = true;
        setInitialLoading(false);
        setRefreshing(false);
      }
    }
  }, [dateRangeError, feedback, lifecycle, moderation, page, publishedFrom, publishedTo, search]);

  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => void loadPaths(() => active), search ? 250 : 0);
    return () => {
      active = false;
      cancel();
    };
  }, [attempt, loadPaths, search]);

  function updateQuery(key: string, value: string, resetPage = true) {
    const next = new URLSearchParams(query);
    next.set('tab', 'creatorPaths');
    if (value) next.set(key, value);
    else next.delete(key);
    if (resetPage && key !== 'pathPage') next.delete('pathPage');
    router.replace(listHref(next), { scroll: false });
  }

  const retry = () => setAttempt((value) => value + 1);
  const detailHref = (pathId: string) => `${pathHref(pathId)}?returnTo=${encodeURIComponent(returnTo)}`;

  return (
    <section aria-labelledby="creator-paths-heading" className="flex min-w-0 flex-col gap-4" aria-busy={initialLoading || refreshing}>
      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="gap-4 border-b border-border/60 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle id="creator-paths-heading" className="text-base font-bold text-foreground">Lộ trình Creator</CardTitle>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Theo dõi lộ trình đã xuất bản và lịch sử, tách trạng thái hiển thị của Admin khỏi trạng thái lưu trữ của Creator.</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={retry} disabled={refreshing} aria-label="Tải lại danh sách lộ trình">
              <RefreshCw aria-hidden="true" />
              Tải lại
            </Button>
          </div>
          <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="sm:col-span-2 xl:col-span-1">
              <label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="creator-path-search">Tìm lộ trình hoặc Creator</label>
              <div className="relative">
                <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="creator-path-search"
                  type="search"
                  aria-label="Tìm lộ trình hoặc Creator"
                  placeholder="Tìm lộ trình hoặc Creator"
                  aria-describedby="creator-path-search-hint"
                  maxLength={160}
                  className="h-10 rounded-xl pl-9"
                  value={search}
                  onChange={(event) => updateQuery('pathSearch', event.target.value)}
                />
              </div>
              <p id="creator-path-search-hint" className="mt-1 text-xs text-muted-foreground">Tìm theo tên, slug hoặc ID lộ trình; Creator hiển thị trong từng kết quả.</p>
            </div>
            <div className="grid gap-1">
              <label htmlFor="creator-path-lifecycle" className="text-xs font-medium text-muted-foreground">Trạng thái Creator</label>
              <SoftSelect
                id="creator-path-lifecycle"
                aria-label="Lọc trạng thái của Creator"
                size="sm"
                value={lifecycle}
                onValueChange={(value) => updateQuery('pathStatus', value)}
                options={[
                  { label: 'Mọi trạng thái Creator', value: '' },
                  { label: 'Có bản nháp mới', value: 'DRAFT' },
                  { label: 'Bản mới đang chờ duyệt', value: 'SUBMITTED' },
                  { label: 'Bản mới cần chỉnh sửa', value: 'CHANGES_REQUESTED' },
                  { label: 'Bản gửi mới đã từ chối', value: 'REJECTED' },
                  { label: 'Bản mới đã duyệt', value: 'APPROVED' },
                  { label: 'Creator đang xuất bản', value: 'PUBLISHED' },
                  { label: 'Creator đã lưu trữ', value: 'ARCHIVED' },
                ]}
              />
            </div>
            <div className="grid gap-1">
              <label htmlFor="creator-path-moderation" className="text-xs font-medium text-muted-foreground">Trạng thái Admin</label>
              <SoftSelect
                id="creator-path-moderation"
                aria-label="Lọc trạng thái hiển thị của Admin"
                size="sm"
                value={moderation}
                onValueChange={(value) => updateQuery('pathModeration', value)}
                options={[
                  { label: 'Mọi trạng thái Admin', value: '' },
                  { label: 'Admin không ẩn', value: 'VISIBLE' },
                  { label: 'Admin đã ẩn', value: 'HIDDEN' },
                ]}
              />
            </div>
            <div className="grid gap-1">
              <label htmlFor="creator-path-feedback" className="text-xs font-medium text-muted-foreground">Trạng thái góp ý</label>
              <SoftSelect
                id="creator-path-feedback"
                aria-label="Lọc trạng thái góp ý"
                size="sm"
                value={feedback}
                onValueChange={(value) => updateQuery('pathFeedback', value)}
                options={[
                  { label: 'Mọi trạng thái góp ý', value: '' },
                  { label: 'Chờ Creator phản hồi', value: 'WAITING_CREATOR' },
                  { label: 'Chờ Admin xử lý', value: 'WAITING_ADMIN' },
                  { label: 'Đã xử lý', value: 'RESOLVED' },
                ]}
              />
            </div>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Xuất bản từ
              <Input type="date" value={publishedFrom} onChange={(event) => updateQuery('pathFrom', event.target.value)} aria-label="Lọc từ ngày xuất bản" className="h-10 rounded-xl text-sm text-foreground" />
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Xuất bản đến
              <Input type="date" value={publishedTo} onChange={(event) => updateQuery('pathTo', event.target.value)} aria-label="Lọc đến ngày xuất bản" className="h-10 rounded-xl text-sm text-foreground" />
            </label>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 pt-4">
          <Summary summary={summary} />
          {error && (items.length > 0
            ? <StatusMessage type="error" message={error} />
            : dateRangeError
              ? <StatusMessage type="error" message={error} />
              : <ErrorState title="Chưa tải được danh sách" description={error} onRetry={retry} />)}

          {!error && initialLoading ? (
            <LoadingState title="Đang tải lộ trình Creator..." compact />
          ) : !error && items.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="Chưa có lộ trình phù hợp"
              description="Thử đổi từ khóa hoặc bộ lọc để xem các lộ trình đã xuất bản và lịch sử."
              compact
            />
          ) : items.length > 0 ? (
            <>
              {refreshing && <p role="status" className="text-xs font-medium text-muted-foreground">Đang cập nhật danh sách…</p>}
              <div className="hidden overflow-x-auto rounded-xl border border-border/70 lg:block">
                <table className="w-full min-w-[980px] text-left text-sm">
                  <caption className="sr-only">Danh sách lộ trình Creator đã xuất bản và lịch sử</caption>
                  <thead className="bg-muted/45 text-xs font-semibold text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3">Lộ trình</th>
                      <th scope="col" className="px-4 py-3">Creator</th>
                      <th scope="col" className="px-4 py-3">Nội dung</th>
                      <th scope="col" className="px-4 py-3">Chế độ</th>
                      <th scope="col" className="px-4 py-3">Giá</th>
                      <th scope="col" className="px-4 py-3">Xuất bản</th>
                      <th scope="col" className="px-4 py-3">Trạng thái</th>
                      <th scope="col" className="px-4 py-3">Góp ý</th>
                      <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((path) => <TableRow key={path.id} path={path} href={detailHref(path.id)} />)}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-3 lg:hidden">
                {items.map((path) => <CreatorPathCard key={path.id} path={path} href={detailHref(path.id)} />)}
              </div>
              {pagination && pagination.totalPages > 1 && (
                <div className="flex flex-col items-center justify-between gap-2 border-t border-border/60 pt-3 sm:flex-row">
                  <p className="text-xs text-muted-foreground">
                    Trang {pagination.page} / {pagination.totalPages} · {pagination.total} lộ trình
                  </p>
                  <Pagination
                    page={page}
                    totalPages={pagination.totalPages}
                    onPageChange={(nextPage) => updateQuery('pathPage', nextPage > 1 ? String(nextPage) : '', false)}
                  />
                </div>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
