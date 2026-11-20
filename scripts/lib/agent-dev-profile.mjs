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

function canonicalProfilePayload(profile) {
  return {
    version: 1,
    id: profile.id,
    mode: profile.mode,
    allowedActors: profile.allowedActors,
    startsAt: profile.startsAt,
    expiresAt: profile.expiresAt,
    caps: {
      maxPhysicalCalls: profile.caps.maxPhysicalCalls,
      maxCountTokens: profile.caps.maxCountTokens,
      maxGenerate: profile.caps.maxGenerate,
      maxInputTokens: profile.caps.maxInputTokens,
      maxOutputTokens: profile.caps.maxOutputTokens,
      maxUsdMicros: profile.caps.maxUsdMicros,
    },
    ...(profile.nativeCreate ? { nativeCreate: { maxEffects: profile.nativeCreate.maxEffects } } : {}),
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
  if (!Array.isArray(parsed.allowedActors) || parsed.allowedActors.length === 0 || parsed.allowedActors.length > 100
    || new Set(parsed.allowedActors).size !== parsed.allowedActors.length
    || parsed.allowedActors.some((actor) => typeof actor !== 'string' || actor.trim().length === 0 || actor.length > 160 || actor.includes('@'))) {
    throw new Error('INVALID_AGENT_DEV_PROFILE_ACTORS');
  }
  const startsAtMs = Date.parse(String(parsed.startsAt ?? ''));
  const expiresAtMs = Date.parse(String(parsed.expiresAt ?? ''));
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(expiresAtMs) || expiresAtMs <= startsAtMs) {
    throw new Error('INVALID_AGENT_DEV_PROFILE_WINDOW');
  }
  if (nowMs >= expiresAtMs) {
    throw new Error('EXPIRED_AGENT_DEV_PROFILE');
  }
  const caps = parsed.caps;
  if (!caps || typeof caps !== 'object'
    || !isPositiveInt(caps.maxPhysicalCalls, 180)
    || !isPositiveInt(caps.maxCountTokens, 180)
    || !isPositiveInt(caps.maxGenerate, 180)
    || !isPositiveInt(caps.maxInputTokens, 5_000_000)
    || !isPositiveInt(caps.maxOutputTokens, 1_500_000)
    || !isPositiveInt(caps.maxUsdMicros, 500_000)) {
    throw new Error('INVALID_AGENT_DEV_PROFILE_CAPS');
  }
  if (parsed.mode === 'CREATE_AUTHORIZED') {
    if (!parsed.nativeCreate || typeof parsed.nativeCreate !== 'object' || !isPositiveInt(parsed.nativeCreate.maxEffects, 20)) {
      throw new Error('INVALID_AGENT_DEV_PROFILE_NATIVE_CREATE');
    }
  } else if (parsed.nativeCreate !== undefined) {
    throw new Error('UNEXPECTED_AGENT_DEV_PROFILE_NATIVE_CREATE');
  }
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
  next.AI_PROCESS_ROLE = 'combined';

  if (profile.mode === 'SAFE_OFF') {
    next.AI_PROVIDER_DISPATCH_ENABLED = 'false';
    next.NEXEDU_OPERATOR_ALLOW_APPLY = 'false';
    next.NEXEDU_INFERENCE_FALLBACK_ENABLED = 'false';
    next.NEXEDU_OPENROUTER_QUALIFIED = 'false';
    delete next.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON;
    delete next.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON;
    return next;
  }

  const allowApply = profile.mode === 'CREATE_AUTHORIZED';
  next.AI_PROVIDER_DISPATCH_ENABLED = 'true';
  next.NEXEDU_OPERATOR_ALLOW_APPLY = allowApply ? 'true' : 'false';
  const openRouterQualified = baseEnv.NEXEDU_OPENROUTER_QUALIFIED === 'true' && profile.openRouterFallbackAllowed === true;
  if (!openRouterQualified) {
    next.NEXEDU_INFERENCE_FALLBACK_ENABLED = 'false';
    next.NEXEDU_OPENROUTER_QUALIFIED = 'false';
  }

  const sessionPayload = {
    version: 1,
    id: profile.id,
    mode: profile.mode,
    allowedActors: profile.allowedActors,
    startsAt: profile.startsAt,
    expiresAt: profile.expiresAt,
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

  if (allowApply && profile.nativeCreate) {
    next.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON = JSON.stringify({
      version: 1,
      id: profile.id,
      allowedActors: profile.allowedActors,
      startsAt: profile.startsAt,
      expiresAt: profile.expiresAt,
      maxCreateEffects: profile.nativeCreate.maxEffects,
    });
  } else {
    delete next.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON;
  }

  return next;
}
