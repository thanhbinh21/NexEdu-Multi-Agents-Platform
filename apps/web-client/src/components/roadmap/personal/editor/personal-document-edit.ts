import type { PersonalCreatorResourceSelection, PersonalPlacement, PersonalRoadmapDocument } from '@lms/types';

/** Count selections restored by the server after removing and re-adding an Item. */
export function personalResourceSelectionRestoreCount(submitted: unknown, saved: unknown): number {
  const ids = (document: unknown): Set<string> => {
    if (typeof document !== 'object' || document === null || !('resourceSelections' in document)
      || !Array.isArray(document.resourceSelections)) return new Set();
    return new Set(document.resourceSelections.flatMap((selection: unknown) =>
      typeof selection === 'object' && selection !== null && 'id' in selection && typeof selection.id === 'string'
        ? [selection.id]
        : []));
  };
  const submittedIds = ids(submitted);
  return [...ids(saved)].filter(id => !submittedIds.has(id)).length;
}

/** Replacement is a new Item identity; never retarget a saved placement or its resources. */
export function replacePersonalPlacement(document: PersonalRoadmapDocument, placementId: string, replacement: PersonalPlacement): PersonalRoadmapDocument {
  const previous = document.placements.find(item => item.id === placementId);
  if (!previous || document.placements.some(item => item.id === replacement.id)) return document;
  return {
    ...document,
    placements: document.placements.map(item => item.id === placementId ? { ...clearPersonalChoiceMembership(replacement), groupId: previous.groupId, order: previous.order, importance: previous.importance } : item),
    relations: document.relations.map(relation => ({ ...relation, fromPlacementId: relation.fromPlacementId === placementId ? replacement.id : relation.fromPlacementId, toPlacementId: relation.toPlacementId === placementId ? replacement.id : relation.toPlacementId })),
    ...(document.resourceSelections ? { resourceSelections: document.resourceSelections.filter(selection => selection.placementId !== placementId) } : {}),
  };
}

export function movePersonalPlacement(document: PersonalRoadmapDocument, placementId: string, delta: -1 | 1): PersonalRoadmapDocument {
  const node = document.placements.find(item => item.id === placementId);
  if (!node) return document;
  const siblings = document.placements.filter(item => item.groupId === node.groupId && item.branchId === node.branchId);
  const index = siblings.findIndex(item => item.id === placementId);
  const target = siblings[index + delta];
  if (!target) return document;
  return reorderPersonalPlacement(document, placementId, { groupId: node.groupId, branchId: node.branchId ?? null, index: index + delta });
}

export function reorderPersonalPlacement(document: PersonalRoadmapDocument, placementId: string, destination: { groupId: string; branchId: string | null; index: number }): PersonalRoadmapDocument {
  const node = document.placements.find(item => item.id === placementId);
  if (!node || node.groupId !== destination.groupId || (node.branchId ?? null) !== destination.branchId) return document;
  const siblings = document.placements.filter(item => item.groupId === node.groupId && (item.branchId ?? null) === destination.branchId);
  if (!Number.isInteger(destination.index) || destination.index < 0 || destination.index >= siblings.length) return document;
  const from = siblings.findIndex(item => item.id === placementId);
  if (from === destination.index) return document;
  const reordered = [...siblings];
  reordered.splice(from, 1);
  reordered.splice(destination.index, 0, node);
  let nextIndex = 0;
  const placements = document.placements.map(item => item.groupId === node.groupId && (item.branchId ?? null) === destination.branchId ? reordered[nextIndex++] : item);
  return { ...document, placements: placements.map((item, order) => ({ ...item, order })) };
}

export function insertPersonalPlacements(
  document: PersonalRoadmapDocument,
  target: { groupId: string; afterId?: string },
  placements: PersonalPlacement[],
): PersonalRoadmapDocument | null {
  if (!document.groups.some(group => group.id === target.groupId) || document.placements.length + placements.length > 500) return null;
  const afterIndex = target.afterId === undefined ? -1 : document.placements.findIndex(placement => placement.id === target.afterId && placement.groupId === target.groupId);
  if (target.afterId !== undefined && afterIndex < 0) return null;

  const ids = new Set(document.placements.map(placement => placement.id));
  const refs = new Set(document.placements.map(placement => placement.ref.kind === 'CANONICAL'
    ? `CANONICAL:${placement.ref.itemId}` : `PRIVATE:${placement.ref.privateItemId}`));
  for (const placement of placements) {
    const ref = placement.ref.kind === 'CANONICAL' ? `CANONICAL:${placement.ref.itemId}` : `PRIVATE:${placement.ref.privateItemId}`;
    if (ids.has(placement.id) || refs.has(ref)) return null;
    ids.add(placement.id);
    refs.add(ref);
  }

  if (!placements.length) return document;
  const lastInGroup = document.placements.reduce((last, placement, index) => placement.groupId === target.groupId ? index : last, -1);
  const insertAt = afterIndex >= 0 ? afterIndex + 1 : lastInGroup >= 0 ? lastInGroup + 1 : document.placements.length;
  const next = [...document.placements];
  next.splice(insertAt, 0, ...placements.map((placement, index) => ({ ...placement, groupId: target.groupId, order: insertAt + index })));
  return { ...document, placements: next.map((placement, order) => ({ ...placement, order })) };
}

export function togglePersonalResourceSelection(document: PersonalRoadmapDocument, selection: PersonalCreatorResourceSelection): PersonalRoadmapDocument {
  if (!document.placements.some(placement => placement.id === selection.placementId && placement.ref.kind === 'CANONICAL')) return document;
  const current = document.resourceSelections ?? [];
  const exists = current.some(item => item.placementId === selection.placementId && item.resourceId === selection.resourceId);
  return { ...document, resourceSelections: exists ? current.filter(item => item.placementId !== selection.placementId || item.resourceId !== selection.resourceId) : [...current, selection] };
}

function normalizeGroupOrders(groups: PersonalRoadmapDocument['groups']) {
  return groups.map((group) => ({
    ...group,
    order: groups.filter((sibling) => (sibling.parentId ?? '') === (group.parentId ?? '')).sort((a, b) => a.order - b.order).findIndex((sibling) => sibling.id === group.id),
  }));
}

export function setPersonalGroupParent(document: PersonalRoadmapDocument, groupId: string, parentId: string | null): PersonalRoadmapDocument {
  const group = document.groups.find((item) => item.id === groupId);
  if (!group || parentId === groupId || parentId && !document.groups.some((item) => item.id === parentId)) return document;
  const descendants = new Set<string>();
  const queue = [groupId];
  while (queue.length) {
    const current = queue.pop()!;
    if (descendants.has(current)) continue;
    descendants.add(current);
    for (const child of document.groups) if (child.parentId === current) queue.push(child.id);
  }
  if (parentId && descendants.has(parentId)) return document;
  const fromParent = group.parentId ?? '';
  const targetParent = parentId ?? '';
  const groups = document.groups.map((item) => {
    if (item.id === groupId) {
      const next = { ...item, order: document.groups.filter((sibling) => (sibling.parentId ?? '') === targetParent).length };
      if (parentId) next.parentId = parentId; else delete next.parentId;
      return next;
    }
    if ((item.parentId ?? '') === fromParent && item.order > group.order) return { ...item, order: item.order - 1 };
    return item;
  });
  return { ...document, groups: normalizeGroupOrders(groups) };
}

export function personalGroupParentOptions(document: PersonalRoadmapDocument, groupId: string): PersonalRoadmapDocument['groups'] {
  const group = document.groups.find((item) => item.id === groupId);
  if (!group) return [];
  const descendants = new Set<string>();
  const queue = [groupId];
  while (queue.length) {
    const current = queue.pop()!;
    if (descendants.has(current)) continue;
    descendants.add(current);
    for (const child of document.groups) if (child.parentId === current) queue.push(child.id);
  }
  return document.groups.filter((item) => !descendants.has(item.id));
}

export function movePersonalGroup(document: PersonalRoadmapDocument, groupId: string, delta: -1 | 1): PersonalRoadmapDocument {
  const group = document.groups.find((item) => item.id === groupId);
  if (!group) return document;
  const siblings = document.groups.filter((item) => (item.parentId ?? '') === (group.parentId ?? '')).sort((a, b) => a.order - b.order);
  const index = siblings.findIndex((item) => item.id === groupId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= siblings.length) return document;
  [siblings[index], siblings[target]] = [siblings[target], siblings[index]];
  const order = new Map(siblings.map((item, nextOrder) => [item.id, nextOrder]));
  return { ...document, groups: document.groups.map((item) => ({ ...item, order: order.get(item.id) ?? item.order })) };
}

export function removePersonalGroup(document: PersonalRoadmapDocument, groupId: string, targetGroupId: string): PersonalRoadmapDocument {
  const removed = document.groups.find((group) => group.id === groupId);
  const target = document.groups.find((group) => group.id === targetGroupId);
  if (!removed || !target || target.id === groupId) return document;
  const descendants = new Set<string>();
  const queue = [groupId];
  while (queue.length) {
    const current = queue.pop()!;
    if (descendants.has(current)) continue;
    descendants.add(current);
    for (const child of document.groups) if (child.parentId === current) queue.push(child.id);
  }
  const targetIsDescendant = descendants.has(targetGroupId);
  const newParentId = targetIsDescendant ? removed.parentId : target.parentId;
  const groups = document.groups.filter((group) => group.id !== groupId).map((group) => {
    if (group.id === targetGroupId && targetIsDescendant) {
      const promoted = { ...group, order: removed.order };
      if (newParentId) promoted.parentId = newParentId; else delete promoted.parentId;
      return promoted;
    }
    if (group.parentId !== groupId) return group;
    const child = { ...group, order: target.order + 1 };
    if (newParentId) child.parentId = newParentId;
    else delete child.parentId;
    return child;
  });
  const normalizedGroups = normalizeGroupOrders(groups);
  return {
    ...document,
    groups: normalizedGroups,
    placements: document.placements.map((placement) => placement.groupId === groupId ? { ...placement, groupId: targetGroupId } : placement),
  };
}

export function clearPersonalChoiceMembership<T extends { branchId?: string; choiceMembership?: unknown }>(placement: T): Omit<T, 'branchId' | 'choiceMembership'> {
  const copy = { ...placement } as T;
  delete copy.branchId;
  delete copy.choiceMembership;
  return copy;
}

export function removePersonalPlacement(document: PersonalRoadmapDocument, placementId: string): PersonalRoadmapDocument {
  const placements = document.placements
    .filter((placement) => placement.id !== placementId)
    .map((placement, order) => ({ ...placement, order }));
  return {
    ...document,
    placements: placements.map(clearPersonalChoiceMembership),
    relations: document.relations.filter((relation) => relation.fromPlacementId !== placementId && relation.toPlacementId !== placementId),
    choiceSets: [],
    branches: [],
    ...(document.resourceSelections ? { resourceSelections: document.resourceSelections.filter(selection => selection.placementId !== placementId) } : {}),
  };
}
