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
]);
export type OwnerRoadmapActionOperation = z.infer<typeof ownerRoadmapActionOperationSchema>;

const catalogId = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u).max(120);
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
