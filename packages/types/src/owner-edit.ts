import { z } from 'zod';

const uuid = z.string().uuid();
const revision = z.number().int().min(1).max(2_147_483_647);
export const ownerEditOperationV1Schema = z.enum(['REMOVE_PLACEMENTS', 'RENAME_TITLE', 'REORDER_PLACEMENTS']);
export type OwnerEditOperationV1 = z.infer<typeof ownerEditOperationV1Schema>;
const common = { commandId: uuid, planId: uuid, expectedRevision: revision };
const remove = z.object({ ...common, mode: z.literal('REMOVE_PLACEMENTS'),
  placementIds: z.array(z.string().min(1).max(160)).min(1).max(20).refine((ids) => new Set(ids).size === ids.length) }).strict();
const rename = z.object({ ...common, mode: z.literal('RENAME_TITLE'),
  title: z.string().trim().min(1).max(200).refine((value) => !/[\u0000-\u001f\u007f-\u009f]/u.test(value)) }).strict();
const reorder = z.object({ ...common, mode: z.literal('REORDER_PLACEMENTS'),
  groupId: z.string().min(1).max(160), placementIdsInOrder: z.array(z.string().min(1).max(160)).min(1).max(500)
    .refine((ids) => new Set(ids).size === ids.length) }).strict();

export const ownerEditRecipeV1Schema = z.discriminatedUnion('mode', [remove, rename, reorder]);
export type OwnerEditRecipeV1 = z.infer<typeof ownerEditRecipeV1Schema>;
export const ownerEditRecipeInputV1Schema = z.discriminatedUnion('mode', [remove.omit({ commandId: true }), rename.omit({ commandId: true }), reorder.omit({ commandId: true })]);
export type OwnerEditRecipeInputV1 = z.infer<typeof ownerEditRecipeInputV1Schema>;

export const OWNER_ITEM_ACTION_MAX_PLACEMENTS = 20;
export const ownerRoadmapActionOperationSchema = z.enum([
  'REMOVE_PLACEMENTS', 'RENAME_TITLE', 'REORDER_PLACEMENTS', 'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER',
  'EDIT_COMPOSED_STRUCTURE',
]);
export type OwnerRoadmapActionOperation = z.infer<typeof ownerRoadmapActionOperationSchema>;

const localGroupKey = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{0,79}$/u);
const safeNodeId = z.string().min(1).max(160);
const safeStructureLabel = z.string().trim().min(1).max(200).refine((value) => !/[\u0000-\u001f\u007f-\u009f]/u.test(value));
const docHash = z.string().regex(/^[a-f0-9]{64}$/u);

export const ownerStructureEditChangeV3Schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('GROUP_ADD'), key: localGroupKey, title: safeStructureLabel, afterGroupId: safeNodeId.nullable().optional() }).strict(),
  z.object({ kind: z.literal('GROUP_RENAME'), groupId: safeNodeId, title: safeStructureLabel }).strict(),
  z.object({ kind: z.literal('GROUP_MOVE'), groupId: safeNodeId, afterGroupId: safeNodeId.nullable() }).strict(),
  z.object({
    kind: z.literal('PLACEMENT_MOVE'),
    placementId: safeNodeId,
    groupRef: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('EXISTING'), id: safeNodeId }).strict(),
      z.object({ kind: z.literal('NEW'), id: localGroupKey }).strict(),
    ]),
    afterPlacementId: safeNodeId.nullable().optional(),
  }).strict(),
  z.object({ kind: z.literal('GROUP_REMOVE_EMPTY'), groupId: safeNodeId }).strict(),
]);
export type OwnerStructureEditChangeV3 = z.infer<typeof ownerStructureEditChangeV3Schema>;

export function validateStructureEditChanges(
  changes: ReadonlyArray<OwnerStructureEditChangeV3>,
  ctx: z.RefinementCtx,
) {
  const groupOps = changes.filter((c) => c.kind !== 'PLACEMENT_MOVE').length;
  const moveOps = changes.filter((c) => c.kind === 'PLACEMENT_MOVE').length;
  if (groupOps > 8) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['changes'], message: 'Max 8 group operations per edit' });
  if (moveOps > 20) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['changes'], message: 'Max 20 placement moves per edit' });
  const addKeys = changes.filter((c): c is Extract<OwnerStructureEditChangeV3, { kind: 'GROUP_ADD' }> => c.kind === 'GROUP_ADD').map((c) => c.key);
  if (new Set(addKeys).size !== addKeys.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['changes'], message: 'Duplicate GROUP_ADD key' });
  }
  const addKeySet = new Set(addKeys);
  for (const ch of changes) {
    if (ch.kind === 'PLACEMENT_MOVE' && ch.groupRef.kind === 'NEW' && !addKeySet.has(ch.groupRef.id)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['changes'], message: 'NEW groupRef must match a GROUP_ADD key in the same recipe' });
    }
  }
}

export const ownerStructureEditRecipeV3BaseSchema = z.object({
  schemaVersion: z.literal(3),
  commandId: uuid,
  mode: z.literal('EDIT_COMPOSED_STRUCTURE'),
  planId: uuid,
  expectedRevision: revision,
  sourceDocumentHash: docHash,
  changes: z.array(ownerStructureEditChangeV3Schema).min(1).max(28),
}).strict();
export const ownerStructureEditRecipeV3Schema = ownerStructureEditRecipeV3BaseSchema.superRefine((v, ctx) => validateStructureEditChanges(v.changes, ctx));
export type OwnerStructureEditRecipeV3 = z.infer<typeof ownerStructureEditRecipeV3Schema>;

export const ownerStructureEditInputV3Schema = ownerStructureEditRecipeV3BaseSchema.omit({ commandId: true })
  .superRefine((v, ctx) => validateStructureEditChanges(v.changes, ctx));
export type OwnerStructureEditInputV3 = z.infer<typeof ownerStructureEditInputV3Schema>;

const catalogId = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u).max(120);
const localGroupKeyV3 = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{0,79}$/u);
const boundedComposedLabel = z.string().trim().min(1).max(200);
export const ownerComposedRoadmapGroupV3Schema = z.object({
  key: localGroupKeyV3,
  title: boundedComposedLabel,
  itemIds: z.array(catalogId).min(1).max(60).refine((ids) => new Set(ids).size === ids.length),
}).strict();
export const ownerComposedRoadmapItemV3Schema = z.object({
  itemId: catalogId,
  sourceRoadmapId: catalogId,
  sourcePlacementId: z.string().min(1).max(160),
  importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']),
  context: z.string().max(5000).optional(),
}).strict();
export const ownerComposedRoadmapRecipeV3BaseSchema = z.object({
  schemaVersion: z.literal(3),
  commandId: uuid,
  mode: z.literal('COMPOSED_ROADMAP'),
  title: boundedComposedLabel,
  planNote: z.string().trim().min(1).max(2000),
  sourceFingerprint: docHash,
  groups: z.array(ownerComposedRoadmapGroupV3Schema).min(1).max(8),
  items: z.array(ownerComposedRoadmapItemV3Schema).min(1).max(60),
}).strict();
export function validateComposedRoadmapRecipeV3Fields(
  recipe: {
    groups: ReadonlyArray<{ key: string; itemIds: ReadonlyArray<string> }>;
    items: ReadonlyArray<{ itemId: string }>;
  },
  ctx: z.RefinementCtx,
) {
  const keys = recipe.groups.map((g) => g.key);
  if (new Set(keys).size !== keys.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['groups'], message: 'Group keys must be unique' });
  }
  const itemIds = recipe.items.map((i) => i.itemId);
  if (new Set(itemIds).size !== itemIds.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['items'], message: 'Recipe itemIds must be unique' });
  }
  const groupedIds = recipe.groups.flatMap((g) => g.itemIds);
  if (new Set(groupedIds).size !== groupedIds.length || new Set(groupedIds).size !== itemIds.length
    || groupedIds.some((id) => !itemIds.includes(id))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['groups'], message: 'Groups must partition the exact recipe items' });
  }
}
export const ownerComposedRoadmapInputV3Schema = ownerComposedRoadmapRecipeV3BaseSchema.omit({ commandId: true })
  .superRefine((recipe, ctx) => validateComposedRoadmapRecipeV3Fields(recipe, ctx));
export type OwnerComposedRoadmapInputV3 = z.infer<typeof ownerComposedRoadmapInputV3Schema>;

const ownerItemActionCommon = { schemaVersion: z.literal(2), commandId: uuid, planId: uuid, expectedRevision: revision };
const ownerItemAddV2 = z.object({ ...ownerItemActionCommon, mode: z.literal('ITEM_ADD'), itemId: catalogId,
  sourceRoadmapId: catalogId, sourcePlacementId: z.string().min(1).max(160), groupId: z.string().min(1).max(160),
  importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']), context: z.string().max(5000).optional() }).strict();
const ownerItemRemoveV2 = z.object({ ...ownerItemActionCommon, mode: z.literal('ITEM_REMOVE'),
  placementIds: z.array(z.string().min(1).max(160)).min(1).max(OWNER_ITEM_ACTION_MAX_PLACEMENTS)
    .refine((ids) => new Set(ids).size === ids.length) }).strict();
const ownerItemUpdateV2Shape = z.object({ ...ownerItemActionCommon, mode: z.literal('ITEM_UPDATE'), placementId: z.string().min(1).max(160),
  importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']).optional(), context: z.string().max(5000).optional(),
  privateOverride: z.object({ title: z.string().trim().min(1).max(200).optional(), description: z.string().max(5000).optional() })
    .strict().refine((value) => Object.keys(value).length > 0).optional() }).strict();
const ownerItemUpdateV2 = ownerItemUpdateV2Shape.refine((value) => value.importance !== undefined || value.context !== undefined || value.privateOverride !== undefined);
const ownerItemReorderV2 = z.object({ ...ownerItemActionCommon, mode: z.literal('ITEM_REORDER'), groupId: z.string().min(1).max(160),
  placementIdsInOrder: z.array(z.string().min(1).max(160)).min(1).max(OWNER_ITEM_ACTION_MAX_PLACEMENTS)
    .refine((ids) => new Set(ids).size === ids.length) }).strict();

export const ownerItemActionV2Schema = z.discriminatedUnion('mode', [ownerItemAddV2, ownerItemRemoveV2, ownerItemUpdateV2, ownerItemReorderV2]);
export type OwnerItemActionV2 = z.infer<typeof ownerItemActionV2Schema>;
const ownerItemUpdateInputV2 = ownerItemUpdateV2Shape.omit({ commandId: true })
  .refine((value) => value.importance !== undefined || value.context !== undefined || value.privateOverride !== undefined);
export const ownerItemActionInputV2Schema = z.discriminatedUnion('mode', [ownerItemAddV2.omit({ commandId: true }),
  ownerItemRemoveV2.omit({ commandId: true }), ownerItemUpdateInputV2, ownerItemReorderV2.omit({ commandId: true })]);
export type OwnerItemActionInputV2 = z.infer<typeof ownerItemActionInputV2Schema>;
