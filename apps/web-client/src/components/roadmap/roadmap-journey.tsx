'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ExternalLink, List, Network, X, BookOpen, CheckCircle2, CopyPlus } from 'lucide-react';
import { roadmapNextItem, type RoadmapDetailView, type RoadmapItemView } from '@lms/types';
import { getRoadmapItem } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { PublicState } from '@/components/shared/public-page';
import { cn } from '@/lib/utils';
import { RoadmapLearnerProvider, useRequiredLearner } from './learner/roadmap-learner-provider';
import { ItemProgress } from './learner/item-progress';
import { RoadmapProgressSummary } from './learner/roadmap-progress-summary';
import { RoadmapGraph, importanceLabels } from './reader/roadmap-graph';
import { RoadmapItemContent } from './reader/roadmap-item-content';
import { RoadmapSections } from './reader/roadmap-sections';
import { orderedRoadmapPlacements } from './reader/roadmap-placement-order';
import styles from './reader/roadmap-reader.module.css';
import { buildPersonalFollowHref } from './personal/personal-follow';

export { progressLabels } from './learner/roadmap-learner-provider';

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
  const hasUnavailableRequiredChoice = view.roadmap.choiceSets.some(choice => choice.required && choice.candidates.length === 0);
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
  const ordered = orderedRoadmapPlacements(view.roadmap);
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/80 bg-white/75 p-3.5 shadow-xs backdrop-blur-xl md:p-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cách xem roadmap">
          <Button
            variant={sections ? 'outline' : 'default'}
            aria-pressed={!sections}
            onClick={() => updateUrl({ view: 'graph' })}
            className={cn(
              'gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all',
              !sections ? 'shadow-xs' : 'bg-background hover:bg-muted text-muted-foreground'
            )}
          >
            <Network className="size-4" aria-hidden="true" />
            <span>Sơ đồ lộ trình (Graph)</span>
          </Button>
          <Button
            variant={sections ? 'default' : 'outline'}
            aria-pressed={sections}
            onClick={() => updateUrl({ view: 'sections' })}
            className={cn(
              'gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all',
              sections ? 'shadow-xs' : 'bg-background hover:bg-muted text-muted-foreground'
            )}
          >
            <List className="size-4" aria-hidden="true" />
            <span>Danh sách theo phần</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasUnavailableRequiredChoice ? (
            <div className="flex flex-col gap-1">
              <Button type="button" variant="outline" disabled aria-describedby="roadmap-follow-disabled-reason" className="font-semibold shadow-2xs">
                <CopyPlus className="size-4" aria-hidden="true" />
                Chọn theo học
              </Button>
              <p id="roadmap-follow-disabled-reason" className="max-w-xs text-xs text-muted-foreground">
                Chưa thể chọn theo học vì một nhánh bắt buộc chưa được công bố.
              </p>
            </div>
          ) : (
            <Button asChild variant="outline" className="font-semibold shadow-2xs">
              <Link prefetch={false} href={buildPersonalFollowHref(view.roadmap.id, view.roadmap.choiceSets, choices)}>
                <CopyPlus className="size-4" aria-hidden="true" />
                Chọn theo học
              </Link>
            </Button>
          )}
          {next && (
            <Button asChild variant="outline" className="border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 font-semibold shadow-2xs">
              <Link href={href(next)}>
                <BookOpen className="size-4 mr-1.5" aria-hidden="true" />
                Tiếp tục học
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Guide Note */}
      <div className="flex items-center gap-3 rounded-2xl border border-border/60 bg-muted/30 px-4 py-3 text-xs text-muted-foreground leading-relaxed">
        <span className="text-base" aria-hidden="true">💡</span>
        <p>
          <strong className="text-foreground font-semibold">Tự do khám phá:</strong> Mở bất kỳ chủ đề nào để đọc kiến thức. Thứ tự đánh số, gợi ý nền tảng và chủ đề tiếp nối giúp bạn chọn hướng học; mọi nội dung đều mở.
        </p>
      </div>

      {/* Choice Sets / Branch Selection */}
      {view.roadmap.choiceSets.map(choice => {
        if (!choice.candidates.length) {
          return (
            <section key={choice.id} role="status" aria-label={choice.title} className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
              <h2 className="font-semibold">Nhánh đang chuẩn bị/chưa công bố</h2>
              <p className="mt-1 text-amber-900">{choice.title} chưa có lựa chọn công khai. Bạn vẫn có thể đọc phần kiến thức chung; lựa chọn sẽ xuất hiện khi có nhánh được công bố.</p>
            </section>
          );
        }

        const isSingleBranch = choice.candidates.length === 1;

        if (isSingleBranch) {
          const candidate = choice.candidates[0];
          const branch = candidate?.kind === 'BRANCH' ? view.roadmap.branches.find(b => b.id === candidate.branchId) : null;
          const title = branch?.title ?? (candidate?.kind === 'ITEM' ? view.items.find(i => i.id === candidate.itemId)?.title : candidate?.id);

          return (
            <div
              key={choice.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/[0.03] p-4 shadow-2xs backdrop-blur-sm"
            >
              <div className="flex items-center gap-3">
                <div className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">Chuyên ngành mặc định:</span>
                  <span className="text-sm font-bold text-foreground">{title}</span>
                  <Badge variant="outline" className="border-emerald-600/30 bg-emerald-50 text-emerald-800 text-[11px] font-semibold py-0.5">
                    Đã áp dụng toàn bộ lộ trình
                  </Badge>
                </div>
              </div>

              {branch && branch.scope.inScope.length > 0 && (
                <details className="text-xs">
                  <summary className="cursor-pointer font-medium text-primary hover:underline">
                    Phạm vi chuyên ngành
                  </summary>
                  <div className="mt-2 flex flex-col gap-1 rounded-xl bg-card p-3 text-muted-foreground border border-border/60 shadow-2xs">
                    <p><strong className="text-foreground">Nội dung:</strong> {branch.scope.inScope.join(', ')}</p>
                    {branch.scope.entryAssumptions.length > 0 && (
                      <p><strong className="text-foreground">Đầu vào:</strong> {branch.scope.entryAssumptions.join(', ')}</p>
                    )}
                  </div>
                </details>
              )}
            </div>
          );
        }

        return (
          <fieldset key={choice.id} className="rounded-3xl border border-white/80 bg-white/75 p-5 shadow-xs backdrop-blur-xl md:p-6">
            <legend className="px-2 font-bold text-foreground text-base tracking-tight flex items-center gap-2">
              <span>{choice.title}</span>
              <span className="text-xs font-normal text-muted-foreground">({choice.candidates.length} hướng học)</span>
            </legend>
            <p className="mb-4 text-xs text-muted-foreground">
              Chọn hướng chuyên sâu phù hợp với mục tiêu của bạn. Có thể chuyển đổi bất cứ lúc nào mà không mất tiến độ.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {choice.candidates.map(candidate => {
                const branch = candidate.kind === 'BRANCH' ? view.roadmap.branches.find(b => b.id === candidate.branchId) : null;
                const title = branch?.title ?? (candidate.kind === 'ITEM' ? view.items.find(i => i.id === candidate.itemId)?.title : candidate.id);
                const isSelected = choices[choice.id] === candidate.id;
                return (
                  <label
                    key={candidate.id}
                    className={cn(
                      'relative flex cursor-pointer flex-col justify-between rounded-2xl border p-4 transition-all duration-200 select-none shadow-2xs',
                      isSelected
                        ? 'border-primary bg-primary/[0.05] ring-2 ring-primary/30 shadow-xs'
                        : 'border-border/70 bg-card/80 hover:border-primary/40 hover:bg-muted/30'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <input
                          className="size-4 accent-primary"
                          type="radio"
                          name={choice.id}
                          value={candidate.id}
                          checked={isSelected}
                          disabled={pending}
                          onChange={() => void choose(choice.id, candidate.id)}
                        />
                        <span className="font-bold text-foreground text-sm leading-snug">{title}</span>
                      </div>
                      {isSelected && (
                        <span className="flex items-center gap-1 text-[11px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full shrink-0">
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                          Đang chọn
                        </span>
                      )}
                    </div>

                    {branch && (
                      <div className="mt-3 pt-2.5 border-t border-border/50 flex flex-col gap-1.5 text-xs">
                        {branch.status === 'SUPPORTED' && (
                          <Badge variant="outline" className="w-fit text-[10px] py-0 px-1.5">
                            Đã hỗ trợ đầy đủ
                          </Badge>
                        )}
                        {branch.scope.inScope.length > 0 && (
                          <p className="text-muted-foreground line-clamp-2 text-[11px]">
                            {branch.scope.inScope.join(', ')}
                          </p>
                        )}
                      </div>
                    )}
                  </label>
                );
              })}
            </div>
            {choices[choice.id] && (
              <Button className="mt-3 text-xs" variant="ghost" size="sm" disabled={pending} onClick={() => void choose(choice.id, null)}>
                Đặt lại lựa chọn mặc định
              </Button>
            )}
          </fieldset>
        );
      })}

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
        <RoadmapSections roadmap={view.roadmap} items={view.items} progress={progress} itemHref={href} onOpen={open} />
      ) : (
        <RoadmapGraph roadmap={view.roadmap} items={view.items} choices={choices} activeItem={itemId} progress={progress} onOpen={open} />
      )}

      {/* Reader Drawer */}
      <Dialog open={!!itemId} onOpenChange={value => { if (!value) close(); }} aria-labelledby="roadmap-item-title">
        <DialogContent id="roadmap-reader" className={cn(styles.reader, "flex flex-col gap-4 p-5 md:p-8")}>
          <Button aria-label="Đóng chủ đề" size="icon-lg" variant="ghost" className="absolute right-4 top-4 rounded-full hover:bg-muted" onClick={close}>
            <X aria-hidden="true" />
          </Button>
          <header className="flex shrink-0 flex-col gap-3 pr-10 border-b border-border/70 pb-5">
            {currentIndex >= 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                  #{String(currentIndex + 1).padStart(2, '0')}
                </span>
                {ordered[currentIndex]?.importance && (
                  <Badge variant="outline" className="text-xs">
                    {importanceLabels[ordered[currentIndex].importance]}
                  </Badge>
                )}
                {ordered[currentIndex]?.branchId && (
                  <span className="text-xs text-muted-foreground">
                    · {view.roadmap.branches.find(b => b.id === ordered[currentIndex].branchId)?.title}
                  </span>
                )}
              </div>
            )}
            <DialogTitle id="roadmap-item-title" className="text-xl md:text-2xl font-black tracking-tight text-foreground leading-snug">
              {current?.title ?? 'Chủ đề kiến thức'}
            </DialogTitle>
            {current?.summary && (
              <p className="text-sm leading-relaxed text-muted-foreground">{current.summary}</p>
            )}
            <Link className="inline-flex min-h-10 items-center gap-2 self-start text-xs font-semibold text-primary underline-offset-4 hover:underline" href={fullPageHref}>
              <ExternalLink className="size-3.5" aria-hidden="true" />
              Mở trong trang toàn màn hình
            </Link>
          </header>
          <nav aria-label="Chuyển chủ đề" className="flex shrink-0 items-center justify-between gap-3 border-b border-border/60 pb-3">
            <Button
              variant="outline"
              size="sm"
              disabled={!previous}
              onClick={() => updateUrl({ item: previous.itemId })}
              className="text-xs max-w-[48%] truncate"
              title={previous ? view.items.find(i => i.id === previous.itemId)?.title : undefined}
            >
              ← {previous ? (view.items.find(i => i.id === previous.itemId)?.title ?? 'Chủ đề trước') : 'Đầu lộ trình'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!following}
              onClick={() => updateUrl({ item: following.itemId })}
              className="text-xs max-w-[48%] truncate"
              title={following ? view.items.find(i => i.id === following.itemId)?.title : undefined}
            >
              {following ? (view.items.find(i => i.id === following.itemId)?.title ?? 'Chủ đề tiếp') : 'Hoàn tất'} →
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
