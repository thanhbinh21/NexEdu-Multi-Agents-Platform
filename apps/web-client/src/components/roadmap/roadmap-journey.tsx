'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ExternalLink, List, Network, X, BookOpen, CheckCircle2 } from 'lucide-react';
import { roadmapNextItem, type RoadmapDetailView, type RoadmapItemView } from '@lms/types';
import { getRoadmapItem } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { PublicState } from '@/components/shared/public-page';
import { cn } from '@/lib/utils';
import { RoadmapLearnerProvider, useRequiredLearner, progressLabels } from './roadmap-learner-provider';
import { ItemProgress } from './item-progress';
import { RoadmapProgressSummary } from './roadmap-progress-summary';
import { RoadmapGraph, importanceLabels } from './roadmap-graph';
import { RoadmapItemContent } from './roadmap-item-content';
import { getTechTheme } from './roadmap-tech-theme';
import styles from './roadmap-reader.module.css';

export { progressLabels } from './roadmap-learner-provider';

export function RoadmapJourney({ view }: { view: RoadmapDetailView }) {
  return <RoadmapLearnerProvider roadmapId={view.roadmap.id}><RoadmapJourneyContent view={view} /></RoadmapLearnerProvider>;
}

function RoadmapJourneyContent({ view }: { view: RoadmapDetailView }) {
  const params = useSearchParams();
  const sections = params.get('view') === 'sections';
  const requestedItem = params.get('item');
  const itemId = requestedItem && view.roadmap.placements.some(p => p.itemId === requestedItem) ? requestedItem : null;
  const learner = useRequiredLearner();
  const progress = learner.progress;
  const progressState = learner.phase;
  const [message, setMessage] = useState('');
  const pending = learner.busy || !!learner.pendingEdit;
  const [itemRetry, setItemRetry] = useState(0);
  const [reader, setReader] = useState<{ id: string; data?: RoadmapItemView; error?: string } | null>(null);
  const cache = useRef(new Map<string, RoadmapItemView>());

  const choices = Object.fromEntries(
    view.roadmap.choiceSets.flatMap(choice => {
      const value = params.get(`choice.${choice.id}`) ?? progress?.choices[choice.id];
      return choice.candidates.some(candidate => candidate.id === value) ? [[choice.id, value!]] : [];
    })
  );

  const href = (id: string) => `/roadmaps/${view.roadmap.slug}/items/${id}`;

  const updateUrl = useCallback((changes: Record<string, string | null>) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const close = useCallback(() => updateUrl({ item: null }), [updateUrl]);

  function open(event: React.MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    updateUrl({ item: id });
  }

  useEffect(() => {
    if (!itemId) return;
    const cached = cache.current.get(itemId);
    if (cached) {
      setReader({ id: itemId, data: cached });
      return;
    }
    let active = true;
    setReader({ id: itemId });
    getRoadmapItem(itemId)
      .then(result => {
        if (!active) return;
        if (result.success && result.data) {
          cache.current.set(itemId, result.data);
          setReader({ id: itemId, data: result.data });
        } else {
          setReader({ id: itemId, error: result.message || 'Chưa tải được nội dung.' });
        }
      })
      .catch(() => {
        if (active) setReader({ id: itemId, error: 'Kết nối gián đoạn. Thử tải lại chủ đề.' });
      });
    return () => {
      active = false;
    };
  }, [itemId, itemRetry]);

  useEffect(() => {
    if (!itemId) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [itemId]);

  useEffect(() => {
    if (!itemId) return;
    const frame = requestAnimationFrame(() => {
      const element = document.getElementById('roadmap-reader-content');
      if (element) element.scrollTop = 0;
    });
    return () => cancelAnimationFrame(frame);
  }, [itemId]);

  async function choose(group: string, candidate: string | null) {
    updateUrl({ [`choice.${group}`]: candidate });
    if (!progress || progressState !== 'ready') {
      setMessage('Hướng đang xem được giữ trong URL; chưa lưu vào tiến độ tài khoản.');
      return;
    }
    const saved = await learner.save({ choiceChanges: { [group]: candidate } });
    setMessage(saved ? 'Đã lưu lựa chọn' : 'Chưa lưu được lựa chọn. Hướng đang xem được giữ trên URL; thay đổi vẫn có thể khôi phục.');
  }

  const next = progress ? roadmapNextItem(view.roadmap, progress.statuses, choices, null, progress.skippedPlacementIds) : null;
  const ordered = [...view.roadmap.placements].sort((a, b) => a.order - b.order);
  const currentIndex = ordered.findIndex(p => p.itemId === itemId);
  const previous = ordered[currentIndex - 1], following = ordered[currentIndex + 1];
  const current = view.items.find(item => item.id === itemId);
  const pageParams = new URLSearchParams(params.toString());
  pageParams.delete('item');
  const fullPageHref = itemId ? href(itemId) + (pageParams.size ? '?' + pageParams.toString() : '') : '#';
  const loadedReader = reader?.id === itemId ? reader : null;

  return (
    <div className="flex min-w-0 flex-col gap-8">
      {/* View Switcher and Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/80 bg-card/80 p-3 shadow-2xs backdrop-blur-sm md:p-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cách xem roadmap">
          <Button
            variant={sections ? 'outline' : 'default'}
            aria-pressed={!sections}
            onClick={() => updateUrl({ view: 'graph' })}
            className={!sections ? 'shadow-xs font-semibold' : 'bg-background hover:bg-muted'}
          >
            <Network aria-hidden="true" />
            Sơ đồ
          </Button>
          <Button
            variant={sections ? 'default' : 'outline'}
            aria-pressed={sections}
            onClick={() => updateUrl({ view: 'sections' })}
            className={sections ? 'shadow-xs font-semibold' : 'bg-background hover:bg-muted'}
          >
            <List aria-hidden="true" />
            Theo phần
          </Button>
        </div>

        {next && (
          <Button asChild variant="outline" className="border-primary/40 text-primary hover:bg-primary/5 font-semibold">
            <Link href={href(next)}>
              <BookOpen className="size-4 mr-1.5" aria-hidden="true" />
              Tiếp tục học
            </Link>
          </Button>
        )}
      </div>

      {/* Guide Note & Legend */}
      <div className="flex flex-col gap-2 rounded-xl bg-muted/40 p-3.5 border border-border/50 text-xs text-muted-foreground">
        <p className="text-sm font-medium text-foreground/90 leading-relaxed">
          Mở bất kỳ chủ đề nào để đọc. Thứ tự và điều kiện tiên quyết là hướng dẫn, không khóa nội dung.
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 border-t border-border/40" aria-label="Chú giải">
          <span className="font-medium text-foreground/80">Cốt lõi · Khuyến nghị · Tùy chọn</span>
          <span className="inline-flex items-center gap-2">
            <span className="w-6 border-t-2 border-primary" />
            Nền tảng trước
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-6 border-t-2 border-dashed border-primary" />
            Khuyến nghị học trước
          </span>
          <span className="text-foreground/70">Số: thứ tự gợi ý</span>
        </div>
      </div>

      {/* Choice Sets */}
      {view.roadmap.choiceSets.map(choice => (
        <fieldset key={choice.id} className="rounded-2xl border border-border/80 bg-card/90 p-5 shadow-xs backdrop-blur-sm md:p-6">
          <legend className="px-2 font-bold text-foreground text-base tracking-tight">{choice.title}</legend>
          <p className="mb-4 text-sm text-muted-foreground">
            Khám phá từng hướng học; chưa chọn vẫn đọc được mọi chủ đề.
          </p>
          <div className="flex flex-col gap-3">
            {choice.candidates.map(candidate => {
              const branch = candidate.kind === 'BRANCH' ? view.roadmap.branches.find(b => b.id === candidate.branchId) : null;
              const title = branch?.title ?? (candidate.kind === 'ITEM' ? view.items.find(i => i.id === candidate.itemId)?.title : candidate.id);
              const isSelected = choices[choice.id] === candidate.id;
              return (
                <div
                  key={candidate.id}
                  className={cn(
                    'rounded-xl border border-border/70 p-3.5 transition-colors',
                    isSelected ? 'border-primary/60 bg-primary/[0.04]' : 'bg-background/50 hover:bg-muted/40'
                  )}
                >
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 select-none">
                    <input
                      className="mt-1 size-4 accent-primary"
                      type="radio"
                      name={choice.id}
                      value={candidate.id}
                      checked={isSelected}
                      disabled={pending}
                      onChange={() => void choose(choice.id, candidate.id)}
                    />
                    <div className="flex flex-col gap-1">
                      <span className="font-semibold text-foreground text-sm">{title}</span>
                      {isSelected && (
                        <span className="text-xs text-primary font-medium flex items-center gap-1">
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                          Đang kích hoạt
                        </span>
                      )}
                    </div>
                  </label>
                  {branch && (
                    <div className="ml-7 mt-2 flex flex-col gap-2 text-sm border-t border-border/40 pt-2">
                      <Badge variant="outline" className="w-fit text-xs">
                        {branch.status === 'SUPPORTED' ? 'Đã hỗ trợ' : 'Bản xem trước'}
                      </Badge>
                      <details className="text-xs">
                        <summary className="cursor-pointer font-medium text-primary hover:underline">Phạm vi nhánh</summary>
                        <div className="mt-2 flex flex-col gap-1.5 rounded-lg bg-muted/40 p-2.5 text-muted-foreground">
                          <p><span className="font-semibold text-foreground">Trong phạm vi:</span> {branch.scope.inScope.join('; ')}</p>
                          {branch.scope.entryAssumptions.length > 0 && (
                            <p><span className="font-semibold text-foreground">Đầu vào:</span> {branch.scope.entryAssumptions.join('; ')}</p>
                          )}
                          {branch.scope.outOfScope.length > 0 && (
                            <p><span className="font-semibold text-foreground">Ngoài phạm vi:</span> {branch.scope.outOfScope.join('; ')}</p>
                          )}
                        </div>
                      </details>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {choices[choice.id] && <Button className="mt-3" variant="ghost" disabled={pending} onClick={() => void choose(choice.id, null)}>Bỏ lựa chọn</Button>}
        </fieldset>
      ))}

      {progress && <RoadmapProgressSummary roadmap={view.roadmap} choices={choices} onOpen={id => updateUrl({ item: id })} showRecovery={!itemId} />}

      {/* Status feedback & actions */}
      {message && (
        <p role="status" aria-label="Trạng thái Roadmap" className="text-sm font-medium text-primary bg-primary/5 p-3 rounded-lg border border-primary/20">
          {message}
        </p>
      )}
      {progressState === 'error' && (
        <Button className="self-start" variant="outline" onClick={() => void learner.refresh()}>
          Tải lại tiến độ
        </Button>
      )}
      {progress && progressState === 'ready' && Object.entries(choices).some(([group, candidate]) => progress.choices[group] !== candidate) && (
        <Button className="self-start" variant="outline" disabled={pending} onClick={() => { const [group, candidate] = Object.entries(choices).find(([group, candidate]) => progress.choices[group] !== candidate)!; void choose(group, candidate); }}>
          Lưu lựa chọn đang xem
        </Button>
      )}

      {requestedItem && !itemId && (
        <PublicState
          title="Chủ đề không nằm trong roadmap này"
          description="Chọn một chủ đề trong sơ đồ hoặc danh sách phía dưới."
          action={<Button variant="outline" onClick={close}>Đóng thông báo</Button>}
        />
      )}

      {/* Graph vs Sections View */}
      {sections ? (
        <div className="flex flex-col gap-10">
          {[...view.roadmap.groups].sort((a, b) => a.order - b.order).map((group, groupIdx) => (
            <section key={group.id} className="flex flex-col gap-4">
              <div className="flex items-center gap-2.5 border-b border-border/70 pb-3">
                <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 font-mono text-xs font-bold text-primary">
                  {String(groupIdx + 1).padStart(2, '0')}
                </span>
                <h2 className="text-h2 font-bold tracking-tight text-foreground">{group.title}</h2>
                {group.parentId && (
                  <span className="text-xs text-muted-foreground ml-auto">
                    Thuộc {view.roadmap.groups.find(g => g.id === group.parentId)?.title}
                  </span>
                )}
              </div>

              <ol className="divide-y divide-border/60 rounded-2xl border border-border/80 bg-card/90 shadow-2xs backdrop-blur-sm overflow-hidden">
                {view.roadmap.placements.filter(p => p.groupId === group.id).sort((a, b) => a.order - b.order).map(placement => {
                  const item = view.items.find(i => i.id === placement.itemId);
                  const theme = getTechTheme(placement.itemId, item?.title, placement.context);
                  const DomainIcon = theme.icon;
                  return (
                    <li
                      key={placement.id}
                      id={`roadmap-item-${placement.itemId}`}
                      data-placement-id={placement.id}
                      className="flex flex-col gap-3 p-4 transition-colors hover:bg-muted/30 md:p-5"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="flex flex-col items-center gap-1.5 shrink-0 pt-0.5">
                          <span className="flex size-7 items-center justify-center rounded-md border border-border/80 bg-background font-mono text-xs font-bold tabular-nums text-foreground">
                            #{String(placement.order + 1).padStart(2, '0')}
                          </span>
                          <div className={cn("flex size-7 items-center justify-center rounded-md", theme.iconStyles)}>
                            <DomainIcon className="size-3.5" aria-hidden="true" />
                          </div>
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <a
                                data-item-link
                                className="font-semibold text-base text-foreground hover:text-primary transition-colors underline-offset-4 hover:underline"
                                href={href(placement.itemId)}
                                onClick={event => open(event, placement.itemId)}
                              >
                                {item?.title ?? placement.itemId}
                              </a>
                              <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-md", theme.badgeStyles)}>
                                {theme.domainLabel}
                              </span>
                            </div>
                            <Badge variant="outline" className="text-xs">
                              {importanceLabels[placement.importance]}
                              {placement.branchId && ` · ${view.roadmap.branches.find(b => b.id === placement.branchId)?.title}`}
                            </Badge>
                          </div>

                          <p className="text-sm leading-relaxed text-muted-foreground">{placement.context}</p>

                          {progress && (
                            <p className="text-xs text-primary font-medium mt-1">
                              {item?.title} · {progressLabels[progress.statuses[placement.itemId] ?? 'NOT_STARTED']}
                            </p>
                          )}
                        </div>
                      </div>

                      {view.roadmap.relations.filter(r => r.toPlacementId === placement.id).map(relation => {
                        const from = view.roadmap.placements.find(p => p.id === relation.fromPlacementId)!;
                        return (
                          <div key={relation.id} className="ml-11 rounded-lg bg-muted/40 p-2 text-xs leading-relaxed text-muted-foreground flex items-center gap-1.5">
                            <span className="font-semibold text-foreground/80">
                              {relation.type === 'PREREQUISITE' ? 'Nền tảng trước' : 'Khuyến nghị học trước'}:
                            </span>
                            <a
                              href={href(from.itemId)}
                              className="text-primary font-medium underline underline-offset-2"
                              onClick={event => open(event, from.itemId)}
                            >
                              {view.items.find(i => i.id === from.itemId)?.title}
                            </a>
                            <span>: {relation.reason}</span>
                          </div>
                        );
                      })}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <RoadmapGraph roadmap={view.roadmap} items={view.items} choices={choices} activeItem={itemId} progress={progress} onOpen={open} />
      )}

      {/* Reader Drawer */}
      <Dialog open={!!itemId} onOpenChange={value => { if (!value) close(); }} aria-labelledby="roadmap-item-title">
        <DialogContent id="roadmap-reader" className={cn(styles.reader, "flex flex-col gap-4 p-5 md:p-8")}>
          <Button aria-label="Đóng chủ đề" size="icon-lg" variant="ghost" className="absolute right-3 top-3 rounded-full hover:bg-muted" onClick={close}>
            <X aria-hidden="true" />
          </Button>
          <header className="flex shrink-0 flex-col gap-2.5 pr-8 border-b border-border/70 pb-4">
            <DialogTitle id="roadmap-item-title" className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
              {current?.title ?? 'Chủ đề kiến thức'}
            </DialogTitle>
            <p className="text-sm leading-relaxed text-muted-foreground">{current?.summary}</p>
            <Link className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-primary underline-offset-4 hover:underline" href={fullPageHref}>
              <ExternalLink className="size-4" aria-hidden="true" />
              Mở trang đầy đủ
            </Link>
          </header>
          <nav aria-label="Chuyển chủ đề" className="flex shrink-0 flex-wrap justify-between gap-2 border-b border-border/60 pb-3">
            <Button variant="outline" size="sm" disabled={!previous} onClick={() => updateUrl({ item: previous.itemId })}>
              Chủ đề trước
            </Button>
            <Button variant="outline" size="sm" disabled={!following} onClick={() => updateUrl({ item: following.itemId })}>
              Chủ đề tiếp
            </Button>
          </nav>
          <div id="roadmap-reader-content" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            {loadedReader?.data ? (
              <>
                <RoadmapItemContent view={loadedReader.data} />
                <ItemProgress roadmap={view.roadmap} itemId={itemId!} returnTo={'/roadmaps/' + view.roadmap.slug + '?' + params.toString()} />
              </>
            ) : loadedReader?.error ? (
              <PublicState variant="error" title="Chưa tải được Item" description={loadedReader.error} action={<Button variant="outline" onClick={() => setItemRetry(n => n + 1)}>Thử tải lại Item</Button>} />
            ) : (
              <PublicState variant="loading" title="Đang tải nội dung…" />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
