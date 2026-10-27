'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CircleHelp, ExternalLink, StickyNote } from 'lucide-react';
import type { PersonalProgressView, PersonalRoadmapCommandAck, PersonalRoadmapItemView, PersonalRoadmapView } from '@lms/types';
import { getCreatorResourceCardsAction } from '@/app/actions/creator-course';
import { Button } from '@/components/ui/button';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { RoadmapItemContent } from '@/components/roadmap/reader/roadmap-item-content';
import { PersonalProgressControls } from './personal-progress-controls';
import { personalApi, newPersonalCommandId } from '../personal-client';
import { usePersonalActorId, usePersonalDraft } from '../editor/personal-draft-provider';
import { personalSnapshotDirty, type PersonalPendingCommand } from '../editor/personal-draft-state';
import { togglePersonalResourceSelection } from '../editor/personal-document-edit';
import { personalItemHref, personalSelectedPlacements } from './personal-learning';
import { UnsupportedSkillInfo } from './unsupported-skill-info';
import { parseUnsupportedRelinkRecovery, unsupportedRelinkStorageKey } from './unsupported-skill-info-utils';

export function PersonalRoadmapReader({ planId, placementId }: { planId: string; placementId: string }) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapReaderPage key={`${actorId ?? 'guest'}:${planId}:${placementId}`} planId={planId} placementId={placementId} />;
}

function PersonalRoadmapReaderPage({ planId, placementId }: { planId: string; placementId: string }) {
  const router = useRouter();
  const actorId = usePersonalActorId();
  const draft = usePersonalDraft();
  const loadDraft = draft.load;
  const actorRef = useRef(actorId);
  const activeRef = useRef(true);
  const loadedRef = useRef(false);
  const refreshSequence = useRef(0);
  const focusRefreshAt = useRef(0);
  useEffect(() => { activeRef.current = true; actorRef.current = actorId; return () => { activeRef.current = false; }; }, [actorId]);
  const [plan, setPlan] = useState<PersonalRoadmapView | null>(null);
  const [itemView, setItemView] = useState<PersonalRoadmapItemView | null>(null);
  const [progress, setProgress] = useState<PersonalProgressView | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingSelectionId, setSavingSelectionId] = useState<string | null>(null);
  const [selectionMessage, setSelectionMessage] = useState('');
  const [selectionCommand, setSelectionCommand] = useState<{ resourceId: string; command: PersonalPendingCommand } | null>(null);
  const inFlightRefresh = useRef<Promise<boolean> | null>(null);
  const refresh = useCallback(async (preserveLoadedContent = false): Promise<boolean> => {
    if (inFlightRefresh.current) return inFlightRefresh.current;
    const task = (async (): Promise<boolean> => {
      const sequence = ++refreshSequence.current;
      if (!actorId) { setError('Đăng nhập để mở mục trong lộ trình riêng.'); setLoading(false); return false; }
      const alreadyLoaded = loadedRef.current;
      setError('');
      if (!alreadyLoaded) setLoading(true);
      const [planResult, itemResult, progressResult] = await Promise.all([
        personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId),
        personalApi<PersonalRoadmapItemView>(`/api/my-roadmaps/${encodeURIComponent(planId)}/items/${encodeURIComponent(placementId)}`, undefined, actorId),
        personalApi<PersonalProgressView>(`/api/my-roadmaps/${encodeURIComponent(planId)}/progress`, undefined, actorId),
      ]);
      if (!activeRef.current || actorRef.current !== actorId) return false;
      if (sequence !== refreshSequence.current) {
        return Boolean(planResult.success && itemResult.success && progressResult.success);
      }
      if (planResult.success && planResult.data && !itemResult.success && typeof window !== 'undefined') {
        const scope = { actorId, planId, sourcePlacementId: placementId };
        const key = unsupportedRelinkStorageKey(scope.actorId, scope.planId, scope.sourcePlacementId);
        let recovery: ReturnType<typeof parseUnsupportedRelinkRecovery> = null;
        try { recovery = parseUnsupportedRelinkRecovery(window.sessionStorage.getItem(key), scope); } catch { /* session storage is optional */ }
        const target = recovery && planResult.data.document.placements.find(placement => {
          const ref = placement.ref;
          return placement.id === recovery.command.newPlacementId && ref.kind === 'CANONICAL'
            && recovery.command.body.document.placements.some(p => p.id === placement.id && p.ref.kind === 'CANONICAL' && p.ref.itemId === ref.itemId);
        });
        if (target && recovery) {
          try { window.sessionStorage.removeItem(key); } catch { /* best effort */ }
          setPlan(planResult.data); loadDraft(planResult.data);
          setError(''); setLoading(false); loadedRef.current = true;
          router.replace(`/my-roadmaps/${encodeURIComponent(planId)}/items/${encodeURIComponent(target.id)}`);
          return true;
        }
      }
      const failure = [planResult, itemResult, progressResult].find((result) => !result.success || !result.data);
      if (failure) { if (!preserveLoadedContent || !alreadyLoaded) setError(failure.message); setLoading(false); return false; }
      setPlan(planResult.data!); loadDraft(planResult.data!);
      setItemView(itemResult.data!);
      setProgress(progressResult.data!);
      loadedRef.current = true;
      setError('');
      setLoading(false);
      return true;
    })();
    inFlightRefresh.current = task;
    try {
      return await task;
    } finally {
      if (inFlightRefresh.current === task) inFlightRefresh.current = null;
    }
  }, [actorId, loadDraft, planId, placementId, router]);
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    const hint = (event: Event) => {
      const detail = (event as CustomEvent<{ planId: string; kind?: string }>).detail;
      if (detail.kind === 'progress' || detail.planId === planId) void refresh(true);
    };
    const focus = () => {
      if (document.visibilityState !== 'visible' || Date.now() - focusRefreshAt.current < 1000) return;
      focusRefreshAt.current = Date.now();
      void refresh(true);
    };
    window.addEventListener('personal-roadmap-refresh-hint', hint);
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', focus);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('personal-roadmap-refresh-hint', hint);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [planId, refresh]);

  async function toggleSelection(resourceId: string) {
    if (!actorId || !plan || plan.status === 'ARCHIVED' || savingSelectionId) return;
    if (!selectionCommand && (personalSnapshotDirty(draft.state) || draft.state.pending || draft.state.pendingCreate)) {
      setSelectionMessage('Lưu hoặc xử lý bản nháp trong lộ trình trước khi lưu tài nguyên.'); return;
    }
    if (selectionCommand && selectionCommand.resourceId !== resourceId) {
      setSelectionMessage('Thử lại đúng tài nguyên đang chờ xác nhận trước khi đổi lựa chọn khác.'); return;
    }
    setSavingSelectionId(resourceId); setSelectionMessage('');
    try {
      let pending = selectionCommand;
      if (!pending) {
        const existing = plan.document.resourceSelections?.find(value => value.placementId === placementId && value.resourceId === resourceId);
        const card = existing ? null : (await getCreatorResourceCardsAction([resourceId]))[0];
        if (!activeRef.current || actorRef.current !== actorId) return;
        if (!existing && !card?.resource) { setSelectionMessage('Chưa xác minh được tài nguyên. Thử lại.'); return; }
        const selection = existing ?? { id: newPersonalCommandId(), placementId, resourceId, courseId: card!.resource!.courseId, selector: card!.resource!.selector };
        const document = togglePersonalResourceSelection(plan.document, selection);
        const commandId = newPersonalCommandId();
        pending = { resourceId, command: { commandId, method: 'PUT', path: `/api/my-roadmaps/${encodeURIComponent(planId)}`, body: { commandId, expectedRevision: plan.revision, title: plan.title, document } } };
        setSelectionCommand(pending); draft.start(pending.command);
      }
      const result = await personalApi<PersonalRoadmapCommandAck>(pending.command.path, { method: 'PUT', body: JSON.stringify(pending.command.body) }, actorId);
      if (!activeRef.current || actorRef.current !== actorId) return;
      if (result.success && result.data) {
        draft.acknowledge(pending.command.commandId, result.data.revision);
        setSelectionCommand(null);
        const next = { ...plan, revision: result.data.revision, document: (pending.command.body as { document: PersonalRoadmapView['document'] }).document };
        setPlan(next); loadDraft(next);
        setSelectionMessage('Đã xác nhận lưu lựa chọn tài nguyên.');
        await refresh(true);
      } else if (result.code >= 400 && result.code < 500) {
        draft.reject(pending.command.commandId, result.message); setSelectionCommand(null);
        setSelectionMessage(result.code === 409 ? 'Lộ trình đã đổi. Tải lại trạng thái rồi chọn lại tài nguyên.' : result.message);
        if (result.code === 409) await refresh(true);
      } else setSelectionMessage('Kết quả chưa xác nhận. Chọn lại cùng tài nguyên để thử lại đúng yêu cầu.');
    } catch { setSelectionMessage('Kết nối bị gián đoạn. Chọn lại cùng tài nguyên để thử lại.'); }
    finally { if (activeRef.current && actorRef.current === actorId) setSavingSelectionId(null); }
  }

  if (loading) return <PublicPageShell mainClassName="py-6"><PublicState variant="loading" title="Đang mở mục học" /></PublicPageShell>;
  if (!plan || !itemView || !progress) return <PublicPageShell mainClassName="py-6"><PublicState variant="error" title="Không mở được mục học" description={error || 'Mục không khả dụng.'} action={<Button onClick={() => void refresh()}>Thử lại</Button>} /></PublicPageShell>;
  const placement = plan.document.placements.find((item) => item.id === placementId);
  const privateItem = itemView.kind === 'PRIVATE' ? itemView.item : null;
  const unsupported = privateItem?.purpose === 'UNSUPPORTED_SKILL';
  const title = itemView.kind === 'CANONICAL' ? itemView.view.item.title : privateItem?.title ?? placement?.context ?? 'Chủ đề không khả dụng';
  const personalNote = progress.notes?.[placementId] ?? '';
  const ordered = personalSelectedPlacements({ ...plan, progress });
  const currentIndex = ordered.findIndex(p => p.id === placementId);
  const next = currentIndex >= 0 ? ordered.slice(currentIndex + 1).find(p => !progress.skippedPlacementIds.includes(p.id) && (p.ref.kind === 'PRIVATE' ? plan.document.privateItems.some(item => p.ref.kind === 'PRIVATE' && item.id === p.ref.privateItemId && item.purpose !== 'UNSUPPORTED_SKILL') : plan.resolutions.some(r => r.itemId === (p.ref.kind === 'CANONICAL' ? p.ref.itemId : '') && r.state === 'AVAILABLE'))) : null;
  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
    <PublicPageHeader title={title} description={unsupported ? 'Kỹ năng chưa được hỗ trợ trong catalog NexEdu.' : itemView.kind === 'PRIVATE' ? 'Mục riêng tư chỉ hiển thị trong lộ trình này.' : 'Nội dung chuẩn được giữ nguyên. Tiến độ học dùng chung với các roadmap khác.'} actions={<div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/${planId}`}><ArrowLeft aria-hidden="true" />Về lộ trình</Link></Button><Button asChild variant="ghost"><Link prefetch={false} href="/dashboard">Dashboard</Link></Button></div>} />
    {error && <p role="status" className="rounded-lg border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950">Chưa tải được trạng thái mới nhất. Bản sửa đang nhập vẫn được giữ. <Button type="button" variant="outline" size="sm" onClick={() => void refresh(true)}>Thử tải lại</Button></p>}
    {unsupported ? (
      <UnsupportedSkillInfo
        label={title}
        actorId={actorId}
        plan={plan}
        placementId={placementId}
        onPlacementReplaced={async (newPlacementId) => {
          await refresh(true);
          router.replace(`/my-roadmaps/${encodeURIComponent(planId)}/items/${encodeURIComponent(newPlacementId)}`);
        }}
        onPlanConflict={async () => { await refresh(true); }}
      />
    ) : itemView.kind === 'CANONICAL' ? <RoadmapItemContent view={itemView.view} returnContext={{ planId, placementId }} isPersonalReader savedSelectionIds={(plan.document.resourceSelections ?? []).filter(selection => selection.placementId === placementId).map(selection => selection.resourceId)} onToggleSaveSelection={plan.status === 'ARCHIVED' ? undefined : toggleSelection} savingSelectionId={savingSelectionId} /> : itemView.kind === 'PRIVATE' ? <article className="space-y-5 rounded-2xl border border-border bg-card p-5"><p className="whitespace-pre-wrap break-words leading-7">{privateItem?.description || 'Chưa có mô tả.'}</p>{privateItem?.link?.kind === 'EXTERNAL' && <a href={privateItem.link.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline"><ExternalLink aria-hidden="true" />Mở liên kết riêng</a>}{privateItem?.link?.kind === 'HISTORICAL' && <Link href={privateItem.link.path} className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline">Liên kết lịch sử: {privateItem.link.path}</Link>}</article> : <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">Chủ đề này hiện không còn trong catalog. ID và tiến độ lịch sử được giữ lại. Bạn vẫn có thể xem các mục khả dụng khác trong lộ trình.</div>}
    {!unsupported && (
      <nav
        aria-label="Học và ôn tập Item"
        className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border border-border/70 bg-card/80 shadow-2xs backdrop-blur-xs"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="rounded-xl font-medium shadow-2xs">
            <Link prefetch={false} href={`/my-roadmaps/${planId}?tab=questions&node=${encodeURIComponent(placementId)}`}>
              <CircleHelp aria-hidden="true" className="mr-1.5 size-4" />
              Ôn câu hỏi Node này
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="rounded-xl font-medium shadow-2xs">
            <Link prefetch={false} href={`/my-roadmaps/${planId}?tab=knowledge&node=${encodeURIComponent(placementId)}`}>
              <BookOpen aria-hidden="true" className="mr-1.5 size-4" />
              Kiến thức trọng tâm
            </Link>
          </Button>
          {itemView.kind === 'CANONICAL' ? (
            <Button asChild variant="outline" size="sm" className="rounded-xl font-medium shadow-2xs">
              <Link prefetch={false} href={`/my-roadmaps/operator?${new URLSearchParams({ contextKind: 'ITEM', id: itemView.view.item.id, returnTo: `/my-roadmaps/${planId}/items/${placementId}` })}`}>
                <BookOpen aria-hidden="true" className="mr-1.5 size-4" />
                Hỏi AI về mục này
              </Link>
            </Button>
          ) : null}
        </div>
        {next && (
          <Button asChild size="sm" className="rounded-xl font-bold shadow-xs">
            <Link prefetch={false} href={personalItemHref(planId, next.id)}>
              Học mục tiếp theo
              <ArrowRight aria-hidden="true" className="ml-1.5 size-4" />
            </Link>
          </Button>
        )}
      </nav>
    )}
    {personalNote && (
      <aside className="rounded-2xl border border-border/80 bg-card/90 p-5 shadow-2xs">
        <h2 className="font-bold text-sm text-foreground flex items-center gap-2">
          <StickyNote className="size-4 text-primary" aria-hidden="true" />
          <span>Ghi chú riêng</span>
        </h2>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/85">
          {personalNote}
        </p>
      </aside>
    )}
    {selectionMessage && <p role="status" className="text-sm text-muted-foreground">{selectionMessage}</p>}
    {placement && !unsupported && <PersonalProgressControls planId={plan.id} planRevision={plan.revision} progress={progress} placementId={placementId} archived={plan.status === 'ARCHIVED'} onSaved={() => refresh(true)} />}
  </PublicPageShell>;
}
