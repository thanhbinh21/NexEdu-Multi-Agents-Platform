import { COMPANION_BOUNDS } from '@lms/types';

const geminiRoles = {
  primary: 'gemini-3.5-flash-lite',
  advanced: 'gemini-3.8-flash',
  lightweight: 'gemini-3.1-flash-lite',
} as const;

// Approved development policy. Changing these values requires review, not a shell override.
export const AI_POLICY = {
  geminiRoles,
  geminiModels: [geminiRoles.primary, geminiRoles.lightweight, geminiRoles.advanced],
  geminiTasks: {
    companion: geminiRoles.primary,
    operator: geminiRoles.advanced,
    'creator-metadata': geminiRoles.primary,
    'creator-metadata-titles': geminiRoles.lightweight,
    // Lightweight failed exact UTF-16 spans in live checks; use Primary, not Advanced.
    'career-intelligence': geminiRoles.primary,
  },
  // Google AI Studio quotas for both projects, confirmed by PO on 2026-10-25.
  // Task/token/deadline/accounting bounds below are separate internal safety limits.
  geminiModelLimits: {
    'gemini-3.5-flash-lite': { rpm: 15, tpm: 250_000, rpd: 500 },
    'gemini-3.1-flash-lite': { rpm: 15, tpm: 250_000, rpd: 500 },
    'gemini-3.8-flash': { rpm: 5, tpm: 250_000, rpd: 20 },
  },
  geminiFunctionTimeoutMs: 90_000,
  generation: {
    timeoutMs: 30_000,
    maxPromptBytes: 24_000,
    maxSchemaBytes: 16_000,
    maxOutputTokens: 2_000,
    maxCountResponseBytes: 16_000,
  },
  operator: {
    approvalVersion: 'operator-gemini-development-v1',
    publicGoalCatalog: {
      approvalVersion: 'operator-public-goal-catalog-gemini-3.5-flash-lite-development-v1',
      policyVersion: 'operator-public-goal-catalog-v1',
      purpose: 'PUBLIC_GOAL_CATALOG',
      profileVersion: 'part3-gemini35-free-v1',
      provider: {
        model: geminiRoles.primary,
        profileVersion: 'part3-gemini35-free-v1',
        termsVersion: 'gemini-public-goal-catalog-terms-v1',
        disclosure: 'Reviewed technology-learning goal and observed public NexEdu Catalog context are sent to Google Gemini under free-tier zero-cost constraints. https://ai.google.dev/terms',
      },
    },
    version: 'part2-development-fixture-v1',
    manifestVersion: 'part2-public-skills-v2',
    profileVersion: 'part2-gemini-free-v1',
    maxLiveTasks: 20,
    maxActorTasks: 1,
    maxSlots: 2,
    taskTtlMs: 86_400_000,
    workingTtlMs: 604_800_000,
    metadataTtlMs: 2_592_000_000,
    maxCalls: 8,
    maxTools: 12,
    maxActiveMs: 120_000,
    leaseMs: 30_000,
    provider: {
      model: geminiRoles.advanced,
      profileVersion: 'part2-gemini-free-v1',
      termsVersion: 'gemini-terms-v1',
      disclosure: 'Reviewed learning goal context is sent to Google Gemini under free-tier zero-cost constraints. https://ai.google.dev/terms',
      inputTokenBoundVersion: 'gemini-count-tokens-v1',
      maxInputTokens: 1_000_000,
      maxProtocolBytes: 48_000,
      maxOutputTokens: 2_000,
    },
    // Conservative accounting weights are not provider billing. UNKNOWN reservations stay charged.
    budget: {
      freeTierOnly: false,
      pricingVersion: 'gemini-free-tier-v1',
      inputMicrosPerMillion: '1000',
      outputMicrosPerMillion: '1000',
      maxTaskUsdMicros: '1000000',
      maxActorDailyUsdMicros: '1000000',
      maxGlobalDailyUsdMicros: '20000000',
      maxBatchUsdMicros: '15000000',
      reservationTtlMs: 30_000,
    },
  },
  companion: {
    approvalVersion: 'companion-general-v1',
    profileVersion: 'companion-general-live-dev-v1',
    termsVersion: 'companion-free-general-20261024-v1',
    policyVersion: 'student-public-general-free-v1',
    sourceUse: 'GENERAL_ONLY',
    contextPolicy: {
      maxRefs: 3,
      lanes: { public: false, ownedRoadmap: false, enrolledLesson: false },
      policyVersion: 'companion-context-local-off-v1',
    },
    practicePolicy: {
      maxQuestions: 5,
      modes: ['MCQ', 'SHORT_ANSWER'],
      generalEnabled: false,
      contextualEnabled: false,
      policyVersion: 'companion-practice-off-v1',
    },
    imagePolicy: {
      enabled: false,
      termsVersion: 'companion-image-purpose-off-v1',
      profileVersion: 'companion-image-profile-off-v1',
    },
    payloadRetentionDays: COMPANION_BOUNDS.payloadRetentionDays,
    metadataRetentionDays: COMPANION_BOUNDS.metadataRetentionDays,
  },
} as const;

const runtimeKeys = new Set([
  'NEXEDU_OPERATOR_ENABLED', 'NEXEDU_OPERATOR_ALLOW_APPLY',
  'NEXEDU_OPERATOR_APPROVED_POLICY', 'NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED',
  'NEXEDU_OPERATOR_ALLOWED_ACTORS',
  'NEXEDU_COMPANION_ENABLED', 'NEXEDU_COMPANION_PROVIDER', 'NEXEDU_COMPANION_APPROVED_POLICY',
  'NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED', 'NEXEDU_COMPANION_ALLOWED_ACTORS',
  'NEXEDU_COMPANION_GEMINI_PROJECT_ID',
  'NEXEDU_COMPANION_SCRIPTED_MODE_APPROVED',
]);
type Env = Record<string, string | undefined>;

export function invalidAiEnvironmentKeys(env: Env): string[] {
  const invalid = Object.keys(env).filter(key => env[key] !== undefined
    && /^NEXEDU_(OPERATOR|COMPANION)_/.test(key) && !runtimeKeys.has(key));
  for (const key of runtimeKeys) {
    const value = env[key]?.trim();
    if (value && /(?:_ENABLED|_APPROVED|_ALLOW_APPLY)$/.test(key) && !['true', 'false'].includes(value)) invalid.push(key);
  }
  const operatorApproval = env.NEXEDU_OPERATOR_APPROVED_POLICY?.trim();
  if (operatorApproval && ![AI_POLICY.operator.approvalVersion, AI_POLICY.operator.publicGoalCatalog.approvalVersion]
    .some(approval => approval === operatorApproval)) {
    invalid.push('NEXEDU_OPERATOR_APPROVED_POLICY');
  }
  const companionApproval = env.NEXEDU_COMPANION_APPROVED_POLICY?.trim();
  if (companionApproval && companionApproval !== AI_POLICY.companion.approvalVersion) invalid.push('NEXEDU_COMPANION_APPROVED_POLICY');
  const provider = env.NEXEDU_COMPANION_PROVIDER?.trim().toLowerCase();
  if (provider && !['disabled', 'gemini', 'scripted'].includes(provider)) invalid.push('NEXEDU_COMPANION_PROVIDER');
  // GENERAL-only is the current PO-approved source-use contract; stale settings cannot widen it.
  if (AI_POLICY.companion.sourceUse === 'GENERAL_ONLY' && env.COMPANION_APPROVED_SOURCE_USE_BASES !== undefined) {
    try {
      const bases: unknown = JSON.parse(env.COMPANION_APPROVED_SOURCE_USE_BASES);
      if (!Array.isArray(bases) || bases.length) invalid.push('COMPANION_APPROVED_SOURCE_USE_BASES');
    } catch { invalid.push('COMPANION_APPROVED_SOURCE_USE_BASES'); }
  }
  return [...new Set(invalid)].sort();
}

export function validateAiEnvironment(env: Env = process.env): void {
  const invalid = invalidAiEnvironmentKeys(env);
  if (invalid.length) throw new Error(`Invalid or retired Learning AI ENV: ${invalid.join(', ')}. See src/ai/ai-policy.ts and .env.example.`);
}
