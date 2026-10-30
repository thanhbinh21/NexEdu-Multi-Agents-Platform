import { AI_POLICY } from '../ai/ai-policy.js';

const fixed = AI_POLICY.operator;

/** Owner-side admission and native-write policy; deliberately contains no provider route or key lookup. */
export function loadAgentOwnerPolicy(env: NodeJS.ProcessEnv = process.env) {
  const approved: readonly string[] = [fixed.approvalVersion, fixed.publicGoalCatalog.approvalVersion];
  const isApproved = approved
    .includes(env.NEXEDU_OPERATOR_APPROVED_POLICY?.trim() ?? '');
  const enabled = env.NODE_ENV?.trim() === 'development'
    && env.NEXEDU_OPERATOR_ENABLED?.trim() === 'true' && isApproved;
  const selectedProfile = env.NEXEDU_OPERATOR_APPROVED_POLICY === fixed.publicGoalCatalog.approvalVersion
    ? fixed.publicGoalCatalog.profileVersion : fixed.profileVersion;
  return {
    enabled,
    allowApply: enabled && env.NEXEDU_OPERATOR_ALLOW_APPLY?.trim() === 'true',
    version: fixed.version,
    manifestVersion: fixed.manifestVersion,
    profileVersion: selectedProfile,
    taskTtlMs: fixed.taskTtlMs,
  };
}
