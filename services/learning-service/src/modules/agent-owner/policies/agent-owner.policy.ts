import { z } from 'zod';
import { AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL } from '@lms/types';
import { AI_POLICY } from './ai-policy.js';

const fixed = AI_POLICY.operator;
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const createGrantSchema = z.object({
  actorId: z.string().trim().min(1).max(160),
  taskId: z.string().uuid(),
  operationId: z.string().uuid(),
  commandId: z.string().uuid(),
  proposalRevision: z.number().int().positive(),
  recipeHash: hash,
  effectiveHash: hash,
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
}).strict();

export type AgentOwnerCreateGrant = z.infer<typeof createGrantSchema>;

const nativeOperationSchema = z.enum(['APPEND', 'ARCHIVE', 'RENAME_TITLE', 'REORDER_PLACEMENTS', 'REMOVE_PLACEMENTS',
  'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'EDIT_COMPOSED_STRUCTURE']);
const operationalOwnerActionsApprovalRef = 'PO-unified-ai-core-development-owner-actions-2026-12-04';
const operationalOwnerActionsSchema = z.object({
  version: z.literal(1),
  approvalRef: z.literal(operationalOwnerActionsApprovalRef),
  operations: z.array(z.enum(['APPEND', 'RENAME_TITLE', 'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER']))
    .length(6).refine(operations => new Set(operations).size === operations.length),
}).strict();
const developmentCreateGrantSchema = z.object({
  version: z.literal(1),
  id: z.string().uuid(),
  startsAt: z.string().datetime({ offset: true }),
  expiresAt: z.string().datetime({ offset: true }).nullable(),
  operational: z.literal(true).optional(),
  operationalOwnerActions: operationalOwnerActionsSchema.optional(),
  maxCreateEffects: z.number().int().min(1).max(20).optional(),
  nativeOperations: z.array(nativeOperationSchema).min(1).max(10)
    .refine(operations => new Set(operations).size === operations.length).optional(),
  nativeTaskIds: z.array(z.string().uuid()).min(1).max(20)
    .refine(taskIds => new Set(taskIds).size === taskIds.length).optional(),
  nativeTargetPlanIds: z.array(z.string().uuid()).min(1).max(20).optional(),
  maxNativeEffects: z.number().int().min(1).max(20).optional(),
}).strict().refine(grant => {
  const nativeGrant = grant.nativeOperations !== undefined || grant.nativeTaskIds !== undefined
    || grant.nativeTargetPlanIds !== undefined || grant.maxNativeEffects !== undefined;
  return (!nativeGrant || grant.nativeOperations !== undefined && grant.nativeTaskIds !== undefined
    && grant.nativeTargetPlanIds !== undefined && grant.maxNativeEffects !== undefined
    && grant.nativeTaskIds.length === grant.nativeTargetPlanIds.length)
    && (grant.operationalOwnerActions === undefined || grant.operational === true)
    && (!grant.operational || !nativeGrant
      || (grant.nativeOperations?.length === 1 && grant.nativeOperations[0] === 'EDIT_COMPOSED_STRUCTURE'
        && grant.nativeTaskIds?.length === 1 && grant.maxNativeEffects === 1));
});

export type LearningDevelopmentCreateGrant = z.infer<typeof developmentCreateGrantSchema>;

/** Owner-side admission and native-write policy; deliberately contains no provider route or key lookup. */
export function loadAgentOwnerPolicy(env: NodeJS.ProcessEnv = process.env) {
  const approved: readonly string[] = [fixed.approvalVersion, fixed.publicGoalCatalog.approvalVersion];
  const isApproved = approved
    .includes(env.NEXEDU_OPERATOR_APPROVED_POLICY?.trim() ?? '');
  const development = env.NODE_ENV?.trim() === 'development';
  const enabled = (development || env.NODE_ENV === 'production')
    && env.NEXEDU_OPERATOR_ENABLED?.trim() === 'true' && isApproved;
  const selectedProfile = env.NEXEDU_OPERATOR_APPROVED_POLICY === fixed.publicGoalCatalog.approvalVersion
    ? fixed.publicGoalCatalog.profileVersion : fixed.profileVersion;
  let createGrant: AgentOwnerCreateGrant | undefined;
  if (env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON !== undefined) {
    try {
      createGrant = createGrantSchema.parse(JSON.parse(env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON));
      const windowMs = Date.parse(createGrant.expiresAt) - Date.parse(createGrant.startsAt);
      if (!development || !enabled || env.NEXEDU_OPERATOR_ALLOW_APPLY?.trim() !== 'true'
        || windowMs <= 0 || windowMs > 30 * 60_000) throw new Error();
    } catch { throw new Error('INVALID_AGENT_OWNER_CREATE_GRANT'); }
  }
  let developmentCreateGrant: LearningDevelopmentCreateGrant | undefined;
  if (env.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON !== undefined) {
    try {
      developmentCreateGrant = developmentCreateGrantSchema.parse(JSON.parse(env.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON));
      const end = developmentCreateGrant.expiresAt === null ? Infinity : Date.parse(developmentCreateGrant.expiresAt);
      const windowMs = end - Date.parse(developmentCreateGrant.startsAt);
      if (!development || !enabled || env.NEXEDU_OPERATOR_ALLOW_APPLY?.trim() !== 'true'
        || (developmentCreateGrant.expiresAt === null) !== Boolean(developmentCreateGrant.operational)
        || Boolean(developmentCreateGrant.maxCreateEffects) === Boolean(developmentCreateGrant.operational)
        || createGrant !== undefined || windowMs <= 0) throw new Error();
      const approval = AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL;
      if (developmentCreateGrant.operational && (env.NEXEDU_DEV_LOOPBACK_ONLY !== 'true'
        || developmentCreateGrant.id !== approval.id)) throw new Error();
    } catch { throw new Error('INVALID_LEARNING_DEVELOPMENT_CREATE_GRANT'); }
  }
  const allowApply = enabled && env.NEXEDU_OPERATOR_ALLOW_APPLY?.trim() === 'true';
  return {
    enabled,
    allowApply,
    ...(allowApply && env.NODE_ENV === 'production' ? { productionOperations: nativeOperationSchema.options } : {}),
    version: fixed.version,
    manifestVersion: fixed.manifestVersion,
    profileVersion: selectedProfile,
    taskTtlMs: fixed.taskTtlMs,
    ...(createGrant ? { createGrant } : {}),
    ...(developmentCreateGrant ? { developmentCreateGrant } : {}),
  };
}
