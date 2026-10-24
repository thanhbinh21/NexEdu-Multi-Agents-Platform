import type { RoadmapProgressStatus } from '@lms/types';
import type { RoadmapProgressEdit } from './learner-state';

export interface ItemDraft {
  status: RoadmapProgressStatus;
  note: string;
  skipped: boolean;
  dirtyStatus: boolean;
  dirtyNote: boolean;
  dirtySkip: boolean;
}

export interface RoadmapDraftOwner {
  actorId: string | null;
  forRoadmap(roadmapId: string): Map<string, ItemDraft>;
  hasDirtyDrafts(): boolean;
}

export function createRoadmapDraftOwner(actorId: string | null): RoadmapDraftOwner {
  const roadmaps = new Map<string, Map<string, ItemDraft>>();
  return {
    actorId,
    forRoadmap(roadmapId) {
      let drafts = roadmaps.get(roadmapId);
      if (!drafts) {
        drafts = new Map();
        roadmaps.set(roadmapId, drafts);
      }
      return drafts;
    },
    hasDirtyDrafts() {
      for (const drafts of roadmaps.values()) if (hasDirtyRoadmapDrafts(drafts)) return true;
      return false;
    },
  };
}

export function hasDirtyRoadmapDrafts(source: RoadmapDraftOwner | Iterable<ItemDraft> | Map<string, ItemDraft>): boolean {
  if ('hasDirtyDrafts' in source) return source.hasDirtyDrafts();
  const drafts = source instanceof Map ? source.values() : source;
  for (const draft of drafts) {
    if (draft.dirtyStatus || draft.dirtyNote || draft.dirtySkip) return true;
  }
  return false;
}

export function clearSavedDraftFields(
  drafts: Map<string, ItemDraft>,
  edit: RoadmapProgressEdit | null,
  placementItemIds: ReadonlyMap<string, string>,
  activePlacementId: string,
): Map<string, ItemDraft> {
  for (const [placementId, draft] of drafts) {
    const targetsStatus = edit === null
      ? placementId === activePlacementId
      : edit.status !== undefined && draft.status === edit.status && placementItemIds.get(placementId) === edit.itemId;
    const targetsPlacement = edit?.placementId ? placementId === edit.placementId : edit === null && placementId === activePlacementId;
    const next = {
      ...draft,
      ...(targetsStatus ? { dirtyStatus: false } : {}),
      ...(targetsPlacement && (edit === null || (edit.note !== undefined && draft.note === edit.note)) ? { dirtyNote: false } : {}),
      ...(targetsPlacement && (edit === null || (edit.skipped !== undefined && draft.skipped === edit.skipped)) ? { dirtySkip: false } : {}),
    };
    drafts.set(placementId, next);
  }
  return drafts;
}
