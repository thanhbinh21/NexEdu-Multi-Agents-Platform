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
