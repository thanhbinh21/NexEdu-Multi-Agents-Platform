'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ArrowRight, BookOpenCheck, CircleHelp, Pencil, Plus, RotateCcw, Route, Search, Sparkles } from 'lucide-react';
import type { ApiResponse, PersonalRoadmapListEntry, PersonalRoadmapListResult, PersonalRoadmapView } from '@lms/types';
import { normalizePersonalRoadmapTitle, personalRoadmapNextPlacement, suggestPersonalRoadmapTitle } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { PageHeader } from '@/components/ui/page-header';
import { personalApi } from './personal-client';
import { usePersonalActorId, usePersonalDraft } from './personal-draft-provider';
import { useAppSelector } from '@/lib/redux/hooks';
import { hasUnresolvedPersonalDraft } from './personal-draft-state';
import { useHydrated } from '@/hooks/use-hydrated';
import { getTechTheme } from '../roadmap-tech-theme';

const PERSONAL_SUMMARY_CONCURRENCY = 5;

export function filterPersonalRoadmapEntries(entries: PersonalRoadmapListEntry[], query: string): PersonalRoadmapListEntry[] {
  const trimmed = query.trim();
  if (!trimmed) return entries;
  const normalizedQuery = normalizePersonalRoadmapTitle(trimmed);
  return entries.filter((entry) => normalizePersonalRoadmapTitle(entry.title).includes(normalizedQuery));
}

export function hasPersonalRoadmapTitleConflict(targetTitle: string, existingEntries: PersonalRoadmapListEntry[], excludeId?: string): boolean {
  const normalized = normalizePersonalRoadmapTitle(targetTitle);
  if (!normalized) return false;
  return existingEntries.some((entry) => entry.status === 'ACTIVE' && entry.id !== excludeId && normalizePersonalRoadmapTitle(entry.title) === normalized);
}

export function personalRoadmapListProgress(summary: PersonalRoadmapView['summary']) {
  return { completed: summary.requiredCompleted, total: summary.requiredTotal, percent: summary.percent };
}

export async function loadPersonalSummaries(entries: PersonalRoadmapListEntry[], actorId: string) {
  const summaries: Record<string, PersonalRoadmapView> = {};
  const failures: string[] = [];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(PERSONAL_SUMMARY_CONCURRENCY, entries.length) }, async () => {
    while (cursor < entries.length) {
      const entry = entries[cursor++];
      try {
        const result = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(entry.id)}`, undefined, actorId);
        if (result.success && result.data) summaries[entry.id] = result.data;
        else failures.push(entry.id);
      } catch { failures.push(entry.id); }
    }
  });
  await Promise.all(workers);
  return { summaries, failures };
}

export function PersonalRoadmapList({ variant = 'public' }: { variant?: 'public' | 'workspace' } = {}) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapListPage key={actorId ?? 'guest'} actorId={actorId} variant={variant} />;
}

function PersonalRoadmapListPage({ actorId, variant = 'public' }: { actorId: string | null; variant?: 'public' | 'workspace' }) {
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const draft = usePersonalDraft();
  const pendingCreate = draft.state.pendingCreate !== null;
  const hasHeldDraft = hasUnresolvedPersonalDraft(draft.state);
  const [status, setStatus] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [entries, setEntries] = useState<PersonalRoadmapListEntry[]>([]);
  const [entriesScope, setEntriesScope] = useState('');
  const [summaries, setSummaries] = useState<Record<string, PersonalRoadmapView>>({});
  const [summaryLoading, setSummaryLoading] = useState<Record<string, boolean>>({});
  const [summaryFailures, setSummaryFailures] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [pending, setPending] = useState<Record<string, { action: 'archive' | 'restore'; body: { commandId: string; expectedRevision: number } }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyScope, setBusyScope] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingEntry, setRenamingEntry] = useState<PersonalRoadmapListEntry | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState('');
  const [restoreConflictEntry, setRestoreConflictEntry] = useState<PersonalRoadmapListEntry | null>(null);
  const [restoreConflictActiveTitles, setRestoreConflictActiveTitles] = useState<string[]>([]);
  const [restoreNewTitle, setRestoreNewTitle] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const listRequestSequence = useRef(0);
  const lifecycleSequence = useRef(0);
  const focusRefreshAt = useRef(0);
  const mounted = useRef(true);
  const scopeKey = `${actorId ?? ''}:${status}:${page}`;
  const scopeRef = useRef(scopeKey);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; listRequestSequence.current += 1; lifecycleSequence.current += 1; };
  }, []);
  const refresh = useCallback(async (isActive: () => boolean = () => true) => {
    if (!actorId) { setLoading(false); return; }
    const sequence = ++listRequestSequence.current;
    const requestScope = `${actorId}:${status}:${page}`;
    const isCurrent = () => mounted.current && isActive() && sequence === listRequestSequence.current && scopeRef.current === requestScope;
    setLoading(true);
    const result = await personalApi<PersonalRoadmapListResult>(`/api/my-roadmaps?status=${status}&page=${page}&pageSize=50`, undefined, actorId);
    if (!isCurrent()) return;
    if (result.success && result.data) {
      setEntries(result.data.entries); setEntriesScope(requestScope); setTotal(result.data.total); setSummaries({}); setSummaryFailures({}); setSummaryLoading({}); setError(''); setActionError(''); setLoading(false);
      if (status === 'ACTIVE') {
        setSummaryLoading(Object.fromEntries(result.data.entries.map((entry) => [entry.id, true])));
        const loaded = await loadPersonalSummaries(result.data.entries, actorId);
        if (isCurrent()) {
          setSummaries(loaded.summaries);
          setSummaryFailures(Object.fromEntries(loaded.failures.map((id) => [id, true])));
          setSummaryLoading({});
        }
      } else setSummaryLoading({});
    }
    else { setError(result.message); setLoading(false); }
  }, [actorId, page, status]);
  useEffect(() => { let active = true; const timer = window.setTimeout(() => void refresh(() => active), 0); return () => { active = false; window.clearTimeout(timer); }; }, [refresh]);
  useEffect(() => {
    const hint = (event: Event) => {
      const detail = (event as CustomEvent<{ planId: string; kind?: string }>).detail;
      if (detail.kind === 'progress' || detail.kind === 'lifecycle' || detail.kind === 'structure' && entries.some((entry) => entry.id === detail.planId)) void refresh();
    };
    const focus = () => {
      if (document.visibilityState !== 'visible' || Date.now() - focusRefreshAt.current < 1000) return;
      focusRefreshAt.current = Date.now();
      void refresh();
    };
    window.addEventListener('personal-roadmap-refresh-hint', hint);
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', focus);
    return () => {
      window.removeEventListener('personal-roadmap-refresh-hint', hint);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [entries, refresh]);

  async function lifecycle(entry: PersonalRoadmapListEntry, action: 'archive' | 'restore') {
    if (!actorId || busyId && busyScope === scopeKey) return;
    const actor = actorId;
    const requestScope = scopeRef.current;
    const sequence = ++lifecycleSequence.current;
    const command = pending[entry.id] ?? { action, body: { commandId: crypto.randomUUID(), expectedRevision: entry.revision } };
    if (command.action !== action) return;
    setPending((current) => ({ ...current, [entry.id]: command }));
    setBusyId(entry.id); setBusyScope(requestScope); setActionError('');
    const result = await personalApi(`/api/my-roadmaps/${entry.id}/${command.action}`, { method: 'POST', body: JSON.stringify(command.body) }, actor);
    if (!mounted.current || actorId !== actor) return;
    if (scopeRef.current !== requestScope || sequence !== lifecycleSequence.current) {
      if (result.success || result.code >= 400 && result.code < 500) setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; });
      return;
    }
    setBusyId(null);
    if (!result.success) {
      if (result.code >= 400 && result.code < 500) setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; });
      if (action === 'restore' && (result.code === 409 || result.message.toLowerCase().includes('tên') || result.message.toLowerCase().includes('trùng'))) {
        let activeTitles = entries.filter((e) => e.status === 'ACTIVE').map((e) => e.title);
        try {
          const activeRes = await personalApi<PersonalRoadmapListResult>('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50', undefined, actor);
          if (activeRes.success && activeRes.data) {
            activeTitles = activeRes.data.entries.map((e) => e.title);
          }
        } catch { /* use current */ }
        setRestoreConflictEntry(entry);
        setRestoreConflictActiveTitles(activeTitles);
        setRestoreNewTitle(suggestPersonalRoadmapTitle(entry.title, activeTitles));
        setRestoreError('');
        return;
      }
      setActionError(result.message);
      return;
    }
    setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; });
    await refresh();
  }

  function startRename(entry: PersonalRoadmapListEntry) {
    setRenamingEntry(entry);
    setRenameTitle(entry.title);
    setRenameError('');
  }

  async function submitRename() {
    if (!actorId || !renamingEntry) return;
    const trimmed = renameTitle.trim();
    if (!trimmed) { setRenameError('Tên lộ trình không được để trống.'); return; }
    setRenameBusy(true);
    setRenameError('');
    const actor = actorId;
    try {
      let doc = summaries[renamingEntry.id]?.document;
      if (!doc) {
        const viewRes = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(renamingEntry.id)}`, undefined, actor);
        if (viewRes.success && viewRes.data) {
          doc = viewRes.data.document;
        } else {
          setRenameError(viewRes.message || 'Không thể tải lộ trình để đổi tên.');
          setRenameBusy(false);
          return;
        }
      }
      const saveRes = await personalApi(`/api/my-roadmaps/${encodeURIComponent(renamingEntry.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          commandId: crypto.randomUUID(),
          expectedRevision: renamingEntry.revision,
          title: trimmed,
          document: doc,
        }),
      }, actor);
      if (!mounted.current || actorId !== actor) return;
      setRenameBusy(false);
      if (!saveRes.success) {
        setRenameError(saveRes.message || 'Không thể đổi tên lộ trình.');
        return;
      }
      setRenamingEntry(null);
      await refresh();
    } catch {
      if (mounted.current) {
        setRenameError('Đã xảy ra lỗi khi lưu tên mới.');
        setRenameBusy(false);
      }
    }
  }

  async function submitRestoreWithNewTitle() {
    if (!actorId || !restoreConflictEntry) return;
    const trimmed = restoreNewTitle.trim();
    if (!trimmed) { setRestoreError('Tên lộ trình không được để trống.'); return; }
    setRestoreBusy(true);
    setRestoreError('');
    const actor = actorId;
    try {
      const result = await personalApi(`/api/my-roadmaps/${restoreConflictEntry.id}/restore`, {
        method: 'POST',
        body: JSON.stringify({
          commandId: crypto.randomUUID(),
          expectedRevision: restoreConflictEntry.revision,
          title: trimmed,
        }),
      }, actor);
      if (!mounted.current || actorId !== actor) return;
      setRestoreBusy(false);
      if (!result.success) {
        setRestoreError(result.message || 'Không thể khôi phục lộ trình.');
        return;
      }
      setRestoreConflictEntry(null);
      await refresh();
    } catch {
      if (mounted.current) {
        setRestoreError('Đã xảy ra lỗi khi khôi phục.');
        setRestoreBusy(false);
      }
    }
  }

  async function retrySummary(entry: PersonalRoadmapListEntry) {
    if (!actorId || summaryLoading[entry.id]) return;
    const actor = actorId;
    const requestScope = scopeRef.current;
    setSummaryLoading((current) => ({ ...current, [entry.id]: true }));
    setSummaryFailures((current) => { const next = { ...current }; delete next[entry.id]; return next; });
    let result: ApiResponse<PersonalRoadmapView> | null = null;
    try {
      result = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(entry.id)}`, undefined, actor);
    } catch {
      result = null;
    }
    if (!mounted.current || actorId !== actor || scopeRef.current !== requestScope) return;
    setSummaryLoading((current) => { const next = { ...current }; delete next[entry.id]; return next; });
    if (result?.success && result.data) setSummaries((current) => ({ ...current, [entry.id]: result.data! }));
    else setSummaryFailures((current) => ({ ...current, [entry.id]: true }));
  }

  const visibleEntries = entriesScope === scopeKey ? entries : [];
  const scopeLoading = loading || entriesScope !== scopeKey;

  function changeScope(nextStatus: 'ACTIVE' | 'ARCHIVED', nextPage: number) {
    scopeRef.current = `${actorId ?? ''}:${nextStatus}:${nextPage}`;
    lifecycleSequence.current += 1;
    setBusyScope('');
    setStatus(nextStatus);
    setPage(nextPage);
  }

  const isWorkspace = variant === 'workspace';

  if (!hydrated || authLoading) {
    if (isWorkspace) return <PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" />;
    return <PublicPageShell mainClassName="py-6"><PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" /></PublicPageShell>;
  }

  if (!actorId) {
    const guestState = (
      <PublicState
        title="Đăng nhập để tiếp tục"
        description="Lộ trình cá nhân chỉ hiển thị cho tài khoản của bạn."
        action={
          <Button asChild>
            <Link href={`/login?returnTo=${encodeURIComponent(isWorkspace ? '/dashboard/my-roadmaps' : '/my-roadmaps')}`}>Đăng nhập</Link>
          </Button>
        }
      />
    );
    if (isWorkspace) {
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow="Học tập"
            title="Lộ trình của tôi"
            description="Các roadmap bạn đã chọn theo học. Lượt xem roadmap chuẩn gần đây vẫn nằm trong lịch sử học riêng."
            variant="workspace"
          actions={<Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps/intelligence"><Sparkles aria-hidden="true" />Tạo từ CV/JD</Link></Button>}
          />
          {guestState}
        </div>
      );
    }
    return (
      <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
        <PublicPageHeader title="Lộ trình của tôi" description="Đăng nhập để xem, lưu và tiếp tục các lộ trình riêng." actions={<Button asChild variant="outline"><Link href="/my-roadmaps/intelligence"><Sparkles aria-hidden="true" />Tạo từ CV/JD</Link></Button>} />
        {guestState}
      </PublicPageShell>
    );
  }

  const pageHeader = isWorkspace ? (
    <PageHeader
      eyebrow="Học tập"
      title="Lộ trình của tôi"
      description="Các roadmap bạn đã chọn theo học. Lượt xem roadmap chuẩn gần đây vẫn nằm trong lịch sử học riêng."
      variant="workspace"
      actions={<>
        <Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps/intelligence"><Sparkles aria-hidden="true" />Tạo từ CV/JD</Link></Button>
        {hasHeldDraft ? (
          <Button type="button" disabled>
            <Plus aria-hidden="true" />Xử lý yêu cầu đang chờ
          </Button>
        ) : (
          <Button asChild className="rounded-xl font-bold shadow-xs">
            <Link prefetch={false} href="/my-roadmaps/new">
              <Plus aria-hidden="true" />Chọn theo học
            </Link>
          </Button>
        )}
      </>}
    />
  ) : (
    <PublicPageHeader
      title="Lộ trình của tôi"
      description="Các roadmap bạn đã chọn theo học. Lượt xem roadmap chuẩn gần đây vẫn nằm trong lịch sử học riêng."
      actions={<>
        <Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps/intelligence"><Sparkles aria-hidden="true" />Tạo từ CV/JD</Link></Button>
        {hasHeldDraft ? (
          <Button type="button" disabled>
            <Plus aria-hidden="true" />Xử lý yêu cầu đang chờ
          </Button>
        ) : (
          <Button asChild>
            <Link prefetch={false} href="/my-roadmaps/new">
              <Plus aria-hidden="true" />Chọn theo học
            </Link>
          </Button>
        )}
      </>}
    />
  );

  const mainContent = (
    <>
      {pageHeader}
      {hasHeldDraft && <aside id="personal-draft-navigation-status" role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950"><span>{pendingCreate ? 'Một yêu cầu tạo chưa được xác nhận; hãy thử lại cùng yêu cầu trước khi tạo lộ trình khác.' : 'Bạn còn bản nháp hoặc yêu cầu lưu đang chờ ở một lộ trình. Hãy xử lý trước khi mở lộ trình khác.'}</span><Button asChild variant="outline"><Link prefetch={false} href={pendingCreate ? '/my-roadmaps/new' : `/my-roadmaps/${encodeURIComponent(draft.state.planId!)}`}>{pendingCreate ? 'Mở yêu cầu tạo đang chờ' : 'Mở lộ trình đang giữ bản nháp'}</Link></Button></aside>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Bộ lọc và tìm kiếm lộ trình">
        <div className="flex flex-wrap gap-2" aria-label="Lọc lộ trình">
          <Button type="button" variant={status === 'ACTIVE' ? 'default' : 'outline'} aria-pressed={status === 'ACTIVE'} onClick={() => changeScope('ACTIVE', 1)}>Đã chọn theo học</Button>
          <Button type="button" variant={status === 'ARCHIVED' ? 'default' : 'outline'} aria-pressed={status === 'ARCHIVED'} onClick={() => changeScope('ARCHIVED', 1)}><Archive aria-hidden="true" />Đã lưu trữ</Button>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
          <Input
            type="search"
            placeholder="Tìm theo tên lộ trình..."
            className="pl-9 h-9 rounded-xl"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>
      {error && visibleEntries.length > 0 && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">Không làm mới được danh sách: {error} <Button type="button" variant="link" onClick={() => void refresh()}>Thử lại</Button></p>}
      {actionError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{actionError}</p>}
      {scopeLoading && visibleEntries.length === 0 ? <PublicState variant="loading" title="Đang tải roadmap đã theo dõi" /> : error && visibleEntries.length === 0 ? <PublicState variant="error" title="Không tải được roadmap" description={error} action={<Button onClick={() => void refresh()}>Thử lại</Button>} /> : visibleEntries.length === 0 ? <PublicState icon={Route} title={status === 'ACTIVE' ? 'Chưa theo dõi roadmap nào' : 'Chưa có lộ trình lưu trữ'} description={status === 'ACTIVE' ? 'Chọn roadmap chuẩn để theo dõi. Chỉ roadmap đã lưu mới xuất hiện trong danh sách này.' : 'Roadmap đã lưu trữ sẽ xuất hiện ở đây.'} action={status === 'ACTIVE' ? <div className="flex flex-wrap justify-center gap-3"><Button asChild><Link prefetch={false} href="/my-roadmaps/new"><Plus aria-hidden="true" />Chọn roadmap để theo dõi</Link></Button><Button asChild variant="outline"><Link href={isWorkspace ? '/dashboard/roadmaps' : '/roadmaps'}>Khám phá roadmap chuẩn<ArrowRight aria-hidden="true" /></Link></Button></div> : undefined} /> : filterPersonalRoadmapEntries(visibleEntries, searchQuery).length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">Không tìm thấy lộ trình phù hợp với từ khóa &quot;{searchQuery}&quot;.</p>
          <Button type="button" variant="link" size="sm" className="mt-2" onClick={() => setSearchQuery('')}>Xóa bộ lọc tìm kiếm</Button>
        </div>
      ) : <div className="grid gap-4 sm:grid-cols-2">
        {filterPersonalRoadmapEntries(visibleEntries, searchQuery).map((entry) => (
          <Card key={entry.id} role="article" aria-label={entry.title} className="group relative overflow-hidden rounded-2xl border border-border/80 bg-card/90 shadow-2xs transition-all duration-200 hover:border-primary/40 hover:shadow-md">
            <CardContent className="flex h-full flex-col gap-4 p-5">
              {(() => {
                const view = summaries[entry.id];
                const nextId = view && view.status === 'ACTIVE' ? personalRoadmapNextPlacement(view.document, view.progress, view.resolutions) : null;
                const next = nextId ? view?.document.placements.find((placement) => placement.id === nextId) : null;
                let nextTitle = next?.context ?? 'mục tiếp theo';
                const nextRef = next?.ref;
                if (view && nextRef && 'privateItemId' in nextRef) {
                  nextTitle = view.document.privateItems.find((item) => item.id === nextRef.privateItemId)?.title ?? nextTitle;
                } else if (view && nextRef && 'itemId' in nextRef) {
                  nextTitle = view.resolutions.find((resolution) => resolution.itemId === nextRef.itemId)?.title ?? nextTitle;
                }
                const canNavigate = !hasHeldDraft || draft.state.planId === entry.id;
                const theme = getTechTheme(view?.sourceRoadmapId ?? entry.id, entry.title);
                const ThemeIcon = theme.icon;
                const actionBusy = busyId === entry.id && busyScope === scopeKey;
                const progress = view ? personalRoadmapListProgress(view.summary) : { completed: 0, total: 0, percent: null };

                return (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl ${theme.iconStyles}`}>
                          <ThemeIcon aria-hidden="true" className="size-5" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 mb-1">
                            <Badge variant="outline" className="text-[11px] font-medium text-muted-foreground py-0 px-2 h-5">
                              {theme.domainLabel}
                            </Badge>
                          </div>
                          <h2 className="text-base font-bold text-foreground">
                            {canNavigate ? (
                              <Link
                                className="rounded-sm underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                prefetch={false}
                                href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}
                              >
                                {entry.title}
                              </Link>
                            ) : (
                              entry.title
                            )}
                          </h2>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Cập nhật {new Date(entry.updatedAt).toLocaleDateString('vi-VN')}
                          </p>
                        </div>
                      </div>
                      <Badge variant={entry.status === 'ACTIVE' ? 'secondary' : 'outline'} className="shrink-0 text-xs font-semibold">
                        {entry.status === 'ACTIVE' ? 'Đang theo học' : 'Đã lưu trữ'}
                      </Badge>
                    </div>

                    {/* Progress Section */}
                    {view ? (
                      <div className="space-y-1.5 rounded-xl bg-muted/40 p-3" aria-label="Tiến độ lộ trình">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-muted-foreground">Tiến độ phần bắt buộc</span>
                          <span className="font-bold text-foreground">{progress.percent === null ? view.summary.unresolvedRequiredChoices.length ? 'Chưa xác định' : 'Chưa có mục tiêu' : `${progress.percent}%`}</span>
                        </div>
                        {progress.percent !== null && <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Tiến độ phần bắt buộc" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
                          <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${progress.percent}%` }} />
                        </div>}
                        <div className="flex justify-between items-center text-[11px] text-muted-foreground pt-0.5">
                          <span>{progress.total ? `${progress.completed}/${progress.total} mục bắt buộc` : view.summary.unresolvedRequiredChoices.length ? 'Chọn tuyến để tính mục bắt buộc' : 'Chưa có mục bắt buộc để tính tiến độ'}</span>
                          {next && <span className="truncate max-w-[150px]">Tiếp: {nextTitle}</span>}
                        </div>
                        <p className="text-[11px] text-muted-foreground">Khuyến nghị {view.summary.recommendedCompleted}/{view.summary.recommendedTotal} · Tùy chọn {view.summary.optionalCompleted}/{view.summary.optionalTotal}</p>
                      </div>
                    ) : summaryFailures[entry.id] ? (
                      <p className="text-xs text-destructive">
                        Không tải được tiến độ.{' '}
                        <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" disabled={summaryLoading[entry.id]} onClick={() => void retrySummary(entry)}>
                          {summaryLoading[entry.id] ? 'Đang thử lại…' : 'Thử lại'}
                        </Button>
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Đang tải tiến độ…</p>
                    )}

                    {/* Actions */}
                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 border-t border-border/40">
                      {!canNavigate ? (
                        <Button type="button" size="sm" disabled aria-describedby="personal-draft-navigation-status" className="rounded-xl">
                          Xử lý bản nháp trước
                        </Button>
                      ) : next ? (
                        <Button asChild size="sm" className="rounded-xl shadow-2xs font-semibold flex-1 min-w-[140px] truncate">
                          <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}/items/${encodeURIComponent(next.id)}`}>
                            <span className="truncate">Học tiếp: {nextTitle}</span>
                            <ArrowRight aria-hidden="true" className="ml-1 size-3.5 shrink-0" />
                          </Link>
                        </Button>
                      ) : (
                        <Button asChild size="sm" className="rounded-xl shadow-2xs font-semibold flex-1">
                          <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>
                            {entry.status === 'ACTIVE' ? 'Mở sơ đồ học' : 'Xem lộ trình'}
                            <ArrowRight aria-hidden="true" className="ml-1 size-3.5" />
                          </Link>
                        </Button>
                      )}

                      {entry.status === 'ACTIVE' && canNavigate && (
                        <Button asChild variant="outline" size="sm" className="rounded-xl">
                          <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>
                            <Route aria-hidden="true" className="mr-1 size-3.5" />
                            Sơ đồ
                          </Link>
                        </Button>
                      )}

                      {entry.status === 'ACTIVE' && canNavigate && (
                        <Button type="button" variant="outline" size="sm" className="rounded-xl" disabled={actionBusy} onClick={() => startRename(entry)}>
                          <Pencil aria-hidden="true" className="mr-1 size-3.5" />
                          Đổi tên
                        </Button>
                      )}

                      {entry.status === 'ACTIVE' ? (
                        <Button type="button" variant="ghost" size="sm" className="rounded-xl text-muted-foreground hover:text-foreground" disabled={actionBusy} onClick={() => void lifecycle(entry, 'archive')}>
                          <Archive aria-hidden="true" className="size-3.5" />
                          <span className="sr-only">Lưu trữ</span>
                        </Button>
                      ) : (
                        <Button type="button" variant="outline" size="sm" className="rounded-xl" disabled={actionBusy} onClick={() => void lifecycle(entry, 'restore')}>
                          <RotateCcw aria-hidden="true" className="mr-1 size-3.5" />
                          Khôi phục
                        </Button>
                      )}
                    </div>
                  </>
                );
              })()}
            </CardContent>
          </Card>
        ))}
      </div>}
      {!scopeLoading && total > 50 && <nav aria-label="Trang lộ trình" className="flex items-center justify-between gap-3"><Button type="button" variant="outline" disabled={page <= 1} onClick={() => changeScope(status, Math.max(1, page - 1))}>Trang trước</Button><p className="text-sm text-muted-foreground">Trang {page} / {Math.ceil(total / 50)}</p><Button type="button" variant="outline" disabled={page >= Math.ceil(total / 50)} onClick={() => changeScope(status, Math.min(Math.ceil(total / 50), page + 1))}>Trang sau</Button></nav>}

      <Dialog open={!!renamingEntry} onOpenChange={(open) => { if (!open && !renameBusy) setRenamingEntry(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Đổi tên lộ trình</DialogTitle>
            <DialogDescription>Nhập tên mới cho lộ trình cá nhân của bạn.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="rename-input-title">Tên lộ trình</label>
              <Input
                id="rename-input-title"
                value={renameTitle}
                maxLength={200}
                disabled={renameBusy}
                onChange={(e) => setRenameTitle(e.target.value)}
                placeholder="Nhập tên lộ trình"
              />
              {hasPersonalRoadmapTitleConflict(renameTitle, entries, renamingEntry?.id) && (
                <div className="flex items-center justify-between text-xs text-amber-800 bg-amber-50 rounded-lg p-2 border border-amber-200">
                  <span>Tên này đã trùng với lộ trình khác đang theo học.</span>
                  <button
                    type="button"
                    className="font-semibold underline hover:text-amber-950 ml-2"
                    onClick={() => setRenameTitle(suggestPersonalRoadmapTitle(renamingEntry?.title ?? renameTitle, entries.filter((e) => e.status === 'ACTIVE' && e.id !== renamingEntry?.id).map((e) => e.title)))}
                  >
                    Dùng gợi ý
                  </button>
                </div>
              )}
            </div>
            {renameError && (
              <p role="alert" className="text-xs text-destructive rounded-lg bg-destructive/10 p-2.5">{renameError}</p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={renameBusy} onClick={() => setRenamingEntry(null)}>Hủy</Button>
            <Button type="button" disabled={renameBusy || !renameTitle.trim() || hasPersonalRoadmapTitleConflict(renameTitle, entries, renamingEntry?.id)} onClick={() => void submitRename()}>
              {renameBusy ? 'Đang lưu…' : 'Lưu tên mới'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!restoreConflictEntry} onOpenChange={(open) => { if (!open && !restoreBusy) setRestoreConflictEntry(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Xung đột tên khi khôi phục</DialogTitle>
            <DialogDescription>
              Lộ trình &quot;{restoreConflictEntry?.title}&quot; trùng tên với một lộ trình đang theo học. Vui lòng chọn tên mới để khôi phục.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="restore-input-title">Tên lộ trình mới</label>
              <Input
                id="restore-input-title"
                value={restoreNewTitle}
                maxLength={200}
                disabled={restoreBusy}
                onChange={(e) => setRestoreNewTitle(e.target.value)}
                placeholder="Nhập tên mới để khôi phục"
              />
              {restoreConflictActiveTitles.some((t) => normalizePersonalRoadmapTitle(t) === normalizePersonalRoadmapTitle(restoreNewTitle)) && (
                <div className="flex items-center justify-between text-xs text-amber-800 bg-amber-50 rounded-lg p-2 border border-amber-200">
                  <span>Tên này cũng đang được dùng.</span>
                  <button
                    type="button"
                    className="font-semibold underline hover:text-amber-950 ml-2"
                    onClick={() => setRestoreNewTitle(suggestPersonalRoadmapTitle(restoreConflictEntry?.title ?? '', restoreConflictActiveTitles))}
                  >
                    Dùng tên gợi ý
                  </button>
                </div>
              )}
            </div>
            {restoreError && (
              <p role="alert" className="text-xs text-destructive rounded-lg bg-destructive/10 p-2.5">{restoreError}</p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={restoreBusy} onClick={() => setRestoreConflictEntry(null)}>Hủy</Button>
            <Button type="button" disabled={restoreBusy || !restoreNewTitle.trim()} onClick={() => void submitRestoreWithNewTitle()}>
              {restoreBusy ? 'Đang khôi phục…' : 'Khôi phục với tên mới'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );

  if (isWorkspace) {
    return <div className="space-y-6">{mainContent}</div>;
  }

  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">{mainContent}</PublicPageShell>;
}
