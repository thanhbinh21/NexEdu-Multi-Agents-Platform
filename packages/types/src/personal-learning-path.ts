export type PersonalPathMode = 'KNOWLEDGE' | 'INTERVIEW';

export interface PersonalPathKnowledgeItem {
  itemId: string;
  kind: 'KNOWLEDGE';
  packVersionId: string;
  unitId: string;
  unitKey: string;
  sourceCatalogVersionId?: string;
  sourceModuleKey?: string;
  sourceModuleTitle?: string;
}

export interface PersonalPathCreatorItem {
  itemId: string;
  kind: 'CREATOR';
  courseId: string;
  courseVersionId: string;
  resourceKey?: string;
  attachedToItemId?: string;
}

export type PersonalPathItem = PersonalPathKnowledgeItem | PersonalPathCreatorItem;
export type PersonalPathInputItem = Omit<PersonalPathKnowledgeItem, 'sourceModuleTitle'> | PersonalPathCreatorItem;

export interface PersonalPathSnapshot {
  schemaVersion: 1;
  title: string;
  mode: PersonalPathMode;
  topicKey?: string;
  roleKey?: string;
  baseCatalogVersionId: string;
  baseCompositionHash: string;
  items: PersonalPathItem[];
  display: Record<string, { title: string; sourceTitle?: string }>;
}

export interface SavePersonalPathInput {
  commandId: string;
  expectedActivePlanId: string;
  expectedRevision: number;
  title: string;
  items: PersonalPathInputItem[];
}

export type PersonalPathInputValidation =
  | { success: true; data: SavePersonalPathInput }
  | { success: false; message: string };

const ID = /^[A-Za-z0-9._:-]{1,160}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL = /[\u0000-\u001f\u007f]/;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function boundedId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value);
}

function validItem(value: unknown): value is PersonalPathItem {
  if (!record(value) || !boundedId(value.itemId)) return false;
  if (value.kind === 'KNOWLEDGE') {
    const hasCatalogVersion = value.sourceCatalogVersionId !== undefined;
    const hasModuleKey = value.sourceModuleKey !== undefined;
    return onlyKeys(value, ['itemId', 'kind', 'packVersionId', 'unitId', 'unitKey', 'sourceCatalogVersionId', 'sourceModuleKey'])
      && boundedId(value.packVersionId)
      && boundedId(value.unitId)
      && boundedId(value.unitKey)
      && hasCatalogVersion === hasModuleKey
      && (!hasCatalogVersion || (boundedId(value.sourceCatalogVersionId) && boundedId(value.sourceModuleKey)));
  }
  if (value.kind === 'CREATOR') {
    return onlyKeys(value, ['itemId', 'kind', 'courseId', 'courseVersionId', 'resourceKey', 'attachedToItemId'])
      && boundedId(value.courseId)
      && boundedId(value.courseVersionId)
      && (value.resourceKey === undefined || boundedId(value.resourceKey))
      && (value.attachedToItemId === undefined || boundedId(value.attachedToItemId));
  }
  return false;
}

export function validatePersonalPathSaveInput(value: unknown): PersonalPathInputValidation {
  if (!record(value) || !onlyKeys(value, ['commandId', 'expectedActivePlanId', 'expectedRevision', 'title', 'items'])) {
    return { success: false, message: 'Personal path request is malformed' };
  }
  if (typeof value.commandId !== 'string' || !UUID.test(value.commandId)) {
    return { success: false, message: 'commandId must be a UUID' };
  }
  if (!boundedId(value.expectedActivePlanId)) return { success: false, message: 'expectedActivePlanId is invalid' };
  if (!Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 0 || Number(value.expectedRevision) > 2_147_483_647) {
    return { success: false, message: 'expectedRevision must be a non-negative integer' };
  }
  if (typeof value.title !== 'string') return { success: false, message: 'title is required' };
  const title = value.title.trim();
  if (title.length < 1 || title.length > 200 || CONTROL.test(title)) {
    return { success: false, message: 'title must contain 1 to 200 safe characters' };
  }
  if (!Array.isArray(value.items) || value.items.length > 200 || !value.items.every(validItem)) {
    return { success: false, message: 'items must contain at most 200 valid path items' };
  }

  const itemIds = new Set<string>();
  const exactReferences = new Set<string>();
  for (const item of value.items) {
    if (itemIds.has(item.itemId)) return { success: false, message: 'itemId values must be unique' };
    itemIds.add(item.itemId);
    const exact = item.kind === 'KNOWLEDGE'
      ? `KNOWLEDGE\u0000${item.packVersionId}\u0000${item.unitId}\u0000${item.unitKey}`
      : `CREATOR\u0000${item.courseId}\u0000${item.courseVersionId}\u0000${item.resourceKey ?? ''}`;
    if (exactReferences.has(exact)) return { success: false, message: 'Exact path references must be unique' };
    exactReferences.add(exact);
  }
  const knowledgeItemIds = new Set(value.items.filter((item): item is PersonalPathKnowledgeItem => item.kind === 'KNOWLEDGE').map((item) => item.itemId));
  if (value.items.some((item) => item.kind === 'CREATOR' && item.attachedToItemId && !knowledgeItemIds.has(item.attachedToItemId))) {
    return { success: false, message: 'Creator item placement must reference an item in this path' };
  }

  return {
    success: true,
    data: {
      commandId: value.commandId,
      expectedActivePlanId: value.expectedActivePlanId,
      expectedRevision: Number(value.expectedRevision),
      title,
      items: value.items,
    },
  };
}
