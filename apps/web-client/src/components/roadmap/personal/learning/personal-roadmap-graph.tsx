'use client';

import type { PersonalRoadmapDocument, PersonalProgressView, PersonalRoadmapResolutions } from '@lms/types';
import Link from 'next/link';
import { ArrowDown, ArrowDownRight, ArrowUp, BookOpen, Check, Circle, GitBranch, Layers, LockKeyhole, Pencil, Plus, X } from 'lucide-react';
import { useId, useMemo } from 'react';
import { learningStatusLabels } from './personal-learning';
import { orderedRoadmapGroups } from '../../roadmap-group-order';
import { getTechTheme } from '../../reader/roadmap-tech-theme';
import { cn } from '@/lib/utils';

type ProjectedRelation = {
  id: string;
  sourcePlacementId: string;
  sourceLabel: string;
  type: 'PREREQUISITE' | 'RECOMMENDED_BEFORE';
  reason: string;
};

export type PersonalRoadmapPreviewResolution = PersonalRoadmapResolutions & { href?: string };

export function personalTrackClassName(layout: 'graph' | 'sections', _reorderable: boolean): string {
  if (layout === 'graph') return 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3';
  return 'grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3';
}

function isUnsupportedSkill(document: PersonalRoadmapDocument, placement: PersonalRoadmapDocument['placements'][number]): boolean {
  if (placement.ref.kind !== 'PRIVATE') return false;
  const privateItemId = placement.ref.privateItemId;
  return document.privateItems.some((item) => item.id === privateItemId && item.purpose === 'UNSUPPORTED_SKILL');
}

type ProjectedTrack = {
  branchId: string | null;
  title: string;
  placements: PersonalRoadmapDocument['placements'];
};

type ProjectedGroup = {
  id: string;
  title: string;
  parentTitle?: string;
  placements: PersonalRoadmapDocument['placements'];
  tracks: ProjectedTrack[];
};

export type PersonalRoadmapGraphProjection = {
  groups: ProjectedGroup[];
  incomingRelations: Map<string, ProjectedRelation[]>;
  choiceByPlacement: Map<string, { choiceSetId: string; title: string; candidateTitle: string; candidateId: string }>;
  placementCount: number;
};

function displayLabel(document: PersonalRoadmapDocument, labels: Record<string, string>, placementId: string): string {
  const savedLabel = labels[placementId]?.trim();
  if (savedLabel) return savedLabel;
  const placement = document.placements.find((item) => item.id === placementId);
  if (!placement) return 'Mục đã lưu';
  if (placement.ref.kind === 'CANONICAL') return `Chủ đề ${placement.ref.itemId}`;
  const privateItemId = placement.ref.privateItemId;
  return document.privateItems.find((item) => item.id === privateItemId)?.title || 'Mục riêng tư';
}

export function projectPersonalRoadmapGraph(
  document: PersonalRoadmapDocument,
  labels: Record<string, string>,
): PersonalRoadmapGraphProjection {
  const groupsById = new Map(document.groups.map((group) => [group.id, group]));
  const branchesById = new Map(document.branches.map((branch) => [branch.id, branch]));
  const placements = [...document.placements].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const groups = orderedRoadmapGroups(document.groups)
    .map((group): ProjectedGroup => {
      const inGroup = placements.filter((placement) => placement.groupId === group.id);
      const branchIds = [...new Set(inGroup.flatMap((placement) => placement.branchId ? [placement.branchId] : []))];
      const tracks: ProjectedTrack[] = [];
      const common = inGroup.filter((placement) => !placement.branchId);
      if (common.length) tracks.push({ branchId: null, title: 'Phần chung', placements: common });
      for (const branchId of branchIds) {
        const branch = branchesById.get(branchId);
        tracks.push({ branchId, title: branch?.title ?? `Nhánh ${branchId}`, placements: inGroup.filter((placement) => placement.branchId === branchId) });
      }
      return { id: group.id, title: group.title, parentTitle: group.parentId ? groupsById.get(group.parentId)?.title : undefined, placements: inGroup, tracks };
    });

  const placementIds = new Set(placements.map((placement) => placement.id));
  const incomingRelations = new Map<string, ProjectedRelation[]>();
  for (const relation of document.relations) {
    if (!placementIds.has(relation.fromPlacementId) || !placementIds.has(relation.toPlacementId)) continue;
    const rows = incomingRelations.get(relation.toPlacementId) ?? [];
    rows.push({
      id: relation.id,
      sourcePlacementId: relation.fromPlacementId,
      sourceLabel: displayLabel(document, labels, relation.fromPlacementId),
      type: relation.type,
      reason: relation.reason,
    });
    incomingRelations.set(relation.toPlacementId, rows);
  }

  const choiceByPlacement = new Map<string, { choiceSetId: string; title: string; candidateTitle: string; candidateId: string }>();
  for (const placement of placements) {
    const membership = placement.choiceMembership;
    if (!membership) continue;
    const set = document.choiceSets.find((choice) => choice.id === membership.choiceSetId);
    const candidate = set?.candidates.find((item) => item.id === membership.candidateId);
    if (!set || !candidate) continue;
    const candidateTitle = candidate.kind === 'BRANCH'
      ? branchesById.get(candidate.branchId)?.title ?? `Nhánh ${candidate.branchId}`
      : displayLabel(document, labels, candidate.placementId);
    choiceByPlacement.set(placement.id, { choiceSetId: set.id, title: set.title, candidateTitle, candidateId: candidate.id });
  }

  return { groups, incomingRelations, choiceByPlacement, placementCount: placements.length };
}

export function PersonalRoadmapGraph({
  document,
  labels,
  savedPlacementIds,
  selectedPlacementId,
  progress,
  resolutions = [],
  onOpen,
  layout = 'graph',
  onEdit,
  onAdd,
  onAddAfter,
  onRemove,
  onMoveStep,
  onReorder: _onReorder,
  preview = false,
}: {
  document: PersonalRoadmapDocument;
  labels: Record<string, string>;
  savedPlacementIds: ReadonlySet<string>;
  selectedPlacementId?: string | null;
  progress?: Pick<PersonalProgressView, 'statuses' | 'cursorPlacementId' | 'selectedChoices' | 'skippedPlacementIds'>;
  resolutions?: PersonalRoadmapPreviewResolution[];
  onOpen: (placementId: string) => void;
  layout?: 'graph' | 'sections';
  onEdit?: (placementId: string) => void;
  onAdd?: (groupId: string) => void;
  onAddAfter?: (groupId: string, afterPlacementId: string) => void;
  onRemove?: (placementId: string) => void;
  onMoveStep?: (placementId: string, delta: -1 | 1) => void;
  onReorder?: (placementId: string, destination: { groupId: string; branchId: string | null; index: number }) => void;
  preview?: boolean;
}) {
  const projection = useMemo(() => projectPersonalRoadmapGraph(document, labels), [document, labels]);
  const headingId = useId().replace(/:/g, '');
  const resolutionByItem = new Map(resolutions.map((resolution) => [resolution.itemId, resolution]));
  const visibleGroups = projection.groups.filter((group) => group.placements.length > 0 || Boolean(onAdd));
  const showTrackHeaders = document.branches.length > 1;
  let globalNumber = 0;

  return (
    <div className="min-w-0 rounded-2xl border border-border/80 bg-card/80 p-4 shadow-2xs backdrop-blur-sm md:p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-foreground">{layout === 'graph' ? 'Sơ đồ lộ trình' : 'Các phần trong lộ trình'}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{projection.placementCount} mục học · {onEdit ? 'Chọn bút chì trên mục để tùy chỉnh hoặc dùng nút lên/xuống để sắp xếp.' : 'Chọn một mục để mở nội dung và học.'}</p>
        </div>
        {showTrackHeaders && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground" aria-label="Chú giải sơ đồ">
            <span className="inline-flex items-center gap-1.5"><GitBranch className="size-3.5 text-primary" aria-hidden="true" />Nhánh lựa chọn</span>
          </div>
        )}
      </div>

      <div role="region" aria-label={preview ? 'Kỹ năng và các phần trong bản xem trước' : 'Sơ đồ các nhóm và mục đã lưu'} tabIndex={0}
        className="relative flex flex-col gap-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        {visibleGroups.map((group, groupIndex) => (
          <section key={group.id} aria-labelledby={`personal-roadmap-group-${headingId}-${groupIndex}`} className="relative z-10 flex flex-col gap-4">
            <header className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-gradient-to-r from-card/95 via-card/80 to-transparent p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 font-mono text-xs font-bold text-primary">
                  {String(groupIndex + 1).padStart(2, '0')}
                </div>
                <div className="min-w-0">
                  {group.parentTitle && <p className="text-[11px] font-medium text-primary">{group.parentTitle}</p>}
                  <h3 id={`personal-roadmap-group-${headingId}-${groupIndex}`} className="break-words text-base font-bold text-foreground">{group.title}</h3>
                </div>
              </div>
              <span className="w-fit rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{group.placements.length} mục</span>
            </header>

            {group.tracks.length ? (
              <div className="space-y-5">
                {group.tracks.map((track) => (
                  <section key={track.branchId ?? 'common'} aria-label={track.title} className="min-w-0">
                    {showTrackHeaders && (
                      <h4 className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {track.branchId ? <GitBranch className="size-3.5 shrink-0 text-primary" aria-hidden="true" /> : <Layers className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                        <span>{track.title}</span>
                      </h4>
                    )}
                    <ol className={personalTrackClassName(layout, false)}>
                      {track.placements.map((placement, placementIndex) => {
                        globalNumber += 1;
                        const cardOrder = globalNumber;
                        const label = displayLabel(document, labels, placement.id);
                        const saved = savedPlacementIds.has(placement.id);
                        const isSelected = selectedPlacementId === placement.id;
                        const isCursor = progress?.cursorPlacementId === placement.id;
                        const status = progress?.statuses?.[placement.id];
                        const unsupportedSkill = isUnsupportedSkill(document, placement);
                        const resolution = placement.ref.kind === 'CANONICAL' ? resolutionByItem.get(placement.ref.itemId) : undefined;
                        const relationRows = projection.incomingRelations.get(placement.id) ?? [];
                        const choice = projection.choiceByPlacement.get(placement.id);
                        const isChoiceSelected = choice && progress?.selectedChoices[choice.choiceSetId] === choice.candidateId;
                        const unsavedDescriptionId = `unsaved-placement-${headingId}-${encodeURIComponent(placement.id)}`;
                        const unsupportedDescriptionId = `unsupported-placement-${headingId}-${encodeURIComponent(placement.id)}`;
                        const theme = getTechTheme(placement.ref.kind === 'CANONICAL' ? placement.ref.itemId : placement.id, label, placement.context);
                        const ThemeIcon = theme.icon;

                        return (
                          <li key={placement.id}
                            data-personal-graph-placement={placement.id}
                            id={preview ? `career-preview-${placement.id}` : undefined}
                            className={cn('relative z-10 min-w-0', preview && 'scroll-mt-24')}>
                            <article aria-current={isSelected || isCursor ? 'step' : undefined}
                              className={cn(
                                'flex h-full min-w-0 flex-col justify-between rounded-2xl border bg-card/95 p-3.5 shadow-2xs transition-all',
                                isSelected ? 'border-primary ring-2 ring-primary/25' : 'border-border/80 hover:border-primary/40 hover:shadow-sm',
                              )}>
                              <div>
                                <div className="mb-2.5 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <div className={cn('flex size-8 shrink-0 items-center justify-center rounded-xl', theme.iconStyles)}>
                                      <ThemeIcon className="size-4" aria-hidden="true" />
                                    </div>
                                    <span className="font-mono text-xs font-bold text-muted-foreground">#{String(cardOrder).padStart(2, '0')}</span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    {onMoveStep && (
                                      <>
                                        <button type="button" disabled={placementIndex <= 0} onClick={() => onMoveStep(placement.id, -1)}
                                          aria-label={`Chuyển ${label} lên`} title={`Chuyển ${label} lên`}
                                          className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                          <ArrowUp className="size-3.5" aria-hidden="true" />
                                        </button>
                                        <button type="button" disabled={placementIndex >= track.placements.length - 1} onClick={() => onMoveStep(placement.id, 1)}
                                          aria-label={`Chuyển ${label} xuống`} title={`Chuyển ${label} xuống`}
                                          className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                          <ArrowDown className="size-3.5" aria-hidden="true" />
                                        </button>
                                      </>
                                    )}
                                    {onAddAfter && (
                                      <button type="button" onClick={() => onAddAfter(placement.groupId, placement.id)}
                                        aria-label={`Thêm mục sau ${label}`} title={`Thêm mục sau ${label}`}
                                        className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                        <Plus className="size-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                    {onEdit && (
                                      <button type="button" onClick={() => onEdit(placement.id)}
                                        aria-label={`Tùy chỉnh ${label}`} title={`Tùy chỉnh ${label}`}
                                        className="inline-flex size-7 items-center justify-center rounded-lg text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                        <Pencil className="size-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                    {onRemove && (
                                      <button type="button" onClick={() => onRemove(placement.id)}
                                        aria-label={`Bỏ ${label} khỏi lộ trình`} title={`Bỏ ${label} khỏi lộ trình`}
                                        className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                        <X className="size-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {preview ? (
                                  resolution?.state === 'AVAILABLE' && resolution.href ? (
                                    <Link prefetch={false} href={resolution.href} target="_blank" rel="noopener noreferrer"
                                      aria-label={`Mở ${label} trong catalog công khai (tab mới)`}
                                      className="flex min-w-0 items-start gap-2 text-sm font-semibold text-primary underline underline-offset-2 hover:text-primary/80">
                                      <span className="min-w-0 break-words">{label}</span>
                                      <span className="sr-only"> (mở tab mới)</span>
                                    </Link>
                                  ) : (
                                    <p className="flex min-w-0 items-start gap-2 text-sm font-semibold text-foreground">
                                      <span className="min-w-0 break-words">{label}</span>
                                    </p>
                                  )
                                ) : saved ? (
                                  <button type="button" onClick={() => onOpen(placement.id)}
                                    aria-label={`${label}. ${status ? learningStatusLabels[status] : 'Chưa có trạng thái'}. Mở mục đã lưu.`}
                                    aria-describedby={unsupportedSkill ? unsupportedDescriptionId : undefined}
                                    className="flex min-h-10 w-full min-w-0 items-start gap-2 rounded-lg text-left text-sm font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                    <span className="min-w-0 break-words">{label}</span>
                                  </button>
                                ) : (
                                  <button type="button" disabled aria-label={`${label}. Chưa lưu, không thể mở.`}
                                    aria-describedby={unsupportedSkill ? `${unsavedDescriptionId} ${unsupportedDescriptionId}` : unsavedDescriptionId}
                                    className="flex min-h-10 w-full min-w-0 items-start gap-2 text-left text-sm font-semibold text-muted-foreground disabled:cursor-not-allowed">
                                    <Circle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{label}</span>
                                  </button>
                                )}

                                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <span className="rounded-md border border-border/80 bg-muted/40 px-1.5 py-0.5 font-medium text-foreground/80">
                                    {placement.importance === 'REQUIRED' ? 'Cốt lõi' : placement.importance === 'RECOMMENDED' ? 'Khuyến nghị' : 'Tùy chọn'}
                                  </span>
                                  {placement.ref.kind === 'PRIVATE' && !unsupportedSkill && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-foreground">
                                      <LockKeyhole className="size-3" aria-hidden="true" />Cá nhân
                                    </span>
                                  )}
                                  {unsupportedSkill && (
                                    <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">
                                      {preview ? 'Chưa có nội dung' : 'Chưa được hỗ trợ'}
                                    </span>
                                  )}
                                  {isCursor && <span className="rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary">Vị trí tiếp tục</span>}
                                  {status && <span className="rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary">{learningStatusLabels[status]}</span>}
                                </div>
                              </div>

                              {((!saved && !preview) || unsupportedSkill || (resolution && resolution.state !== 'AVAILABLE') || (placement.context && placement.context !== label) || choice || relationRows.length > 0) && (
                                <div className="mt-2.5 space-y-1.5 border-t border-border/50 pt-2 text-xs">
                                  {!saved && !preview && <p id={unsavedDescriptionId} className="text-muted-foreground">Lưu thay đổi để mở mục này.</p>}
                                  {unsupportedSkill && <p id={unsupportedDescriptionId} className="text-muted-foreground">Placeholder chưa có bài học; có thể ghi chú hoặc yêu cầu bổ sung.</p>}
                                  {resolution && resolution.state !== 'AVAILABLE' && (
                                    <p className="text-amber-800">{resolution.state === 'UNAVAILABLE' ? 'Mục chuẩn hiện không khả dụng.' : 'Chưa xác minh được mục chuẩn.'}</p>
                                  )}
                                  {placement.context && placement.context !== label && (
                                    <p className="line-clamp-2 text-muted-foreground">{placement.context}</p>
                                  )}
                                  {choice && (
                                    <p className="flex flex-wrap items-center gap-1 text-muted-foreground">
                                      <GitBranch className="size-3 shrink-0 text-primary" aria-hidden="true" />
                                      <span>{choice.title}: {choice.candidateTitle}</span>
                                      {isChoiceSelected && <Check className="size-3 text-emerald-700" aria-hidden="true" />}
                                    </p>
                                  )}
                                  {relationRows.length > 0 && (
                                    <details>
                                      <summary className="cursor-pointer font-medium text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                        {relationRows.length} mục nền tảng / khuyến nghị
                                      </summary>
                                      <ul className="mt-1 space-y-1 rounded-lg bg-muted/40 p-2">
                                        {relationRows.map((relation) => (
                                          <li key={relation.id} className="flex min-w-0 items-start gap-1.5 text-[11px]">
                                            <ArrowDownRight className={`mt-0.5 size-3 shrink-0 ${relation.type === 'PREREQUISITE' ? 'text-primary' : 'text-sky-700'}`} aria-hidden="true" />
                                            <span className="min-w-0 break-words text-muted-foreground">
                                              <span className="font-semibold text-foreground">{relation.type === 'PREREQUISITE' ? 'Nền tảng: ' : 'Khuyến nghị: '}</span>
                                              {savedPlacementIds.has(relation.sourcePlacementId) && !preview
                                                ? <button type="button" onClick={() => onOpen(relation.sourcePlacementId)} className="font-medium text-primary underline">{relation.sourceLabel}</button>
                                                : <span>{relation.sourceLabel}</span>}
                                            </span>
                                          </li>
                                        ))}
                                      </ul>
                                    </details>
                                  )}
                                </div>
                              )}
                            </article>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                ))}
              </div>
            ) : (
              <p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">Nhóm chưa có mục.</p>
            )}
            {onAdd && (
              <button type="button" onClick={() => onAdd(group.id)} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary/30 text-sm font-medium text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Plus className="size-4" aria-hidden="true" />Thêm mục vào phần này
              </button>
            )}
          </section>
        ))}
      </div>
      {visibleGroups.length === 0 && <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">Chưa có nhóm trong sơ đồ.</p>}
    </div>
  );
}
