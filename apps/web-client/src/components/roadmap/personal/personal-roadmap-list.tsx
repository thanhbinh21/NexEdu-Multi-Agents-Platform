'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ArrowRight, BookOpenCheck, CircleHelp, Plus, RotateCcw, Route } from 'lucide-react';
import type { ApiResponse, PersonalRoadmapListEntry, PersonalRoadmapListResult, PersonalRoadmapView } from '@lms/types';
import { personalRoadmapNextPlacement } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { PageHeader } from '@/components/ui/page-header';
import { personalApi } from './personal-client';
import { usePersonalActorId, usePersonalDraft } from './personal-draft-provider';
import { useAppSelector } from '@/lib/redux/hooks';
import { personalSnapshotDirty } from './personal-draft-state';
import { useHydrated } from '@/hooks/use-hydrated';
import { getTechTheme } from '../roadmap-tech-theme';

const PERSONAL_SUMMARY_CONCURRENCY = 5;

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
  const hasHeldDraft = pendingCreate || !!draft.state.planId && (draft.state.pending !== null || personalSnapshotDirty(draft.state));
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
  const listRequestSequence = useRef(0);
  const lifecycleSequence = useRef(0);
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
    if (!result.success) { if (result.code >= 400 && result.code < 500) setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; }); setActionError(result.message); return; }
    setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; });
    await refresh();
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
          />
          {guestState}
        </div>
      );
    }
    return (
      <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
        <PublicPageHeader title="Lộ trình của tôi" description="Đăng nhập để xem, lưu và tiếp tục các lộ trình riêng." />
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
      actions={
        hasHeldDraft ? (
          <Button type="button" disabled>
            <Plus aria-hidden="true" />Xử lý yêu cầu đang chờ
          </Button>
        ) : (
          <Button asChild className="rounded-xl font-bold shadow-xs">
            <Link prefetch={false} href="/my-roadmaps/new">
              <Plus aria-hidden="true" />Chọn theo học
            </Link>
          </Button>
        )
      }
    />
  ) : (
    <PublicPageHeader
      title="Lộ trình của tôi"
      description="Các roadmap bạn đã chọn theo học. Lượt xem roadmap chuẩn gần đây vẫn nằm trong lịch sử học riêng."
      actions={
        hasHeldDraft ? (
          <Button type="button" disabled>
            <Plus aria-hidden="true" />Xử lý yêu cầu đang chờ
          </Button>
        ) : (
          <Button asChild>
            <Link prefetch={false} href="/my-roadmaps/new">
              <Plus aria-hidden="true" />Chọn theo học
            </Link>
          </Button>
        )
      }
    />
  );

  const mainContent = (
    <>
      {pageHeader}
      {hasHeldDraft && <aside id="personal-draft-navigation-status" role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950"><span>{pendingCreate ? 'Một yêu cầu tạo chưa được xác nhận; hãy thử lại cùng yêu cầu trước khi tạo lộ trình khác.' : 'Bạn còn bản nháp hoặc yêu cầu lưu đang chờ ở một lộ trình. Hãy xử lý trước khi mở lộ trình khác.'}</span><Button asChild variant="outline"><Link prefetch={false} href={pendingCreate ? '/my-roadmaps/new' : `/my-roadmaps/${encodeURIComponent(draft.state.planId!)}`}>{pendingCreate ? 'Mở yêu cầu tạo đang chờ' : 'Mở lộ trình đang giữ bản nháp'}</Link></Button></aside>}
      <div className="flex flex-wrap gap-2" aria-label="Lọc lộ trình">
        <Button type="button" variant={status === 'ACTIVE' ? 'default' : 'outline'} aria-pressed={status === 'ACTIVE'} onClick={() => changeScope('ACTIVE', 1)}>Đã chọn theo học</Button>
        <Button type="button" variant={status === 'ARCHIVED' ? 'default' : 'outline'} aria-pressed={status === 'ARCHIVED'} onClick={() => changeScope('ARCHIVED', 1)}><Archive aria-hidden="true" />Đã lưu trữ</Button>
      </div>
      {error && visibleEntries.length > 0 && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">Không làm mới được danh sách: {error} <Button type="button" variant="link" onClick={() => void refresh()}>Thử lại</Button></p>}
      {actionError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{actionError}</p>}
      {scopeLoading && visibleEntries.length === 0 ? <PublicState variant="loading" title="Đang tải roadmap đã theo dõi" /> : error && visibleEntries.length === 0 ? <PublicState variant="error" title="Không tải được roadmap" description={error} action={<Button onClick={() => void refresh()}>Thử lại</Button>} /> : visibleEntries.length === 0 ? <PublicState icon={Route} title={status === 'ACTIVE' ? 'Chưa theo dõi roadmap nào' : 'Chưa có lộ trình lưu trữ'} description={status === 'ACTIVE' ? 'Chọn roadmap chuẩn để theo dõi. Chỉ roadmap đã lưu mới xuất hiện trong danh sách này.' : 'Roadmap đã lưu trữ sẽ xuất hiện ở đây.'} action={status === 'ACTIVE' ? <div className="flex flex-wrap justify-center gap-3"><Button asChild><Link prefetch={false} href="/my-roadmaps/new"><Plus aria-hidden="true" />Chọn roadmap để theo dõi</Link></Button><Button asChild variant="outline"><Link href={isWorkspace ? '/dashboard/roadmaps' : '/roadmaps'}>Khám phá roadmap chuẩn<ArrowRight aria-hidden="true" /></Link></Button></div> : undefined} /> : <div className="grid gap-4 sm:grid-cols-2">
        {visibleEntries.map((entry) => <Card key={entry.id} className="glass-panel">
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
              return <>
                <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><span className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl ${theme.iconStyles}`}><ThemeIcon aria-hidden="true" className="size-5" /></span><div className="min-w-0"><h2 className="text-lg font-bold">{canNavigate ? <Link className="rounded-sm underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>{entry.title}</Link> : entry.title}</h2><p className="mt-1 text-sm text-muted-foreground">Cập nhật {new Date(entry.updatedAt).toLocaleDateString('vi-VN')}</p></div></div><Badge variant={entry.status === 'ACTIVE' ? 'secondary' : 'outline'}>{entry.status === 'ACTIVE' ? 'Đã chọn theo học' : 'Đã lưu trữ'}</Badge></div>
                {view ? <div className="space-y-2" aria-label="Tiến độ lộ trình"><div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">Tiến độ phần bắt buộc</span><strong>{view.summary.percent === null ? 'Chưa xác định' : `${view.summary.percent}%`}</strong></div>{view.summary.percent !== null && <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Tiến độ phần bắt buộc" aria-valuemin={0} aria-valuemax={100} aria-valuenow={view.summary.percent}><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${view.summary.percent}%` }} /></div>}<p className="text-sm text-muted-foreground">Đã hoàn thành {view.summary.requiredCompleted + view.summary.recommendedCompleted + view.summary.optionalCompleted}/{view.summary.requiredTotal + view.summary.recommendedTotal + view.summary.optionalTotal} mục</p>{view.summary.unresolvedRequiredChoices.length > 0 && <p className="text-xs text-muted-foreground">Chọn nhánh để tính tiến độ phần bắt buộc.</p>}</div> : summaryFailures[entry.id] ? <p className="text-sm text-destructive">Không tải được tiến độ. <Button type="button" variant="link" disabled={summaryLoading[entry.id]} onClick={() => void retrySummary(entry)}>{summaryLoading[entry.id] ? 'Đang thử lại…' : 'Thử lại'}</Button></p> : <p className="text-sm text-muted-foreground">Đang tải tiến độ…</p>}
                <div className="mt-auto flex flex-wrap gap-2">{!canNavigate ? <Button type="button" disabled aria-describedby="personal-draft-navigation-status">Xử lý bản nháp trước</Button> : next ? <Button asChild className="min-w-0 max-w-full whitespace-normal"><Link prefetch={false} className="min-w-0 max-w-full" href={`/my-roadmaps/${encodeURIComponent(entry.id)}/items/${encodeURIComponent(next.id)}`}><span className="min-w-0 max-w-full flex-1 truncate">Tiếp tục: {nextTitle}</span><ArrowRight aria-hidden="true" /></Link></Button> : <Button asChild><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>{entry.status === 'ACTIVE' ? 'Mở roadmap' : 'Xem roadmap'}<ArrowRight aria-hidden="true" /></Link></Button>}{entry.status === 'ACTIVE' && <>{canNavigate ? <><Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}?tab=questions`}><CircleHelp aria-hidden="true" />Ôn câu hỏi</Link></Button><Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}?tab=knowledge`}><BookOpenCheck aria-hidden="true" />Ôn kiến thức</Link></Button></> : <Button type="button" variant="outline" disabled aria-describedby="personal-draft-navigation-status">Ôn tập sau khi xử lý nháp</Button>}</>}{entry.status === 'ACTIVE' ? <Button type="button" variant="ghost" disabled={actionBusy} onClick={() => void lifecycle(entry, 'archive')}><Archive aria-hidden="true" />Lưu trữ</Button> : <Button type="button" variant="outline" disabled={actionBusy} onClick={() => void lifecycle(entry, 'restore')}><RotateCcw aria-hidden="true" />Khôi phục</Button>}</div>
              </>;
            })()}
          </CardContent>
        </Card>)}
      </div>}
      {!scopeLoading && total > 50 && <nav aria-label="Trang lộ trình" className="flex items-center justify-between gap-3"><Button type="button" variant="outline" disabled={page <= 1} onClick={() => changeScope(status, Math.max(1, page - 1))}>Trang trước</Button><p className="text-sm text-muted-foreground">Trang {page} / {Math.ceil(total / 50)}</p><Button type="button" variant="outline" disabled={page >= Math.ceil(total / 50)} onClick={() => changeScope(status, Math.min(Math.ceil(total / 50), page + 1))}>Trang sau</Button></nav>}
    </>
  );

  if (isWorkspace) {
    return <div className="space-y-6">{mainContent}</div>;
  }

  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">{mainContent}</PublicPageShell>;
}
