import type { PersonalCreatorResourceSelection, PersonalRoadmapDocument } from '@lms/types';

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
  const remainingIds = new Set(placements.map((placement) => placement.id));
  const choiceSets = document.choiceSets.map((choice) => ({
    ...choice,
    candidates: choice.candidates.filter((candidate) => candidate.kind === 'ITEM'
      ? candidate.placementId !== placementId && remainingIds.has(candidate.placementId)
      : placements.some((placement) => placement.branchId === candidate.branchId && placement.choiceMembership?.choiceSetId === choice.id && placement.choiceMembership.candidateId === candidate.id)),
  })).filter((choice) => choice.candidates.length > 0);
  const candidateIds = new Set(choiceSets.flatMap((choice) => choice.candidates.map((candidate) => candidate.id)));
  const choiceIds = new Set(choiceSets.map((choice) => choice.id));
  const normalizedPlacements = placements.map((placement) => {
    const membership = placement.choiceMembership;
    if (membership && (!choiceIds.has(membership.choiceSetId) || !candidateIds.has(membership.candidateId))) {
      return clearPersonalChoiceMembership(placement);
    }
    return placement;
  });
  const branches = document.branches.filter((branch) => choiceSets.some((choice) => choice.id === branch.choiceSetId && choice.candidates.some((candidate) => candidate.kind === 'BRANCH' && candidate.branchId === branch.id)));
  return {
    ...document,
    placements: normalizedPlacements,
    relations: document.relations.filter((relation) => relation.fromPlacementId !== placementId && relation.toPlacementId !== placementId),
    choiceSets,
    branches,
  };
}
