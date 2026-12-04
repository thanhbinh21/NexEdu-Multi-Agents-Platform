import { z } from 'zod';
import { researchReportDocumentV1Schema } from './research-report-document.js';
import { researchReportReviewV1Schema } from './research-report-review.js';

const uuid = z.string().uuid();
const sha256 = z.string().regex(/^[a-f0-9]{64}$/u);
const isoDatetime = z.string().datetime({ offset: true });
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const safeRef = z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/u);

/** Hard upper bound (30 minutes from admission) for any Research model dispatch or retry. */
export const RESEARCH_MODEL_DISPATCH_MAX_AGE_MS = 30 * 60 * 1000;

export const RESEARCH_BOUNDS = {
  maxGoalLength: 2_000,
  maxSeeds: 5,
  maxCustomFields: 8,
  maxCustomFieldLabelLength: 60,
  maxCustomFieldValueLength: 240,
  maxSubQuestions: 4,
  maxQueries: 6,
  maxIndexGets: 8,
  maxSourceGets: 12,
  maxConcurrentReads: 2,
  maxReportLength: 16_000,
  maxFindings: 12,
  maxSources: 12,
  maxInputTokens: 96_000,
  maxOutputTokens: 28_000,
  maxPhysicalCalls: 20,
  hardDeadlineMs: 180_000,
  planTimeoutMs: 45_000,
  synthTimeoutMs: 60_000,
  payloadRetentionDays: 7,
  metadataRetentionDays: 30,
  freshnessTtlMs: 24 * 60 * 60 * 1000,
} as const;

export const RESEARCH_GRAPH_BOUNDS = {
  engineVersion: 'LANGGRAPH_V1',
  boundsVersion: 'research-graph-bounds-v1',
  hardDeadlineMs: 180_000,
  p95TargetMs: 120_000,
  planTimeoutMs: 45_000,
  decideTimeoutMs: 20_000,
  synthTimeoutMs: 60_000,
  readTimeoutMs: 6_000,
  maxPhysicalCalls: 6,
  maxInputTokens: 24_000,
  maxOutputTokens: 6_000,
  planOutputTokens: 1_200,
  decideOutputTokens: 300,
  synthOutputTokens: 4_500,
  maxModelTurnsPerEpoch: 3,
  maxIndexGets: 4,
  maxSourceGets: 8,
  initialExternalIndexReserve: 3,
  initialExternalSourceReserve: 5,
  maxConcurrentReads: 2,
  maxSources: 8,
  maxCatalogCalls: 2,
  maxCatalogRefsInReport: 2,
  maxInitialActions: 2,
  maxFollowUpBatches: 1,
  minActionQueryLength: 2,
  maxActionQueryLength: 160,
  maxActionQuestionIds: 4,
  maxActionPublisherFamilies: 6,
  recursionLimit: 24,
} as const;

export const RESEARCH_GRAPH_V2_BOUNDS = {
  engineVersion: 'LANGGRAPH_V2',
  boundsVersion: 'research-graph-bounds-v2',
  hardDeadlineMs: 900_000,
  planTimeoutMs: 60_000,
  decideTimeoutMs: 30_000,
  analyzeTimeoutMs: 60_000,
  synthTimeoutMs: 90_000,
  readTimeoutMs: 8_000,
  maxPhysicalCalls: 20,
  maxGenerateCalls: 14,
  maxCountCalls: 10,
  maxLogicalSteps: 12,
  maxInputTokens: 96_000,
  maxOutputTokens: 28_000,
  planOutputTokens: 2_000,
  decideOutputTokens: 800,
  analyzeOutputTokens: 4_000,
  groqAnalyzeOutputTokens: 1_800,
  synthOutputTokens: 8_000,
  groqSynthOutputTokens: 3_600,
  minWaitBackoffMs: 30_000,
  maxSources: 12,
  maxIndexGets: 8,
  maxSourceGets: 14,
  maxCatalogCalls: 3,
  maxDiscoveryRounds: 3,
  maxActionQuestionIds: 4,
  recursionLimit: 48,
} as const;

// Versioned separately so admission never changes the limits of an existing V2 task.
export const RESEARCH_QUALITY_BOUNDS_V1 = Object.freeze({
  ...RESEARCH_GRAPH_V2_BOUNDS,
  qualityVersion: 1,
  boundsVersion: 'research-quality-bounds-v1',
  hardDeadlineMs: 1_200_000,
  maxGoals: 8,
  maxQueries: 12,
  maxPublisherFamilies: 8,
  maxPhysicalCalls: 32,
  maxGenerateCalls: 24,
  maxCountCalls: 8,
  maxLogicalSteps: 24,
  maxInputTokens: 512_000,
  maxOutputTokens: 128_000,
  maxPackedInputTokens: 48_000,
  planOutputTokens: 3_000,
  decideOutputTokens: 1_200,
  analyzeOutputTokens: 4_000,
  synthOutputTokens: 12_000,
  reviewOutputTokens: 2_000,
  reviewTimeoutMs: 60_000,
  maxSources: 24,
  maxIndexGets: 16,
  maxSourceGets: 28,
  maxDiscoveryRounds: 4,
  maxRefinements: 2,
  maxRepairs: 1,
  maxJournalBytes: 1_048_576,
} as const);

export const RESEARCH_QUALITY_BOUNDS_V2 = Object.freeze({
  ...RESEARCH_QUALITY_BOUNDS_V1,
  boundsVersion: 'research-quality-bounds-v2',
  planOutputTokens: 8_000,
  planTimeoutMs: 180_000,
  reviewOutputTokens: 6_000,
  reviewTimeoutMs: 120_000,
} as const);

export const RESEARCH_QUALITY_BOUNDS_V3 = Object.freeze({
  ...RESEARCH_QUALITY_BOUNDS_V2,
  boundsVersion: 'research-quality-bounds-v3',
  hardDeadlineMs: 1_800_000,
  maxPackedInputTokens: 72_000,
  maxInputTokens: 768_000,
  synthTimeoutMs: 180_000,
} as const);

export const RESEARCH_QUALITY_BOUNDS_V4 = Object.freeze({
  ...RESEARCH_QUALITY_BOUNDS_V3,
  boundsVersion: 'research-quality-bounds-v4',
  maxRefinements: 0,
} as const);

export const RESEARCH_QUALITY_BOUNDS_V5 = Object.freeze({
  ...RESEARCH_QUALITY_BOUNDS_V4,
  boundsVersion: 'research-quality-bounds-v5',
  hardDeadlineMs: 240_000,
  maxGoals: 2,
  maxQueries: 4,
  maxPhysicalCalls: 4,
  maxGenerateCalls: 4,
  maxCountCalls: 4,
  maxLogicalSteps: 4,
  maxInputTokens: 42_000,
  maxOutputTokens: 14_000,
  maxPackedInputTokens: 12_000,
  planOutputTokens: 2_000,
  planTimeoutMs: 30_000,
  analyzeTimeoutMs: 45_000,
  synthOutputTokens: 4_000,
  synthTimeoutMs: 60_000,
  maxSources: 8,
  maxIndexGets: 6,
  maxSourceGets: 10,
  maxDiscoveryRounds: 2,
  maxRepairs: 0,
} as const);

/** Historical V6 profile written by the first Development qualification process. Decode only. */
export const RESEARCH_QUALITY_BOUNDS_V6_LEGACY = Object.freeze({
  ...RESEARCH_QUALITY_BOUNDS_V5,
  boundsVersion: 'research-quality-bounds-v6-lite',
  hardDeadlineMs: 300_000,
  maxPhysicalCalls: 2,
  maxGenerateCalls: 1,
  maxCountCalls: 1,
  maxLogicalSteps: 1,
  maxInputTokens: 16_000,
  maxOutputTokens: 3_000,
  maxPackedInputTokens: 8_000,
  maxGoals: 8,
  maxQueries: 8,
  maxIndexGets: 8,
  maxSourceGets: 10,
  synthOutputTokens: 1_800,
  synthTimeoutMs: 90_000,
  maxDiscoveryRounds: 1,
} as const);

export const RESEARCH_QUALITY_BOUNDS_V6 = Object.freeze({
  ...RESEARCH_QUALITY_BOUNDS_V5,
  boundsVersion: 'research-quality-bounds-v6-lite-r1',
  hardDeadlineMs: 240_000,
  maxPhysicalCalls: 2,
  maxGenerateCalls: 1,
  maxCountCalls: 1,
  maxLogicalSteps: 1,
  maxInputTokens: 16_000,
  maxOutputTokens: 4_000,
  maxPackedInputTokens: 8_000,
  maxGoals: 8,
  maxQueries: 8,
  maxIndexGets: 6,
  maxSourceGets: 10,
  synthOutputTokens: 4_000,
  synthTimeoutMs: 60_000,
  maxDiscoveryRounds: 1,
} as const);

export const RESEARCH_QUALITY_BOUNDS_V7 = Object.freeze({
  ...RESEARCH_QUALITY_BOUNDS_V5,
  boundsVersion: 'research-quality-bounds-v7-adaptive',
  hardDeadlineMs: 240_000,
  maxPhysicalCalls: 4,
  maxGenerateCalls: 3,
  maxCountCalls: 1,
  maxLogicalSteps: 3,
  maxInputTokens: 32_000,
  maxOutputTokens: 10_000,
  maxPackedInputTokens: 16_000,
  maxGoals: 8,
  maxQueries: 8,
  maxIndexGets: 6,
  maxSourceGets: 10,
  planOutputTokens: 2_000,
  planTimeoutMs: 35_000,
  synthOutputTokens: 5_000,
  synthTimeoutMs: 65_000,
  maxDiscoveryRounds: 2,
} as const);

export const researchModeSchema = z.enum([
  'APP_BLUEPRINT',
  'TECH_DECISION',
  'PROJECT_TO_SKILL',
  'GENERAL_RESEARCH',
]);
export type ResearchModeV1 = z.infer<typeof researchModeSchema>;

export const researchOutputProfileSchema = z.object({
  includeArchitectureBlueprint: z.boolean(),
  includeComparisonMatrix: z.boolean(),
  includeSkillLinks: z.boolean(),
}).strict();
export type ResearchOutputProfile = z.infer<typeof researchOutputProfileSchema>;

export const researchProvenanceModeSchema = z.enum(['EVIDENCE_BACKED', 'PARTIAL_EVIDENCE', 'MODEL_ONLY_ADVISORY']);

export function stripControlAndBidiChars(value: string): string {
  // Strip ASCII control characters and Unicode BiDi/invisible formatting controls before trimming.
  return value.replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '');
}

function safeCustomText(maxLen: number) {
  return z.string().transform(stripControlAndBidiChars).pipe(z.string().trim().min(1).max(maxLen));
}

export const researchCustomFieldV1Schema = z.object({
  label: safeCustomText(RESEARCH_BOUNDS.maxCustomFieldLabelLength),
  value: safeCustomText(RESEARCH_BOUNDS.maxCustomFieldValueLength),
}).strict();
export type ResearchCustomFieldV1 = z.infer<typeof researchCustomFieldV1Schema>;

export const projectConstraintsV1Schema = z.object({
  appType: z.string().trim().min(1).max(120).optional(),
  teamSize: z.string().trim().min(1).max(80).optional(),
  skillLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'MIXED']).optional(),
  timeline: z.string().trim().min(1).max(120).optional(),
  budget: z.string().trim().min(1).max(120).optional(),
  scaleOrCompliance: z.string().trim().min(1).max(200).optional(),
  customFields: z.array(researchCustomFieldV1Schema).max(RESEARCH_BOUNDS.maxCustomFields).optional(),
}).strict();
export type ProjectConstraintsV1 = z.infer<typeof projectConstraintsV1Schema>;

export const researchInputSnapshotV1Schema = z.object({
  additionalContext: z.string().trim().min(1).max(2_000).optional(),
  language: z.enum(['vi', 'en']).optional(),
  researchMode: researchModeSchema.optional(),
  constraints: projectConstraintsV1Schema.optional(),
  seeds: z.array(z.string().url().max(2048)).max(RESEARCH_BOUNDS.maxSeeds).optional(),
  versionConstraint: z.string().trim().min(1).max(120).optional(),
}).strict();
export type ResearchInputSnapshotV1 = z.infer<typeof researchInputSnapshotV1Schema>;

export const blueprintStackLayerSchema = z.enum([
  'FRONTEND',
  'BACKEND',
  'DATABASE',
  'AUTH_SECURITY',
  'API_REALTIME',
  'AI_INTEGRATION',
  'DEVOPS_HOSTING',
  'TESTING_MONITORING',
]);
export type BlueprintStackLayerV1 = z.infer<typeof blueprintStackLayerSchema>;

export const blueprintStackItemV1Schema = z.object({
  layer: blueprintStackLayerSchema,
  recommendedChoice: z.string().trim().min(1).max(200),
  recommendedVersionOrTier: z.string().trim().min(1).max(120).optional(),
  alternativeChoice: z.string().trim().min(1).max(200).optional(),
  fitRationale: z.string().trim().min(1).max(500),
  tradeoffs: z.string().trim().min(1).max(500),
  evidenceIds: z.array(safeRef).max(4).default([]),
}).strict();
export type BlueprintStackItemV1 = z.infer<typeof blueprintStackItemV1Schema>;

export const blueprintSkillLinkV1Schema = z.object({
  skillName: z.string().trim().min(1).max(160),
  priority: z.enum(['CORE', 'RECOMMENDED', 'OPTIONAL']),
  whyNeeded: z.string().trim().min(1).max(350),
  catalogStatus: z.enum(['SUPPORTED', 'PREVIEW', 'EXTERNAL_ONLY']),
  roadmapOrItemId: z.string().trim().min(1).max(160).optional(),
  roadmapOrItemTitle: z.string().trim().min(1).max(240).optional(),
  evidenceId: safeRef.optional(),
}).strict();
export type BlueprintSkillLinkV1 = z.infer<typeof blueprintSkillLinkV1Schema>;

export const appTechBlueprintV1Schema = z.object({
  researchMode: researchModeSchema.default('APP_BLUEPRINT'),
  projectFrame: z.object({
    appGoal: z.string().trim().min(1).max(400),
    functionalRequirements: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
    nonFunctionalPriorities: z.array(z.string().trim().min(1).max(240)).max(5).default([]),
    assumptionsAndConstraints: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
  }).strict(),
  architectureOverview: z.object({
    patternName: z.string().trim().min(1).max(160),
    patternRationale: z.string().trim().min(1).max(500),
    componentFlow: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
  }).strict(),
  stackRecommendations: z.array(blueprintStackItemV1Schema).max(7).default([]),
  deliveryAndOps: z.object({
    deploymentAndScaling: z.string().trim().min(1).max(400),
    securityAndTestingBaseline: z.string().trim().min(1).max(400),
    conditionalCostEstimate: z.string().trim().min(1).max(400),
  }).strict().optional(),
  mvpRoadmap: z.object({
    inScopeMvp: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
    deferredPostMvp: z.array(z.string().trim().min(1).max(240)).max(5).default([]),
    milestones: z.array(z.string().trim().min(1).max(240)).max(5).default([]),
    technicalRisks: z.array(z.string().trim().min(1).max(300)).max(5).default([]),
  }).strict().optional(),
  databaseAndDataModel: z.object({
    storageStrategy: z.string().trim().min(1).max(300),
    keyEntitiesOrPatterns: z.array(z.string().trim().min(1).max(120)).max(5).default([]),
    backupAndIntegrity: z.string().trim().min(1).max(300),
    evidenceIds: z.array(safeRef).max(4).default([]),
  }).strict().optional(),
  skillLinks: z.array(blueprintSkillLinkV1Schema).max(6).default([]),
}).strict();
export type AppTechBlueprintV1 = z.infer<typeof appTechBlueprintV1Schema>;

const safeVersion = z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:@[a-f0-9]{32})?$/u);

export const researchConsentSchema = z.object({
  termsVersion: safeRef,
  profileVersion: safeVersion,
  accepted: z.literal(true),
}).strict();

export const researchCancelInputV1Schema = z.object({
  expectedRevision: z.number().int().positive().optional(),
}).strict();
export type ResearchCancelInputV1 = z.infer<typeof researchCancelInputV1Schema>;

export const researchSubQuestionSchema = z.object({
  questionId: safeRef,
  question: z.string().trim().min(3).max(400),
  desiredEvidenceKind: z.enum(['NORMATIVE_SPEC', 'RELEASE_NOTE', 'MANUAL', 'METHODOLOGY', 'CATALOG_PUBLIC', 'COMPARISON']),
}).strict();

export const researchPlanV1Schema = z.object({
  version: z.literal(1),
  researchMode: researchModeSchema.optional(),
  subQuestions: z.array(researchSubQuestionSchema).min(1).max(RESEARCH_BOUNDS.maxSubQuestions),
  queries: z.array(z.string().trim().min(2).max(160)).min(1).max(RESEARCH_BOUNDS.maxQueries),
  publisherFamilies: z.array(safeRef).min(1).max(6),
  clarificationNeeded: z.boolean().default(false),
  clarificationPrompt: z.string().trim().max(400).optional(),
}).strict();
export type ResearchPlanV1 = z.infer<typeof researchPlanV1Schema>;

export const researchEvidenceV1Schema = z.object({
  githubRights: z.object({
    repository: z.string().regex(/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/u),
    commit: z.string().regex(/^[a-f0-9]{40}$/u),
    license: z.enum(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'CC0-1.0']),
    licensePath: z.string().regex(/^(?:LICENSE|COPYING)(?:[.-](?:md|txt))?$/iu),
    licenseContentHash: sha256,
    readmeContentHash: sha256,
  }).strict().optional(),
  attribution: z.string().trim().min(1).max(600).optional(),
  licenseUrl: z.string().url().max(2048).optional(),
  evidenceId: safeRef,
  sourceKind: z.enum(['EXTERNAL', 'NEXEDU_PUBLIC']),
  publisherKey: safeRef,
  normalizedUrl: z.string().trim().min(1).max(2048).optional(),
  entityId: z.string().trim().min(1).max(160).optional(),
  title: z.string().trim().min(1).max(300),
  locator: z.string().trim().min(1).max(500),
  retrievedAt: isoDatetime,
  publishedAtOrVersion: z.string().trim().min(1).max(120).optional(),
  contentHash: sha256,
  rightsRef: safeRef,
  rightsExpiry: isoDatetime.optional(),
  excerpt: z.string().trim().min(1).max(4_000).optional(),
  stale: z.boolean().default(false),
}).strict();
export type ResearchEvidenceV1 = z.infer<typeof researchEvidenceV1Schema>;

export const researchFindingSchema = z.object({
  provenance: z.enum(['VERIFIED_SOURCE', 'MODEL_KNOWLEDGE_UNVERIFIED']).optional(),
  findingId: safeRef,
  questionId: safeRef,
  candidateId: safeRef.optional(),
  claim: z.string().trim().min(1).max(1_500),
  status: z.enum(['SUPPORTED', 'CONFLICTING', 'INSUFFICIENT']),
  evidenceIds: z.array(safeRef).max(6),
  scopeOrVersion: z.string().trim().min(1).max(200),
}).strict();
export type ResearchFinding = z.infer<typeof researchFindingSchema>;

export const researchSourceSummarySchema = z.object({
  attribution: z.string().trim().min(1).max(600).optional(),
  licenseUrl: z.string().url().max(2048).optional(),
  evidenceId: safeRef,
  publisherKey: safeRef,
  title: z.string().trim().min(1).max(300),
  url: z.string().trim().min(1).max(2048).optional(),
  entityId: z.string().trim().min(1).max(160).optional(),
  retrievedAt: isoDatetime,
  publishedAtOrVersion: z.string().trim().min(1).max(120).optional(),
  rightsRef: safeRef,
}).strict();

export const researchResultV1Schema = z.object({
  version: z.literal(1),
  status: z.enum(['COMPLETE', 'PARTIAL', 'INSUFFICIENT_EVIDENCE']),
  summary: z.string().trim().min(1).max(5_000),
  reportText: z.string().trim().min(1).max(48_000).optional(),
  reportDocument: researchReportDocumentV1Schema.optional(),
  blueprint: appTechBlueprintV1Schema.optional(),
  comparisonMatrix: z.array(z.object({
    optionName: z.string().trim().min(1).max(120),
    criteria: z.array(z.object({
      criterion: z.string().trim().min(1).max(80),
      assessment: z.string().trim().min(1).max(160),
      rating: z.enum(['STRONG', 'MODERATE', 'WEAK', 'UNKNOWN']),
    }).strict()).min(1).max(5),
    bestFor: z.string().trim().min(1).max(200),
    limitations: z.string().trim().min(1).max(200),
    evidenceIds: z.array(safeRef).max(4).default([]),
  }).strict()).max(4).optional(),
  findings: z.array(researchFindingSchema).max(RESEARCH_BOUNDS.maxFindings),
  sources: z.array(researchSourceSummarySchema).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
  conflicts: z.array(z.string().trim().min(1).max(500)).max(6).default([]),
  limitations: z.array(z.string().trim().min(1).max(500)).max(8).default([]),
  nextCheck: z.string().trim().max(600).optional(),
  asOf: isoDatetime,
  reportMeta: z.object({
    disposition: z.enum(['REPORT', 'QUICK_SUMMARY']).optional(),
    outputProfile: researchOutputProfileSchema.optional(),
    provenanceMode: researchProvenanceModeSchema.optional(),
    researchMode: researchModeSchema,
    generatedAt: isoDatetime,
    finalizationVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    methodVersion: z.literal('criterion-evidence-v2').optional(),
    criterionEvidenceV2Verification: z.object({ packetHash: sha256, assessmentHash: sha256,
      asOf: isoDatetime.optional(),
      sourcePolicyVersion: safeVersion.optional(),
      rightsVerifiedAt: isoDatetime.optional(),
      decision: z.union([
      z.object({ type: z.literal('RECOMMEND'), optionId: safeRef, reason: z.enum(['KEEP', 'RESELECT']) }).strict(),
      z.object({ type: z.literal('DEFER'), reason: z.enum(['UNCLEAR', 'NO_FEASIBLE_OPTION', 'CONFLICT', 'INSUFFICIENT']),
        blockingCells: z.array(z.object({ optionId: safeRef, criterionId: safeRef }).strict()).max(9) }).strict(),
    ]) }).strict().optional(),
    customConstraintsApplied: z.array(researchCustomFieldV1Schema).max(RESEARCH_BOUNDS.maxCustomFields).optional(),
  }).strict().optional(),
  methodologySummary: z.object({
    approach: z.string().trim().min(1).max(400),
    publishersQueried: z.array(safeRef).max(12),
    sourceCount: z.number().int().nonnegative(),
    adaptiveFollowUpUsed: z.boolean(),
  }).strict().optional(),
}).strict();
export type ResearchResultV1 = z.infer<typeof researchResultV1Schema>;

export const researchHandoffV1Schema = z.object({
  version: z.literal(1),
  parentRequestId: uuid,
  childTaskId: uuid,
  sourceRevision: z.number().int().positive(),
  workflowEpoch: z.number().int().positive(),
  inputHash: sha256,
  resultHash: sha256,
  acceptedEvidenceIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
  usedFindingIds: z.array(safeRef).max(RESEARCH_BOUNDS.maxFindings),
  disposition: z.enum(['ANSWER', 'CLARIFY', 'PARTIAL']),
  replySummary: z.string().trim().min(1).max(4_000),
}).strict();
export type ResearchHandoffV1 = z.infer<typeof researchHandoffV1Schema>;

export const researchUseDecisionEffectSchema = z.enum(['REPLY', 'DECISION', 'CLARIFICATION', 'NONE']);
export type ResearchUseDecisionEffect = z.infer<typeof researchUseDecisionEffectSchema>;

export const researchUseSelectionV1Schema = z.object({
  childTaskId: uuid,
  resultHash: sha256,
  usedFindingIds: z.array(safeRef).max(RESEARCH_BOUNDS.maxFindings),
  decisionEffect: researchUseDecisionEffectSchema,
}).strict().superRefine((selection, ctx) => {
  if (selection.usedFindingIds.length === 0 && selection.decisionEffect !== 'NONE') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['decisionEffect'], message: 'No selected findings requires NONE decisionEffect' });
  }
  if (selection.usedFindingIds.length > 0 && selection.decisionEffect === 'NONE') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['decisionEffect'], message: 'Selected findings require a reply, decision, or clarification effect' });
  }
  if (new Set(selection.usedFindingIds).size !== selection.usedFindingIds.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['usedFindingIds'], message: 'usedFindingIds must be distinct' });
  }
});
export type ResearchUseSelectionV1 = z.infer<typeof researchUseSelectionV1Schema>;

export const researchUseV1Schema = z.object({
  version: z.literal(1),
  childTaskId: uuid,
  resultHash: sha256,
  workflowEpoch: z.number().int().positive(),
  disposition: z.enum(['USED', 'IGNORED']),
  usedFindingIds: z.array(safeRef).max(RESEARCH_BOUNDS.maxFindings),
  decisionEffect: researchUseDecisionEffectSchema.optional(),
  ignoredReason: z.string().trim().min(1).max(160).optional(),
}).strict().superRefine((val, ctx) => {
  if (val.disposition === 'USED') {
    if (val.usedFindingIds.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['usedFindingIds'], message: 'USED disposition requires >= 1 usedFindingId' });
    }
    if (val.ignoredReason !== undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ignoredReason'], message: 'USED disposition must not specify ignoredReason' });
    }
    if (val.decisionEffect === 'NONE') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['decisionEffect'], message: 'USED disposition requires a response effect' });
    }
  } else if (val.usedFindingIds.length > 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['usedFindingIds'], message: 'IGNORED disposition requires empty usedFindingIds' });
  } else if (val.decisionEffect !== undefined && val.decisionEffect !== 'NONE') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['decisionEffect'], message: 'IGNORED disposition requires NONE decisionEffect' });
  }
});
export type ResearchUseV1 = z.infer<typeof researchUseV1Schema>;

export const researchTaskStatusSchema = z.enum([
  'QUEUED',
  'PLANNING',
  'COLLECTING',
  'VERIFYING',
  'SYNTHESIZING',
  'COMPLETED',
  'PARTIAL',
  'CANCELLED',
  'EXPIRED',
  'FAILED',
]);
export type ResearchTaskStatus = z.infer<typeof researchTaskStatusSchema>;

export const researchHandoffStatusSchema = z.enum(['NONE', 'PENDING', 'JOINED', 'REJECTED']);
export type ResearchHandoffStatus = z.infer<typeof researchHandoffStatusSchema>;

export const researchViewV1Schema = z.object({
  id: uuid,
  requestId: uuid,
  conversationId: uuid.nullable(),
  status: researchTaskStatusSchema,
  phase: z.enum(['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING', 'TERMINAL']),
  revision: z.number().int().positive(),
  workflowEpoch: z.number().int().positive(),
  handoffStatus: researchHandoffStatusSchema,
  handoffRevision: z.number().int().nonnegative(),
  goal: z.string().trim().min(1).max(RESEARCH_BOUNDS.maxGoalLength),
  language: z.enum(['vi', 'en']),
  inputSnapshot: researchInputSnapshotV1Schema.optional(),
  canCancel: z.boolean(),
  stale: z.boolean(),
  reason: z.string().trim().max(120).optional(),
  executionState: z.enum(['ACTIVE', 'WAIT_CAPACITY', 'RECOVERING', 'TERMINAL']).optional(),
  nextCheckAt: isoDatetime.nullable().optional(),
  progress: z.object({
    completedSteps: z.number().int().nonnegative(),
    totalSteps: z.number().int().nonnegative(),
    verifiedSources: z.number().int().nonnegative(),
    verifiedSections: z.number().int().nonnegative(),
  }).strict().optional(),
  limitations: z.array(z.string().trim().max(500)).max(8).default([]),
  result: researchResultV1Schema.nullable(),
  handoff: researchHandoffV1Schema.nullable(),
  delegationId: uuid.nullable().optional(),
  originTurnId: uuid.nullable().optional(),
  displayTitle: z.string().trim().min(1).max(160).optional(),
  displayState: z.enum([
    'QUEUED',
    'RUNNING',
    'WAIT_CAPACITY',
    'CHECKING_OUTCOME',
    'COMPLETED',
    'PARTIAL',
    'CANCELLED',
    'EXPIRED',
    'FAILED',
  ]).optional(),
  payloadExpiresAt: isoDatetime.optional(),
  reportAvailable: z.boolean().optional(),
  deliveryReason: z.string().trim().max(120).nullable().optional(),
  acceptedAt: isoDatetime,
  updatedAt: isoDatetime,
  deadlineAt: isoDatetime,
}).strict();
export type ResearchViewV1 = z.infer<typeof researchViewV1Schema>;

export const researchListViewV1Schema = z.object({
  items: z.array(researchViewV1Schema).max(20),
  nextCursor: z.string().trim().max(200).nullable(),
}).strict();
export type ResearchListViewV1 = z.infer<typeof researchListViewV1Schema>;

export const researchRouteCapabilityV2Schema = z.object({
  provider: z.enum(['gemini', 'groq', 'deepseek', 'vibi', 'openai-compatible']),
  available: z.boolean(),
  capacityState: z.enum(['AVAILABLE', 'WAIT_CAPACITY', 'UNAVAILABLE']),
  profileVersion: safeVersion,
  termsVersion: safeRef,
  disclosure: z.string().trim().min(1).max(600),
}).strict();
export type ResearchRouteCapabilityV2 = z.infer<typeof researchRouteCapabilityV2Schema>;

export const researchCapabilityViewV1Schema = z.object({
  primary: z.object({
    available: z.boolean(),
    profileVersion: safeVersion,
    termsVersion: safeRef,
    disclosure: z.string().trim().min(1).max(600),
  }).strict(),
  backup: z.object({
    available: z.boolean(),
    profileVersion: safeVersion.nullable(),
    termsVersion: safeRef.nullable(),
    disclosure: z.string().trim().max(600).nullable(),
  }).strict(),
  availabilityState: z.enum(['READY', 'WAIT_CAPACITY', 'REQUIRES_CONSENT', 'BLOCKED', 'CHECK_FAILED']).optional(),
  availabilityReason: z.string().trim().max(120).optional(),
  routes: z.array(researchRouteCapabilityV2Schema).optional(),
  limits: z.object({
    maxGoalLength: z.number().int().positive(),
    maxSeeds: z.number().int().positive(),
    maxCustomFields: z.number().int().nonnegative(),
    hardDeadlineMs: z.number().int().positive(),
  }).strict(),
  approvedPublishers: z.array(z.object({
    publisherKey: safeRef,
    label: z.string().trim().min(1).max(160),
    host: z.string().trim().min(1).max(160),
  }).strict()),
}).strict();
export type ResearchCapabilityViewV1 = z.infer<typeof researchCapabilityViewV1Schema>;

export const researchToolActionV1Schema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('SEARCH_INDEX'),
      query: z
        .string()
        .trim()
        .min(RESEARCH_GRAPH_BOUNDS.minActionQueryLength)
        .max(RESEARCH_GRAPH_BOUNDS.maxActionQueryLength),
      publisherFamilies: z.array(safeRef).min(1).max(RESEARCH_GRAPH_BOUNDS.maxActionPublisherFamilies),
      questionIds: z.array(safeRef).min(1).max(RESEARCH_GRAPH_BOUNDS.maxActionQuestionIds),
    })
    .strict(),
  z
    .object({
      kind: z.literal('READ_SOURCE'),
      candidateIds: z
        .array(safeRef)
        .min(1)
        .max(RESEARCH_GRAPH_BOUNDS.maxSourceGets)
        .refine((ids) => new Set(ids).size === ids.length, 'candidateIds must be distinct'),
      questionIds: z.array(safeRef).min(1).max(RESEARCH_GRAPH_BOUNDS.maxActionQuestionIds),
    })
    .strict(),
  z
    .object({
      kind: z.literal('READ_CATALOG'),
      query: z
        .string()
        .trim()
        .min(RESEARCH_GRAPH_BOUNDS.minActionQueryLength)
        .max(RESEARCH_GRAPH_BOUNDS.maxActionQueryLength),
      questionIds: z.array(safeRef).min(1).max(RESEARCH_GRAPH_BOUNDS.maxActionQuestionIds),
    })
    .strict(),
]);
export type ResearchToolActionV1 = z.infer<typeof researchToolActionV1Schema>;

export const researchBriefV1Schema = z.object({
  version: z.literal(1),
  objective: z.string().trim().min(1).max(2_000),
  audience: z.string().trim().min(1).max(500),
  language: z.enum(['vi', 'en']),
  scope: z.string().trim().min(1).max(2_000),
  targets: z.array(z.object({
    targetId: safeRef, name: z.string().trim().min(1).max(160),
  }).strict()).min(1).max(2).optional(),
  exclusions: z.array(z.string().trim().min(1).max(400)).max(12),
  assumptions: z.array(z.object({
    id: safeRef, text: z.string().trim().min(1).max(500), basis: z.enum(['USER', 'INFERRED']),
  }).strict()).max(12),
  deliverables: z.array(z.object({
    deliverableId: safeRef, title: z.string().trim().min(1).max(300),
  }).strict()).min(1).max(12),
  goals: z.array(z.object({
    goalId: safeRef, question: z.string().trim().min(1).max(500),
    priority: z.enum(['CORE', 'SUPPORTING']),
    answerCriteria: z.array(z.string().trim().min(1).max(400)).min(1).max(8),
    evidenceNeeds: z.array(z.string().trim().min(1).max(400)).max(8),
    deliverableIds: z.array(safeRef).min(1).max(12),
  }).strict()).min(1).max(8),
  queryPlan: z.array(z.object({
    queryId: safeRef, goalIds: z.array(safeRef).min(1).max(8),
    targetId: safeRef.optional(),
    query: z.string().trim().min(2).max(160),
    publisherFamilies: z.array(safeRef).min(1).max(8),
    purpose: z.enum(['landscape', 'capability', 'tradeoff', 'implementation', 'gap']),
  }).strict()).min(1).max(12),
}).strict().superRefine((brief, ctx) => {
  const checkDistinct = (ids: string[], path: string) => {
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: [path], message: 'IDs must be distinct' });
  };
  checkDistinct(brief.goals.map(g => g.goalId), 'goals');
  checkDistinct(brief.deliverables.map(d => d.deliverableId), 'deliverables');
  checkDistinct(brief.queryPlan.map(q => q.queryId), 'queryPlan');
  checkDistinct(brief.assumptions.map(a => a.id), 'assumptions');
  const targetIds = brief.targets?.map(target => target.targetId) ?? [];
  checkDistinct(targetIds, 'targets');
  const goals = new Set(brief.goals.map(g => g.goalId));
  const deliverables = new Set(brief.deliverables.map(d => d.deliverableId));
  const owned = new Set(brief.goals.flatMap(g => g.deliverableIds));
  for (const goal of brief.goals) {
    if (goal.deliverableIds.some(id => !deliverables.has(id))) ctx.addIssue({ code: 'custom', path: ['goals'], message: 'Unknown deliverable' });
  }
  if (brief.deliverables.some(d => !owned.has(d.deliverableId))) ctx.addIssue({ code: 'custom', path: ['deliverables'], message: 'Deliverable needs an owning goal' });
  for (const query of brief.queryPlan) {
    if (query.goalIds.some(id => !goals.has(id))) ctx.addIssue({ code: 'custom', path: ['queryPlan'], message: 'Unknown goal' });
    if (query.targetId !== undefined && !targetIds.includes(query.targetId)) {
      ctx.addIssue({ code: 'custom', path: ['queryPlan'], message: 'Unknown target' });
    }
  }
  if (!brief.goals.some(g => g.priority === 'CORE')) ctx.addIssue({ code: 'custom', path: ['goals'], message: 'At least one CORE goal is required' });
});
export type ResearchBriefV1 = z.infer<typeof researchBriefV1Schema>;

const researchCriterionEvidenceV2RequestBase = z.object({
  options: z.array(z.object({ id: safeRef, productId: safeRef, release: z.string().trim().min(1).max(120).optional() }).strict()).min(2).max(3),
  criteria: z.array(z.object({ id: safeRef, text: z.string().trim().min(1).max(400),
    applicability: z.object({ productId: safeRef.optional(), release: z.string().trim().min(1).max(120).optional(),
      platform: safeRef.optional(), topic: safeRef.optional() }).strict().optional() }).strict()).min(1).max(3),
  evidenceMetadata: z.array(z.object({ url: z.string().url().max(2048), productId: safeRef.optional(),
    release: z.string().trim().min(1).max(120).optional(), platform: safeRef.optional(), topic: safeRef.optional(),
    metadataBasis: z.enum(['PINNED_URL', 'EXPLICIT_STATEMENT', 'REVIEWED_SNAPSHOT']),
    metadataSpan: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
  }).strict()).min(1).max(24),
}).strict();
export const researchCriterionEvidenceV2RequestSchema = researchCriterionEvidenceV2RequestBase.superRefine((value, ctx) => {
  if (new Set(value.options.map(item => item.id)).size !== value.options.length) {
    ctx.addIssue({ code: 'custom', path: ['options'], message: 'Option IDs must be distinct' });
  }
  if (new Set(value.criteria.map(item => item.id)).size !== value.criteria.length) {
    ctx.addIssue({ code: 'custom', path: ['criteria'], message: 'Criterion IDs must be distinct' });
  }
  if (new Set(value.evidenceMetadata.map(item => item.url)).size !== value.evidenceMetadata.length) {
    ctx.addIssue({ code: 'custom', path: ['evidenceMetadata'], message: 'Metadata URLs must be distinct' });
  }
  value.evidenceMetadata.forEach((item, index) => {
    if (item.metadataBasis !== 'PINNED_URL' && !item.metadataSpan) {
      ctx.addIssue({ code: 'custom', path: ['evidenceMetadata', index, 'metadataSpan'], message: 'Statement and reviewed metadata require a source span' });
    }
  });
});
export type ResearchCriterionEvidenceV2Request = z.infer<typeof researchCriterionEvidenceV2RequestSchema>;

export const researchCriterionEvidenceV2ConfigSchema = z.object({
  methodVersion: z.literal('criterion-evidence-v2'),
  inputHash: sha256,
  sourcePolicyVersion: safeVersion.optional(),
  ...researchCriterionEvidenceV2RequestBase.shape,
}).strict().superRefine((value, ctx) => {
  if (new Set(value.options.map(item => item.id)).size !== value.options.length) {
    ctx.addIssue({ code: 'custom', path: ['options'], message: 'Option IDs must be distinct' });
  }
  if (new Set(value.criteria.map(item => item.id)).size !== value.criteria.length) {
    ctx.addIssue({ code: 'custom', path: ['criteria'], message: 'Criterion IDs must be distinct' });
  }
  if (new Set(value.evidenceMetadata.map(item => item.url)).size !== value.evidenceMetadata.length) {
    ctx.addIssue({ code: 'custom', path: ['evidenceMetadata'], message: 'Metadata URLs must be distinct' });
  }
  value.evidenceMetadata.forEach((item, index) => {
    if (item.metadataBasis !== 'PINNED_URL' && !item.metadataSpan) {
      ctx.addIssue({ code: 'custom', path: ['evidenceMetadata', index, 'metadataSpan'], message: 'Statement and reviewed metadata require a source span' });
    }
  });
});
export type ResearchCriterionEvidenceV2Config = z.infer<typeof researchCriterionEvidenceV2ConfigSchema>;

export const startResearchInputV1Schema = z.object({
  requestId: uuid,
  goal: z.string().trim().min(5).max(RESEARCH_BOUNDS.maxGoalLength),
  additionalContext: z.string().trim().min(1).max(2_000).optional(),
  seeds: z.array(z.string().url().max(2048).refine((u) => u.startsWith('https://'), 'HTTPS required'))
    .max(RESEARCH_BOUNDS.maxSeeds).default([]),
  language: z.enum(['vi', 'en']).default('vi'),
  researchMode: researchModeSchema.optional(),
  constraints: projectConstraintsV1Schema.optional(),
  asOf: isoDate.optional(),
  versionConstraint: z.string().trim().min(1).max(120).optional(),
  consent: researchConsentSchema,
  backupConsent: researchConsentSchema.optional(),
}).strict();
export type StartResearchInputV1 = z.infer<typeof startResearchInputV1Schema>;

export const researchCriterionEvidenceV2AssessmentSchema = z.object({
  packetId: sha256,
  draftTopOptionId: safeRef.optional(),
  cells: z.array(z.object({
    optionId: safeRef,
    criterionId: safeRef,
    rawVerdict: z.enum(['SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT', 'CONFLICT']),
    anchors: z.array(z.object({
      evidenceId: safeRef,
      quote: z.string().trim().min(1).max(1_000).refine(value => Array.from(value).length <= 120),
      relation: z.enum(['SUPPORTS', 'CONTRADICTS']),
      locator: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
    }).strict()).max(2),
  }).strict()).max(9),
}).strict();
export type ResearchCriterionEvidenceV2Assessment = z.infer<typeof researchCriterionEvidenceV2AssessmentSchema>;

const criterionVerifierCheckSchema = z.object({
  guard: z.enum(['P_id', 'P_exp', 'P_span', 'P_opt', 'P_ver', 'P_scope']),
  status: z.enum(['PASS', 'FAIL', 'UNAVAILABLE', 'NOT_REQUIRED']),
  reasonCodes: z.array(safeRef), optionId: safeRef, criterionId: safeRef, evidenceId: safeRef,
  resolvedSpan: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
}).strict();
export const researchCriterionEvidenceV2VerificationSchema = z.object({
  methodVersion: z.literal('criterion-evidence-v2'),
  packetHash: sha256,
  assessmentHash: sha256,
  asOf: isoDatetime.optional(),
  sourcePolicyVersion: safeVersion.optional(),
  rightsVerifiedAt: isoDatetime.optional(),
  checks: z.array(criterionVerifierCheckSchema).max(1_000),
  cells: z.array(z.object({
    optionId: safeRef, criterionId: safeRef, role: z.literal('MANDATORY'),
    rawVerdict: z.enum(['SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT', 'CONFLICT']),
    anchors: z.array(z.object({ evidenceId: safeRef, quote: z.string().trim().min(1).max(1_000)
      .refine(value => Array.from(value).length <= 120), relation: z.enum(['SUPPORTS', 'CONTRADICTS']),
      locator: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
    }).strict()).max(2),
    effectiveVerdict: z.enum(['SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT', 'CONFLICT']),
    reasonCodes: z.array(safeRef),
    anchorAudits: z.array(z.object({ evidenceId: safeRef, relation: z.enum(['SUPPORTS', 'CONTRADICTS']),
      excerptHash: sha256.optional(),
      resolvedSpan: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
      valid: z.boolean(), checks: z.array(criterionVerifierCheckSchema).max(6) }).strict()).max(2),
  }).strict()).max(9),
  decision: z.union([
    z.object({ type: z.literal('RECOMMEND'), optionId: safeRef, reason: z.enum(['KEEP', 'RESELECT']) }).strict(),
    z.object({ type: z.literal('DEFER'), reason: z.enum(['UNCLEAR', 'NO_FEASIBLE_OPTION', 'CONFLICT', 'INSUFFICIENT']),
      blockingCells: z.array(z.object({ optionId: safeRef, criterionId: safeRef }).strict()).max(9) }).strict(),
  ]),
}).strict();
export type ResearchCriterionEvidenceV2Verification = z.infer<typeof researchCriterionEvidenceV2VerificationSchema>;

/** Immutable Agent 1 brief, copied from the accepted and hash-verified delegation packet. */
export const researchLiteAcceptedBriefV1Schema = z.object({
  version: z.literal(1),
  packetHash: sha256,
  goal: z.string().trim().min(1).max(RESEARCH_BOUNDS.maxGoalLength),
  language: z.enum(['vi', 'en']),
  focusQuestions: z.array(z.string().trim().min(1).max(500)).max(8),
  constraints: z.array(z.object({
    text: z.string().trim().min(1).max(400),
    basis: z.enum(['USER_PROVIDED', 'ADVISOR_ASSUMPTION']),
  }).strict()).max(12),
  targets: z.array(z.object({ targetId: safeRef, name: z.string().trim().min(1).max(160) }).strict()).max(2).optional(),
  criterionEvidenceV2: researchCriterionEvidenceV2ConfigSchema.optional(),
}).strict();
export type ResearchLiteAcceptedBriefV1 = z.infer<typeof researchLiteAcceptedBriefV1Schema>;

export const researchBriefWriterV1Schema = z.object({
  objective: z.string().trim().min(1).max(2_000).optional(),
  audience: z.string().trim().min(1).max(500).optional(),
  scope: z.string().trim().min(1).max(2_000).optional(),
  exclusions: z.array(z.string().trim().min(1).max(400)).max(12).default([]),
  assumptions: z.array(z.string().trim().min(1).max(500)).max(12).default([]),
  deliverables: z.array(z.string().trim().min(1).max(300)).max(12).optional(),
  publisherFamilies: z.array(safeRef).max(24).optional(),
  goals: z.array(z.object({
    question: z.string().trim().min(1).max(500),
    priority: z.enum(['CORE', 'SUPPORTING']).default('CORE'),
    answerCriteria: z.array(z.string().trim().min(1).max(400)).min(1).max(8),
    evidenceNeeds: z.array(z.string().trim().min(1).max(400)).max(8).default([]),
    queries: z.array(z.string().trim().min(2).max(160)).max(6).default([]),
  }).strip()).min(1).max(8),
}).strip();
export type ResearchBriefWriterV1 = z.infer<typeof researchBriefWriterV1Schema>;

export const researchGoalCoverageV1Schema = z.object({
  goalId: safeRef,
  evidenceState: z.enum(['UNRESEARCHED', 'PARTIAL', 'SUFFICIENT', 'CONFLICTING', 'UNAVAILABLE']),
  answerState: z.enum(['MISSING', 'PARTIAL', 'ANSWERED']),
  missingCriteria: z.array(safeRef).max(8),
  evidenceIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
  searchedQueryIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V1.maxQueries),
  stopReason: z.string().trim().min(1).max(120).optional(),
}).strict();
export type ResearchGoalCoverageV1 = z.infer<typeof researchGoalCoverageV1Schema>;

export const researchPlanV2Schema = z
  .object({
    version: z.literal(2),
    researchMode: researchModeSchema,
    outputProfile: researchOutputProfileSchema.optional(),
    brief: researchBriefV1Schema.optional(),
    subQuestions: z.array(researchSubQuestionSchema).min(1).max(8),
    queries: z
      .array(
        z
          .string()
          .trim()
          .min(RESEARCH_GRAPH_BOUNDS.minActionQueryLength)
          .max(RESEARCH_GRAPH_BOUNDS.maxActionQueryLength),
      )
      .min(1)
      .max(12),
    publisherFamilies: z.array(safeRef).min(1).max(8),
    initialActions: z.array(researchToolActionV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxInitialActions).default([]),
    clarificationNeeded: z.boolean().default(false),
    clarificationPrompt: z.string().trim().max(400).optional(),
    insufficientReason: z.string().trim().max(400).optional(),
  })
  .strict();
export type ResearchPlanV2 = z.infer<typeof researchPlanV2Schema>;

export const researchLegacyPlanV2Schema = researchPlanV2Schema.omit({ brief: true }).extend({
  subQuestions: z.array(researchSubQuestionSchema).min(1).max(4),
  queries: researchPlanV2Schema.shape.queries.max(6),
  publisherFamilies: z.array(safeRef).min(1).max(6),
});
export const researchPlanV2QualityWriterSchema = researchPlanV2Schema
  .superRefine((plan, ctx) => {
    if (!plan.outputProfile) {
      ctx.addIssue({ code: 'custom', path: ['outputProfile'], message: 'Quality plans require a report output profile' });
    }
    if (plan.clarificationNeeded) {
      if (!plan.clarificationPrompt?.trim()) ctx.addIssue({ code: 'custom', path: ['clarificationPrompt'], message: 'Clarification needs a question' });
      return;
    }
    if (!plan.brief) {
      ctx.addIssue({ code: 'custom', path: ['brief'], message: 'A research brief is required' });
      return;
    }
    const ids = plan.subQuestions.map(q => q.questionId);
    if (new Set(ids).size !== ids.length || plan.brief.goals.length !== ids.length
      || plan.brief.goals.some(goal => !ids.includes(goal.goalId))) {
      ctx.addIssue({ code: 'custom', path: ['subQuestions'], message: 'Questions must match brief goals exactly' });
    }
    const expectedQueries = plan.brief.queryPlan.map(q => q.query);
    if (plan.queries.length !== expectedQueries.length || plan.queries.some((query, index) => query !== expectedQueries[index])) {
      ctx.addIssue({ code: 'custom', path: ['queries'], message: 'Queries must match the brief query plan in order' });
    }
  });
export const researchPlanV2BriefWriterSchema = z.object({
  version: z.literal(2).default(2),
  researchMode: researchModeSchema.default('GENERAL_RESEARCH'),
  outputProfile: researchOutputProfileSchema.default({ includeArchitectureBlueprint: false, includeComparisonMatrix: false, includeSkillLinks: false }),
  brief: researchBriefWriterV1Schema.optional(),
  clarificationNeeded: z.boolean().default(false),
  clarificationPrompt: z.string().trim().max(400).optional(),
}).strip().superRefine((plan, ctx) => {
  if (plan.clarificationNeeded ? !plan.clarificationPrompt?.trim() : !plan.brief) {
    ctx.addIssue({ code: 'custom', path: ['brief'], message: 'A brief or a clarification prompt is required' });
  }
});
export const researchQualityPlanV2Schema = researchPlanV2QualityWriterSchema;

export const researchDecisionV1Schema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('READ_ACTION'),
      action: researchToolActionV1Schema,
      rationale: z.string().trim().max(300).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('FINISH'),
      reason: z.string().trim().min(1).max(160),
    })
    .strict(),
  z
    .object({
      kind: z.literal('CLARIFY'),
      question: z.string().trim().min(3).max(400),
    })
    .strict(),
  z
    .object({
      kind: z.literal('INSUFFICIENT'),
      reason: z.string().trim().min(3).max(400),
    })
    .strict(),
]);
export type ResearchDecisionV1 = z.infer<typeof researchDecisionV1Schema>;

export const researchCandidateRefSchema = z
  .object({
    candidateId: safeRef,
    publisherKey: safeRef,
    normalizedUrl: z.string().trim().min(1).max(2048),
    title: z.string().trim().min(1).max(300),
    versionTag: z.string().trim().max(64).optional(),
    epoch: z.number().int().positive().default(1),
  })
  .strict();
export type ResearchCandidateRef = z.infer<typeof researchCandidateRefSchema>;

export const researchObservationV1Schema = z
  .object({
    evidenceIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
    supportedQuestionIds: z.array(safeRef).max(8),
    missingQuestionIds: z.array(safeRef).max(8),
    conflicts: z.array(z.string().trim().max(300)).max(6),
    catalogStatus: z.enum(['NOT_REQUESTED', 'FOUND', 'MISS', 'UNAVAILABLE']),
    availableCandidateIds: z.array(safeRef).max(24),
    remainingCalls: z.number().int().nonnegative(),
    remainingIndexGets: z.number().int().nonnegative(),
    remainingSourceGets: z.number().int().nonnegative(),
    failureReason: z.string().trim().max(120).optional(),
  })
  .strict();
export type ResearchObservationV1 = z.infer<typeof researchObservationV1Schema>;

export const researchBudgetProjectionSchema = z
  .object({
    remainingPhysicalCalls: z.number().int().nonnegative(),
    remainingModelTurns: z.number().int().nonnegative(),
    remainingIndexGets: z.number().int().nonnegative(),
    remainingSourceGets: z.number().int().nonnegative(),
    remainingCatalogCalls: z.number().int().nonnegative(),
    remainingInputTokens: z.number().int().nonnegative(),
    remainingOutputTokens: z.number().int().nonnegative(),
  })
  .strict();
export type ResearchBudgetProjection = z.infer<typeof researchBudgetProjectionSchema>;

export const RESEARCH_GRAPH_CURSORS = ['PLAN', 'ACT', 'OBSERVE', 'DECIDE', 'SYNTHESIZE', 'VALIDATE', 'TERMINAL'] as const;
export type ResearchGraphCursor = (typeof RESEARCH_GRAPH_CURSORS)[number];

export const researchPinnedStepIntentSchema = z.object({
  requestId: uuid,
  phase: z.enum(['PLAN', 'DECIDE', 'SYNTH']),
  providerKind: z.enum(['PRIMARY', 'BACKUP']),
  taskWorkflowEpoch: z.number().int().positive(),
  inferenceWorkflowEpoch: z.number().int().positive(),
  stepOrdinal: z.number().int().nonnegative(),
  resourceRevision: z.number().int().positive(),
  asOf: isoDatetime,
  effectiveDeadlineAt: isoDatetime,
  inputHash: sha256,
  sourcePolicyVersion: z.string().trim().min(1).max(120),
}).strict();
export type ResearchPinnedStepIntent = z.infer<typeof researchPinnedStepIntentSchema>;

export const researchReadDebitSchema = z.object({
  stepOrdinal: z.number().int().nonnegative(),
  actionFingerprint: z.string().trim().min(1).max(400),
  indexGetsUsed: z.number().int().nonnegative(),
  sourceGetsUsed: z.number().int().nonnegative(),
  catalogCallsUsed: z.number().int().nonnegative(),
  recordedAt: isoDatetime,
}).strict();
export type ResearchReadDebit = z.infer<typeof researchReadDebitSchema>;

export const researchBackupClaimSchema = z.object({
  version: z.literal(1),
  fromInferenceEpoch: z.number().int().positive(),
  toInferenceEpoch: z.number().int().positive(),
  sourceRequestId: uuid,
  backupRootRequestId: uuid,
  provider: z.enum(['openrouter', 'groq', 'deepseek']),
  reasonCode: z.enum(['PROVIDER_UNAVAILABLE', 'PROVIDER_QUOTA', 'PROVIDER_TRANSPORT_UNCERTAIN']),
  state: z.enum(['CLAIMED', 'SETTLED', 'FAILED']),
  claimedAt: isoDatetime,
}).strict();
export type ResearchBackupClaim = z.infer<typeof researchBackupClaimSchema>;

export const researchExecutionJournalV1Schema = z.object({
  version: z.literal(1),
  engine: z.enum(['FIXED_V1', 'LANGGRAPH_V1']),
  executionSessionId: safeRef.optional(),
  boundsVersion: z.string().trim().min(1).max(80),
  researchStudyGrantHash: sha256.optional(),
  cursor: z.enum(RESEARCH_GRAPH_CURSORS).default('PLAN'),
  logicalStepOrdinal: z.number().int().nonnegative().default(0),
  taskWorkflowEpoch: z.number().int().positive().default(1),
  activeInferenceEpoch: z.number().int().positive().default(1),
  adaptationUsed: z.boolean().default(false),
  plan: researchPlanV2Schema.nullable().default(null),
  pendingActions: z.array(researchToolActionV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxInitialActions).default([]),
  actionHistory: z.array(z.string()).max(16).default([]),
  candidateRefs: z.array(researchCandidateRefSchema).max(48).default([]),
  evidenceRefs: z.array(researchEvidenceV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxSources).default([]),
  observation: researchObservationV1Schema.nullable().default(null),
  lastDecision: researchDecisionV1Schema.nullable().default(null),
  budget: researchBudgetProjectionSchema.optional(),
  readDebits: z.array(researchReadDebitSchema).max(16).default([]),
  stepIntents: z.record(z.string(), researchPinnedStepIntentSchema).default({}),
  backupClaims: z.record(z.string(), researchBackupClaimSchema).default({}),
  phaseIntents: z.record(z.string(), z.unknown()).default({}),
  lastStopReason: z.string().trim().max(120).optional(),
  resultCandidate: researchResultV1Schema.nullable().default(null),
}).strict();
export type ResearchExecutionJournalV1 = z.infer<typeof researchExecutionJournalV1Schema>;

export const researchReasoningEffortSchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export type ResearchReasoningEffort = z.infer<typeof researchReasoningEffortSchema>;

export const researchStepPhaseV2Schema = z.enum(['PLAN', 'DECIDE', 'ANALYZE', 'SYNTH']);
export type ResearchStepPhaseV2 = z.infer<typeof researchStepPhaseV2Schema>;

export const researchStepStatusV2Schema = z.enum([
  'PENDING',
  'CLAIMED',
  'WAIT_CAPACITY',
  'SETTLED',
  'BLOCKED_UNKNOWN',
  'FAILED',
]);
export type ResearchStepStatusV2 = z.infer<typeof researchStepStatusV2Schema>;

export const researchAnalyzeClaimV2Schema = z.object({
  claimId: safeRef,
  questionId: safeRef,
  targetId: safeRef.optional(),
  candidateId: safeRef.optional(),
  statement: z.string().trim().min(1).max(1_500),
  status: z.enum(['SUPPORTED', 'CONFLICTING', 'INSUFFICIENT']),
  evidenceIds: z.array(safeRef).max(6),
  locators: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
  scopeOrVersion: z.string().trim().min(1).max(200),
  contradictions: z.array(z.string().trim().min(1).max(300)).max(4).default([]),
  limitations: z.array(z.string().trim().min(1).max(300)).max(4).default([]),
}).strict();
export type ResearchAnalyzeClaimV2 = z.infer<typeof researchAnalyzeClaimV2Schema>;

export const researchGoalCriterionAssessmentV1Schema = z.object({
  criterionId: safeRef,
  state: z.enum(['ANSWERED', 'MISSING']),
  evidenceIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
  claimIds: z.array(safeRef).max(16),
}).strict();
export type ResearchGoalCriterionAssessmentV1 = z.infer<typeof researchGoalCriterionAssessmentV1Schema>;

export const researchGoalAssessmentV1Schema = z.object({
  goalId: safeRef,
  criteria: z.array(researchGoalCriterionAssessmentV1Schema).max(8),
  anchors: z.array(z.object({
    evidenceId: safeRef,
    locator: z.string().trim().min(1).max(500).optional(),
    scopeOrVersion: z.string().trim().min(1).max(300).optional(),
  }).strict()).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
  contradictions: z.array(z.object({
    evidenceIds: z.array(safeRef).min(2).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
    summary: z.string().trim().min(1).max(500),
  }).strict()).max(8),
}).strict();
export type ResearchGoalAssessmentV1 = z.infer<typeof researchGoalAssessmentV1Schema>;

export const researchRecommendationSeedV1Schema = z.object({
  goalId: safeRef,
  label: z.literal('INFERENCE'),
  statement: z.string().trim().min(1).max(1_000),
}).strict();
export type ResearchRecommendationSeedV1 = z.infer<typeof researchRecommendationSeedV1Schema>;

export const researchGoalContextPacketV1Schema = z.object({
  brief: researchBriefV1Schema,
  goalPackets: z.array(z.object({
    goalId: safeRef,
    question: z.string().trim().min(1).max(500),
    priority: z.enum(['CORE', 'SUPPORTING']),
    criteria: z.array(z.object({
      criterionId: safeRef,
      criterion: z.string().trim().min(1).max(400),
      evidenceState: z.enum(['SUPPORTED', 'MISSING', 'CONFLICTING']),
    }).strict()).max(8),
    anchors: z.array(z.object({
      evidenceId: safeRef,
      sourceKind: z.enum(['EXTERNAL', 'NEXEDU_PUBLIC']),
      publisherKey: safeRef,
      title: z.string().trim().min(1).max(300),
      locator: z.string().trim().min(1).max(500),
      publishedAtOrVersion: z.string().trim().min(1).max(120).optional(),
      excerpt: z.string().trim().min(1).max(4_000),
    }).strict()).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
    analyzedAssertions: z.array(researchAnalyzeClaimV2Schema).max(8),
    recommendationSeeds: z.array(researchRecommendationSeedV1Schema).max(12),
    contradictions: z.array(z.object({
      evidenceIds: z.array(safeRef).min(2).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
      summary: z.string().trim().min(1).max(500),
    }).strict()).max(8),
  }).strict()).max(RESEARCH_QUALITY_BOUNDS_V1.maxGoals),
  omissions: z.array(z.object({
    goalId: safeRef,
    criterionId: safeRef.optional(),
    evidenceIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
    claimIds: z.array(safeRef).max(16),
    reason: z.enum(['TOKEN_BUDGET', 'NO_RELEVANT_EVIDENCE', 'INVALID_REFERENCE']),
  }).strict()).max(128),
  estimatedInputTokens: z.number().int().nonnegative(),
}).strict();
export type ResearchGoalContextPacketV1 = z.infer<typeof researchGoalContextPacketV1Schema>;

export const researchStepArtifactV2Schema = z.object({
  stepId: safeRef,
  phase: researchStepPhaseV2Schema,
  basisHash: sha256,
  questionIds: z.array(safeRef).min(1).max(RESEARCH_GRAPH_V2_BOUNDS.maxSources),
  searchedQueryIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V1.maxQueries).optional(),
  claims: z.array(researchAnalyzeClaimV2Schema).max(16),
  goalAssessments: z.array(researchGoalAssessmentV1Schema).max(RESEARCH_QUALITY_BOUNDS_V1.maxGoals).optional(),
  recommendationSeeds: z.array(researchRecommendationSeedV1Schema).max(12).optional(),
  coverage: z.record(safeRef, z.enum(['COVERED', 'PARTIAL', 'INSUFFICIENT', 'CONFLICTING'])),
  limitations: z.array(z.string().trim().min(1).max(400)).max(6).default([]),
  validatedAt: isoDatetime,
  provider: z.enum(['gemini', 'groq', 'deepseek', 'vibi', 'openai-compatible']).optional(),
  model: z.string().trim().min(1).max(120).optional(),
  effort: researchReasoningEffortSchema.optional(),
}).strict();
export type ResearchStepArtifactV2 = z.infer<typeof researchStepArtifactV2Schema>;

export const researchStepIntentV2Schema = z.object({
  requestId: uuid,
  stepId: safeRef,
  phase: researchStepPhaseV2Schema,
  logicalRevision: z.number().int().positive(),
  attemptOrdinal: z.number().int().positive(),
  basisHash: sha256,
  taskWorkflowEpoch: z.number().int().positive(),
  resourceRevision: z.number().int().positive(),
  asOf: isoDatetime,
  effectiveDeadlineAt: isoDatetime,
  inputHash: sha256,
  sourcePolicyVersion: z.string().trim().min(1).max(120),
  providerPin: z.enum(['gemini', 'groq', 'deepseek', 'vibi', 'openai-compatible']).optional(),
  qualityVersion: z.literal(1).optional(),
  contentVersion: z.literal(1).optional(),
  finalizationVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
}).strict().superRefine((intent, ctx) => {
  if (intent.finalizationVersion !== undefined
    && (intent.qualityVersion !== 1 || intent.contentVersion !== 1)) {
    ctx.addIssue({ code: 'custom', path: ['finalizationVersion'], message: 'Mismatched finalization profile' });
  }
});
export type ResearchStepIntentV2 = z.infer<typeof researchStepIntentV2Schema>;

export const researchStepRecordV2Schema = z.object({
  stepId: safeRef,
  phase: researchStepPhaseV2Schema,
  dependencyIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V1.maxGenerateCalls).default([]),
  status: researchStepStatusV2Schema,
  logicalRevision: z.number().int().positive().default(1),
  basisHash: sha256,
  questionIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V1.maxGoals).optional(),
  attemptIds: z.array(uuid).max(16).default([]),
  currentIntent: researchStepIntentV2Schema.optional(),
  resumeAt: isoDatetime.optional(),
  waitDimension: z.string().trim().max(64).optional(),
  lastReason: z.string().trim().max(120).optional(),
}).strict();
export type ResearchStepRecordV2 = z.infer<typeof researchStepRecordV2Schema>;

export const researchWaitStateV2Schema = z.object({
  stepId: safeRef,
  resumeAt: isoDatetime,
  dimension: z.string().trim().min(1).max(64),
  recordedAt: isoDatetime,
}).strict();
export type ResearchWaitStateV2 = z.infer<typeof researchWaitStateV2Schema>;

export const researchMetricsV2Schema = z.object({
  physicalCalls: z.number().int().nonnegative().default(0),
  countCalls: z.number().int().nonnegative().default(0),
  generateCalls: z.number().int().nonnegative().default(0),
  grossInputTokens: z.number().int().nonnegative().default(0),
  grossOutputTokens: z.number().int().nonnegative().default(0),
  cachedTokens: z.number().int().nonnegative().default(0),
  reasoningTokens: z.number().int().nonnegative().default(0),
  waitCount: z.number().int().nonnegative().default(0),
  totalWaitMs: z.number().int().nonnegative().default(0),
  providerSwitches: z.number().int().nonnegative().default(0),
}).strict();
export type ResearchMetricsV2 = z.infer<typeof researchMetricsV2Schema>;

const researchQualityBoundsV1Schema = z.object(Object.fromEntries(
  Object.entries(RESEARCH_QUALITY_BOUNDS_V1).map(([key, value]) => [key, z.literal(value)]),
) as { [K in keyof typeof RESEARCH_QUALITY_BOUNDS_V1]: z.ZodLiteral<(typeof RESEARCH_QUALITY_BOUNDS_V1)[K]> }).strict();
const researchQualityBoundsV2Schema = z.object(Object.fromEntries(
  Object.entries(RESEARCH_QUALITY_BOUNDS_V2).map(([key, value]) => [key, z.literal(value)]),
) as { [K in keyof typeof RESEARCH_QUALITY_BOUNDS_V2]: z.ZodLiteral<(typeof RESEARCH_QUALITY_BOUNDS_V2)[K]> }).strict();
const researchQualityBoundsV3Schema = z.object(Object.fromEntries(
  Object.entries(RESEARCH_QUALITY_BOUNDS_V3).map(([key, value]) => [key, z.literal(value)]),
) as { [K in keyof typeof RESEARCH_QUALITY_BOUNDS_V3]: z.ZodLiteral<(typeof RESEARCH_QUALITY_BOUNDS_V3)[K]> }).strict();
const researchQualityBoundsV4Schema = z.object(Object.fromEntries(
  Object.entries(RESEARCH_QUALITY_BOUNDS_V4).map(([key, value]) => [key, z.literal(value)]),
) as { [K in keyof typeof RESEARCH_QUALITY_BOUNDS_V4]: z.ZodLiteral<(typeof RESEARCH_QUALITY_BOUNDS_V4)[K]> }).strict();
const researchQualityBoundsV5Schema = z.object(Object.fromEntries(
  Object.entries(RESEARCH_QUALITY_BOUNDS_V5).map(([key, value]) => [key, z.literal(value)]),
) as { [K in keyof typeof RESEARCH_QUALITY_BOUNDS_V5]: z.ZodLiteral<(typeof RESEARCH_QUALITY_BOUNDS_V5)[K]> }).strict();
const researchQualityBoundsV6LegacySchema = z.object(Object.fromEntries(
  Object.entries(RESEARCH_QUALITY_BOUNDS_V6_LEGACY).map(([key, value]) => [key, z.literal(value)]),
) as { [K in keyof typeof RESEARCH_QUALITY_BOUNDS_V6_LEGACY]: z.ZodLiteral<(typeof RESEARCH_QUALITY_BOUNDS_V6_LEGACY)[K]> }).strict();
const researchQualityBoundsV6Schema = z.object(Object.fromEntries(
  Object.entries(RESEARCH_QUALITY_BOUNDS_V6).map(([key, value]) => [key, z.literal(value)]),
) as { [K in keyof typeof RESEARCH_QUALITY_BOUNDS_V6]: z.ZodLiteral<(typeof RESEARCH_QUALITY_BOUNDS_V6)[K]> }).strict();
const researchQualityBoundsV7Schema = z.object(Object.fromEntries(
  Object.entries(RESEARCH_QUALITY_BOUNDS_V7).map(([key, value]) => [key, z.literal(value)]),
) as { [K in keyof typeof RESEARCH_QUALITY_BOUNDS_V7]: z.ZodLiteral<(typeof RESEARCH_QUALITY_BOUNDS_V7)[K]> }).strict();

const researchSafeSchemaIssues = z.array(z.object({ path: z.string().min(1).max(240),
  code: z.enum(['invalid_type', 'invalid_value', 'too_big', 'too_small', 'invalid_format', 'unrecognized_keys', 'invalid_union', 'custom', 'invalid_schema']),
}).strict()).max(6);

export const researchQualityStepResultV1Schema = z.union([
  z.object({ reportText: z.string().trim().min(1).max(48_000) }).strict(),
  z.object({ reportSections: z.array(z.unknown()).max(RESEARCH_QUALITY_BOUNDS_V5.maxGoals) }).strict(),
  z.object({ researchLite: z.unknown() }).strict(),
  z.object({ criterionEvidenceV2: researchCriterionEvidenceV2AssessmentSchema }).strict(),
  z.object({ document: researchReportDocumentV1Schema }).strict(),
  z.object({ review: researchReportReviewV1Schema }).strict(),
  z.object({ failure: z.object({
    version: z.literal(1),
    stage: z.enum(['PLAN', 'ANALYZE', 'SYNTHESIS', 'REVIEW', 'REFINE']),
    code: z.enum(['PROVIDER_FAILURE', 'EMPTY_CONTENT', 'TRUNCATED', 'INVALID_JSON', 'SCHEMA_MISMATCH', 'VALIDATION_FAILURE', 'QUALITY_FAILURE']),
    finishReason: z.enum(['LENGTH', 'STOP', 'OTHER']).optional(),
    issues: researchSafeSchemaIssues.optional(),
  }).strict() }).strict(),
  z.object({ reportValidationFailure: z.literal(true) }).strict(),
  z.object({ reviewValidationFailure: z.literal(true) }).strict(),
]);

export const researchQualityStateV1Schema = z.object({
  bounds: z.union([researchQualityBoundsV1Schema, researchQualityBoundsV2Schema, researchQualityBoundsV3Schema,
    researchQualityBoundsV4Schema, researchQualityBoundsV5Schema, researchQualityBoundsV6LegacySchema,
    researchQualityBoundsV6Schema, researchQualityBoundsV7Schema]),
  contentVersion: z.literal(1).optional(),
  finalizationVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  methodVersion: z.literal('criterion-evidence-v2').optional(),
  criterionEvidenceV2: researchCriterionEvidenceV2ConfigSchema.optional(),
  criterionEvidenceV2PacketHash: sha256.optional(),
  criterionEvidenceV2Verification: researchCriterionEvidenceV2VerificationSchema.optional(),
  lastFailure: z.object({
    version: z.literal(1),
    stage: z.enum(['PLAN', 'ANALYZE', 'SYNTHESIS', 'REVIEW', 'REFINE']),
    code: z.enum(['PROVIDER_FAILURE', 'EMPTY_CONTENT', 'TRUNCATED', 'INVALID_JSON', 'SCHEMA_MISMATCH', 'VALIDATION_FAILURE', 'QUALITY_FAILURE']),
    finishReason: z.enum(['LENGTH', 'STOP', 'OTHER']).optional(),
    issues: researchSafeSchemaIssues.optional(),
    usage: z.object({ inputTokens: z.number().int().nonnegative(), outputTokens: z.number().int().nonnegative() }).strict().optional(),
  }).strict().optional(),
  repairAuthorization: z.object({
    version: z.literal(1),
    rejectedStepId: z.literal('report-synth'),
    sourceResultHash: sha256,
    code: z.enum(['EMPTY_CONTENT', 'INVALID_JSON', 'SCHEMA_MISMATCH', 'VALIDATION_FAILURE']),
  }).strict().optional(),
  brief: researchBriefV1Schema.optional(),
  researchLiteBrief: researchLiteAcceptedBriefV1Schema.optional(),
  goalCoverage: z.array(researchGoalCoverageV1Schema).max(8).default([]),
  searchedQueryIds: z.array(safeRef).max(12).default([]),
  selectedAnchorIds: z.array(safeRef).max(24).default([]),
  sourceTargets: z.record(safeRef, z.array(safeRef).min(1).max(2)).optional(),
  gapEvidenceIds: z.array(safeRef).max(RESEARCH_QUALITY_BOUNDS_V5.maxSources).optional(),
  omissions: researchGoalContextPacketV1Schema.shape.omissions.optional(),
  drafts: z.array(z.object({ stepId: safeRef, hash: sha256, score: z.number().nonnegative(),
    document: researchReportDocumentV1Schema.optional(), reportText: z.string().trim().min(1).max(48_000).optional(),
  }).strict().refine(draft => Boolean(draft.document) !== Boolean(draft.reportText), 'A quality draft must contain one representation')).max(2).default([]),
  review: z.object({ stepId: safeRef, reportHash: sha256, result: researchReportReviewV1Schema,
    validationKind: z.enum(['MODEL', 'DIRECT_QUOTE']).optional() }).strict().optional(),
  settledResults: z.array(z.object({ stepId: safeRef, result: researchQualityStepResultV1Schema,
    provider: z.enum(['gemini', 'groq', 'deepseek', 'vibi', 'openai-compatible']), model: z.string().max(160),
  }).strict()).max(2).default([]),
  refinementsUsed: z.number().int().min(0).max(2).default(0),
  repairsUsed: z.number().int().min(0).max(1).default(0),
  gapResearchUsed: z.boolean().default(false),
  adaptiveCandidateUrls: z.array(z.string().url().max(2_048)).max(8).optional(),
  unapprovedCandidateDomains: z.array(z.string().trim().min(1).max(255)).max(8).optional(),
  executionStopReason: z.literal('JOURNAL_SIZE').optional(),
}).strict().superRefine((quality, ctx) => {
  if ((quality.methodVersion === 'criterion-evidence-v2') !== Boolean(quality.criterionEvidenceV2)
    || quality.methodVersion && quality.finalizationVersion !== 3
    || quality.criterionEvidenceV2 && quality.researchLiteBrief?.criterionEvidenceV2?.inputHash !== quality.criterionEvidenceV2.inputHash) {
    ctx.addIssue({ code: 'custom', path: ['methodVersion'], message: 'Invalid criterion-evidence-v2 journal binding' });
  }
});
export type ResearchQualityStateV1 = z.infer<typeof researchQualityStateV1Schema>;

export const researchExecutionJournalV2Schema = z.object({
  version: z.literal(2),
  engine: z.literal('LANGGRAPH_V2'),
  executionSessionId: safeRef.optional(),
  providerPin: z.enum(['deepseek', 'vibi', 'groq', 'openai-compatible']).optional(),
  boundsVersion: z.string().trim().min(1).max(80),
  qualityVersion: z.literal(1).optional(),
  quality: researchQualityStateV1Schema.optional(),
  taskWorkflowEpoch: z.number().int().positive().default(1),
  cursor: z.enum(RESEARCH_GRAPH_CURSORS).default('PLAN'),
  logicalStepOrdinal: z.number().int().nonnegative().default(0),
  outlineRevision: z.number().int().positive().default(1),
  sourceRevision: z.number().int().positive().default(1),
  asOf: isoDatetime,
  adaptationUsed: z.boolean().default(false),
  plan: researchPlanV2Schema.nullable().default(null),
  pendingActions: z.array(researchToolActionV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxInitialActions).default([]),
  actionHistory: z.array(z.string()).max(24).default([]),
  candidateRefs: z.array(researchCandidateRefSchema).max(64).default([]),
  evidenceRefs: z.array(researchEvidenceV1Schema).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources).default([]),
  observation: researchObservationV1Schema.nullable().default(null),
  lastDecision: researchDecisionV1Schema.nullable().default(null),
  steps: z.record(z.string(), researchStepRecordV2Schema).default({}),
  artifacts: z.record(z.string(), researchStepArtifactV2Schema).default({}),
  budget: researchBudgetProjectionSchema.optional(),
  readDebits: z.array(researchReadDebitSchema).max(24).default([]),
  discoveryRound: z.number().int().nonnegative().default(0),
  triedActionFingerprints: z.array(z.string().max(400)).max(24).default([]),
  failedSourceUrls: z.array(z.string().max(2048)).max(64).optional(),
  waitState: researchWaitStateV2Schema.optional(),
  metrics: researchMetricsV2Schema.prefault({}),
  lastStopReason: z.string().trim().max(120).optional(),
  resultCandidate: researchResultV1Schema.nullable().default(null),
}).strict().superRefine((journal, ctx) => {
  const quality = journal.qualityVersion === 1;
  if (quality !== Boolean(journal.quality)
    || journal.boundsVersion !== (quality ? journal.quality?.bounds.boundsVersion : RESEARCH_GRAPH_V2_BOUNDS.boundsVersion)) {
    ctx.addIssue({ code: 'custom', path: ['boundsVersion'], message: 'Unknown or mismatched execution bounds' });
  }
  const finalizationV4 = journal.quality?.bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V4.boundsVersion;
  const finalizationV5 = journal.quality?.bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V5.boundsVersion;
  const finalizationV6 = journal.quality?.bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V6.boundsVersion
    || journal.quality?.bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V6_LEGACY.boundsVersion
    || journal.quality?.bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion;
  const finalization = finalizationV6 ? 3 : finalizationV5 ? 2 : finalizationV4 ? 1 : undefined;
  if (journal.quality?.finalizationVersion !== finalization
    || finalization !== undefined && journal.quality?.contentVersion !== 1
    || finalization !== undefined && (journal.quality?.refinementsUsed !== 0 || journal.quality?.review !== undefined)
    || finalizationV5 && journal.quality?.repairsUsed !== 0
    || finalizationV6 && (!journal.quality?.researchLiteBrief || journal.quality?.repairsUsed !== 0)
    || Boolean(journal.quality?.repairAuthorization) && !finalizationV4) {
    ctx.addIssue({ code: 'custom', path: ['quality'], message: 'Unknown or mismatched finalization profile' });
  }
});
export type ResearchExecutionJournalV2 = z.infer<typeof researchExecutionJournalV2Schema>;

export const researchExecutionJournalAnySchema = z.discriminatedUnion('version', [
  researchExecutionJournalV1Schema,
  researchExecutionJournalV2Schema,
]);
export type ResearchExecutionJournalAny = z.infer<typeof researchExecutionJournalAnySchema>;
