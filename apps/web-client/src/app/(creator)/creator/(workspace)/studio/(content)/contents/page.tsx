'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  CircleHelp,
  FileText,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
  Video,
} from 'lucide-react';
import type { CreatorLearningPathOwnerDto } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { deleteCreatorContentAction, getInstructorCoursesAction, type CourseDto } from '@/app/actions/instructor';
import { listCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import { scheduleTask } from '@/lib/schedule-task';
import { Input } from '@/components/ui/input';
import {
  buildContentPathMap,
  filterAndSortCreatorContents,
  getContentType,
  summarizeCreatorContents,
  type ContentPathRef,
  type ContentSort,
  type ContentStatusFilter,
  type ContentTypeFilter,
} from '@/lib/creator/content-list';

const DATE_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Bangkok',
});

const CONTENT_TYPE_LABELS: Record<Exclude<ContentTypeFilter, 'ALL'>, string> = {
  VIDEO: 'Video',
  ARTICLE: 'Bài đọc',
  PDF: 'PDF',
  UNKNOWN: 'Chưa phân loại',
};

function formatUpdatedAt(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : DATE_FORMATTER.format(date);
}

function ContentTypeIcon({ type }: { type: Exclude<ContentTypeFilter, 'ALL'> }) {
  const Icon = type === 'VIDEO' ? Video : type === 'ARTICLE' || type === 'PDF' ? FileText : CircleHelp;
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/10 bg-primary/10 text-primary" aria-hidden="true">
      <Icon className="size-5" />
    </span>
  );
}

export default function CreatorContentsPage() {
  const router = useRouter();
  const [contents, setContents] = useState<CourseDto[]>([]);
  const [creatorPaths, setCreatorPaths] = useState<CreatorLearningPathOwnerDto[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pathsLoaded, setPathsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pathError, setPathError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ContentStatusFilter>('ALL');
  const [type, setType] = useState<ContentTypeFilter>('ALL');
  const [pathId, setPathId] = useState('ALL');
  const [sort, setSort] = useState<ContentSort>('updated-desc');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<CourseDto | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const generation = useRef(0);

  const loadContents = useCallback(async () => {
    const requestId = ++generation.current;
    setLoading(true);
    setError('');

    const [contentsResult, pathsResult] = await Promise.allSettled([
      getInstructorCoursesAction(),
      listCreatorLearningPathsAction(),
    ]);
    if (requestId !== generation.current) return;

    if (contentsResult.status === 'fulfilled' && contentsResult.value.success && contentsResult.value.data) {
      setContents(contentsResult.value.data.filter((resource) => resource.creatorResourceKind === 'CONTENT'));
      setHasLoaded(true);
      setError('');
    } else {
      setError(contentsResult.status === 'rejected'
        ? 'Không thể kết nối để tải danh sách nội dung. Hãy thử tải lại.'
        : 'Không thể tải danh sách nội dung. Hãy thử tải lại.');
    }

    if (pathsResult.status === 'fulfilled' && pathsResult.value.success && pathsResult.value.data) {
      const nextPaths = pathsResult.value.data;
      setCreatorPaths(nextPaths);
      setPathsLoaded(true);
      setPathError('');
      setPathId((current) => current === 'ALL' || current === 'UNASSIGNED' || nextPaths.some((path) => path.id === current)
        ? current
        : 'ALL');
    } else {
      setPathsLoaded(false);
      setPathId('ALL');
      setPage(1);
      setPathError('Chưa tải được thông tin lộ trình. Bạn vẫn có thể quản lý nội dung; hãy thử làm mới để lọc theo lộ trình.');
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    const cancel = scheduleTask(() => void loadContents());
    return () => { generation.current += 1; cancel(); };
  }, [loadContents, retry]);

  const pathMap = useMemo(
    () => pathsLoaded ? buildContentPathMap(creatorPaths) : new Map<string, ContentPathRef[]>(),
    [creatorPaths, pathsLoaded],
  );
  const relatedPaths = useMemo(() => {
    const byId = new Map<string, ContentPathRef>();
    pathMap.forEach((paths) => paths.forEach((path) => byId.set(path.id, path)));
    return Array.from(byId.values()).sort((a, b) => a.title.localeCompare(b.title, 'vi'));
  }, [pathMap]);
  const summary = useMemo(() => summarizeCreatorContents(contents), [contents]);
  const filteredContents = useMemo(
    () => filterAndSortCreatorContents(contents, { query: search, status, type, pathId, sort }, pathMap),
    [contents, pathMap, pathId, search, sort, status, type],
  );
  const pageCount = Math.ceil(filteredContents.length / pageSize);
  const currentPage = Math.min(page, Math.max(1, pageCount));
  const visibleContents = filteredContents.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstVisibleRow = filteredContents.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastVisibleRow = Math.min(currentPage * pageSize, filteredContents.length);

  const closeDeleteConfirmation = () => {
    setDeleteTarget(null);
    setDeleteError('');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return false;

    try {
      const result = await deleteCreatorContentAction(deleteTarget.id);
      if (!result.success) {
        setDeleteError(result.message || 'Chưa gỡ được nội dung khỏi thư viện. Hãy tải lại rồi thử lại.');
        return false;
      }

      setContents((current) => current.filter((content) => content.id !== deleteTarget.id));
      const remainingRows = Math.max(0, filteredContents.length - 1);
      setPage(Math.min(currentPage, Math.max(1, Math.ceil(remainingRows / pageSize))));
      setDeleteError('');
      return true;
    } catch {
      setDeleteError('Chưa gỡ được nội dung khỏi thư viện. Hãy kiểm tra trạng thái rồi thử lại.');
      return false;
    }
  };

  const clearFilters = () => {
    setSearch('');
    setStatus('ALL');
    setType('ALL');
    setPathId('ALL');
    setSort('updated-desc');
    setPage(1);
  };

  const stats = [
    { label: 'Tổng nội dung', value: summary.total, icon: BookOpen, tone: 'text-sky-700 bg-sky-100/80' },
    { label: 'Đã xuất bản', value: summary.published, icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-100/80' },
    { label: 'Bản nháp', value: summary.draft, icon: FileText, tone: 'text-amber-700 bg-amber-100/80' },
    { label: 'Đã lưu trữ', value: summary.archived, icon: Archive, tone: 'text-slate-700 bg-slate-100/90' },
  ];

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        eyebrow="Creator Studio"
        title="Nội dung của tôi"
        description="Kho nội dung riêng tư để tái sử dụng trong các lộ trình Creator."
        variant="workspace"
        className="py-0 md:py-0"
        actions={<Button onClick={() => router.push('/creator/studio/contents/create')}><PlusCircle className="mr-2 size-4" /> Tạo nội dung</Button>}
      />

      <section role="region" aria-label="Thống kê nội dung" className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <Card key={label} className="glass-panel min-w-0 rounded-2xl border-white/70">
            <CardContent className="flex min-h-[5.5rem] items-center gap-3 p-4">
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone}`} aria-hidden="true">
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 text-left">
                <p className="truncate text-xs font-semibold text-muted-foreground">{label}</p>
                <p className="text-2xl font-bold tabular-nums text-foreground" aria-label={`${label}: ${hasLoaded ? value : 'chưa tải'}`}>
                  {hasLoaded ? value.toLocaleString('vi-VN') : '--'}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      <Card role="region" aria-labelledby="creator-contents-list-heading" className="glass-panel min-w-0 overflow-hidden rounded-3xl border-white/70">
        <CardContent className="min-w-0 space-y-5 p-4 sm:p-5">
          <div className="flex flex-col gap-3 border-b border-slate-200/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 id="creator-contents-list-heading" className="text-lg font-bold text-foreground">Danh sách nội dung</h2>
              <p className="mt-1 text-sm text-muted-foreground">Quản lý, chỉnh sửa và sử dụng nội dung trong lộ trình Creator.</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setRetry((value) => value + 1)} disabled={loading}>
              <RefreshCw className={`mr-2 size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              {loading ? 'Đang tải...' : 'Làm mới'}
            </Button>
          </div>

          {error && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50/70 p-3 text-sm text-amber-900" role="alert">
              <span>{error}</span>
              {!loading && <Button type="button" size="sm" variant="outline" onClick={() => setRetry((value) => value + 1)}>Thử tải lại</Button>}
            </div>
          )}
          {pathError && (
            <p className="rounded-xl border border-amber-300/70 bg-amber-50/70 p-3 text-sm text-amber-900" role="status">{pathError}</p>
          )}

          {hasLoaded && contents.length > 0 && (
            <div className="grid min-w-0 grid-cols-1 gap-3 rounded-2xl border border-white/70 bg-white/55 p-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.7fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_minmax(12rem,1.2fr)_minmax(10rem,1fr)]">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input type="search" aria-label="Tìm nội dung" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} maxLength={120} placeholder="Tìm theo tên hoặc mô tả" className="pl-9" />
              </div>
              <Select aria-label="Lọc trạng thái nội dung" value={status} onChange={(event) => { setStatus(event.target.value as ContentStatusFilter); setPage(1); }} options={[
                { value: 'ALL', label: 'Mọi trạng thái' },
                { value: 'PUBLISHED', label: 'Đã xuất bản' },
                { value: 'DRAFT', label: 'Bản nháp' },
                { value: 'ARCHIVED', label: 'Đã lưu trữ' },
              ]} />
              <Select aria-label="Lọc loại nội dung" value={type} onChange={(event) => { setType(event.target.value as ContentTypeFilter); setPage(1); }} options={[
                { value: 'ALL', label: 'Mọi loại nội dung' },
                { value: 'VIDEO', label: 'Video' },
                { value: 'ARTICLE', label: 'Bài đọc' },
                { value: 'PDF', label: 'PDF' },
                { value: 'UNKNOWN', label: 'Chưa phân loại' },
              ]} />
              <Select aria-label="Lọc lộ trình" value={pathId} disabled={!pathsLoaded} onChange={(event) => { setPathId(event.target.value); setPage(1); }} options={[
                { value: 'ALL', label: pathsLoaded ? 'Mọi lộ trình' : 'Lộ trình chưa tải' },
                { value: 'UNASSIGNED', label: 'Chưa gán lộ trình' },
                ...relatedPaths.map((path) => ({ value: path.id, label: path.title })),
              ]} />
              <Select aria-label="Sắp xếp nội dung" value={sort} onChange={(event) => { setSort(event.target.value as ContentSort); setPage(1); }} options={[
                { value: 'updated-desc', label: 'Cập nhật mới nhất' },
                { value: 'updated-asc', label: 'Cập nhật cũ nhất' },
                { value: 'title-asc', label: 'Tên A–Z' },
              ]} />
            </div>
          )}

          {!hasLoaded && loading && <LoadingState title="Đang tải nội dung..." />}
          {!hasLoaded && !loading && error && (
            <EmptyState icon={BookOpen} compact title="Chưa thể tải danh sách nội dung" description="Hãy thử tải lại để xem dữ liệu mới nhất." />
          )}
          {hasLoaded && contents.length === 0 && (
            <EmptyState icon={BookOpen} compact title="Bạn chưa tạo nội dung nào" description="Tạo video hoặc bài đọc riêng tư, rồi thêm vào lộ trình Creator khi cần." />
          )}
          {hasLoaded && contents.length > 0 && filteredContents.length === 0 && (
            <EmptyState icon={Search} compact title="Không tìm thấy nội dung phù hợp" description="Thử đổi từ khóa hoặc bộ lọc để xem thêm nội dung." action={<Button type="button" size="sm" variant="outline" onClick={clearFilters}>Xóa bộ lọc</Button>} />
          )}

          {hasLoaded && filteredContents.length > 0 && (
            <>
              <Table className="min-w-[1040px] table-fixed [&_td]:px-3 [&_td]:py-2 [&_th]:px-3">
                <TableCaption className="sr-only">Danh sách nội dung của tôi</TableCaption>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-[32%]">Nội dung</TableHead>
                    <TableHead className="w-[9rem]">Loại</TableHead>
                    <TableHead className="w-[22%]">Lộ trình Creator</TableHead>
                    <TableHead className="w-[8.5rem]">Trạng thái</TableHead>
                    <TableHead className="w-[11rem]">Cập nhật</TableHead>
                    <TableHead className="w-[11rem] text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleContents.map((content) => {
                    const contentType = getContentType(content);
                    const associatedPaths = pathMap.get(content.id) ?? [];
                    const canDelete = content.status === 'DRAFT' || content.status === 'ARCHIVED';
                    return (
                      <TableRow key={content.id} className="h-14">
                        <TableCell className="max-w-0">
                          <div className="flex min-w-0 items-center gap-3">
                            <ContentTypeIcon type={contentType} />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-foreground" title={content.title}>{content.title}</p>
                              <p className="mt-0.5 truncate text-xs font-normal text-muted-foreground" title={content.description || 'Chưa có phần tóm tắt.'}>{content.description || 'Chưa có phần tóm tắt.'}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{CONTENT_TYPE_LABELS[contentType]}</TableCell>
                        <TableCell>
                          {!pathsLoaded ? (
                            <span className="text-xs font-medium text-amber-800" title="Quan hệ lộ trình chưa thể xác định">Chưa tải được lộ trình</span>
                          ) : associatedPaths.length === 0 ? (
                            <span className="text-xs font-medium text-muted-foreground">Chưa gán</span>
                          ) : (
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5" title={associatedPaths.map((path) => path.title).join(', ')}>
                              <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary/15 bg-primary/5 px-2 py-1 text-xs font-medium text-primary">
                                <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
                                <span className="max-w-[11rem] truncate">{associatedPaths[0].title}</span>
                              </span>
                              {associatedPaths.length > 1 && <span className="text-xs text-muted-foreground">+{associatedPaths.length - 1}</span>}
                            </div>
                          )}
                        </TableCell>
                        <TableCell><StatusBadge status={content.status || 'DRAFT'} size="sm" className="whitespace-nowrap normal-case tracking-normal" /></TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatUpdatedAt(content.updatedAt || content.createdAt)}</TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1.5">
                            <Button type="button" asChild size="sm" variant="outline" className="whitespace-nowrap">
                              <Link href={`/creator/studio/contents/${content.id}`}>Mở Studio</Link>
                            </Button>
                            {canDelete && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                disabled={loading}
                                aria-label={`Gỡ nội dung khỏi thư viện: ${content.title}`}
                                title="Gỡ khỏi thư viện"
                                onClick={() => { setDeleteError(''); setDeleteTarget(content); }}
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <div className="flex min-w-0 flex-col gap-3 border-t border-slate-200/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                  <p aria-live="polite">{firstVisibleRow}–{lastVisibleRow} trong {filteredContents.length.toLocaleString('vi-VN')} nội dung</p>
                  <div className="flex items-center gap-2">
                    <span>Số dòng mỗi trang</span>
                    <div className="w-20 shrink-0">
                      <Select aria-label="Số dòng mỗi trang" value={String(pageSize)} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} options={[
                        { value: '10', label: '10' },
                        { value: '20', label: '20' },
                        { value: '50', label: '50' },
                      ]} />
                    </div>
                  </div>
                </div>
                <Pagination page={currentPage} totalPages={pageCount} onPageChange={setPage} className="justify-start pt-0 sm:justify-end" />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        isOpen={deleteTarget !== null}
        onClose={closeDeleteConfirmation}
        onConfirm={confirmDelete}
        title="Gỡ nội dung khỏi thư viện?"
        message={`“${deleteTarget?.title ?? ''}” sẽ không còn xuất hiện trong thư viện. Các bản đã sử dụng và lịch sử học tập, thanh toán vẫn được giữ nguyên.`}
        confirmLabel="Gỡ khỏi thư viện"
        loadingLabel="Đang gỡ nội dung..."
        variant="danger"
      >
        {deleteError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{deleteError}</p>}
      </ConfirmDialog>
    </div>
  );
}
