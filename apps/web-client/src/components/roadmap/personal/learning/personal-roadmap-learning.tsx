'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, CircleHelp, List, Network, Pencil, Route } from 'lucide-react';
import type { PersonalRoadmapCommandAck, PersonalRoadmapProgressInput, PersonalRoadmapView, RoadmapDataset } from '@lms/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { RoadmapGraph } from '../../reader/roadmap-graph';
import { RoadmapSections } from '../../reader/roadmap-sections';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import { PersonalContinue } from './personal-continue';
import { PersonalRoadmapWarnings, PersonalStageProgress } from './personal-learning-summary';
import { PersonalReviewContent } from './personal-review-content';
import { learningStatusLabels, personalItemHref, personalItemId, personalLearningPresentation } from './personal-learning';
import { newPersonalCommandId, personalApi } from '../personal-client';
import { usePersonalActorId, usePersonalDraft } from '../editor/personal-draft-provider';
import { discardPersonalDraft, loadPersonalBase, personalSnapshotDirty, retryPersonalCommand } from '../editor/personal-draft-state';
import { Select } from '@/components/ui/select';

export function PersonalRoadmapLearning(props: { planId: string; dataset: RoadmapDataset | null }) {
  const actorId = usePersonalActorId();
  return <PersonalLearningPage key={`${actorId ?? 'guest'}:${props.planId}`} actorId={actorId} {...props} />;
}

function PersonalLearningPage({ planId, dataset, actorId }: { planId: string; dataset: RoadmapDataset | null; actorId: string | null }) {
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const authLoading = useAppSelector(state => state.auth.isLoading);
  const draft = usePersonalDraft();
  const loadDraft = draft.load;
  const [view, setView] = useState<PersonalRoadmapView | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pendingChoice, setPendingChoice] = useState<PersonalRoadmapProgressInput | null>(null);
  const [mustRefresh, setMustRefresh] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const active = useRef(true);
  const sequence = useRef(0);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const refresh = useCallback(async () => {
    if (!actorId) { setLoading(false); return false; }
    const request = ++sequence.current;
    const result = await personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId);
    if (!active.current || request !== sequence.current) return false;
    if (result.success && result.data) { setView(result.data); loadDraft(result.data); setError(''); setMustRefresh(false); }
    else setError('Hãy kiểm tra quyền truy cập hoặc thử tải lại.');
    setLoading(false);
    return !!result.success && !!result.data;
  }, [actorId, loadDraft, planId]);
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    const hint = (event: Event) => {
      const detail = (event as CustomEvent<{ planId: string; kind?: string }>).detail;
      if (detail.kind === 'progress' || detail.planId === planId) void refresh();
    };
    const focus = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('personal-roadmap-refresh-hint', hint);
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', focus);
    return () => { window.clearTimeout(timer); window.removeEventListener('personal-roadmap-refresh-hint', hint); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus); };
  }, [refresh, planId]);
  const presentation = useMemo(() => view ? personalLearningPresentation(view, dataset) : null, [view, dataset]);
  const held = draft.state.planId === planId && (!!draft.state.pending || personalSnapshotDirty(draft.state));
  const otherHeld = draft.state.planId !== planId && (!!draft.state.pending || personalSnapshotDirty(draft.state));
  const tab = params.get('tab') === 'questions' ? 'questions' : params.get('tab') === 'knowledge' ? 'knowledge' : 'learn';
  const isGraph = params.get('view') !== 'sections';
  function navigate(changes: Record<string, string | null>) {
    const query = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) { if (value === null) query.delete(key); else query.set(key, value); }
    router.push(`/my-roadmaps/${encodeURIComponent(planId)}${query.size ? `?${query}` : ''}`, { scroll: false });
  }
  async function choose(choiceId?: string, candidateId?: string) {
    if (!view || !actorId || busy || held || otherHeld || mustRefresh || view.status !== 'ACTIVE') return;
    const body = pendingChoice ?? { commandId: newPersonalCommandId(), expectedPlanRevision: view.revision, expectedProgressRevision: view.progress.progressRevision, choiceChanges: { [choiceId!]: candidateId || null } };
    setPendingChoice(body); setBusy(true); setMessage('');
    const result = await personalApi<PersonalRoadmapCommandAck>(`/api/my-roadmaps/${encodeURIComponent(planId)}/progress`, { method: 'PUT', body: JSON.stringify(body) }, actorId);
    if (!active.current) return;
    if (result.success || result.code >= 400 && result.code < 500) {
      setPendingChoice(null);
      setMustRefresh(true);
      const refreshed = await refresh();
      if (!active.current) return;
      setMessage(result.success ? refreshed ? 'Đã lưu tuyến học.' : 'Đã lưu nhưng chưa tải được trạng thái mới. Thử tải lại trước khi đổi tuyến.' : 'Chưa lưu được tuyến học. Hãy kiểm tra rồi thử lại.');
    } else setMessage('Chưa xác nhận kết quả. Thử lại cùng yêu cầu trước khi đổi tuyến khác.');
    setBusy(false);
  }
  async function resolveDraft() {
    if (!actorId || !held || busy) return;
    const state = draft.state;
    // Retry only the exact previously submitted command; old unsaved drafts stay recoverable.
    const command = retryPersonalCommand(state);
    if (!command) return;
    draft.start(command); setBusy(true);
    const result = await personalApi<PersonalRoadmapCommandAck>(command.path, { method: command.method, body: JSON.stringify(command.body) }, actorId);
    if (!active.current) return;
    if (result.success && result.data) { draft.acknowledge(command.commandId, result.data.revision); await refresh(); }
    else if (result.code >= 400 && result.code < 500) { draft.reject(command.commandId, 'Chưa lưu được lộ trình. Bản nháp vẫn được giữ để bạn kiểm tra.'); await refresh(); }
    setMessage(result.success && result.data ? 'Đã xác nhận lưu lộ trình.' : 'Chưa xác nhận được lần lưu. Hãy kiểm tra lộ trình rồi thử lại.');
    setBusy(false);
  }
  if (!hydrated || authLoading || loading && actorId) return <PublicPageShell mainClassName="py-6"><PublicState variant="loading" title="Đang mở lộ trình học" /></PublicPageShell>;
  if (!actorId) return <PublicPageShell mainClassName="py-6"><PublicState title="Đăng nhập để tiếp tục" action={<Button asChild><Link href={`/login?returnTo=${encodeURIComponent(`/my-roadmaps/${planId}`)}`}>Đăng nhập</Link></Button>} /></PublicPageShell>;
  if (!view || !presentation) return <PublicPageShell mainClassName="py-6"><PublicState variant="error" title="Không mở được lộ trình" description={error} action={<Button onClick={() => void refresh()}>Thử lại</Button>} /></PublicPageShell>;
  const itemHref = (id: string) => personalItemHref(view.id, view.document.placements.find(p => personalItemId(p) === id)!.id);
  const open = () => {}; // Native links retain Reader routes, modified click and browser Back/Forward.
  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
    <PublicPageHeader title={view.title} description="Học theo lộ trình, ôn câu hỏi và đọc lại kiến thức trọng tâm." actions={<div className="flex flex-wrap gap-2">{view.status === 'ACTIVE' && <Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/operator?${new URLSearchParams({ contextKind: 'MY_ROADMAP', id: planId, returnTo: `/my-roadmaps/${encodeURIComponent(planId)}` })}`}><BookOpen aria-hidden="true" />Hỏi AI về lộ trình</Link></Button>}{view.status === 'ACTIVE' && <Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(planId)}?edit=1`}><Pencil aria-hidden="true" />Tùy chỉnh lộ trình</Link></Button>}<Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps"><ArrowLeft aria-hidden="true" />Lộ trình của tôi</Link></Button></div>} />
    {view.status === 'ARCHIVED' && <p role="status" className="rounded-xl bg-muted p-4 text-sm">Lộ trình đã lưu trữ. Nội dung và lịch sử vẫn được giữ; khôi phục từ danh sách để lưu tiến độ.</p>}
    {held && <aside className="space-y-3 rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950"><p>Bản nháp cũ được giữ riêng. Giao diện học bên dưới dùng cấu trúc đã lưu. Tải bản sao trước khi bỏ bản nháp nếu muốn giữ thay đổi chưa lưu.</p><div className="flex flex-wrap gap-2">{draft.state.pending && <Button variant="outline" disabled={busy} onClick={() => void resolveDraft()}>Thử lại yêu cầu đang chờ</Button>}<Button variant="outline" onClick={() => { const url = URL.createObjectURL(new Blob([JSON.stringify(draft.state.draft, null, 2)], { type: 'application/json' })); const link = document.createElement('a'); link.href = url; link.download = `nexedu-draft-${planId}.json`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }}>Tải bản sao bản nháp</Button><Button variant="ghost" disabled={busy || !!draft.state.pending} onClick={() => setDiscardOpen(true)}>Bỏ bản nháp cũ</Button></div></aside>}
    {otherHeld && <p role="status" className="rounded-xl bg-muted p-4 text-sm">Bản nháp ở lộ trình khác vẫn được giữ. <Link className="text-primary underline" href={`/my-roadmaps/${draft.state.planId}`}>Xử lý bản nháp</Link> trước khi đổi tuyến học.</p>}
    {error && <p role="alert" className="rounded-xl bg-muted p-4 text-sm">Chưa tải được trạng thái mới: {error} <Button variant="outline" size="sm" onClick={() => void refresh()}>Thử tải lại</Button></p>}
    <PersonalContinue view={view} />
    <PersonalStageProgress view={view} />
    <PersonalRoadmapWarnings document={view.document} warnings={view.warnings} items={dataset?.items ?? []} />
    {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
    <nav aria-label="Học và ôn tập" className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl border border-border/70 bg-card/70 shadow-2xs backdrop-blur-xs w-fit">{([{ id: 'learn', title: 'Tiếp tục học', icon: Route }, { id: 'questions', title: 'Ôn tập câu hỏi', icon: CircleHelp }, { id: 'knowledge', title: 'Kiến thức trọng tâm', icon: BookOpen }] as const).map(action => <Button key={action.id} variant={tab === action.id ? 'default' : 'ghost'} size="sm" aria-pressed={tab === action.id} className={`rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ${tab === action.id ? 'shadow-xs' : 'text-muted-foreground hover:text-foreground'}`} onClick={() => navigate({ tab: action.id === 'learn' ? null : action.id, node: null })}><action.icon aria-hidden="true" className="size-4 mr-1.5" />{action.title}</Button>)}</nav>
    {tab === 'learn' ? <>
      {!!view.document.choiceSets.length && <section aria-label="Tuyến học" className="space-y-4 rounded-2xl border border-border/80 bg-card/80 p-5 shadow-2xs backdrop-blur-xs"><div className="flex items-center gap-2"><Route className="size-4.5 text-primary" /><h2 className="font-bold text-foreground">Chọn tuyến học</h2></div><div className="grid gap-3.5 sm:grid-cols-2">{view.document.choiceSets.map(choice => <label key={choice.id} className="grid gap-2 text-sm font-semibold text-foreground">{choice.title}<Select aria-label={choice.title} value={view.progress.selectedChoices[choice.id] ?? ''} disabled={busy || !!pendingChoice || mustRefresh || held || otherHeld || view.status !== 'ACTIVE'} onChange={event => void choose(choice.id, event.target.value)} className="min-h-11 min-w-0 rounded-xl border border-border bg-background px-3 font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shadow-2xs"><option value="" disabled={choice.required}>{choice.required ? 'Chọn một tuyến để xác định tiến độ' : 'Chưa chọn tuyến'}</option>{choice.candidates.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.kind === 'BRANCH' ? view.document.branches.find(b => b.id === candidate.branchId)?.title ?? candidate.id : presentation.labels[personalItemId(view.document.placements.find(p => p.id === candidate.placementId)!)]}</option>)}</Select></label>)}</div>{pendingChoice && <Button disabled={busy} variant="outline" className="rounded-xl font-semibold" onClick={() => void choose()}>Thử lại cùng yêu cầu</Button>}</section>}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-1.5 p-1 rounded-xl border border-border/70 bg-card/60 shadow-2xs" role="group" aria-label="Cách xem lộ trình">
          <Button variant={isGraph ? 'default' : 'ghost'} size="sm" aria-pressed={isGraph} onClick={() => navigate({ view: null })} className={`rounded-lg text-xs font-semibold ${isGraph ? 'shadow-2xs' : 'text-muted-foreground hover:text-foreground'}`}>
            <Network aria-hidden="true" className="mr-1.5 size-3.5" />
            Sơ đồ lộ trình
          </Button>
          <Button variant={!isGraph ? 'default' : 'ghost'} size="sm" aria-pressed={!isGraph} onClick={() => navigate({ view: 'sections' })} className={`rounded-lg text-xs font-semibold ${!isGraph ? 'shadow-2xs' : 'text-muted-foreground hover:text-foreground'}`}>
            <List aria-hidden="true" className="mr-1.5 size-3.5" />
            Theo phần
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/50 bg-background/60 px-2 py-1"><span className="size-2 rounded-full bg-emerald-500 shadow-xs" /> {learningStatusLabels.COMPLETED}</span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/50 bg-background/60 px-2 py-1"><span className="size-2 rounded-full bg-primary shadow-xs" /> {learningStatusLabels.LEARNING}</span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/50 bg-background/60 px-2 py-1"><span className="size-2 rounded-full bg-muted-foreground/40" /> {learningStatusLabels.NOT_STARTED}</span>
        </div>
      </div>
      {!view.document.placements.length ? <PublicState title="Lộ trình cũ chưa có mục học" description="Dữ liệu cũ được giữ. Chọn Roadmap hệ thống để bắt đầu học." action={<Button asChild><Link href="/my-roadmaps/new">Chọn theo học</Link></Button>} /> : isGraph ? <RoadmapGraph {...presentation} items={dataset?.items ?? []} itemLabels={presentation.labels} statusLabels={learningStatusLabels} itemHref={itemHref} choices={view.progress.selectedChoices} activeItem={presentation.progress.cursorItemId} onOpen={open} /> : <RoadmapSections {...presentation} items={dataset?.items ?? []} itemLabels={presentation.labels} statusLabels={learningStatusLabels} itemHref={itemHref} onOpen={open} />}
    </> : !dataset ? <PublicState variant="error" title="Chưa tải được nội dung ôn tập" description="Tiến độ được giữ. Tải lại nội dung đã publish để ôn tập." action={<Button onClick={() => router.refresh()}>Thử tải lại nội dung</Button>} /> : <PersonalReviewContent key={`${tab}:${params.get('node') ?? ''}`} actorId={actorId} view={view} items={dataset.items} mode={tab} initialNode={params.get('node') ?? undefined} />}
    <ConfirmDialog isOpen={discardOpen} onClose={() => setDiscardOpen(false)} title="Bỏ bản nháp chưa lưu?" message="Cấu trúc đã lưu và tiến độ học được giữ nguyên. Thay đổi chưa lưu sẽ bị bỏ; hãy tải bản sao nếu muốn giữ lại." confirmLabel="Bỏ bản nháp" onConfirm={() => { draft.replace(loadPersonalBase(discardPersonalDraft(draft.state), actorId, view)); setDiscardOpen(false); }} />
  </PublicPageShell>;
}
