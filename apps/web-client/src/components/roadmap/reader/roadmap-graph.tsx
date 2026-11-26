'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Roadmap, RoadmapItem, RoadmapProgressView } from '@lms/types';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Filter,
  GitBranch,
  Layers,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getTechTheme, type TechDomain } from './roadmap-tech-theme';
import { orderedRoadmapGroups } from '../roadmap-group-order';
import { orderedRoadmapPlacements } from './roadmap-placement-order';
import { progressLabels } from '../learner/roadmap-learner-provider';

export const importanceLabels = {
  REQUIRED: 'Cốt lõi',
  RECOMMENDED: 'Khuyến nghị',
  OPTIONAL: 'Tùy chọn',
};

const importanceVariants: Record<'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL', string> = {
  REQUIRED: 'border-blue-700/30 bg-blue-50 text-blue-900 font-semibold',
  RECOMMENDED: 'border-sky-600/30 bg-sky-50 text-sky-950 font-medium',
  OPTIONAL: 'border-slate-300 bg-slate-50 text-slate-800 font-normal',
};

type ImportanceFilter = 'ALL' | 'CORE' | 'SUPPLEMENTAL';

export function RoadmapGraph({
  roadmap,
  items,
  activeItem,
  choices,
  progress,
  onOpen,
  itemHref,
  itemLabels,
  statusLabels = progressLabels,
  informationalItemIds,
}: {
  roadmap: Roadmap;
  items: RoadmapItem[];
  activeItem: string | null;
  choices: Record<string, string>;
  progress?: RoadmapProgressView | null;
  onOpen: (event: React.MouseEvent<HTMLAnchorElement>, id: string) => void;
  itemHref?: (id: string) => string;
  itemLabels?: Record<string, string>;
  statusLabels?: Record<string, string>;
  informationalItemIds?: ReadonlySet<string>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const markerPrereqId = useId().replace(/:/g, '') + '-prereq';
  const markerRecId = useId().replace(/:/g, '') + '-rec';
  const markerDepId = useId().replace(/:/g, '') + '-dep';

  const [paths, setPaths] = useState<
    {
      id: string;
      d: string;
      recommended: boolean;
      related: boolean;
      isPrereqToSelected: boolean;
      isDepFromSelected: boolean;
    }[]
  >([]);
  const [focused, setFocused] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const placementNumbers = useMemo(
    () => new Map(orderedRoadmapPlacements(roadmap).map((placement, index) => [placement.id, index + 1] as const)),
    [roadmap],
  );
  const [importanceFilter, setImportanceFilter] = useState<ImportanceFilter>('ALL');
  const [domainFilter, setDomainFilter] = useState<'ALL' | TechDomain>('ALL');

  const selected = activeItem ?? focused;

  // Selected item placement and relation relationships
  const selectedPlacement = useMemo(
    () => (selected ? roadmap.placements.find((p) => p.itemId === selected) : null),
    [selected, roadmap.placements],
  );

  const { prereqPlacementIds, dependentPlacementIds, relatedPlacementIds } = useMemo(() => {
    if (!selectedPlacement) {
      return {
        prereqPlacementIds: new Set<string>(),
        dependentPlacementIds: new Set<string>(),
        relatedPlacementIds: new Set<string>(),
      };
    }
    const prereqs = new Set(
      roadmap.relations
        .filter((r) => r.toPlacementId === selectedPlacement.id)
        .map((r) => r.fromPlacementId),
    );
    const dependents = new Set(
      roadmap.relations
        .filter((r) => r.fromPlacementId === selectedPlacement.id)
        .map((r) => r.toPlacementId),
    );
    return {
      prereqPlacementIds: prereqs,
      dependentPlacementIds: dependents,
      relatedPlacementIds: new Set([selectedPlacement.id, ...prereqs, ...dependents]),
    };
  }, [selectedPlacement, roadmap.relations]);

  useEffect(() => {
    const canvas = root.current;
    if (!canvas) return;

    const measure = () => {
      const rect = canvas.getBoundingClientRect();
      const elements = new Map(
        Array.from(canvas.querySelectorAll<HTMLElement>('[data-placement-id]')).map((node) => [
          node.dataset.placementId!,
          node.getBoundingClientRect(),
        ]),
      );

      setSize({ width: rect.width / zoom, height: rect.height / zoom });

      setPaths(
        roadmap.relations.flatMap((relation) => {
          const from = elements.get(relation.fromPlacementId);
          const to = elements.get(relation.toPlacementId);
          if (!from || !to) return [];

          const fromPlacement = roadmap.placements.find((p) => p.id === relation.fromPlacementId);
          const toPlacement = roadmap.placements.find((p) => p.id === relation.toPlacementId);
          const fromItem = fromPlacement?.itemId;
          const toItem = toPlacement?.itemId;

          const isPrereqToSelected = Boolean(selected && toItem === selected);
          const isDepFromSelected = Boolean(selected && fromItem === selected);
          const related = isPrereqToSelected || isDepFromSelected;

          const dy = to.top - from.top;
          const isRoughlySameRow = Math.abs(dy) < 40;

          let x1: number;
          let y1: number;
          let x2: number;
          let y2: number;
          let d: string;

          if (isRoughlySameRow) {
            // Horizontal relation
            const span = Math.abs(to.left - from.left);
            if (span > 220) {
              // Arc cleanly above intermediate cards in the same row
              x1 = (from.left + from.width / 2 - rect.left) / zoom;
              y1 = (from.top - rect.top) / zoom;
              x2 = (to.left + to.width / 2 - rect.left) / zoom;
              y2 = (to.top - rect.top) / zoom;
              const arch = Math.min(34, Math.max(20, span * 0.06));
              d = `M${x1},${y1} C${x1},${y1 - arch} ${x2},${y2 - arch} ${x2},${y2}`;
            } else if (to.left >= from.right - 10) {
              x1 = (from.right - rect.left) / zoom;
              y1 = (from.top + from.height / 2 - rect.top) / zoom;
              x2 = (to.left - rect.left) / zoom;
              y2 = (to.top + to.height / 2 - rect.top) / zoom;
              const curve = Math.max(18, (x2 - x1) * 0.42);
              d = `M${x1},${y1} C${x1 + curve},${y1} ${x2 - curve},${y2} ${x2},${y2}`;
            } else {
              x1 = (from.left - rect.left) / zoom;
              y1 = (from.top + from.height / 2 - rect.top) / zoom;
              x2 = (to.right - rect.left) / zoom;
              y2 = (to.top + to.height / 2 - rect.top) / zoom;
              const curve = Math.max(18, (x1 - x2) * 0.42);
              d = `M${x1},${y1} C${x1 - curve},${y1} ${x2 + curve},${y2} ${x2},${y2}`;
            }
          } else if (dy >= 40) {
            // Downward relation: exits from bottom of source, enters top of target
            x1 = (from.left + from.width / 2 - rect.left) / zoom;
            y1 = (from.bottom - rect.top) / zoom;
            x2 = (to.left + to.width / 2 - rect.left) / zoom;
            y2 = (to.top - rect.top) / zoom;

            if (Math.abs(x1 - x2) < 8) {
              d = `M${x1},${y1} L${x2},${y2}`;
            } else {
              const gutterDrop = Math.min(36, Math.max(20, Math.abs(y2 - y1) * 0.42));
              d = `M${x1},${y1} C${x1},${y1 + gutterDrop} ${x2},${y2 - gutterDrop} ${x2},${y2}`;
            }
          } else {
            // Upward relation: exits from top of source, enters bottom of target
            x1 = (from.left + from.width / 2 - rect.left) / zoom;
            y1 = (from.top - rect.top) / zoom;
            x2 = (to.left + to.width / 2 - rect.left) / zoom;
            y2 = (to.bottom - rect.top) / zoom;

            const gutterRise = Math.min(36, Math.max(20, Math.abs(y1 - y2) * 0.42));
            d = `M${x1},${y1} C${x1},${y1 - gutterRise} ${x2},${y2 + gutterRise} ${x2},${y2}`;
          }

          return [
            {
              id: relation.id,
              d,
              recommended: relation.type === 'RECOMMENDED_BEFORE',
              related,
              isPrereqToSelected,
              isDepFromSelected,
            },
          ];
        }),
      );
    };

    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    canvas.querySelectorAll('[data-placement-id]').forEach((element) => observer.observe(element));
    measure();

    return () => observer.disconnect();
  }, [roadmap, selected, zoom]);

  const itemMap = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  // Discover available domains in this roadmap
  const availableDomains = useMemo(() => {
    const set = new Set<TechDomain>();
    for (const p of roadmap.placements) {
      const item = itemMap.get(p.itemId);
      const theme = getTechTheme(p.itemId, item?.title, p.context);
      set.add(theme.domain);
    }
    return Array.from(set);
  }, [roadmap.placements, itemMap]);

  const handleZoomIn = () => setZoom((prev) => Math.min(1.25, Number((prev + 0.1).toFixed(2))));
  const handleZoomOut = () => setZoom((prev) => Math.max(0.75, Number((prev - 0.1).toFixed(2))));
  const handleZoomReset = () => setZoom(1);

  // Keyboard navigation for zoom & clearing focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((prev) => Math.min(1.25, Number((prev + 0.1).toFixed(2))));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setZoom((prev) => Math.max(0.75, Number((prev - 0.1).toFixed(2))));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      } else if (e.key === 'Escape') {
        setFocused(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="space-y-6 rounded-3xl border border-white/80 bg-white/50 p-4 shadow-sm backdrop-blur-md md:p-6 lg:p-8">
      {/* Interactive Controls & Legend Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-background/85 p-3.5 shadow-2xs backdrop-blur-md sm:gap-4 md:p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Importance Highlight Filter */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="Làm nổi bật theo mức độ">
            <span className="mr-1 flex items-center gap-1 font-semibold text-muted-foreground">
              <Filter className="size-3.5" aria-hidden="true" />
              Làm nổi bật:
            </span>
            {([
              { id: 'ALL', label: 'Tất cả' },
              { id: 'CORE', label: 'Cốt lõi' },
              { id: 'SUPPLEMENTAL', label: 'Bổ sung' },
            ] as const).map((level) => {
              const isCurrent = importanceFilter === level.id;
              return (
                <button
                  key={level.id}
                  type="button"
                  aria-pressed={isCurrent}
                  onClick={() => setImportanceFilter(level.id)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    isCurrent
                      ? 'bg-primary text-primary-foreground shadow-2xs'
                      : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {level.label}
                </button>
              );
            })}
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-lg"
              onClick={handleZoomOut}
              disabled={zoom <= 0.75}
              aria-label="Thu nhỏ sơ đồ"
            >
              <ZoomOut className="size-4" />
            </Button>
            <span className="min-w-10 text-center font-mono text-xs font-semibold tabular-nums text-muted-foreground">
              {Math.round(zoom * 100)}%
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-lg"
              onClick={handleZoomIn}
              disabled={zoom >= 1.25}
              aria-label="Phóng to sơ đồ"
            >
              <ZoomIn className="size-4" />
            </Button>
            {zoom !== 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                onClick={handleZoomReset}
                aria-label="Khôi phục tỉ lệ 100%"
              >
                <RotateCcw className="size-3.5" />
              </Button>
            )}
          </div>
        </div>

        {/* Domain Highlighting Chips & Visual Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3 text-xs">
          {availableDomains.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-muted-foreground">Lĩnh vực:</span>
              <button
                type="button"
                onClick={() => setDomainFilter('ALL')}
                className={cn(
                  'rounded-md px-2 py-0.5 text-xs font-medium transition-colors',
                  domainFilter === 'ALL'
                    ? 'bg-foreground text-background font-semibold'
                    : 'bg-muted/50 text-muted-foreground hover:text-foreground',
                )}
              >
                Tất cả ({roadmap.placements.length})
              </button>
              {availableDomains.map((dom) => {
                const sampleItem = roadmap.placements.find(
                  (p) => getTechTheme(p.itemId, itemMap.get(p.itemId)?.title, p.context).domain === dom,
                );
                const theme = sampleItem
                  ? getTechTheme(sampleItem.itemId, itemMap.get(sampleItem.itemId)?.title, sampleItem.context)
                  : null;
                const isCurrent = domainFilter === dom;
                return (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => setDomainFilter(dom)}
                    className={cn(
                      'flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium transition-colors border',
                      isCurrent
                        ? 'border-primary bg-primary/10 text-primary font-semibold shadow-2xs'
                        : 'border-transparent bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {theme && <theme.icon className="size-3 shrink-0" aria-hidden="true" />}
                    <span>{theme?.domainLabel ?? dom}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Graph Legend */}
          <div className="hidden sm:flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground ml-auto">
            <div className="flex items-center gap-1.5" title="Gợi ý nền tảng nên học trước">
              <span className="h-0.5 w-4 rounded-full bg-blue-600 inline-block" />
              <span className="font-medium text-foreground/80">Nền tảng nên học trước</span>
            </div>
            <div className="flex items-center gap-1.5" title="Khuyến nghị học trước để tiếp thu nhanh hơn">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-sky-500 inline-block" />
              <span>Khuyến nghị</span>
            </div>
            <div className="flex items-center gap-1.5" title="Chủ đề tiếp nối theo quan hệ trong lộ trình">
              <span className="h-0.5 w-4 rounded-full bg-emerald-600 inline-block" />
              <span>Chủ đề tiếp nối</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Graph Content Area */}
      <div ref={containerRef} className="overflow-x-auto overflow-y-visible pb-6">
        <div
          ref={root}
          style={{ transform: zoom !== 1 ? `scale(${zoom})` : undefined, transformOrigin: 'top center' }}
          className="relative flex flex-col gap-12 transition-transform duration-150 min-w-[340px]"
        >
          {/* SVG Connectors overlay (at z-0 so lines stay strictly underneath cards) */}
          <svg
            aria-hidden="true"
            width={size.width}
            height={size.height}
            className="pointer-events-none absolute inset-0 z-0 overflow-visible transition-opacity duration-200"
          >
            <defs>
              <marker
                id={markerPrereqId}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#2563eb" />
              </marker>
              <marker
                id={markerRecId}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#0284c7" opacity="0.85" />
              </marker>
              <marker
                id={markerDepId}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#059669" />
              </marker>
            </defs>
            {paths.map((path) => {
              let stroke = '#2563eb';
              let strokeWidth = path.recommended ? 1.5 : 1.75;
              let strokeOpacity = 0.42;
              let marker = path.recommended ? markerRecId : markerPrereqId;

              if (selected) {
                if (path.isPrereqToSelected) {
                  stroke = '#2563eb'; // blue-600
                  strokeWidth = 3;
                  strokeOpacity = 1;
                  marker = markerPrereqId;
                } else if (path.isDepFromSelected) {
                  stroke = '#059669'; // emerald-600
                  strokeWidth = 3;
                  strokeOpacity = 1;
                  marker = markerDepId;
                } else {
                  strokeOpacity = 0.05;
                  strokeWidth = 1;
                }
              }

              return (
                <path
                  key={path.id}
                  data-relation-id={path.id}
                  d={path.d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeOpacity={strokeOpacity}
                  strokeLinecap="round"
                  strokeDasharray={path.recommended ? '5 5' : undefined}
                  markerEnd={`url(#${marker})`}
                  className="transition-all duration-200"
                />
              );
            })}
          </svg>

          {/* Milestone Groups / Learning Stages */}
          {orderedRoadmapGroups(roadmap.groups)
            .map((group, groupIdx) => {
              const groupPlacements = roadmap.placements.filter((p) => p.groupId === group.id);
              const groupBranches = roadmap.branches.filter((b) =>
                groupPlacements.some((p) => p.branchId === b.id),
              );

              return (
                <section
                  key={group.id}
                  className="relative flex flex-col gap-6"
                  aria-label={group.title}
                >
                  {/* Stage Milestone Header */}
                  <div className="relative flex flex-col gap-2 rounded-2xl border border-border/70 bg-gradient-to-r from-card/90 via-card/70 to-transparent p-4 shadow-2xs backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary font-mono text-sm font-bold shadow-2xs">
                        {String(groupIdx + 1).padStart(2, '0')}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                            Giai đoạn {groupIdx + 1}
                          </span>
                          {group.parentId && (
                            <span className="text-[11px] text-muted-foreground">
                              · Thuộc {roadmap.groups.find((g) => g.id === group.parentId)?.title}
                            </span>
                          )}
                        </div>
                        <h2 className="text-h2 font-bold tracking-tight text-foreground">{group.title}</h2>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-muted-foreground pl-12 sm:pl-0">
                      <span className="rounded-md bg-muted/60 px-2 py-0.5 font-medium text-foreground/80">
                        {groupPlacements.length} chủ đề
                      </span>
                      {groupBranches.length > 1 && (
                        <span className="flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 font-medium text-primary">
                          <GitBranch className="size-3" aria-hidden="true" />
                          {groupBranches.length} nhánh lựa chọn
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Group Tracks: Common core vs Specialized branches */}
                  <div className="grid gap-8 md:grid-cols-2">
                    {[
                      null,
                      ...roadmap.branches.filter((branch) =>
                        groupPlacements.some((p) => p.branchId === branch.id),
                      ),
                    ].map((branchBucket) => {
                      const placements = groupPlacements
                        .filter((p) => (p.branchId ?? null) === (branchBucket?.id ?? null))
                        .sort((a, b) => a.order - b.order);

                      if (!placements.length) return null;

                      const branchCount = groupBranches.length;

                      return (
                        <div
                          key={branchBucket?.id ?? 'common'}
                          className={cn(
                            'relative flex min-w-0 flex-col gap-4',
                            (!branchBucket || branchCount === 1) && 'md:col-span-2',
                          )}
                        >
                          {roadmap.branches.length > 1 && (
                            <div className="flex items-center gap-2 rounded-lg bg-muted/30 px-3 py-1.5 text-xs">
                              {branchBucket ? (
                                <GitBranch className="size-4 text-primary shrink-0" aria-hidden="true" />
                              ) : (
                                <Layers className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                              )}
                              <h3 className="font-semibold text-foreground">
                                {branchBucket ? branchBucket.title : 'Khối kiến thức chung'}
                                {branchBucket && (
                                  <span className="ml-2 font-normal text-muted-foreground">· Nhánh rẽ</span>
                                )}
                              </h3>
                              {branchBucket && branchBucket.scope.inScope.length > 0 && (
                                <span className="ml-auto text-[11px] text-muted-foreground hidden lg:inline">
                                  {branchBucket.scope.inScope.slice(0, 2).join(', ')}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Node Cards Grid */}
                          <ol
                            className={cn(
                              'grid gap-x-7 gap-y-8',
                              (!branchBucket || branchCount === 1)
                                ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                                : 'grid-cols-1 xl:grid-cols-2',
                            )}
                          >
                            {placements.map((placement) => {
                              const item = itemMap.get(placement.itemId);
                              const branch = roadmap.branches.find((b) => b.id === placement.branchId);
                              const chosen =
                                placement.choiceMembership &&
                                choices[placement.choiceMembership.choiceSetId] ===
                                  placement.choiceMembership.candidateId;
                              const isItemSelected = selected === placement.itemId;
                              const isImportanceHighlighted =
                                importanceFilter !== 'ALL' &&
                                (importanceFilter === 'CORE'
                                  ? placement.importance === 'REQUIRED'
                                  : placement.importance !== 'REQUIRED');
                              const isImportanceFiltered =
                                importanceFilter !== 'ALL' && !isImportanceHighlighted;

                              // Tech domain styling
                              const techTheme = getTechTheme(placement.itemId, item?.title, placement.context);
                              const TechIcon = techTheme.icon;
                              const isDomainFiltered =
                                domainFilter !== 'ALL' && techTheme.domain !== domainFilter;

                              // Relationship state relative to currently selected/focused node
                              const isPrereq = prereqPlacementIds.has(placement.id);
                              const isDependent = dependentPlacementIds.has(placement.id);
                              const isRelated = relatedPlacementIds.has(placement.id);
                              const isDimmedByFilter = isImportanceFiltered || isDomainFiltered;
                              const isDimmedByFocus = Boolean(selected && !isRelated);
                              const isDimmed = isDimmedByFilter || isDimmedByFocus;

                              // Progress status if learner is logged in
                              const informational = informationalItemIds?.has(placement.itemId);
                              const itemStatus = informational ? undefined : progress?.statuses[placement.itemId];
                              const itemStatusLabel = itemStatus ? statusLabels[itemStatus] ?? progressLabels[itemStatus] : '';
                              const isCompleted = itemStatus === 'COMPLETED';
                              const isReviewed = itemStatus === 'REVIEWED';
                              const isLearning = itemStatus === 'LEARNING';

                              return (
                                <li
                                  key={placement.id}
                                  id={`roadmap-item-${placement.itemId}`}
                                  data-placement-id={placement.id}
                                  className={cn(
                                    'group relative z-10 flex min-w-0 flex-col justify-between rounded-2xl border p-3.5 shadow-2xs backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm bg-card/95',
                                    techTheme.cardStyles,
                                    chosen && 'ring-1 ring-primary/40',
                                    isImportanceHighlighted && 'ring-2 ring-primary/45 border-primary/50 shadow-sm',
                                    isItemSelected && cn('ring-2 ring-primary ring-offset-2 z-20 shadow-md', techTheme.cardActiveStyles),
                                    isPrereq && 'ring-2 ring-blue-500 ring-offset-1 border-blue-400 bg-blue-50/50 shadow-xs z-15',
                                    isDependent && 'ring-2 ring-emerald-500 ring-offset-1 border-emerald-400 bg-emerald-50/50 shadow-xs z-15',
                                    isDimmed && 'grayscale-[45%] border-border/50 hover:grayscale-0',
                                  )}
                                  onMouseEnter={() => setFocused(placement.itemId)}
                                  onMouseLeave={() => setFocused(null)}
                                  onFocus={() => setFocused(placement.itemId)}
                                  onBlur={(event) => {
                                    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
                                  }}
                                >
                                  {/* Top Row: Tech Icon + Step Order + Importance Badge + Status */}
                                  <div className="flex flex-col gap-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-2">
                                        <div
                                          className={cn(
                                            'flex size-8 items-center justify-center rounded-lg shadow-2xs transition-transform group-hover:scale-105',
                                            techTheme.iconStyles,
                                          )}
                                          title={techTheme.domainLabel}
                                        >
                                          <TechIcon className="size-4" aria-hidden="true" />
                                        </div>
                                        <span className="font-mono text-xs font-bold tabular-nums text-muted-foreground">
                                          #{String(placementNumbers.get(placement.id) ?? 0).padStart(2, '0')}
                                        </span>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1.5 justify-end">
                                        {isPrereq && (
                                          <span className="flex items-center gap-1 rounded-full border border-blue-300 bg-blue-100/95 px-2 py-0.5 text-[10px] font-bold text-blue-900 shadow-2xs">
                                            <ArrowDown className="size-3 text-blue-700" aria-hidden="true" />
                                            Nên học trước
                                          </span>
                                        )}
                                        {isDependent && (
                                          <span className="flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100/95 px-2 py-0.5 text-[10px] font-bold text-emerald-900 shadow-2xs">
                                            <ArrowRight className="size-3 text-emerald-700" aria-hidden="true" />
                                            Chủ đề tiếp nối
                                          </span>
                                        )}
                                        {isCompleted && (
                                          <span className="flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-950">
                                            <CheckCircle2 className="size-3 text-emerald-700" aria-hidden="true" />
                                            {itemStatusLabel}
                                          </span>
                                        )}
                                        {isReviewed && (
                                          <span className="flex items-center gap-1 rounded-full border border-sky-300 bg-sky-100/90 px-2 py-0.5 text-[11px] font-semibold text-sky-950">
                                            <RotateCcw className="size-3 text-sky-700" aria-hidden="true" />
                                            {itemStatusLabel}
                                          </span>
                                        )}
                                        {isLearning && (
                                          <span className="flex items-center gap-1 rounded-full border border-blue-300 bg-blue-100/90 px-2 py-0.5 text-[11px] font-semibold text-blue-900 animate-pulse">
                                            <Clock className="size-3 text-blue-700" aria-hidden="true" />
                                            {itemStatusLabel}
                                          </span>
                                        )}
                                        {informational ? <span className="text-[11px] font-medium text-muted-foreground">Chưa được hỗ trợ</span> : null}
                                        <Badge
                                          variant="outline"
                                          className={cn('text-xs py-0 px-2', importanceVariants[placement.importance])}
                                        >
                                          {importanceLabels[placement.importance]}
                                        </Badge>
                                      </div>
                                    </div>

                                    {/* Tech Domain Tag */}
                                    <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                                      <span>{techTheme.domainLabel}</span>
                                    </div>

                                    {/* Item Title Link */}
                                    <a
                                      data-item-link
                                      href={itemHref?.(placement.itemId) ?? `/roadmaps/${roadmap.slug}/items/${placement.itemId}`}
                                      onClick={(event) => onOpen(event, placement.itemId)}
                                      className="min-h-[2.6rem] font-bold text-[15px] leading-snug text-foreground group-hover:text-primary transition-colors underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm line-clamp-2"
                                    >
                                      {item?.title ?? itemLabels?.[placement.itemId] ?? placement.itemId}
                                    </a>

                                    {/* Concept context snippet */}
                                    {placement.context && (
                                      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                                        {placement.context}
                                      </p>
                                    )}
                                  </div>

                                  {/* Card Footer: Branch Indicator & Action Affordance */}
                                  <div className="mt-2.5 flex items-center justify-between border-t border-border/50 pt-2 text-xs text-muted-foreground">
                                    {branch && roadmap.branches.length > 1 ? (
                                      <div className="flex items-center gap-1.5 font-medium">
                                        <GitBranch className="size-3 text-primary shrink-0" aria-hidden="true" />
                                        <span className="line-clamp-1">{branch.title}</span>
                                        {chosen && (
                                          <span className="rounded-full bg-primary/10 px-1.5 py-0.2 text-[10px] font-bold text-primary">
                                            Đang xem
                                          </span>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-[11px] text-muted-foreground/75">Kiến thức cốt lõi</span>
                                    )}

                                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary/80 group-hover:text-primary transition-colors">
                                      <span>Chi tiết</span>
                                      <ArrowUpRight className="size-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                                    </span>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
        </div>
      </div>

      {/* Selected Item Connection Details Inspector Card */}
      {selected && (
        <div
          className="mt-6 flex flex-col gap-4 rounded-2xl border border-primary/20 bg-primary/[0.03] p-5 shadow-xs backdrop-blur-sm"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-3 border-b border-primary/15 pb-3">
            <div className="flex items-center gap-2 text-primary font-bold text-sm md:text-base">
              <Sparkles className="size-4 shrink-0" aria-hidden="true" />
              <span>Liên kết kiến thức: {itemMap.get(selected)?.title ?? selected}</span>
            </div>
            <Badge variant="outline" className="border-primary/30 text-primary text-xs">
              Mạng lưới quan hệ
            </Badge>
          </div>

          <div className="grid gap-4 md:grid-cols-2 text-xs">
            {/* Inbound Prerequisites */}
            <div className="flex flex-col gap-2 rounded-xl bg-background/80 p-3.5 border border-border/70">
              <span className="font-bold text-foreground flex items-center gap-1.5">
                <ArrowDown className="size-3.5 text-blue-600" aria-hidden="true" />
                Nền tảng nên học trước:
              </span>
              {roadmap.relations.filter((r) => {
                const to = roadmap.placements.find((p) => p.id === r.toPlacementId);
                return to?.itemId === selected;
              }).length === 0 ? (
                <p className="text-muted-foreground italic">Chưa có gợi ý nền tảng học trước.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {roadmap.relations
                    .filter((r) => roadmap.placements.find((p) => p.id === r.toPlacementId)?.itemId === selected)
                    .map((rel) => {
                      const fromPlacement = roadmap.placements.find((p) => p.id === rel.fromPlacementId);
                      const fromItem = fromPlacement ? itemMap.get(fromPlacement.itemId) : null;
                      return (
                        <li key={rel.id} className="flex flex-col gap-0.5 border-l-2 border-primary/50 pl-2.5">
                          <span className="font-semibold text-primary">
                            {fromItem?.title ?? fromPlacement?.itemId}
                          </span>
                          <span className="text-muted-foreground">{rel.reason}</span>
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>

            {/* Outbound Unlocked Topics */}
            <div className="flex flex-col gap-2 rounded-xl bg-background/80 p-3.5 border border-border/70">
              <span className="font-bold text-foreground flex items-center gap-1.5">
                <ArrowRight className="size-3.5 text-emerald-600" aria-hidden="true" />
                Mở ra các chủ đề tiếp theo:
              </span>
              {roadmap.relations.filter((r) => {
                const from = roadmap.placements.find((p) => p.id === r.fromPlacementId);
                return from?.itemId === selected;
              }).length === 0 ? (
                <p className="text-muted-foreground italic">Đây là điểm đích trong sơ đồ hoặc chủ đề mở rộng.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {roadmap.relations
                    .filter((r) => roadmap.placements.find((p) => p.id === r.fromPlacementId)?.itemId === selected)
                    .map((rel) => {
                      const toPlacement = roadmap.placements.find((p) => p.id === rel.toPlacementId);
                      const toItem = toPlacement ? itemMap.get(toPlacement.itemId) : null;
                      return (
                        <li key={rel.id} className="flex flex-col gap-0.5 border-l-2 border-emerald-500/50 pl-2.5">
                          <span className="font-semibold text-foreground">
                            {toItem?.title ?? toPlacement?.itemId}
                          </span>
                          <span className="text-muted-foreground">{rel.reason}</span>
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
