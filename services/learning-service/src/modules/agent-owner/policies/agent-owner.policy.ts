import { z } from 'zod';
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

/** Owner-side admission and native-write policy; deliberately contains no provider route or key lookup. */
export function loadAgentOwnerPolicy(env: NodeJS.ProcessEnv = process.env) {
  const approved: readonly string[] = [fixed.approvalVersion, fixed.publicGoalCatalog.approvalVersion];
  const isApproved = approved
    .includes(env.NEXEDU_OPERATOR_APPROVED_POLICY?.trim() ?? '');
  const enabled = env.NODE_ENV?.trim() === 'development'
    && env.NEXEDU_OPERATOR_ENABLED?.trim() === 'true' && isApproved;
  const selectedProfile = env.NEXEDU_OPERATOR_APPROVED_POLICY === fixed.publicGoalCatalog.approvalVersion
    ? fixed.publicGoalCatalog.profileVersion : fixed.profileVersion;
  let createGrant: AgentOwnerCreateGrant | undefined;
  if (env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON !== undefined) {
    try {
      createGrant = createGrantSchema.parse(JSON.parse(env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON));
      const windowMs = Date.parse(createGrant.expiresAt) - Date.parse(createGrant.startsAt);
      if (!enabled || env.NEXEDU_OPERATOR_ALLOW_APPLY?.trim() !== 'true'
        || windowMs <= 0 || windowMs > 30 * 60_000) throw new Error();
    } catch { throw new Error('INVALID_AGENT_OWNER_CREATE_GRANT'); }
  }
  return {
    enabled,
    allowApply: enabled && env.NEXEDU_OPERATOR_ALLOW_APPLY?.trim() === 'true',
    version: fixed.version,
    manifestVersion: fixed.manifestVersion,
    profileVersion: selectedProfile,
    taskTtlMs: fixed.taskTtlMs,
    ...(createGrant ? { createGrant } : {}),
  };
}
