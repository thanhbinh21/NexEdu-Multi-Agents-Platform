'use client';
import type { Roadmap, RoadmapItem, RoadmapProgressView } from '@lms/types';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { importanceLabels } from './roadmap-graph';
import { progressLabels } from '../learner/roadmap-learner-provider';
import { getTechTheme } from './roadmap-tech-theme';
import { orderedRoadmapGroups } from '../roadmap-group-order';
import { orderedRoadmapPlacements } from './roadmap-placement-order';

export function RoadmapSections({ roadmap, items, progress, itemHref, onOpen, itemLabels, statusLabels = progressLabels, informationalItemIds }: {
 roadmap: Roadmap; items: RoadmapItem[]; progress?: RoadmapProgressView | null;
 itemHref: (id: string) => string;
 onOpen: (event: React.MouseEvent<HTMLAnchorElement>, id: string) => void;
 itemLabels?: Record<string, string>; statusLabels?: Record<string, string>;
 informationalItemIds?: ReadonlySet<string>;
}) {
 const orderedPlacements = orderedRoadmapPlacements(roadmap);
 const placementNumbers = new Map(orderedPlacements.map((placement, index) => [placement.id, index + 1] as const));
 return (
        <div className="flex flex-col gap-10">
          {orderedRoadmapGroups(roadmap.groups).map((group, groupIdx) => (
            <section key={group.id} className="flex flex-col gap-4">
              <div className="flex items-center gap-2.5 border-b border-border/70 pb-3">
                <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 font-mono text-xs font-bold text-primary">
                  {String(groupIdx + 1).padStart(2, '0')}
                </span>
                <h2 className="text-h2 font-bold tracking-tight text-foreground">{group.title}</h2>
                {group.parentId && (
                  <span className="text-xs text-muted-foreground ml-auto">
                    Thuộc {roadmap.groups.find(g => g.id === group.parentId)?.title}
                  </span>
                )}
              </div>

              <ol className="divide-y divide-border/60 rounded-2xl border border-border/80 bg-card/90 shadow-2xs backdrop-blur-sm overflow-hidden">
                {orderedPlacements.filter(p => p.groupId === group.id).map(placement => {
                  const item = items.find(i => i.id === placement.itemId);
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
                            #{String(placementNumbers.get(placement.id) ?? 0).padStart(2, '0')}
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
                                href={itemHref(placement.itemId)}
                                onClick={event => onOpen(event, placement.itemId)}
                              >
                                {item?.title ?? itemLabels?.[placement.itemId] ?? placement.itemId}
                              </a>
                              <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-md", theme.badgeStyles)}>
                                {theme.domainLabel}
                              </span>
                            </div>
                            <Badge variant="outline" className="text-xs">
                              {importanceLabels[placement.importance]}
                              {placement.branchId && ` · ${roadmap.branches.find(b => b.id === placement.branchId)?.title}`}
                            </Badge>
                          </div>

                          <p className="text-sm leading-relaxed text-muted-foreground">{placement.context}</p>

                          {informationalItemIds?.has(placement.itemId) ? (
                            <p className="text-xs text-muted-foreground">Chưa được NexEdu hỗ trợ · chỉ thông tin</p>
                          ) : progress && progress.statuses[placement.itemId] && progress.statuses[placement.itemId] !== 'NOT_STARTED' ? (
                            <p className="text-xs text-primary font-medium mt-1">
                              {statusLabels[progress.statuses[placement.itemId]]}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {roadmap.relations.filter(r => r.toPlacementId === placement.id).map(relation => {
                        const from = roadmap.placements.find(p => p.id === relation.fromPlacementId)!;
                        return (
                          <div key={relation.id} className="ml-11 rounded-lg bg-muted/40 p-2 text-xs leading-relaxed text-muted-foreground flex items-center gap-1.5">
                            <span className="font-semibold text-foreground/80">
                              {relation.type === 'PREREQUISITE' ? 'Nền tảng nên học trước' : 'Khuyến nghị học trước'}:
                            </span>
                            <a
                              href={itemHref(from.itemId)}
                              className="text-primary font-medium underline underline-offset-2"
                              onClick={event => onOpen(event, from.itemId)}
                            >
                              {items.find(i => i.id === from.itemId)?.title ?? itemLabels?.[from.itemId] ?? from.itemId}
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
 );
}
