'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Pencil,
  PlayCircle,
  Plus,
  RotateCcw,
  Route,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ApiResponse, PersonalRoadmapListEntry, PersonalRoadmapListResult, PersonalRoadmapView } from '@lms/types';
import { normalizePersonalRoadmapTitle, personalRoadmapNextPlacement } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { PageHeader } from '@/components/ui/page-header';
import { personalApi } from '../personal-client';
import { usePersonalActorId, usePersonalDraft } from '../editor/personal-draft-provider';
import { useAppSelector } from '@/lib/redux/hooks';
import { hasUnresolvedPersonalDraft } from '../editor/personal-draft-state';
import { useHydrated } from '@/hooks/use-hydrated';
import { getTechTheme } from '../../reader/roadmap-tech-theme';
import { personalRoadmapListHref, type PersonalRoadmapListStatus } from './personal-roadmap-list-state';
import { personalRoadmapConflictSuggestion, suggestOwnerPersonalRoadmapTitle } from '../personal-roadmap-title-suggestion';

const PERSONAL_SUMMARY_CONCURRENCY = 5;

function LearningOperatorEntry({ actorId }: { actorId: string | null }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!actorId) return;
    const controller = new AbortController();
    void personalApi<{ enabled: boolean }>('/api/learning-operator/capabilities', { signal: controller.signal }, actorId)
      .then((result) => { if (!controller.signal.aborted) setEnabled(result.success && result.data?.enabled === true); });
    return () => controller.abort();
  }, [actorId]);
  return enabled ? <Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps/operator"><Sparkles aria-hidden="true" className="size-4 text-primary" />Tạo bằng Trợ lý AI</Link></Button> : null;
}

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

function PersonalRoadmapSearchEmpty({ query, onClear }: { query: string; onClear: () => void }) {
  return <div className="rounded-2xl border border-dashed border-border p-8 text-center">
    <p className="text-sm text-muted-foreground">Không tìm thấy lộ trình phù hợp với từ khóa &quot;{query}&quot;.</p>
    <Button type="button" variant="link" size="sm" className="mt-2" onClick={onClear}>Xóa bộ lọc tìm kiếm</Button>
  </div>;
}

export function PersonalRoadmapList({ variant = 'public', initialStatus = 'ACTIVE', initialPage = 1 }: { variant?: 'public' | 'workspace'; initialStatus?: PersonalRoadmapListStatus; initialPage?: number } = {}) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapListPage key={actorId ?? 'guest'} actorId={actorId} variant={variant} initialStatus={initialStatus} initialPage={initialPage} />;
}

function PersonalRoadmapListPage({ actorId, variant = 'public', initialStatus, initialPage }: { actorId: string | null; variant?: 'public' | 'workspace'; initialStatus: PersonalRoadmapListStatus; initialPage: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const draft = usePersonalDraft();
  const pendingCreate = draft.state.pendingCreate !== null;
  const hasHeldDraft = hasUnresolvedPersonalDraft(draft.state);
  const [status, setStatus] = useState<PersonalRoadmapListStatus>(initialStatus);
  const [page, setPage] = useState(initialPage);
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
  const [renameSuggestion, setRenameSuggestion] = useState<string | null>(null);
  const [restoreConflictEntry, setRestoreConflictEntry] = useState<PersonalRoadmapListEntry | null>(null);
  const [restoreConflictActiveTitles, setRestoreConflictActiveTitles] = useState<string[]>([]);
  const [restoreNewTitle, setRestoreNewTitle] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [restoreSuggestion, setRestoreSuggestion] = useState<string | null>(null);
  const listRequestSequence = useRef(0);
  const lifecycleSequence = useRef(0);
  const focusRefreshAt = useRef(0);
  const mounted = useRef(true);
  const searchTerm = searchQuery.trim();
  const scopeKey = `${actorId ?? ''}:${status}:${page}:${searchTerm}`;
  const scopeRef = useRef(scopeKey);
  const initialUrlScopeRef = useRef(`${initialStatus}:${initialPage}`);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; listRequestSequence.current += 1; lifecycleSequence.current += 1; };
  }, []);
  useEffect(() => {
    const nextUrlScope = `${initialStatus}:${initialPage}`;
    if (initialUrlScopeRef.current === nextUrlScope) return;
    initialUrlScopeRef.current = nextUrlScope;
    scopeRef.current = `${actorId ?? ''}:${initialStatus}:${initialPage}:${searchTerm}`;
    listRequestSequence.current += 1;
    lifecycleSequence.current += 1;
    setStatus(initialStatus);
    setPage(initialPage);
  }, [actorId, initialPage, initialStatus, searchTerm]);
  const refresh = useCallback(async (isActive: () => boolean = () => true) => {
    if (!actorId) { setLoading(false); return; }
    const sequence = ++listRequestSequence.current;
    const requestScope = `${actorId}:${status}:${page}:${searchTerm}`;
    const isCurrent = () => mounted.current && isActive() && sequence === listRequestSequence.current && scopeRef.current === requestScope;
    setLoading(true);
    const query = new URLSearchParams({ status, page: String(page), pageSize: '50' });
    if (searchTerm) query.set('search', searchTerm);
    const result = await personalApi<PersonalRoadmapListResult>(`/api/my-roadmaps?${query}`, undefined, actorId);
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
  }, [actorId, page, searchTerm, status]);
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
      const suggestedTitle = personalRoadmapConflictSuggestion(result);
      if (action === 'restore' && suggestedTitle) {
        const activeTitles = entries.filter((e) => e.status === 'ACTIVE').map((e) => e.title);
        setRestoreConflictEntry(entry);
        setRestoreConflictActiveTitles(activeTitles);
        setRestoreNewTitle(suggestedTitle);
        setRestoreSuggestion(suggestedTitle);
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
    setRenameSuggestion(null);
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
        setRenameError(saveRes.message);
        setRenameSuggestion(personalRoadmapConflictSuggestion(saveRes));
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
    setRestoreSuggestion(null);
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
        setRestoreError(result.message);
        setRestoreSuggestion(personalRoadmapConflictSuggestion(result));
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
    scopeRef.current = `${actorId ?? ''}:${nextStatus}:${nextPage}:${searchTerm}`;
    lifecycleSequence.current += 1;
    setBusyScope('');
    setStatus(nextStatus);
    setPage(nextPage);
    router.push(personalRoadmapListHref(nextStatus, nextPage, pathname || '/my-roadmaps'), { scroll: false });
  }

  function changeSearch(value: string) {
    scopeRef.current = `${actorId ?? ''}:${status}:1:${value.trim()}`;
    lifecycleSequence.current += 1;
    setBusyScope('');
    setSearchQuery(value);
    setPage(1);
    router.replace(personalRoadmapListHref(status, 1, pathname || '/my-roadmaps'), { scroll: false });
  }

  function clearSearch() { changeSearch(''); }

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
        <LearningOperatorEntry actorId={actorId} />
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
        <LearningOperatorEntry actorId={actorId} />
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

  const stats = (() => {
    const activeEntries = entries.filter((e) => e.status === 'ACTIVE');
    const loadedList = Object.values(summaries);
    let totalCompleted = 0;
    let totalRequired = 0;
    let inProgress = 0;
    for (const item of loadedList) {
      if (item.summary.requiredCompleted > 0) inProgress++;
      totalCompleted += item.summary.requiredCompleted;
      totalRequired += item.summary.requiredTotal;
    }
    const percent = totalRequired > 0 ? Math.round((totalCompleted / totalRequired) * 100) : 0;
    return {
      activeCount: activeEntries.length,
      inProgressCount: inProgress,
      totalCompleted,
      totalRequired,
      avgPercent: percent,
    };
  })();

  const mainContent = (
    <>
      {pageHeader}
      {hasHeldDraft && (
        <aside
          id="personal-draft-navigation-status"
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="size-5 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              {pendingCreate
                ? 'Một yêu cầu tạo chưa được xác nhận; hãy thử lại cùng yêu cầu trước khi tạo lộ trình khác.'
                : 'Bạn còn bản nháp hoặc yêu cầu lưu đang chờ ở một lộ trình. Hãy xử lý trước khi mở lộ trình khác.'}
            </span>
          </div>
          <Button asChild variant="outline" className="rounded-xl border-amber-300 bg-white hover:bg-amber-100 text-amber-900 font-semibold">
            <Link prefetch={false} href={pendingCreate ? '/my-roadmaps/new' : `/my-roadmaps/${encodeURIComponent(draft.state.planId!)}`}>
              {pendingCreate ? 'Mở yêu cầu tạo đang chờ' : 'Mở lộ trình đang giữ bản nháp'}
            </Link>
          </Button>
        </aside>
      )}

      {/* Overview Stat Highlights */}
      {status === 'ACTIVE' && visibleEntries.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5" aria-label="Tổng quan tiến độ học">
          <div className="flex items-center gap-3.5 rounded-2xl border border-border/70 bg-card/80 p-4 shadow-2xs backdrop-blur-xs">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Compass className="size-5.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Lộ trình theo học</p>
              <p className="text-xl font-bold tracking-tight text-foreground tabular-nums">
                {stats.activeCount} <span className="text-xs font-normal text-muted-foreground">lộ trình</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-border/70 bg-card/80 p-4 shadow-2xs backdrop-blur-xs">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <TrendingUp className="size-5.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Đang có tiến độ</p>
              <p className="text-xl font-bold tracking-tight text-foreground tabular-nums">
                {stats.inProgressCount} <span className="text-xs font-normal text-muted-foreground">lộ trình</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-border/70 bg-card/80 p-4 shadow-2xs backdrop-blur-xs">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600">
              <CheckCircle2 className="size-5.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Mục cốt lõi hoàn thành</p>
              <p className="text-xl font-bold tracking-tight text-foreground tabular-nums">
                {stats.totalCompleted}
                {stats.totalRequired > 0 && <span className="text-xs font-normal text-muted-foreground"> / {stats.totalRequired}</span>}
                {stats.totalRequired > 0 && (
                  <span className="ml-2 text-xs font-semibold text-primary">({stats.avgPercent}%)</span>
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border/70 bg-card/60 p-2.5 backdrop-blur-xs shadow-2xs" aria-label="Bộ lọc và tìm kiếm lộ trình">
        <div className="flex flex-wrap gap-1.5" aria-label="Lọc lộ trình">
          <Button
            type="button"
            variant={status === 'ACTIVE' ? 'default' : 'ghost'}
            size="sm"
            className="rounded-xl font-semibold gap-1.5"
            aria-pressed={status === 'ACTIVE'}
            onClick={() => changeScope('ACTIVE', 1)}
          >
            <Route className="size-3.5" aria-hidden="true" />
            Đã chọn theo học
            {status === 'ACTIVE' && visibleEntries.length > 0 && (
              <span className="ml-1 rounded-full bg-primary-foreground/20 px-1.5 py-0.2 text-[10px] font-bold">
                {total}
              </span>
            )}
          </Button>
          <Button
            type="button"
            variant={status === 'ARCHIVED' ? 'default' : 'ghost'}
            size="sm"
            className="rounded-xl font-semibold gap-1.5"
            aria-pressed={status === 'ARCHIVED'}
            onClick={() => changeScope('ARCHIVED', 1)}
          >
            <Archive className="size-3.5" aria-hidden="true" />
            Đã lưu trữ
            {status === 'ARCHIVED' && visibleEntries.length > 0 && (
              <span className="ml-1 rounded-full bg-primary-foreground/20 px-1.5 py-0.2 text-[10px] font-bold">
                {total}
              </span>
            )}
          </Button>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
          <Input
            type="search"
            placeholder="Tìm theo tên lộ trình..."
            className="pl-9 pr-8 h-9 rounded-xl bg-background/80"
            maxLength={100}
            value={searchQuery}
            aria-label="Tìm theo tên lộ trình"
            onChange={(e) => changeSearch(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={clearSearch}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Xóa từ khóa tìm kiếm"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && visibleEntries.length > 0 && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 text-sm text-destructive">
          Không làm mới được danh sách: {error} <Button type="button" variant="link" size="sm" className="h-auto p-0 font-semibold" onClick={() => void refresh()}>Thử lại</Button>
        </p>
      )}
      {actionError && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 text-sm text-destructive">
          {actionError}
        </p>
      )}

      {scopeLoading && visibleEntries.length === 0 ? (
        <PublicState variant="loading" title="Đang tải roadmap đã theo dõi" />
      ) : error && visibleEntries.length === 0 ? (
        <PublicState variant="error" title="Không tải được roadmap" description={error} action={<Button onClick={() => void refresh()}>Thử lại</Button>} />
      ) : visibleEntries.length === 0 ? (
        searchTerm ? (
          <PersonalRoadmapSearchEmpty query={searchQuery} onClear={clearSearch} />
        ) : (
          <PublicState
            icon={Route}
            title={status === 'ACTIVE' ? 'Chưa theo dõi roadmap nào' : 'Chưa có lộ trình lưu trữ'}
            description={
              status === 'ACTIVE'
                ? 'Chọn roadmap chuẩn để theo dõi. Chỉ roadmap đã lưu mới xuất hiện trong danh sách này.'
                : 'Roadmap đã lưu trữ sẽ xuất hiện ở đây.'
            }
            action={
              status === 'ACTIVE' ? (
                <div className="flex flex-wrap justify-center gap-3">
                  <Button asChild className="rounded-xl font-bold shadow-xs">
                    <Link prefetch={false} href="/my-roadmaps/operator">
                      <Sparkles aria-hidden="true" className="size-4" />
                      Tạo bằng Trợ lý AI
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="rounded-xl font-bold shadow-xs">
                    <Link prefetch={false} href="/my-roadmaps/new">
                      <Plus aria-hidden="true" />
                      Chọn roadmap thủ công
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" className="rounded-xl font-semibold">
                    <Link href={isWorkspace ? '/dashboard/roadmaps' : '/roadmaps'}>
                      Khám phá roadmap chuẩn
                      <ArrowRight aria-hidden="true" className="ml-1.5 size-4" />
                    </Link>
                  </Button>
                </div>
              ) : undefined
            }
          />
        )
      ) : filterPersonalRoadmapEntries(visibleEntries, searchQuery).length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center bg-card/40">
          <p className="text-sm text-muted-foreground">Không tìm thấy lộ trình phù hợp với từ khóa &quot;{searchQuery}&quot;.</p>
          <Button type="button" variant="link" size="sm" className="mt-2 font-semibold" onClick={() => changeSearch('')}>
            Xóa bộ lọc tìm kiếm
          </Button>
        </div>
      ) : (
        <div className="grid gap-4.5 sm:grid-cols-2">
          {visibleEntries.map((entry) => (
            <Card
              key={entry.id}
              role="article"
              aria-label={entry.title}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/90 shadow-2xs transition-all duration-300 hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5"
            >
              <CardContent className="flex h-full flex-col gap-4.5 p-5 sm:p-6">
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
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3.5">
                          <span className={`mt-0.5 flex size-12 shrink-0 items-center justify-center rounded-2xl ${theme.iconStyles} shadow-xs border border-white/20 transition-transform duration-200 group-hover:scale-105`}>
                            <ThemeIcon aria-hidden="true" className="size-6" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 mb-1.5">
                              <Badge variant="outline" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/90 py-0.5 px-2 rounded-md border-border/80 bg-muted/40">
                                {theme.domainLabel}
                              </Badge>
                            </div>
                            <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground line-clamp-2">
                              {canNavigate ? (
                                <Link
                                  className="rounded-sm underline-offset-4 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  prefetch={false}
                                  href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}
                                >
                                  {entry.title}
                                </Link>
                              ) : (
                                entry.title
                              )}
                            </h2>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Calendar className="size-3 text-muted-foreground/70" />
                              Cập nhật {new Date(entry.updatedAt).toLocaleDateString('vi-VN')}
                            </p>
                          </div>
                        </div>

                        {entry.status === 'ACTIVE' ? (
                          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-500/20">
                            <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Đang theo học
                          </span>
                        ) : (
                          <Badge variant="outline" className="shrink-0 text-xs font-semibold text-muted-foreground">
                            Đã lưu trữ
                          </Badge>
                        )}
                      </div>

                      {/* Progress Section */}
                      {view ? (
                        <div className="space-y-2.5 rounded-2xl border border-border/60 bg-muted/30 p-4 transition-colors group-hover:bg-muted/45" aria-label="Tiến độ lộ trình">
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-semibold text-foreground flex items-center gap-1.5">
                              <TrendingUp className="size-3.5 text-primary" />
                              Tiến độ phần bắt buộc
                            </span>
                            <span className="font-extrabold text-foreground text-sm tabular-nums">
                              {progress.percent === null ? (
                                <span className="text-xs font-medium text-muted-foreground">
                                  {view.summary.unresolvedRequiredChoices.length ? 'Chưa xác định' : 'Chưa có mục tiêu'}
                                </span>
                              ) : (
                                `${progress.percent}%`
                              )}
                            </span>
                          </div>

                          {progress.percent !== null && (
                            <div
                              className="h-2.5 overflow-hidden rounded-full bg-muted/80"
                              role="progressbar"
                              aria-label="Tiến độ phần bắt buộc"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={progress.percent}
                            >
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-primary to-blue-500 transition-all duration-500"
                                style={{ width: `${progress.percent}%` }}
                              />
                            </div>
                          )}

                          <div className="flex justify-between items-center text-[11px] text-muted-foreground pt-0.5">
                            <span className="font-medium">
                              {progress.total
                                ? `${progress.completed}/${progress.total} mục bắt buộc`
                                : view.summary.unresolvedRequiredChoices.length
                                ? 'Chọn tuyến để tính mục bắt buộc'
                                : 'Chưa có mục bắt buộc để tính tiến độ'}
                            </span>
                            <span>Khuyến nghị {view.summary.recommendedCompleted}/{view.summary.recommendedTotal} · Tùy chọn {view.summary.optionalCompleted}/{view.summary.optionalTotal}</span>
                          </div>

                          {/* Next Lesson Callout */}
                          {next && (
                            <div className="mt-1 flex items-center gap-2 rounded-xl bg-primary/[0.06] border border-primary/15 px-3 py-2 text-xs">
                              <PlayCircle className="size-3.5 text-primary shrink-0" aria-hidden="true" />
                              <span className="text-muted-foreground shrink-0 font-medium">Tiếp:</span>
                              <span className="font-semibold text-foreground truncate">{nextTitle}</span>
                            </div>
                          )}
                        </div>
                      ) : summaryFailures[entry.id] ? (
                        <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-xs text-destructive flex items-center justify-between">
                          <span>Không tải được tiến độ.</span>
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="h-auto p-0 text-xs font-semibold"
                            disabled={summaryLoading[entry.id]}
                            onClick={() => void retrySummary(entry)}
                          >
                            {summaryLoading[entry.id] ? 'Đang thử lại…' : 'Thử lại'}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground p-3">
                          <Clock className="size-3.5 animate-spin text-primary" />
                          <span>Đang tải tiến độ…</span>
                        </div>
                      )}

                      {/* Card Footer Actions */}
                      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3 border-t border-border/50">
                        {!canNavigate ? (
                          <Button type="button" size="sm" disabled aria-describedby="personal-draft-navigation-status" className="rounded-xl w-full">
                            Xử lý bản nháp trước
                          </Button>
                        ) : next ? (
                          <Button asChild size="sm" className="rounded-xl shadow-xs font-semibold flex-1 min-w-[140px] truncate bg-primary hover:bg-primary/90">
                            <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}/items/${encodeURIComponent(next.id)}`}>
                              <PlayCircle className="mr-1.5 size-4 shrink-0" aria-hidden="true" />
                              <span className="truncate">Học tiếp: {nextTitle}</span>
                              <ArrowRight aria-hidden="true" className="ml-1 size-3.5 shrink-0" />
                            </Link>
                          </Button>
                        ) : (
                          <Button asChild size="sm" className="rounded-xl shadow-xs font-semibold flex-1 bg-primary hover:bg-primary/90">
                            <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>
                              <Route className="mr-1.5 size-4" aria-hidden="true" />
                              {entry.status === 'ACTIVE' ? 'Mở sơ đồ học' : 'Xem lộ trình'}
                              <ArrowRight aria-hidden="true" className="ml-1 size-3.5" />
                            </Link>
                          </Button>
                        )}

                        {entry.status === 'ACTIVE' && canNavigate && (
                          <Button asChild variant="outline" size="sm" className="rounded-xl font-medium">
                            <Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>
                              <Route aria-hidden="true" className="mr-1 size-3.5 text-muted-foreground" />
                              Sơ đồ
                            </Link>
                          </Button>
                        )}

                        {entry.status === 'ACTIVE' && canNavigate && (
                          <Button type="button" variant="outline" size="sm" className="rounded-xl font-medium" disabled={actionBusy} onClick={() => startRename(entry)}>
                            <Pencil aria-hidden="true" className="mr-1 size-3.5 text-muted-foreground" />
                            Đổi tên
                          </Button>
                        )}

                        {entry.status === 'ACTIVE' ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted"
                            disabled={actionBusy}
                            title="Lưu trữ lộ trình này"
                            onClick={() => void lifecycle(entry, 'archive')}
                          >
                            <Archive aria-hidden="true" className="size-3.5" />
                            <span className="sr-only">Lưu trữ</span>
                          </Button>
                        ) : (
                          <Button type="button" variant="outline" size="sm" className="rounded-xl font-medium" disabled={actionBusy} onClick={() => void lifecycle(entry, 'restore')}>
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
        </div>
      )}
      {!scopeLoading && total > 50 && (
        <nav aria-label="Trang lộ trình" className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" disabled={page <= 1} onClick={() => changeScope(status, Math.max(1, page - 1))}>
            Trang trước
          </Button>
          <p className="text-sm text-muted-foreground">
            Trang {page} / {Math.ceil(total / 50)}
          </p>
          <Button type="button" variant="outline" disabled={page >= Math.ceil(total / 50)} onClick={() => changeScope(status, Math.min(Math.ceil(total / 50), page + 1))}>
            Trang sau
          </Button>
        </nav>
      )}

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
                onChange={(e) => { setRenameTitle(e.target.value); setRenameSuggestion(null); }}
                placeholder="Nhập tên lộ trình"
              />
              {hasPersonalRoadmapTitleConflict(renameTitle, entries, renamingEntry?.id) && (
                <div className="flex items-center justify-between text-xs text-amber-800 bg-amber-50 rounded-lg p-2 border border-amber-200">
                  <span>Tên này đã trùng với lộ trình khác đang theo học.</span>
                  <button
                    type="button"
                    className="font-semibold underline hover:text-amber-950 ml-2"
                    onClick={() => { if (actorId && renamingEntry) void suggestOwnerPersonalRoadmapTitle(renameTitle, actorId).then(setRenameTitle); }}
                  >
                    Dùng gợi ý
                  </button>
                </div>
              )}
            </div>
            {renameError && (
              <p role="alert" className="text-xs text-destructive rounded-lg bg-destructive/10 p-2.5">{renameError}</p>
            )}
            {renameSuggestion && <Button type="button" variant="outline" size="sm" onClick={() => { setRenameTitle(renameSuggestion); setRenameSuggestion(null); setRenameError(''); }}>Dùng tên gợi ý: {renameSuggestion}</Button>}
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
                onChange={(e) => { setRestoreNewTitle(e.target.value); setRestoreSuggestion(null); }}
                placeholder="Nhập tên mới để khôi phục"
              />
              {restoreConflictActiveTitles.some((t) => normalizePersonalRoadmapTitle(t) === normalizePersonalRoadmapTitle(restoreNewTitle)) && (
                <div className="flex items-center justify-between text-xs text-amber-800 bg-amber-50 rounded-lg p-2 border border-amber-200">
                  <span>Tên này cũng đang được dùng.</span>
                  <button
                    type="button"
                    className="font-semibold underline hover:text-amber-950 ml-2"
                    onClick={() => { if (actorId && restoreConflictEntry) void suggestOwnerPersonalRoadmapTitle(restoreConflictEntry.title, actorId).then(setRestoreNewTitle); }}
                  >
                    Dùng tên gợi ý
                  </button>
                </div>
              )}
            </div>
            {restoreError && (
              <p role="alert" className="text-xs text-destructive rounded-lg bg-destructive/10 p-2.5">{restoreError}</p>
            )}
            {restoreSuggestion && <Button type="button" variant="outline" size="sm" onClick={() => { setRestoreNewTitle(restoreSuggestion); setRestoreSuggestion(null); setRestoreError(''); }}>Dùng tên gợi ý: {restoreSuggestion}</Button>}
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
