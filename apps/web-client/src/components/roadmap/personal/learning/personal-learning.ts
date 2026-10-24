import type { PersonalPlacement, PersonalRoadmapView, Roadmap, RoadmapChoiceCandidate, RoadmapDataset, RoadmapItem, RoadmapProgressStatus, RoadmapProgressView } from '@lms/types';
import { orderedRoadmapGroups } from '../../roadmap-group-order';

export const learningStatusLabels: Record<RoadmapProgressStatus, string> = {
  NOT_STARTED: 'Chưa bắt đầu', LEARNING: 'Đang học', REVIEWED: 'Đã ôn tập', COMPLETED: 'Đã hoàn thành',
};

export const personalItemId = (placement: PersonalPlacement) => placement.ref.kind === 'CANONICAL' ? placement.ref.itemId : placement.id;
export const personalItemHref = (planId: string, placementId: string) => `/my-roadmaps/${encodeURIComponent(planId)}/items/${encodeURIComponent(placementId)}`;

/** Presentation adapter only. The owned saved document, including historical custom topology, is authoritative. */
export function personalLearningPresentation(view: PersonalRoadmapView, dataset: RoadmapDataset | null) {
  const unsupportedIds = new Set(view.document.privateItems.filter(item => item.purpose === 'UNSUPPORTED_SKILL').map(item => item.id));
  const informationalItemIds = new Set(view.document.placements.filter(p => p.ref.kind === 'PRIVATE' && unsupportedIds.has(p.ref.privateItemId)).map(personalItemId));
  const source = dataset?.roadmaps.find(roadmap => roadmap.id === view.sourceRoadmapId);
  const scope = source?.scope ?? { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] };
  const coverageManifest = source?.coverageManifest ?? { requirements: [], benchmarks: [] };
  const roadmap: Roadmap = {
    id: view.id, slug: view.id, title: view.title, description: view.document.planNote,
    kind: source?.kind ?? 'ROLE_BASED', status: source?.status ?? 'PREVIEW', scope, coverageManifest,
    groups: view.document.groups,
    placements: view.document.placements.map(p => ({ id: p.id, itemId: personalItemId(p), groupId: p.groupId, order: p.order, importance: p.importance, context: p.context, ...(p.branchId ? { branchId: p.branchId } : {}), ...(p.choiceMembership ? { choiceMembership: p.choiceMembership } : {}) })),
    relations: view.document.relations,
    branches: view.document.branches.map(branch => ({ ...branch, status: source?.status ?? 'PREVIEW', scope, coverageManifest })),
    choiceSets: view.document.choiceSets.map(choice => ({ ...choice, candidates: choice.candidates.flatMap<RoadmapChoiceCandidate>(candidate => {
      if (candidate.kind === 'BRANCH') return [candidate];
      const placement = view.document.placements.find(p => p.id === candidate.placementId);
      return placement ? [{ id: candidate.id, kind: 'ITEM' as const, itemId: personalItemId(placement) }] : [];
    }) })),
    links: [],
  };
  const progress: RoadmapProgressView = {
    roadmapId: view.id, revision: view.progress.progressRevision,
    statuses: Object.fromEntries(view.document.placements.flatMap(p => !informationalItemIds.has(personalItemId(p)) && view.progress.statuses?.[p.id] ? [[personalItemId(p), view.progress.statuses[p.id]]] : [])),
    cursorItemId: view.document.placements.find(p => p.id === view.progress.cursorPlacementId && !informationalItemIds.has(personalItemId(p))) ? personalItemId(view.document.placements.find(p => p.id === view.progress.cursorPlacementId)!) : null,
    choices: view.progress.selectedChoices, skippedPlacementIds: view.progress.skippedPlacementIds,
    notes: view.progress.notes ?? {}, evidenceType: 'SELF_REPORTED', affectsMastery: false,
  };
  const labels = Object.fromEntries(view.document.placements.map(p => {
    const ref = p.ref;
    return [personalItemId(p), ref.kind === 'PRIVATE' ? view.document.privateItems.find(item => item.id === ref.privateItemId)?.title ?? p.context : view.resolutions.find(r => r.itemId === ref.itemId)?.title ?? p.context];
  }));
  return { roadmap, progress, labels, informationalItemIds };
}

export type PersonalReviewScope = { kind: 'ALL' } | { kind: 'CURRENT' } | { kind: 'NODE'; placementId: string } | { kind: 'STAGE'; groupId: string };
export function personalReviewScope(value: string): PersonalReviewScope {
  return value.startsWith('node:') ? { kind: 'NODE', placementId: value.slice(5) } : value.startsWith('stage:') ? { kind: 'STAGE', groupId: value.slice(6) } : { kind: value === 'current' ? 'CURRENT' : 'ALL' };
}

export function personalSelectedPlacements(view: PersonalRoadmapView) {
  const groupOrder = new Map(orderedRoadmapGroups(view.document.groups).map((group, index) => [group.id, index]));
  return [...view.document.placements].sort((a, b) => (groupOrder.get(a.groupId) ?? 0) - (groupOrder.get(b.groupId) ?? 0) || a.order - b.order || a.id.localeCompare(b.id)).filter(p => {
    if (!p.choiceMembership) return true;
    const choice = view.document.choiceSets.find(c => c.id === p.choiceMembership!.choiceSetId);
    const selection = view.progress.selectedChoices[p.choiceMembership.choiceSetId];
    const candidate = choice?.candidates.find(c => c.id === selection);
    return selection === p.choiceMembership.candidateId || candidate?.kind === 'BRANCH' && p.branchId === candidate.branchId;
  });
}

export function personalReviewPlacements(view: PersonalRoadmapView, scope: PersonalReviewScope) {
  const selected = personalSelectedPlacements(view);
  const cursorIndex = selected.findIndex(p => p.id === view.progress.cursorPlacementId);
  return scope.kind === 'NODE' ? view.document.placements.filter(p => p.id === scope.placementId)
    : scope.kind === 'CURRENT' ? cursorIndex < 0 ? [] : selected.slice(0, cursorIndex + 1)
    : scope.kind === 'STAGE' ? selected.filter(p => p.groupId === scope.groupId) : selected;
}

export function invalidatePersonalReviewCache(cache: Map<string, RoadmapItem>, items: RoadmapItem[], catalogChanged: boolean) {
  let invalidated = false;
  if (catalogChanged && cache.size) { cache.clear(); invalidated = true; }
  for (const item of items) if (cache.delete(item.id)) invalidated = true;
  return invalidated;
}

/** Review reads published content; it never infers statuses or writes learning evidence. */
export function personalReviewItems(view: PersonalRoadmapView, publishedItems: RoadmapItem[], scope: PersonalReviewScope) {
  const placements = personalReviewPlacements(view, scope);
  const items = new Map<string, RoadmapItem>();
  for (const item of publishedItems) if (!items.has(item.id)) items.set(item.id, item);
  const available = new Set(view.resolutions.filter(r => r.state === 'AVAILABLE').map(r => r.itemId));
  const seen = new Set<string>();
  return placements.flatMap(placement => {
    if (placement.ref.kind !== 'CANONICAL' || !available.has(placement.ref.itemId) || seen.has(placement.ref.itemId)) return [];
    const item = items.get(placement.ref.itemId);
    if (!item) return [];
    seen.add(item.id);
    return [{ placement, item, stage: view.document.groups.find(group => group.id === placement.groupId)?.title ?? '' }];
  });
}
