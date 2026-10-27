'use client';

import type { PersonalRoadmapDocument, PersonalProgressView, PersonalRoadmapResolutions } from '@lms/types';
import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd';
import { ArrowDown, ArrowDownRight, ArrowUp, BookOpen, Check, Circle, GitBranch, GripVertical, Layers3, LockKeyhole, Pencil, Plus, X } from 'lucide-react';
import { useId } from 'react';
import { learningStatusLabels } from './personal-learning';
import { orderedRoadmapGroups } from '../../roadmap-group-order';

type ProjectedRelation = {
  id: string;
  sourcePlacementId: string;
  sourceLabel: string;
  type: 'PREREQUISITE' | 'RECOMMENDED_BEFORE';
  reason: string;
};

export function personalTrackClassName(layout: 'graph' | 'sections', reorderable: boolean): string {
  return layout === 'sections' && !reorderable ? 'grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-2.5';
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
  onReorder,
}: {
  document: PersonalRoadmapDocument;
  labels: Record<string, string>;
  savedPlacementIds: ReadonlySet<string>;
  selectedPlacementId?: string | null;
  progress?: Pick<PersonalProgressView, 'statuses' | 'cursorPlacementId' | 'selectedChoices' | 'skippedPlacementIds'>;
  resolutions?: PersonalRoadmapResolutions[];
  onOpen: (placementId: string) => void;
  layout?: 'graph' | 'sections';
  onEdit?: (placementId: string) => void;
  onAdd?: (groupId: string) => void;
  onAddAfter?: (groupId: string, afterPlacementId: string) => void;
  onRemove?: (placementId: string) => void;
  onMoveStep?: (placementId: string, delta: -1 | 1) => void;
  onReorder?: (placementId: string, destination: { groupId: string; branchId: string | null; index: number }) => void;
}) {
  const projection = projectPersonalRoadmapGraph(document, labels);
  const headingId = useId().replace(/:/g, '');
  const resolutionByItem = new Map(resolutions.map((resolution) => [resolution.itemId, resolution]));
  const trackId = (groupId: string, branchId: string | null) => `personal-track-${encodeURIComponent(groupId)}-${encodeURIComponent(branchId ?? 'common')}`;
  const trackLocations = new Map(projection.groups.flatMap((group) => group.tracks.map((track) => [trackId(group.id, track.branchId), { groupId: group.id, branchId: track.branchId }] as const)));
  function handleDragEnd(result: DropResult, announce: (message: string) => void) {
    if (result.reason === 'CANCEL') { announce('Đã hủy sắp xếp.'); return; }
    if (!result.destination || result.source.droppableId !== result.destination.droppableId) {
      announce('Mục vẫn ở nguyên phần và nhánh hiện tại.');
      return;
    }
    const destination = trackLocations.get(result.destination.droppableId);
    if (!destination) { announce('Không thể chuyển mục này.'); return; }
    onReorder?.(result.draggableId, { ...destination, index: result.destination.index });
    announce(`Đã chuyển ${displayLabel(document, labels, result.draggableId)} đến vị trí ${result.destination.index + 1}.`);
  }

  return (
    <div className="min-w-0 rounded-2xl border border-border/80 bg-card/80 p-4 shadow-2xs backdrop-blur-sm md:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-foreground">{layout === 'graph' ? 'Sơ đồ lộ trình' : 'Các phần trong lộ trình'}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{projection.placementCount} mục học · {onEdit ? 'Chọn bút chì trên mục để tùy chỉnh.' : 'Chọn một mục để mở nội dung và học.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground" aria-label="Chú giải sơ đồ">
          <span className="inline-flex items-center gap-1.5"><ArrowDownRight className="size-3.5 text-primary" aria-hidden="true" />Nền tảng trước</span>
          <span className="inline-flex items-center gap-1.5"><ArrowDownRight className="size-3.5 text-sky-700" aria-hidden="true" />Khuyến nghị trước</span>
          <span className="inline-flex items-center gap-1.5"><GitBranch className="size-3.5 text-primary" aria-hidden="true" />Nhánh lựa chọn</span>
        </div>
      </div>

      <DragDropContext onDragStart={(start, provided) => provided.announce(`Đang kéo ${displayLabel(document, labels, start.draggableId)}.`)} onDragEnd={(result, provided) => handleDragEnd(result, provided.announce)}>
      <div role="region" aria-label="Sơ đồ các nhóm và mục đã lưu" tabIndex={0} className="max-w-full overflow-x-auto overscroll-x-contain pb-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        <div className={layout === 'graph' ? 'grid auto-cols-[minmax(min(18rem,100%),24rem)] grid-flow-col items-start gap-4' : 'grid min-w-0 gap-4'}>
          {projection.groups.map((group, groupIndex) => (
            <section key={group.id} aria-labelledby={`personal-roadmap-group-${headingId}-${groupIndex}`} className="min-w-0 rounded-2xl border border-border/70 bg-background/75 p-3.5">
              <header className="mb-3 rounded-xl border border-primary/15 bg-primary/[0.045] p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-primary"><Layers3 className="size-4" aria-hidden="true" />Phần {groupIndex + 1}</div>
                <h3 id={`personal-roadmap-group-${headingId}-${groupIndex}`} className="mt-1 break-words font-bold text-foreground">{group.title}</h3>
                {group.parentTitle && <p className="mt-1 text-xs text-muted-foreground">Thuộc nhóm: {group.parentTitle}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{group.placements.length} mục</p>
              </header>

              {group.tracks.length ? <div className="space-y-4">
                {group.tracks.map((track) => (
                  <section key={track.branchId ?? 'common'} aria-label={track.title} className="min-w-0">
                    <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                      {track.branchId ? <GitBranch className="size-4 shrink-0 text-primary" aria-hidden="true" /> : <Layers3 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                      <span className="break-words">{track.title}</span>
                    </h4>
                    <Droppable droppableId={trackId(group.id, track.branchId)}>
                      {(dropProvided) => <ol ref={dropProvided.innerRef} {...dropProvided.droppableProps} className={personalTrackClassName(layout, !!onReorder)}>
                      {track.placements.map((placement, placementIndex) => <Draggable key={placement.id} draggableId={placement.id} index={placementIndex} isDragDisabled={!onReorder} disableInteractiveElementBlocking>
                      {(dragProvided, dragSnapshot) => {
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
                        return (
                          <li ref={dragProvided.innerRef} {...dragProvided.draggableProps} key={placement.id} data-personal-graph-placement={placement.id}>
                            <article aria-current={isSelected || isCursor ? 'step' : undefined} className={`min-w-0 rounded-xl border bg-card/90 p-3 ${dragSnapshot.isDragging ? 'border-primary shadow-md' : isSelected ? 'border-primary ring-1 ring-primary/30' : 'border-border/80'}`}>
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-muted/70 font-mono font-semibold text-foreground">{placementIndex + 1}</span>
                                  <span>{placement.importance === 'REQUIRED' ? 'Bắt buộc' : placement.importance === 'RECOMMENDED' ? 'Khuyến nghị' : 'Tùy chọn'}</span>
                                  {placement.ref.kind === 'PRIVATE' && <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-foreground"><LockKeyhole className="size-3" aria-hidden="true" />Ghi chú/tài nguyên cá nhân</span>}
                                  {unsupportedSkill && <span className="rounded-md border border-warning/40 bg-warning/5 px-1.5 py-0.5 font-medium text-foreground">Chưa được hỗ trợ</span>}
                                  {isCursor && <span className="rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary">Vị trí tiếp tục</span>}
                                </div>
                                {(onMoveStep || onAddAfter || onRemove) && (
                                  <div className="flex items-center gap-1">
                                    {onMoveStep && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={placementIndex <= 0}
                                          onClick={() => onMoveStep(placement.id, -1)}
                                          aria-label={`Chuyển ${label} lên`}
                                          title={`Chuyển ${label} lên`}
                                          className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                        >
                                          <ArrowUp className="size-3.5" aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={placementIndex >= track.placements.length - 1}
                                          onClick={() => onMoveStep(placement.id, 1)}
                                          aria-label={`Chuyển ${label} xuống`}
                                          title={`Chuyển ${label} xuống`}
                                          className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                        >
                                          <ArrowDown className="size-3.5" aria-hidden="true" />
                                        </button>
                                      </>
                                    )}
                                    {onAddAfter && (
                                      <button
                                        type="button"
                                        onClick={() => onAddAfter(placement.groupId, placement.id)}
                                        aria-label={`Thêm mục sau ${label}`}
                                        title={`Thêm mục sau ${label}`}
                                        className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      >
                                        <Plus className="size-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                    {onRemove && (
                                      <button
                                        type="button"
                                        onClick={() => onRemove(placement.id)}
                                        aria-label={`Bỏ ${label} khỏi lộ trình`}
                                        title={`Bỏ ${label} khỏi lộ trình`}
                                        className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      >
                                        <X className="size-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                              {onReorder && <button type="button" {...dragProvided.dragHandleProps} aria-label={`Kéo để sắp xếp ${label}`} className="mb-1 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><GripVertical aria-hidden="true" />Kéo để sắp xếp</button>}
                              {onEdit && <button type="button" onClick={() => onEdit(placement.id)} aria-label={`Tùy chỉnh ${label}`} className="mb-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Pencil className="size-3.5" aria-hidden="true" />Tùy chỉnh</button>}
                              {saved ? <button type="button" onClick={() => onOpen(placement.id)} aria-label={`${label}. ${status ? learningStatusLabels[status] : 'Chưa có trạng thái'}. Mở mục đã lưu.`} aria-describedby={unsupportedSkill ? unsupportedDescriptionId : undefined} className="flex min-h-11 w-full min-w-0 items-start gap-2 rounded-lg text-left font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                                <BookOpen className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                                <span className="min-w-0 break-words">{label}</span>
                              </button> : <button type="button" disabled aria-label={`${label}. Chưa lưu, không thể mở.`} aria-describedby={unsupportedSkill ? `${unsavedDescriptionId} ${unsupportedDescriptionId}` : unsavedDescriptionId} className="flex min-h-11 w-full min-w-0 items-start gap-2 text-left font-semibold text-muted-foreground disabled:cursor-not-allowed">
                                <Circle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{label}</span>
                              </button>}
                              {!saved && <p id={unsavedDescriptionId} className="mt-1 text-xs text-muted-foreground">Lưu thay đổi để mở mục này.</p>}
                              {unsupportedSkill && <p id={unsupportedDescriptionId} className="mt-2 text-xs text-muted-foreground">Node thông tin chưa có nội dung học và không được tính vào tiến độ.</p>}
                              {status && <p className="mt-2 text-xs font-medium text-primary">{learningStatusLabels[status]}</p>}
                              {resolution && resolution.state !== 'AVAILABLE' && <p className="mt-1 text-xs text-amber-800">
                                {resolution.state === 'UNAVAILABLE' ? 'Mục chuẩn hiện không khả dụng.' : 'Chưa xác minh được mục chuẩn.'}
                              </p>}
                              {placement.context && placement.context !== label && <details className="mt-2 text-xs"><summary className="cursor-pointer rounded-md py-2 text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Ngữ cảnh học</summary><p className="mt-1 break-words text-sm leading-relaxed text-muted-foreground">{placement.context}</p></details>}
                              {choice && <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                <GitBranch className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                                <span>{choice.title}: {choice.candidateTitle}</span>
                                {isChoiceSelected && <span className="inline-flex items-center gap-1 font-medium text-success"><Check className="size-3.5" aria-hidden="true" />Đang chọn</span>}
                              </p>}
                              {relationRows.length > 0 && <details className="mt-3 text-xs"><summary className="cursor-pointer rounded-md py-2 font-medium text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{relationRows.length} mục nền tảng / khuyến nghị</summary><ul className="mt-1 space-y-2 rounded-lg bg-muted/40 p-2">
                                {relationRows.map((relation) => <li key={relation.id} className="flex min-w-0 items-start gap-1.5 text-xs leading-relaxed">
                                  <ArrowDownRight className={`mt-0.5 size-3.5 shrink-0 ${relation.type === 'PREREQUISITE' ? 'text-primary' : 'text-sky-700'}`} aria-hidden="true" />
                                  <span className="min-w-0 break-words text-muted-foreground">
                                    <span className="font-semibold text-foreground">{relation.type === 'PREREQUISITE' ? 'Nền tảng trước: ' : 'Khuyến nghị trước: '}</span>
                                    {savedPlacementIds.has(relation.sourcePlacementId) ? <button type="button" onClick={() => onOpen(relation.sourcePlacementId)} className="inline-flex min-h-6 items-center font-medium text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{relation.sourceLabel}</button> : <span>{relation.sourceLabel}</span>}
                                    {relation.reason ? ` · ${relation.reason}` : ''}
                                  </span>
                                </li>)}
                              </ul></details>}
                            </article>
                          </li>
                        );
                      }}</Draggable>)}
                      {dropProvided.placeholder}
                    </ol>
                      }
                    </Droppable>
                  </section>
                ))}
              </div> : <p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">Nhóm chưa có mục.</p>}
              {onAdd && <button type="button" onClick={() => onAdd(group.id)} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary/30 text-sm font-medium text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Plus className="size-4" aria-hidden="true" />Thêm mục vào phần này</button>}
            </section>
          ))}
        </div>
      </div>
      </DragDropContext>
      {projection.groups.length === 0 && <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">Chưa có nhóm trong sơ đồ.</p>}
    </div>
  );
}
