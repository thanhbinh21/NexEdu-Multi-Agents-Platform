import type { PersonalPathItem } from '@lms/types';

export type PathModuleIdentity = { sourceCatalogVersionId: string; sourceModuleKey: string };

type KnowledgeReference = Extract<PersonalPathItem, { kind: 'KNOWLEDGE' }>;
type PathItemMoveConfirmation = 'DETACH_CREATOR' | 'MOVE_WITH_CREATOR_RESOURCES';

export type ContiguousPathItemGroup<T> = {
  key: string;
  identity: string;
  items: Array<{ item: T; index: number }>;
};

export function groupContiguousPathItems<T extends PersonalPathItem>(
  items: T[],
  identityFor: (item: T) => string | null,
): ContiguousPathItemGroup<T>[] {
  const groups: ContiguousPathItemGroup<T>[] = [];
  items.forEach((item, index) => {
    const identity = identityFor(item);
    if (!identity) return;
    let group = groups[groups.length - 1];
    if (group?.identity !== identity) {
      group = { key: `${identity}:${groups.length}`, identity, items: [] };
      groups.push(group);
    }
    group.items.push({ item, index });
  });
  return groups;
}

function referenceKey(item: KnowledgeReference): string {
  return `${item.packVersionId}\u0000${item.unitId}\u0000${item.unitKey}`;
}

function belongsToModule(item: PersonalPathItem, identity: PathModuleIdentity): item is KnowledgeReference {
  return item.kind === 'KNOWLEDGE' && item.sourceCatalogVersionId === identity.sourceCatalogVersionId
    && item.sourceModuleKey === identity.sourceModuleKey;
}

export function normalizeAttachedCreatorOrder<T extends PersonalPathItem>(items: T[]): T[] {
  const byParent = new Map<string, T[]>();
  const knowledgeIds = new Set(items.flatMap((item) => item.kind === 'KNOWLEDGE' ? [item.itemId] : []));
  for (const item of items) {
    if (item.kind !== 'CREATOR' || !item.attachedToItemId || !knowledgeIds.has(item.attachedToItemId)) continue;
    const children = byParent.get(item.attachedToItemId) ?? [];
    children.push(item);
    byParent.set(item.attachedToItemId, children);
  }
  return items.flatMap((item) => {
    if (item.kind === 'CREATOR' && item.attachedToItemId && knowledgeIds.has(item.attachedToItemId)) return [];
    if (item.kind === 'CREATOR' && item.attachedToItemId) return [{ ...item, attachedToItemId: undefined } as T];
    return item.kind === 'KNOWLEDGE' ? [item, ...(byParent.get(item.itemId) ?? [])] : [item];
  });
}

export function insertCreatorPathItem<T extends PersonalPathItem>(items: T[], creator: T, anchorItemId?: string): T[] {
  if (!anchorItemId) return [...items, creator];
  const ordered = normalizeAttachedCreatorOrder(items);
  const parentIndex = ordered.findIndex((item) => item.kind === 'KNOWLEDGE' && item.itemId === anchorItemId);
  if (parentIndex < 0) return items;
  let insertionIndex = parentIndex + 1;
  while (insertionIndex < ordered.length) {
    const candidate = ordered[insertionIndex];
    if (candidate?.kind !== 'CREATOR' || candidate.attachedToItemId !== anchorItemId) break;
    insertionIndex += 1;
  }
  const anchoredCreator = creator.kind === 'CREATOR' ? { ...creator, attachedToItemId: anchorItemId } as T : creator;
  return [...ordered.slice(0, insertionIndex), anchoredCreator, ...ordered.slice(insertionIndex)];
}

export function movePathItem<T extends PersonalPathItem>(
  items: T[],
  itemId: string,
  offset: -1 | 1,
  confirmed = false,
): { items: T[]; confirmation: PathItemMoveConfirmation | null } {
  const selected = items.find((item) => item.itemId === itemId);
  if (!selected) return { items, confirmation: null };
  if (selected.kind === 'CREATOR' && selected.attachedToItemId && !confirmed) {
    return { items, confirmation: 'DETACH_CREATOR' };
  }
  const attachedChildren = selected.kind === 'KNOWLEDGE'
    ? items.filter((item) => item.kind === 'CREATOR' && item.attachedToItemId === selected.itemId)
    : [];
  if (attachedChildren.length > 0 && !confirmed) return { items, confirmation: 'MOVE_WITH_CREATOR_RESOURCES' };

  let ordered = normalizeAttachedCreatorOrder(items);
  if (selected.kind === 'CREATOR' && selected.attachedToItemId) {
    ordered = ordered.map((item) => item.itemId === itemId && item.kind === 'CREATOR'
      ? { ...item, attachedToItemId: undefined } as T
      : item);
  }

  const blocks: T[][] = [];
  for (const item of ordered) {
    if (item.kind === 'CREATOR' && item.attachedToItemId) continue;
    const children = item.kind === 'KNOWLEDGE'
      ? ordered.filter((candidate) => candidate.kind === 'CREATOR' && candidate.attachedToItemId === item.itemId)
      : [];
    blocks.push([item, ...children] as T[]);
  }
  const currentIndex = blocks.findIndex((block) => block.some((item) => item.itemId === itemId));
  const targetIndex = currentIndex + offset;
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= blocks.length) return { items: ordered, confirmation: null };
  [blocks[currentIndex], blocks[targetIndex]] = [blocks[targetIndex]!, blocks[currentIndex]!];
  return { items: blocks.flat(), confirmation: null };
}

export function getMissingModuleCandidates<T extends KnowledgeReference>(
  selected: PersonalPathItem[],
  candidates: T[],
  identity: PathModuleIdentity,
): T[] {
  const selectedReferences = new Set(selected.flatMap((item) => item.kind === 'KNOWLEDGE' ? [referenceKey(item)] : []));
  const moduleReferences = new Set<string>();
  return candidates.filter((candidate) => {
    if (!belongsToModule(candidate, identity)) return false;
    const key = referenceKey(candidate);
    if (selectedReferences.has(key) || moduleReferences.has(key)) return false;
    moduleReferences.add(key);
    return true;
  });
}

export function removePathModule<T extends PersonalPathItem>(items: T[], identity: PathModuleIdentity): T[] {
  const removedItemIds = new Set(items.filter((item) => belongsToModule(item, identity)).map((item) => item.itemId));
  return items.flatMap((item) => {
    if (belongsToModule(item, identity)) return [];
    if (item.kind === 'CREATOR' && item.attachedToItemId && removedItemIds.has(item.attachedToItemId)) {
      return [{ ...item, attachedToItemId: undefined } as T];
    }
    return [item];
  });
}

export function movePathModule<T extends PersonalPathItem>(items: T[], identity: PathModuleIdentity, offset: -1 | 1): T[] {
  type Group = { key: string; itemIds: string[] };
  const groups: Group[] = [];
  const groupByKey = new Map<string, Group>();
  const moduleGroupKey = `MODULE\u0000${identity.sourceCatalogVersionId}\u0000${identity.sourceModuleKey}`;

  const ordered = normalizeAttachedCreatorOrder(items);
  for (const item of ordered) {
    if (item.kind === 'CREATOR' && item.attachedToItemId) continue;
    const key = item.kind === 'KNOWLEDGE'
      ? item.sourceCatalogVersionId && item.sourceModuleKey
        ? `MODULE\u0000${item.sourceCatalogVersionId}\u0000${item.sourceModuleKey}`
        : 'MODULE\u0000GENERAL'
      : 'CREATOR\u0000STANDALONE';
    let group = groupByKey.get(key);
    if (!group) {
      group = { key, itemIds: [] };
      groups.push(group);
      groupByKey.set(key, group);
    }
    group.itemIds.push(item.itemId);
  }

  const currentIndex = groups.findIndex((group) => group.key === moduleGroupKey);
  const targetIndex = currentIndex + offset;
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= groups.length) return items;
  [groups[currentIndex], groups[targetIndex]] = [groups[targetIndex]!, groups[currentIndex]!];

  const byId = new Map(ordered.map((item) => [item.itemId, item]));
  return groups.flatMap((group) => group.itemIds.flatMap((itemId) => {
    const parent = byId.get(itemId);
    if (!parent) return [];
    const children = ordered.filter((candidate) => candidate.kind === 'CREATOR' && candidate.attachedToItemId === itemId);
    return [parent, ...children] as T[];
  }));
}
