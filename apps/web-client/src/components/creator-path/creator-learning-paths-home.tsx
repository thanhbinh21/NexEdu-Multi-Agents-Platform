'use client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpenCheck, CalendarDays, EyeOff, FileText, Layers3, Plus, RefreshCw, Route, Search, Trash2 } from 'lucide-react';
import type { CreatorLearningPathDocument, CreatorLearningPathOwnerDto, CreatorLearningPathReferencesDto } from '@lms/types';
import { createCreatorLearningPathAction, deleteCreatorLearningPathAction, getCreatorLearningPathReferencesAction, listCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import { filterAndSortCreatorPaths, summarizeCreatorPaths, type PathListSort, type PathListStatus } from '@/lib/creator/learning-path-list';
import { createCreatorPathDocument } from './creator-learning-path-assembly';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { CreatorLearningPathCardThumbnail } from '@/components/creator-path/creator-learning-path-card-thumbnail';
import { ConfirmDialog } from '@/components/ui/dialog';
import { LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const EMPTY_DOCUMENT: CreatorLearningPathDocument = {
  schemaVersion: 2,
  pricingModel: 'PATH_FIXED', priceVnd: 0,
  learningMode: 'FREE',
  title: 'Lộ trình mới', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [],
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Bản nháp', SUBMITTED: 'Bản nháp', CHANGES_REQUESTED: 'Bản nháp',
  REJECTED: 'Bản nháp', APPROVED: 'Bản nháp', PUBLISHED: 'Đã xuất bản', ARCHIVED: 'Creator đã lưu trữ',
};

function statusForPath(path: CreatorLearningPathOwnerDto) {
  if (path.moderationStatus === 'HIDDEN') return { label: 'Admin đã ẩn', className: 'border-warning/30 bg-warning/10 text-foreground' };
  if (path.archivedAt || path.status === 'ARCHIVED') return { label: 'Creator đã lưu trữ', className: 'border-border bg-muted text-slate-700' };
  if (path.status === 'PUBLISHED') return { label: 'Đã xuất bản', className: 'border-primary/20 bg-primary/10 text-blue-800' };
  return { label: STATUS_LABELS[path.status] ?? 'Bản nháp', className: 'border-primary/20 bg-primary/10 text-blue-800' };
}

function formatUpdatedDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa rõ';
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(date);
}

export function CreatorLearningPathsHome({ initialContentId }: { initialContentId?: string }) {
  const router = useRouter();
  const [paths, setPaths] = useState<CreatorLearningPathOwnerDto[]>([]);
  const [selectedContent, setSelectedContent] = useState<CreatorLearningPathReferencesDto['contents'][number] | null>(null);
  const [targetPathId, setTargetPathId] = useState('');
  const [contentSelectionError, setContentSelectionError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [hasCreateRetry, setHasCreateRetry] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CreatorLearningPathOwnerDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<PathListStatus>('all');
  const [sort, setSort] = useState<PathListSort>('updated-desc');
  const createRetry = useRef<{ commandId: string; document: CreatorLearningPathDocument; contentId: string | null } | null>(null);
  const pendingDelete = useRef<{ pathId: string; revision: number; commandId: string } | null>(null);
  const summary = useMemo(() => summarizeCreatorPaths(paths), [paths]);
  const visiblePaths = useMemo(() => filterAndSortCreatorPaths(paths, { query, status, sort }), [paths, query, status, sort]);
  const stats = [
    { label: 'Tổng lộ trình', value: hasLoaded ? summary.total : '--', icon: Layers3, iconClassName: 'bg-primary/10 text-primary' },
    { label: 'Đã xuất bản', value: hasLoaded ? summary.published : '--', icon: BookOpenCheck, iconClassName: 'bg-success/10 text-success' },
    { label: 'Nháp & đã lưu trữ', value: hasLoaded ? summary.draftArchived : '--', icon: FileText, iconClassName: 'bg-info/10 text-info' },
    { label: 'Admin đã ẩn', value: hasLoaded ? summary.hidden : '--', icon: EyeOff, iconClassName: 'bg-warning/10 text-foreground' },
  ];

  useEffect(() => {
    let active = true;
    const referencesPromise = initialContentId ? getCreatorLearningPathReferencesAction() : Promise.resolve(null);
    void Promise.all([listCreatorLearningPathsAction(), referencesPromise]).then(([result, referencesResult]) => {
      if (!active) return;
      if (!result.success || !result.data) {
        setError(safeCreatorActionError(result.code, 'Chưa tải được danh sách lộ trình.'));
        setLoading(false);
        return;
      }
      setError(null);
      setPaths(result.data);
      setTargetPathId((current) => current || result.data?.[0]?.id || '');
      setHasLoaded(true);
      setLoading(false);
      if (initialContentId && referencesResult) {
        if (referencesResult.success && referencesResult.data) {
          const content = referencesResult.data.contents.find((item) => item.id === initialContentId);
          setSelectedContent(content ?? null);
          setContentSelectionError(content ? null : 'Không tìm thấy Content trong thư viện riêng của bạn. Hãy tải lại danh sách Content.');
        } else {
          setContentSelectionError(safeCreatorActionError(referencesResult.code, 'Chưa xác minh được Content. Hãy thử tải lại trang.'));
        }
      }
    }).catch(() => {
      if (active) { setError('Không thể kết nối để tải lộ trình.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [attempt, initialContentId]);

  async function createPath() {
    if (creating) return;
    const command = createRetry.current?.contentId === (selectedContent?.id ?? null)
      ? createRetry.current
      : {
          commandId: crypto.randomUUID(),
          document: selectedContent ? createCreatorPathDocument(selectedContent) : EMPTY_DOCUMENT,
          contentId: selectedContent?.id ?? null,
        };
    createRetry.current = command;
    setHasCreateRetry(true);
    setCreating(true);
    setError(null);
    try {
      const result = await createCreatorLearningPathAction({ commandId: command.commandId, expectedRevision: 0, document: command.document });
      if (result.success && result.data) {
        createRetry.current = null;
        setHasCreateRetry(false);
        router.push(`/creator/studio/learning-paths/${encodeURIComponent(result.data.id)}`);
      } else {
        setError(safeCreatorActionError(result.code, 'Chưa tạo được bản nháp. Có thể thử lại mà không tạo lộ trình trùng.'));
      }
    } catch {
      setError('Không thể kết nối để tạo bản nháp. Hãy thử lại; yêu cầu sẽ giữ nguyên mã thao tác.');
    } finally {
      setCreating(false);
    }
  }

  function openTargetPath() {
    if (!selectedContent || !targetPathId) return;
    const target = paths.find((path) => path.id === targetPathId);
    if (!target) return;
    const alreadyAdded = target.document.stages.some((stage) => stage.entries.some((entry) => entry.kind === 'CONTENT' && entry.contentId === selectedContent.id));
    const href = `/creator/studio/learning-paths/${encodeURIComponent(target.id)}`;
    router.push(alreadyAdded ? href : `${href}?contentId=${encodeURIComponent(selectedContent.id)}`);
  }

  async function deletePath(): Promise<boolean> {
    if (!deleteTarget) return true;
    const pending = pendingDelete.current?.pathId === deleteTarget.id && pendingDelete.current.revision === deleteTarget.draftRevision
      ? pendingDelete.current
      : { pathId: deleteTarget.id, revision: deleteTarget.draftRevision, commandId: crypto.randomUUID() };
    pendingDelete.current = pending;
    setDeleteError(null);
    try {
      const result = await deleteCreatorLearningPathAction(deleteTarget.id, {
        commandId: pending.commandId,
        expectedRevision: pending.revision,
      });
      if (!result.success || !result.data) {
        const message = safeCreatorActionError(result.code, 'Chưa xóa được lộ trình. Hãy kiểm tra trạng thái rồi thử lại.');
        setDeleteError(message);
        if (result.code === 404 || result.code === 409) {
          pendingDelete.current = null;
          setDeleteTarget(null);
          setError(message);
          setLoading(true);
          setAttempt((value) => value + 1);
          return true;
        }
        return false;
      }
      pendingDelete.current = null;
      setPaths((current) => current.filter((path) => path.id !== deleteTarget.id));
      setNotice(`Đã xóa lộ trình “${deleteTarget.document.title}”.`);
      return true;
    } catch {
      setDeleteError('Không thể kết nối để xóa lộ trình. Hãy kiểm tra trạng thái rồi thử lại.');
      return false;
    }
  }

  return (
    <section className="min-w-0 w-full space-y-5 text-foreground">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Creator Studio</p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Lộ trình của tôi</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">Quản lý các lộ trình học của bạn: tạo, chỉnh sửa, xuất bản và theo dõi trạng thái.</p>
      </header>

      {notice && <p role="status" aria-live="polite" className="rounded-lg border border-success/20 bg-success/5 p-4 text-sm text-foreground">{notice}</p>}
      {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

      {initialContentId && <section aria-label="Thêm Content vào lộ trình" className="flex flex-col gap-3 rounded-xl border border-border/70 bg-white/70 p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h2 className="font-semibold">Thêm Content vào lộ trình</h2>
          {selectedContent ? <p className="truncate text-sm text-muted-foreground">{selectedContent.title}</p> : <p role={contentSelectionError ? 'alert' : 'status'} className="text-sm text-muted-foreground">{contentSelectionError || 'Đang xác minh Content…'}</p>}
        </div>
        {selectedContent && <div className="flex flex-wrap items-end gap-2">
          {paths.length > 0 && <label className="space-y-1 text-sm font-medium">Lộ trình
            <Select aria-label="Lộ trình để thêm Content" value={targetPathId} onChange={(event) => setTargetPathId(event.currentTarget.value)} options={paths.map((path) => ({ value: path.id, label: path.document.title }))} className="min-w-56" />
          </label>}
          {paths.length > 0 && <Button type="button" variant="outline" disabled={!targetPathId} onClick={openTargetPath}>{paths.find((path) => path.id === targetPathId)?.document.stages.some((stage) => stage.entries.some((entry) => entry.kind === 'CONTENT' && entry.contentId === selectedContent.id)) ? 'Mở lộ trình' : 'Thêm vào lộ trình'}</Button>}
          <Button type="button" onClick={() => void createPath()} disabled={creating} loading={creating}>Tạo lộ trình với Content này</Button>
        </div>}
      </section>}

      <section aria-label="Thống kê lộ trình" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, iconClassName }) => (
          <Card key={label} className="border-primary/10 bg-white/70 shadow-sm">
            <CardContent className="flex items-center gap-3 p-4">
              <div className={`grid size-10 shrink-0 place-items-center rounded-xl ${iconClassName}`} aria-hidden="true">
                <Icon className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_13rem_13rem_auto] xl:items-center">
        <div className="relative min-w-0 sm:col-span-2 xl:col-span-1">
          <label htmlFor="creator-path-search" className="sr-only">Tìm lộ trình</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id="creator-path-search"
            type="search"
            aria-label="Tìm lộ trình"
            placeholder="Tìm theo tên hoặc mô tả…"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            className="h-10 rounded-xl border-white/70 bg-white/70 pl-10"
          />
        </div>
        <Select
          aria-label="Lọc trạng thái"
          value={status}
          onChange={(event) => setStatus(event.currentTarget.value as PathListStatus)}
          options={[
            { value: 'all', label: 'Tất cả trạng thái' },
            { value: 'published', label: 'Đã xuất bản' },
            { value: 'draft-archived', label: 'Nháp & đã lưu trữ' },
            { value: 'hidden', label: 'Admin đã ẩn' },
          ]}
          className="h-10 xl:w-52"
        />
        <Select
          aria-label="Sắp xếp lộ trình"
          value={sort}
          onChange={(event) => setSort(event.currentTarget.value as PathListSort)}
          options={[
            { value: 'updated-desc', label: 'Cập nhật mới nhất' },
            { value: 'updated-asc', label: 'Cập nhật cũ nhất' },
            { value: 'title-asc', label: 'Tên A–Z' },
          ]}
          className="h-10 xl:w-52"
        />
        <Button onClick={createPath} disabled={creating} className="w-full shrink-0 sm:col-span-2 xl:col-span-1 xl:w-auto">
          <Plus className="mr-2 size-4" aria-hidden="true" />{creating ? 'Đang tạo…' : hasCreateRetry ? 'Thử tạo lại' : 'Tạo lộ trình'}
        </Button>
      </div>

      <section aria-label="Danh sách lộ trình của tôi" className="min-w-0">
        {loading && paths.length === 0 ? (
          <div role="status" aria-live="polite"><LoadingState title="Đang tải lộ trình…" /></div>
        ) : paths.length === 0 ? (
          error ? null : (
            <Card className="border-primary/10 bg-white/65 shadow-sm">
              <CardHeader>
                <CardTitle><h2 className="text-xl font-semibold">Bắt đầu từ một bản nháp</h2></CardTitle>
                <CardDescription>Bản nháp chỉ bạn xem. Khi đủ điều kiện, bạn có thể chủ động xuất bản lộ trình.</CardDescription>
              </CardHeader>
            </Card>
          )
        ) : visiblePaths.length === 0 ? (
          <Card className="border-primary/10 bg-white/65 shadow-sm">
            <CardHeader>
              <CardTitle><h2 className="text-lg font-semibold">Không tìm thấy lộ trình phù hợp</h2></CardTitle>
              <CardDescription>Thử đổi từ khóa hoặc bộ lọc để xem thêm lộ trình.</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <Button type="button" variant="outline" onClick={() => { setQuery(''); setStatus('all'); setSort('updated-desc'); }}>
                Xóa bộ lọc
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {visiblePaths.map((path, index) => {
              const pathTitleId = `creator-path-title-${path.id}`;
              const pathStatus = statusForPath(path);
              const description = path.document.description || path.document.goal || 'Chưa có mô tả.';
              return (
                <Card
                  key={path.id}
                  role="article"
                  aria-labelledby={pathTitleId}
                  className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border-primary/10 bg-white/70 shadow-sm transition-shadow hover:shadow-md"
                >
                  <CreatorLearningPathCardThumbnail
                    src={path.thumbnailUrl}
                    title={path.document.title}
                    index={index}
                    viewMode="cover"
                    badgeLabel=""
                  />
                  <CardHeader className="space-y-0 px-4 pb-0 pt-3">
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="min-w-0 flex-1">
                        <CardTitle>
                          <h2 id={pathTitleId} title={path.document.title} className="line-clamp-2 break-words text-base font-semibold leading-snug text-foreground">
                            {path.document.title}
                          </h2>
                        </CardTitle>
                        <CardDescription className="mt-1 line-clamp-2 break-words">{description}</CardDescription>
                      </div>
                      <div className="flex shrink-0 flex-row flex-wrap items-center gap-1">
                        <span className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${pathStatus.className}`}>
                          {pathStatus.label}
                        </span>
                        {path.document.schemaVersion !== 2 && <span className="whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">Lộ trình lịch sử</span>}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-4 pb-0 pt-3 empty:hidden">
                    {path.moderationStatus === 'HIDDEN' && <div role="status" className="space-y-1 rounded-lg border border-amber-700/25 bg-amber-50 p-3 text-sm text-amber-950">
                      <p><span className="font-semibold">Lý do Admin ẩn:</span> {path.moderationReason || 'Admin chưa ghi lý do.'}</p>
                      <p>Chỉ Admin mới có thể mở lại lộ trình.</p>
                    </div>}
                  </CardContent>
                  <CardFooter className="mt-auto flex flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-3">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5"><Layers3 className="size-3.5" aria-hidden="true" />Bản sửa {path.draftRevision}</span>
                      <span className="inline-flex items-center gap-1.5"><Route className="size-3.5" aria-hidden="true" />{path.document.stages.length} chặng</span>
                      <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" aria-hidden="true" />{formatUpdatedDate(path.updatedAt)}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {path.canDelete === true && <Button type="button" size="sm" variant="ghost" className="text-destructive hover:text-destructive" aria-label={`Xóa lộ trình ${path.document.title}`} onClick={() => { setDeleteTarget(path); setDeleteError(null); }}>
                        <Trash2 aria-hidden="true" />Xóa
                      </Button>}
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/creator/studio/learning-paths/${encodeURIComponent(path.id)}`}>
                          Mở <ArrowRight className="ml-2 size-4" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {!loading && error && <Button variant="outline" onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}><RefreshCw className="mr-2 size-4" aria-hidden="true" />Tải lại danh sách</Button>}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => { setDeleteTarget(null); setDeleteError(null); }}
        onConfirm={deletePath}
        title="Xóa lộ trình Creator?"
        message={deleteError || `Xóa “${deleteTarget?.document.title ?? ''}”? Lộ trình đã xuất bản không thể xóa để bảo toàn giao dịch và quyền học; hãy dùng chức năng lưu trữ lộ trình.`}
        confirmLabel="Xóa lộ trình"
        loadingLabel="Đang xóa…"
        variant="danger"
      />
    </section>
  );
}
