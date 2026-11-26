'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CircleHelp, ExternalLink } from 'lucide-react';
import type { PersonalProgressView, PersonalRoadmapCommandAck, PersonalRoadmapItemView, PersonalRoadmapView } from '@lms/types';
import { getCreatorResourceCardsAction } from '@/app/actions/creator-course';
import { Badge } from '@/components/ui/badge';
import { Agent1Avatar } from '@/components/ai/agent-identities';
import { Button } from '@/components/ui/button';
import { PublicPageShell, PublicState } from '@/components/shared/public-page';
import { RoadmapItemContent } from '@/components/roadmap/reader/roadmap-item-content';
import { getTechTheme } from '@/components/roadmap/reader/roadmap-tech-theme';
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
        draft.reject(pending.command.commandId, 'Chưa lưu được lựa chọn tài nguyên.'); setSelectionCommand(null);
        setSelectionMessage(result.code === 409 ? 'Lộ trình đã đổi. Tải lại trạng thái rồi chọn lại tài nguyên.' : 'Chưa lưu được tài nguyên. Hãy thử lại.');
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
  const summary = unsupported
    ? 'Kỹ năng chưa được hỗ trợ trong danh mục NexEdu.'
    : itemView.kind === 'CANONICAL'
      ? itemView.view.item.summary
      : privateItem?.description || 'Mục riêng tư chỉ hiển thị trong lộ trình này.';
  const ordered = personalSelectedPlacements({ ...plan, progress });
  const currentIndex = ordered.findIndex(p => p.id === placementId);
  const prev = currentIndex > 0 ? ordered[currentIndex - 1] : null;
  const next = currentIndex >= 0 ? ordered.slice(currentIndex + 1).find(p => !progress.skippedPlacementIds.includes(p.id) && (p.ref.kind === 'PRIVATE' ? plan.document.privateItems.some(item => p.ref.kind === 'PRIVATE' && item.id === p.ref.privateItemId && item.purpose !== 'UNSUPPORTED_SKILL') : plan.resolutions.some(r => r.itemId === (p.ref.kind === 'CANONICAL' ? p.ref.itemId : '') && r.state === 'AVAILABLE'))) : null;

  const group = placement ? plan.document.groups.find((g) => g.id === placement.groupId) : null;
  const sameGroupPlacements = group
    ? ordered.filter((p) => p.groupId === group.id)
    : ordered.slice(0, 12);
  const resolvePlacementTitle = (p: (typeof ordered)[number]) => {
    const ref = p.ref;
    if (ref.kind === 'PRIVATE') {
      return plan.document.privateItems.find((item) => item.id === ref.privateItemId)?.title ?? p.context ?? 'Mục riêng';
    }
    return plan.resolutions.find((r) => r.itemId === ref.itemId)?.title ?? p.context ?? ref.itemId;
  };

  const canonicalItemId = itemView.kind === 'CANONICAL' ? itemView.view.item.id : placementId;
  const theme = getTechTheme(canonicalItemId, title, summary);
  const DomainIcon = theme.icon;
  const importanceLabel =
    placement?.importance === 'REQUIRED'
      ? 'Kiến thức cốt lõi'
      : placement?.importance === 'RECOMMENDED'
        ? 'Khuyến nghị'
        : 'Tùy chọn';
  const placementNumber = currentIndex >= 0 ? currentIndex + 1 : 1;
  const hasExamples = itemView.kind === 'CANONICAL' && Boolean(itemView.view.item.content?.examples?.length);

  return (
    <PublicPageShell mainClassName="mx-auto max-w-7xl py-4 md:py-8">
      <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
        <aside className="space-y-4 lg:sticky lg:top-24" aria-label="Điều hướng chủ đề">
          <div className="glass-panel space-y-4 rounded-2xl border-white/75 p-4 shadow-xs">
            <Link
              prefetch={false}
              href={`/my-roadmaps/${planId}`}
              className="inline-flex w-full items-center gap-2 rounded-xl border border-border/80 bg-white/80 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Về {plan.title}</span>
            </Link>

            {group && (
              <div className="space-y-2 border-t border-white/50 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Giai đoạn {String(group.order + 1).padStart(2, '0')}: {group.title}
                </p>
                <ul className="max-h-56 space-y-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
                  {sameGroupPlacements.map((p) => {
                    const isCurrent = p.id === placementId;
                    return (
                      <li key={p.id}>
                        <Link
                          prefetch={false}
                          href={personalItemHref(planId, p.id)}
                          aria-current={isCurrent ? 'page' : undefined}
                          className={`block truncate rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            isCurrent
                              ? 'bg-primary/12 font-bold text-primary'
                              : 'text-foreground/80 hover:bg-white/70 hover:text-primary'
                          }`}
                        >
                          {resolvePlacementTitle(p)}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {!unsupported && itemView.kind === 'CANONICAL' && (
              <nav aria-label="Mục lục bài học" className="hidden space-y-1 border-t border-white/50 pt-3 lg:block">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Trong mục này</p>
                <a href="#tang-1-cot-loi" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Kiến thức cốt lõi</a>
                {hasExamples && (
                  <a href="#vi-du-minh-hoa" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Ví dụ minh họa</a>
                )}
                <a href="#tang-2-tai-lieu" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Tài liệu đọc thêm</a>
                <a href="#tang-3-on-tap" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Câu hỏi ôn tập</a>
                <a href="#ghi-chu-ca-nhan" className="block rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-white/60 hover:text-foreground">Vị trí đọc &amp; Ghi chú</a>
              </nav>
            )}

            {!unsupported && (
              <div className="space-y-2 border-t border-white/50 pt-3">
                <Link
                  prefetch={false}
                  href={`/my-roadmaps/${planId}?tab=questions&node=${encodeURIComponent(placementId)}`}
                  className="inline-flex w-full items-center gap-2 rounded-xl border border-border/70 bg-white/70 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <CircleHelp className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>Ôn câu hỏi Node này</span>
                </Link>
                <Link
                  prefetch={false}
                  href={`/my-roadmaps/${planId}?tab=knowledge&node=${encodeURIComponent(placementId)}`}
                  className="inline-flex w-full items-center gap-2 rounded-xl border border-border/70 bg-white/70 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <BookOpen className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>Kiến thức trọng tâm</span>
                </Link>
                {itemView.kind === 'CANONICAL' && (
                  <Link
                    prefetch={false}
                    href={`/my-roadmaps/operator?${new URLSearchParams({ contextKind: 'ITEM', id: itemView.view.item.id, returnTo: `/my-roadmaps/${planId}/items/${placementId}` })}`}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Agent1Avatar className="size-4" />
                    <span>Hỏi AI về mục này</span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </aside>

        <div className="flex min-w-0 max-w-4xl flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav aria-label="Đường dẫn trang" className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Link href="/" className="hover:text-primary transition-colors">
                Trang chủ
              </Link>
              <span aria-hidden="true">/</span>
              <Link prefetch={false} href="/my-roadmaps" className="hover:text-primary transition-colors">
                Lộ trình của tôi
              </Link>
              <span aria-hidden="true">/</span>
              <Link prefetch={false} href={`/my-roadmaps/${planId}`} className="hover:text-primary transition-colors font-medium text-foreground/80 truncate max-w-[180px] sm:max-w-xs">
                {plan.title}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-foreground truncate max-w-[200px] sm:max-w-md">
                {title}
              </span>
            </nav>
            <Link
              prefetch={false}
              href={`/my-roadmaps/${planId}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Về lộ trình
            </Link>
          </div>

          <header className={`flex flex-col gap-4 rounded-3xl border ${theme.cardStyles} p-6 shadow-xs backdrop-blur-md md:p-8 relative overflow-hidden`}>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${theme.badgeStyles}`}>
                <DomainIcon className="size-3.5" aria-hidden="true" />
                <span>{theme.domainLabel}</span>
              </div>
              <span className="inline-flex items-center rounded-md border border-border/60 bg-background/80 px-2 py-0.5 text-xs font-mono font-semibold text-muted-foreground">
                #{String(placementNumber).padStart(2, '0')}
              </span>
              {placement && (
                <Badge
                  variant="outline"
                  className={
                    placement.importance === 'REQUIRED'
                      ? 'border-primary/30 bg-primary/10 text-blue-700 font-semibold text-xs'
                      : 'border-border/80 bg-muted/40 text-muted-foreground text-xs'
                  }
                >
                  {importanceLabel}
                </Badge>
              )}
              {group && (
                <span className="text-xs font-medium text-muted-foreground">
                  Giai đoạn {String(group.order + 1).padStart(2, '0')}: {group.title}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <h1 className="text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-tight text-foreground">
                {title}
              </h1>
              {summary && (
                <p className="text-base leading-relaxed text-foreground/85 font-medium">
                  {summary}
                </p>
              )}
            </div>
          </header>

          {error && (
            <p role="status" className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950">
              Chưa tải được trạng thái mới nhất. Bản sửa đang nhập vẫn được giữ.{' '}
              <Button type="button" variant="outline" size="sm" onClick={() => void refresh(true)}>Thử tải lại</Button>
            </p>
          )}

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
          ) : itemView.kind === 'CANONICAL' ? (
            <div className="rounded-3xl border border-white/85 bg-white/85 p-5 shadow-xs backdrop-blur-md md:p-9">
              <RoadmapItemContent
                view={itemView.view}
                returnContext={{ planId, placementId }}
                isPersonalReader
                savedSelectionIds={(plan.document.resourceSelections ?? []).filter(selection => selection.placementId === placementId).map(selection => selection.resourceId)}
                onToggleSaveSelection={plan.status === 'ARCHIVED' ? undefined : toggleSelection}
                savingSelectionId={savingSelectionId}
              />
            </div>
          ) : itemView.kind === 'PRIVATE' ? (
            <article className="space-y-5 rounded-3xl border border-white/85 bg-white/85 p-6 shadow-xs backdrop-blur-md">
              <p className="whitespace-pre-wrap break-words leading-7">{privateItem?.description || 'Chưa có mô tả.'}</p>
              {privateItem?.link?.kind === 'EXTERNAL' && (
                <a href={privateItem.link.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline">
                  <ExternalLink aria-hidden="true" />
                  Mở liên kết riêng
                </a>
              )}
              {privateItem?.link?.kind === 'HISTORICAL' && (
                <Link href={privateItem.link.path} className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline">
                  Liên kết lịch sử: {privateItem.link.path}
                </Link>
              )}
            </article>
          ) : (
            <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
              Chủ đề này hiện không còn trong catalog. ID và tiến độ lịch sử được giữ lại. Bạn vẫn có thể xem các mục khả dụng khác trong lộ trình.
            </div>
          )}

          {selectionMessage && <p role="status" className="text-sm text-muted-foreground">{selectionMessage}</p>}

          {placement && !unsupported && (
            <div id="ghi-chu-ca-nhan" className="scroll-mt-24">
              <PersonalProgressControls
                planId={plan.id}
                planRevision={plan.revision}
                progress={progress}
                placementId={placementId}
                archived={plan.status === 'ARCHIVED'}
                onSaved={() => refresh(true)}
              />
            </div>
          )}

          {(prev || next) && !unsupported && (
            <nav aria-label="Điều hướng chủ đề trước sau" className="grid gap-3 sm:grid-cols-2">
              {prev ? (
                <Link
                  prefetch={false}
                  href={personalItemHref(planId, prev.id)}
                  className="glass-panel flex items-center gap-3 rounded-2xl border-white/75 p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <ArrowLeft className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Chủ đề trước</p>
                    <p className="truncate text-sm font-bold text-foreground">{resolvePlacementTitle(prev)}</p>
                  </div>
                </Link>
              ) : <div />}
              {next && (
                <Link
                  prefetch={false}
                  href={personalItemHref(planId, next.id)}
                  className="glass-panel flex items-center justify-end gap-3 rounded-2xl border-white/75 p-4 text-right transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Học mục tiếp theo</p>
                    <p className="truncate text-sm font-bold text-foreground">{resolvePlacementTitle(next)}</p>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
                </Link>
              )}
            </nav>
          )}
        </div>
      </div>
    </PublicPageShell>
  );
}
