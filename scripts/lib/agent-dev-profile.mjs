import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const AGENT_SUBSET_SERVICES = [
  '@lms/auth-service',
  '@lms/ai-service',
  '@lms/catalog-service',
  '@lms/learning-service',
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const HASH_REGEX = /^[a-f0-9]{64}$/u;
const VALID_MODES = new Set(['SAFE_OFF', 'INFERENCE_READY', 'CREATE_AUTHORIZED']);
const NATIVE_OPERATIONS = new Set(['APPEND', 'ARCHIVE', 'RENAME_TITLE', 'REORDER_PLACEMENTS', 'REMOVE_PLACEMENTS',
  'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'EDIT_COMPOSED_STRUCTURE']);
const OPERATIONAL_OWNER_ACTIONS = {
  version: 1,
  approvalRef: 'PO-unified-ai-core-development-owner-actions-2026-12-04',
  operations: ['APPEND', 'RENAME_TITLE', 'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER'],
};
const OPERATIONAL_APPROVAL = {
  id: 'e0518658-f919-4ee1-a961-2c8bc2771411',
  ref: 'PO-agent1-always-on-development-2026-11-21',
  projectId: '1070931697961',
  companion: { profileVersion: 'companion-general-live-dev-v1@b2a7c3e2522ce9a85d0ff01cbae0a676', termsVersion: 'companion-free-general-20261024-v1' },
  operator: { profileVersion: 'part2-gemini-free-v1@12aa9f0a8efdffdb939198d62a161c94', termsVersion: 'gemini-terms-v1' },
};

function canonicalProfilePayload(profile) {
  return {
    version: 1,
    id: profile.id,
    mode: profile.mode,
    startsAt: profile.startsAt,
    expiresAt: profile.expiresAt,
    ...(profile.operational ? { operational: profile.operational } : {}),
    ...(profile.operationalOwnerActions ? { operationalOwnerActions: profile.operationalOwnerActions } : {}),
    ...(profile.caps ? { caps: {
      maxPhysicalCalls: profile.caps.maxPhysicalCalls,
      maxCountTokens: profile.caps.maxCountTokens,
      maxGenerate: profile.caps.maxGenerate,
      maxInputTokens: profile.caps.maxInputTokens,
      maxOutputTokens: profile.caps.maxOutputTokens,
      maxUsdMicros: profile.caps.maxUsdMicros,
    } } : {}),
    ...(profile.nativeCreate ? { nativeCreate: { maxEffects: profile.nativeCreate.maxEffects } } : {}),
    ...(profile.nativeOperations ? { nativeOperations: profile.nativeOperations } : {}),
    ...(profile.nativeTaskIds ? { nativeTaskIds: profile.nativeTaskIds } : {}),
    ...(profile.nativeTargetPlanIds ? { nativeTargetPlanIds: profile.nativeTargetPlanIds } : {}),
    ...(profile.maxNativeEffects !== undefined ? { maxNativeEffects: profile.maxNativeEffects } : {}),
    ...(profile.openRouterFallbackAllowed !== undefined
      ? { openRouterFallbackAllowed: profile.openRouterFallbackAllowed }
      : {}),
  };
}

export function computeAgentDevProfileHash(profile) {
  return createHash('sha256')
    .update(`nexedu.agent-dev-profile.v1\0${JSON.stringify(canonicalProfilePayload(profile))}`)
    .digest('hex');
}

function isPositiveInt(value, max) {
  return Number.isInteger(value) && value >= 1 && value <= max;
}

export function parseAgentDevProfile(raw, nowMs = Date.now()) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('INVALID_AGENT_DEV_PROFILE_JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('INVALID_AGENT_DEV_PROFILE');
  }
  if (parsed.version !== 1 || !UUID_REGEX.test(String(parsed.id ?? '')) || !VALID_MODES.has(parsed.mode)) {
    throw new Error('INVALID_AGENT_DEV_PROFILE_HEADER');
  }
  const startsAtMs = Date.parse(String(parsed.startsAt ?? ''));
  const operational = parsed.operational;
  if (operational !== undefined && (parsed.mode !== 'CREATE_AUTHORIZED' || parsed.expiresAt !== null
    || parsed.id !== OPERATIONAL_APPROVAL.id || parsed.approvalRef !== OPERATIONAL_APPROVAL.ref
    || parsed.openRouterFallbackAllowed === true || !['companion', 'operator'].every(lane => {
      const route = operational?.[lane];
      return route?.model === 'gemini-3.5-flash-lite' && route.projectId === OPERATIONAL_APPROVAL.projectId
        && route.profileVersion === OPERATIONAL_APPROVAL[lane].profileVersion
        && route.termsVersion === OPERATIONAL_APPROVAL[lane].termsVersion;
    }))) throw new Error('INVALID_AGENT_DEV_OPERATIONAL_SCOPE');
  const ownerActions = parsed.operationalOwnerActions;
  if (ownerActions !== undefined && (!operational || !ownerActions || typeof ownerActions !== 'object'
    || Array.isArray(ownerActions) || Object.keys(ownerActions).sort().join(',') !== 'approvalRef,operations,version'
    || ownerActions.version !== OPERATIONAL_OWNER_ACTIONS.version
    || ownerActions.approvalRef !== OPERATIONAL_OWNER_ACTIONS.approvalRef
    || !Array.isArray(ownerActions.operations)
    || ownerActions.operations.length !== OPERATIONAL_OWNER_ACTIONS.operations.length
    || new Set(ownerActions.operations).size !== ownerActions.operations.length
    || OPERATIONAL_OWNER_ACTIONS.operations.some(operation => !ownerActions.operations.includes(operation))
    || ownerActions.operations.some(operation => !OPERATIONAL_OWNER_ACTIONS.operations.includes(operation)))) {
    throw new Error('INVALID_AGENT_DEV_OPERATIONAL_OWNER_ACTIONS');
  }
  const expiresAtMs = operational ? Infinity : Date.parse(String(parsed.expiresAt ?? ''));
  if (!Number.isFinite(startsAtMs) || Number.isNaN(expiresAtMs) || expiresAtMs <= startsAtMs) {
    throw new Error('INVALID_AGENT_DEV_PROFILE_WINDOW');
  }
  if (nowMs >= expiresAtMs) {
    throw new Error('EXPIRED_AGENT_DEV_PROFILE');
  }
  const caps = parsed.caps;
  if (operational ? caps !== undefined : (!caps || typeof caps !== 'object'
    || !isPositiveInt(caps.maxPhysicalCalls, 180)
    || !isPositiveInt(caps.maxCountTokens, 180)
    || !isPositiveInt(caps.maxGenerate, 180)
    || !isPositiveInt(caps.maxInputTokens, 5_000_000)
    || !isPositiveInt(caps.maxOutputTokens, 1_500_000)
    || !isPositiveInt(caps.maxUsdMicros, 500_000))) {
    throw new Error('INVALID_AGENT_DEV_PROFILE_CAPS');
  }
  if (parsed.mode === 'CREATE_AUTHORIZED' && !operational) {
    if (!parsed.nativeCreate || typeof parsed.nativeCreate !== 'object' || !isPositiveInt(parsed.nativeCreate.maxEffects, 20)) {
      throw new Error('INVALID_AGENT_DEV_PROFILE_NATIVE_CREATE');
    }
  } else if (parsed.nativeCreate !== undefined) {
    throw new Error('UNEXPECTED_AGENT_DEV_PROFILE_NATIVE_CREATE');
  }
  const nativeFields = [parsed.nativeOperations, parsed.nativeTaskIds, parsed.nativeTargetPlanIds, parsed.maxNativeEffects];
  const hasNativeGrant = nativeFields.some(value => value !== undefined);
  if (parsed.nativeTasks !== undefined || hasNativeGrant && (parsed.mode !== 'CREATE_AUTHORIZED'
    || !Array.isArray(parsed.nativeOperations) || !isPositiveInt(parsed.nativeOperations.length, NATIVE_OPERATIONS.size)
    || new Set(parsed.nativeOperations).size !== parsed.nativeOperations.length
    || parsed.nativeOperations.some(operation => !NATIVE_OPERATIONS.has(operation))
    || !Array.isArray(parsed.nativeTaskIds) || !isPositiveInt(parsed.nativeTaskIds.length, 20)
    || parsed.nativeTaskIds.some(taskId => typeof taskId !== 'string' || !UUID_REGEX.test(taskId))
    || new Set(parsed.nativeTaskIds).size !== parsed.nativeTaskIds.length
    || !Array.isArray(parsed.nativeTargetPlanIds) || parsed.nativeTargetPlanIds.length !== parsed.nativeTaskIds.length
    || parsed.nativeTargetPlanIds.some(targetId => typeof targetId !== 'string' || !UUID_REGEX.test(targetId))
    || !isPositiveInt(parsed.maxNativeEffects, 20))) {
    throw new Error('INVALID_AGENT_DEV_PROFILE_NATIVE_GRANT');
  }
  if (operational && hasNativeGrant && (parsed.nativeOperations.length !== 1
    || parsed.nativeOperations[0] !== 'EDIT_COMPOSED_STRUCTURE' || parsed.nativeTaskIds.length !== 1
    || parsed.maxNativeEffects !== 1)) throw new Error('INVALID_AGENT_DEV_PROFILE_NATIVE_GRANT');
  if (typeof parsed.approvalHash !== 'string' || !HASH_REGEX.test(parsed.approvalHash)) {
    throw new Error('MISSING_AGENT_DEV_PROFILE_APPROVAL_HASH');
  }
  const expectedHash = computeAgentDevProfileHash(parsed);
  if (parsed.approvalHash !== expectedHash) {
    throw new Error('TAMPERED_AGENT_DEV_PROFILE');
  }
  return parsed;
}

export function loadAgentDevProfileFromFile(filePath, rootDir, nowMs = Date.now()) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(rootDir, filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`AGENT_DEV_PROFILE_NOT_FOUND:${resolved}`);
  }
  return parseAgentDevProfile(fs.readFileSync(resolved, 'utf8'), nowMs);
}

export function deriveAgentProfileEnvironment(profile, baseEnv = process.env) {
  const next = { ...baseEnv };
  next.NODE_ENV = 'development';
  next.AI_PROCESS_ROLE = profile.mode === 'SAFE_OFF' ? 'api' : 'combined';

  if (profile.mode === 'SAFE_OFF') {
    next.AI_PROVIDER_DISPATCH_ENABLED = 'false';
    next.NEXEDU_OPERATOR_ALLOW_APPLY = 'false';
    next.NEXEDU_INFERENCE_FALLBACK_ENABLED = 'false';
    delete next.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON;
    delete next.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON;
    delete next.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON;
    return next;
  }

  const allowApply = profile.mode === 'CREATE_AUTHORIZED';
  if (profile.operational) {
    next.NEXEDU_DEV_LOOPBACK_ONLY = 'true';
    delete next.NEXEDU_AGENT_BROWSER_LIVE_JSON;
    delete next.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON;
    delete next.AI_QUALIFICATION_MODE;
    delete next.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON;
  }
  next.AI_PROVIDER_DISPATCH_ENABLED = 'true';
  next.NEXEDU_OPERATOR_ALLOW_APPLY = allowApply ? 'true' : 'false';
  if (!profile.operational) {
    next.NEXEDU_INFERENCE_FALLBACK_ENABLED = 'false';
  }

  const sessionPayload = {
    version: 1,
    id: profile.id,
    mode: profile.mode,
    startsAt: profile.startsAt,
    expiresAt: profile.expiresAt,
    ...(profile.operational ? { operational: profile.operational } : {}),
    allowCompanion: true,
    allowOperator: true,
    allowApply,
    caps: profile.caps,
    ...(allowApply && profile.nativeCreate ? { nativeCreate: profile.nativeCreate } : {}),
  };
  const sessionHash = createHash('sha256')
    .update(`nexedu.agent-development-session.v1\0${JSON.stringify(sessionPayload)}`)
    .digest('hex');

  next.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON = JSON.stringify({
    ...sessionPayload,
    approvalHash: sessionHash,
  });

  if (allowApply && (profile.nativeCreate || profile.operational)) {
    next.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON = JSON.stringify({
      version: 1,
      id: profile.id,
      startsAt: profile.startsAt,
      expiresAt: profile.expiresAt,
      ...(profile.operational ? { operational: true } : {}),
      ...(profile.operationalOwnerActions ? { operationalOwnerActions: profile.operationalOwnerActions } : {}),
      ...(profile.nativeCreate ? { maxCreateEffects: profile.nativeCreate.maxEffects } : {}),
      ...(profile.nativeOperations ? { nativeOperations: profile.nativeOperations } : {}),
      ...(profile.nativeTaskIds ? { nativeTaskIds: profile.nativeTaskIds } : {}),
      ...(profile.nativeTargetPlanIds ? { nativeTargetPlanIds: profile.nativeTargetPlanIds } : {}),
      ...(profile.maxNativeEffects !== undefined ? { maxNativeEffects: profile.maxNativeEffects } : {}),
    });
  } else {
    delete next.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON;
  }

  return next;
}
