import { z } from 'zod';
import { companionReadCallV1Schema } from './companion-read-contract.js';
import { COMPANION_BOUNDS, companionClarificationFieldSchema, companionContextRefSchema, companionContextRefsSchema, roadmapWorkflowV1Schema } from './learning-companion.js';
import { ownerStructureEditChangeV3Schema } from './owner-edit.js';

export const AI_LEGACY_ENGINE_VERSION = 'LEGACY_V1';
export const AI_UNIFIED_ENGINE_VERSION = 'UNIFIED_V1';
export const AI_ANALYSIS_BODY_MAX_CHARS = 24_000;
export const AI_ANALYSIS_MAX_CRITERIA = 5;
export const AI_ANALYSIS_MAX_CELLS = 3 * AI_ANALYSIS_MAX_CRITERIA;
export const AI_STUDY_QUESTION_COUNT = { min: 1, max: 20 } as const;
const studyCountSource = z.enum(['TEXT', 'FIELD', 'DEPTH_PRESET', 'PREFERENCE', 'DEFAULT']);
export const AI_UNIFIED_LIMITS = {
  runGenerates: 6,
  runDeadlineMs: 600_000,
  correctiveRounds: 2,
  analystCorrectiveRounds: 1,
  childDepth: 1,
  activeChildren: 1,
  sessionGenerates: 24,
  sessionResponses: 20,
  payloadRetentionDays: 365,
  metadataRetentionDays: 365,
  preferenceRetentionDays: 365,
  mainInputTokens: 20_000,
  mainOutputTokens: 12_000,
  childInputTokens: 16_000,
  childOutputTokens: 12_000,
  analystOutputTokens: 32_000,
} as const;

export const AI_PROFILE_V2_KEYS = [
  'GOAL',
  'BACKGROUND',
  'SELF_ASSESSED_LEVEL',
  'INTERESTS',
  'RESPONSE_DETAIL',
  'EXPLANATION_STYLE',
  'STUDY_DEPTH',
  'AVAILABILITY',
  'ADDITIONAL_INSTRUCTIONS',
] as const;
export const aiProfileFieldKeyV2Schema = z.enum(AI_PROFILE_V2_KEYS);
export type AiProfileFieldKeyV2 = z.infer<typeof aiProfileFieldKeyV2Schema>;

const v1 = { schemaVersion: z.literal(1) };
const uuid = z.string().uuid();
const revision = z.number().int().positive().max(2_147_483_647);
const timestamp = z.string().datetime({ offset: true });
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const identifier = z.string().min(1).max(160).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/);
const text = (max: number) => z.string().trim().min(1).max(max);
export const aiStudyDepthV1Schema = z.enum(['SIMPLE', 'STANDARD', 'DETAILED']);
export type AiStudyDepthV1 = z.infer<typeof aiStudyDepthV1Schema>;
export const aiStudyPlanV1Schema = z.object({
  questionTarget: z.number().int().min(AI_STUDY_QUESTION_COUNT.min).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  depth: aiStudyDepthV1Schema.optional(),
  countSource: studyCountSource,
  limitNotice: text(200).optional(),
}).strict();
export type AiStudyPlanV1 = z.infer<typeof aiStudyPlanV1Schema>;
const learnerText = text(COMPANION_BOUNDS.textChars);
const answerText = text(COMPANION_BOUNDS.answerChars);
const refIds = z.array(identifier).max(24).refine((refs) => new Set(refs).size === refs.length);
const limitations = z.array(text(500)).max(12);
const purpose = z.enum(['MAIN', 'STUDY', 'ANALYSIS']);
const contextDataClass = z.enum(['GENERAL', 'OWNER_SCOPED_READ']);
const snapshotOwner = z.enum(['CATALOG', 'LEARNING', 'PLATFORM']);
const question = z.object({ prompt: text(2_000), choices: z.array(text(500)).min(2).max(8).optional() }).strict();
const taskStatus = z.enum(['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN', 'STALE', 'EXPIRED']);
export const aiLearningMemoryCandidateV1Schema = z.object({
  kind: z.enum(['SELF_REPORTED_GOAL', 'SELF_REPORTED_INTEREST', 'SELF_ASSESSED_LEVEL', 'SELF_REPORTED_STRENGTH',
    'SELF_REPORTED_GAP', 'SELF_REPORTED_LEARNED_TOPIC', 'LEARNING_PREFERENCE', 'LEARNING_JOURNEY']),
  topic: text(120),
  sourceQuote: text(240),
  supersedesTopic: text(120).optional(),
}).strict();
export type AiLearningMemoryCandidateV1 = z.infer<typeof aiLearningMemoryCandidateV1Schema>;
const memoryCandidateField = { memoryCandidates: z.array(aiLearningMemoryCandidateV1Schema).max(3).optional() };
const catalogContentLocator = /^(?:item\.(?:summary|scope)|(?:public_roadmap|skill_roadmap)\.(?:summary|relations|overview)|coreIdea:[a-zA-Z0-9][a-zA-Z0-9._:-]*|example:(?:0|[1-9]\d*))$/;
const questionLocator = /^reviewQuestions\.(?:0|[1-9]\d*)$/;
const releasedReviewLocator = /^reviewQuestions\.(?:0|[1-9]\d*)\.(?:answer|explanation)$/;

export const aiUnifiedInvocationPurposeV1Schema = purpose;
export type AiUnifiedInvocationPurposeV1 = z.infer<typeof purpose>;
export const aiUnifiedInvocationPhaseV1Schema = z.enum(['MAIN_INVOKE_V1', 'STUDY_INVOKE_V1', 'ANALYSIS_INVOKE_V1']);
export type AiUnifiedInvocationPhaseV1 = z.infer<typeof aiUnifiedInvocationPhaseV1Schema>;
export const aiUnifiedChildKindV1Schema = z.enum(['STUDY_COACH', 'KNOWLEDGE_ANALYST']);
export type AiUnifiedChildKindV1 = z.infer<typeof aiUnifiedChildKindV1Schema>;

export const aiSourceRefV1Schema = z.object({
  ...v1, refId: identifier, sourceOwner: snapshotOwner, entityId: identifier, sectionLocator: identifier,
  contentFingerprint: hash, courseVersionId: uuid.optional(), lessonVersionId: identifier.optional(),
}).strict().refine((ref) => !ref.lessonVersionId || ref.courseVersionId !== undefined);
export type AiSourceRefV1 = z.infer<typeof aiSourceRefV1Schema>;

export const aiSourceRefV2Schema = z.discriminatedUnion('sourceOwner', [
  z.object({
    schemaVersion: z.literal(2), refId: identifier, sourceOwner: snapshotOwner, entityId: identifier, sectionLocator: identifier,
    contentFingerprint: hash, courseVersionId: uuid.optional(), lessonVersionId: identifier.optional(),
  }).strict().refine((ref) => !ref.lessonVersionId || ref.courseVersionId !== undefined),
  z.object({
    schemaVersion: z.literal(2), refId: identifier, sourceOwner: z.literal('EXTERNAL'), entityId: identifier, sectionLocator: identifier,
    contentFingerprint: hash, publisherKey: text(120), rightsRef: text(160), normalizedUrl: z.string().url().max(1_000),
    fetchedAt: timestamp, expiresAt: timestamp,
  }).strict().refine((ref) => Date.parse(ref.fetchedAt) < Date.parse(ref.expiresAt)),
]);
export type AiSourceRefV2 = z.infer<typeof aiSourceRefV2Schema>;
export const aiAnySourceRefSchema = z.union([aiSourceRefV1Schema, aiSourceRefV2Schema]);
export type AiAnySourceRef = z.infer<typeof aiAnySourceRefSchema>;

export const aiSourceRightsV1Schema = z.object({
  ...v1, accessScope: z.enum(['PUBLIC', 'ACTOR']), exportScope: z.enum(['LOCAL_ONLY', 'APPROVED']),
  releaseStage: z.enum(['CONTENT', 'QUESTION_ONLY', 'RELEASED']), fetchedAt: timestamp, expiresAt: timestamp,
}).strict().refine((rights) => Date.parse(rights.fetchedAt) < Date.parse(rights.expiresAt));
export type AiSourceRightsV1 = z.infer<typeof aiSourceRightsV1Schema>;

export const aiContextPassageV1Schema = z.object({
  sourceRef: aiSourceRefV1Schema, rights: aiSourceRightsV1Schema, text: text(8_000).optional(), question: question.optional(),
}).strict().refine(({ sourceRef, rights, text, question }) => {
  const { sourceOwner, sectionLocator } = sourceRef;
  if (rights.releaseStage === 'QUESTION_ONLY') {
    return sourceOwner === 'CATALOG' && questionLocator.test(sectionLocator) && question !== undefined && text === undefined;
  }
  if (text === undefined || question !== undefined) return false;
  if (rights.releaseStage === 'RELEASED') return sourceOwner === 'CATALOG' && releasedReviewLocator.test(sectionLocator);
  return sourceOwner === 'CATALOG'
    ? catalogContentLocator.test(sectionLocator)
    : !sectionLocator.startsWith('reviewQuestions.');
});
export type AiContextPassageV1 = z.infer<typeof aiContextPassageV1Schema>;

export const aiContextPassageV2Schema = z.object({
  sourceRef: aiSourceRefV2Schema, rights: aiSourceRightsV1Schema, text: text(8_000).optional(), question: question.optional(),
}).strict().refine(({ sourceRef, rights, text, question }) => {
  if (sourceRef.sourceOwner === 'EXTERNAL') {
    return rights.accessScope === 'PUBLIC' && rights.exportScope === 'APPROVED' && rights.releaseStage === 'CONTENT'
      && text !== undefined && question === undefined;
  }
  const { sectionLocator } = sourceRef;
  if (rights.releaseStage === 'QUESTION_ONLY') {
    return questionLocator.test(sectionLocator) && question !== undefined && text === undefined;
  }
  if (text === undefined || question !== undefined) return false;
  if (rights.releaseStage === 'RELEASED') return releasedReviewLocator.test(sectionLocator);
  return catalogContentLocator.test(sectionLocator);
});
export type AiContextPassageV2 = z.infer<typeof aiContextPassageV2Schema>;
export const aiAnyContextPassageSchema = z.union([aiContextPassageV1Schema, aiContextPassageV2Schema]);
export type AiAnyContextPassage = z.infer<typeof aiAnyContextPassageSchema>;

export const aiProfilePreferenceRefV2Schema = z.object({
  id: uuid,
  key: z.enum([...AI_PROFILE_V2_KEYS, 'STYLE']),
  revision,
  expiresAt: timestamp,
}).strict();
export type AiProfilePreferenceRefV2 = z.infer<typeof aiProfilePreferenceRefV2Schema>;

export const aiQueryPurposeV1Schema = z.enum([
  'GENERAL_EXPLANATION',
  'ROLE_ROADMAP_DISCOVERY',
  'SKILL_ROADMAP_DISCOVERY',
  'ITEM_DISCOVERY',
  'OWNED_ROADMAP_READ',
  'NEXT_CONTENT',
  'ROADMAP_COMPOSITION',
  'SELECTED_SOURCE_OVERVIEW',
]);
export type AiQueryPurposeV1 = z.infer<typeof aiQueryPurposeV1Schema>;

export const aiSelectedSourceProjectionV2Schema = z.object({
  ref: companionContextRefSchema,
  fingerprint: hash,
  totalItemCount: z.number().int().min(0),
  includedItemCount: z.number().int().min(0),
  omittedItemCount: z.number().int().min(0),
  includedItems: z.array(z.object({
    id: identifier,
    title: text(200),
    groupTitle: text(200).optional(),
    summary: text(500).optional(),
    outcome: text(500).optional(),
  }).strict()).max(60),
  omittedItems: z.array(identifier).max(20),
  groups: z.array(z.object({
    id: identifier.optional(),
    title: text(200),
    itemCount: z.number().int().min(0),
  }).strict()).max(20).optional(),
  coverage: z.enum(['COMPLETE', 'PARTIAL']),
  manifestRef: z.object({
    entityRef: companionContextRefSchema,
    fingerprint: hash,
    projectionVersion: z.literal(2),
    cursor: text(512).optional(),
  }).strict(),
}).strict();
export type AiSelectedSourceProjectionV2 = z.infer<typeof aiSelectedSourceProjectionV2Schema>;

export const aiContextPacketV1Schema = z.object({
  ...v1, packetId: uuid, packetHash: hash, ownerId: identifier, conversationId: uuid, turnId: uuid, runId: uuid,
  purpose, dataClass: contextDataClass.optional(), goal: learnerText, goalHash: hash, constraints: z.array(text(1_200)).max(16), selectionRevision: revision.optional(),
  selectionHash: hash.optional(), selectedRefIds: refIds, candidateOrder: refIds, passages: z.array(aiAnyContextPassageSchema).max(24),
  ownerState: z.array(z.object({ owner: snapshotOwner, entityId: identifier, revision: revision.optional(), contentHash: hash.optional() }).strict()).max(16),
  preferenceRefs: z.array(aiProfilePreferenceRefV2Schema).max(10).optional(),
  personalization: z.object({
    schemaVersion: z.literal(1),
    intent: z.enum(['LEVEL_OR_GAPS', 'NEXT_LEARNING', 'PERSONALIZED_ANALYSIS', 'PERSONALIZED_REVIEW']),
    profileKeys: z.array(aiProfileFieldKeyV2Schema).max(10),
    memoryRefs: z.array(z.object({
      id: uuid, revision, sourceSessionId: uuid.optional(), sourceTurnId: uuid.optional(), sourceRevision: revision, sourceHash: hash,
      topicKey: text(200), origin: z.literal('AI_DERIVED'), expiresAt: timestamp,
    }).strict().refine(ref => Boolean(ref.sourceSessionId) !== Boolean(ref.sourceTurnId))).max(10),
  }).strict().optional(),
  sourceMode: z.enum(['AUTO', 'SELECTED']).optional(),
  sourceProjection: z.enum(['OVERVIEW', 'FOCUSED']).optional(),
  queryPurpose: aiQueryPurposeV1Schema.optional(),
  selectedSources: z.array(aiSelectedSourceProjectionV2Schema).max(5).optional(),
  allowedCapabilities: z.array(z.enum(['ANSWER', 'OWNER_READ', 'PREPARE', 'STUDY_COACH', 'KNOWLEDGE_ANALYST'])).max(5),
  omissions: z.array(z.object({ refId: identifier.optional(), reason: z.enum([
    'UNAVAILABLE', 'STALE', 'RIGHTS_REQUIRED', 'NOT_RELEASED', 'BUDGET',
  ]) }).strict()).max(24),
  policyVersion: identifier, termsVersion: identifier, profileVersion: identifier, consentRevision: revision,
  createdAt: timestamp, expiresAt: timestamp,
}).strict().superRefine((packet, ctx) => {
  if ((packet.preferenceRefs?.length || packet.personalization) && packet.dataClass !== 'OWNER_SCOPED_READ') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['dataClass'], message: 'Personalization requires owner-scoped read consent' });
  }
  const sourceIds = new Set(packet.passages.map((passage) => passage.sourceRef.refId));
  if (sourceIds.size !== packet.passages.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['passages'], message: 'Passage references must be unique' });
  }
  if (packet.selectedRefIds.some((id) => !sourceIds.has(id)) || packet.candidateOrder.some((id) => !sourceIds.has(id))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Selection and ordering must use packet references' });
  }
  if ((packet.selectionRevision === undefined) !== (packet.selectionHash === undefined)
    || (packet.selectedRefIds.length > 0 && packet.selectionRevision === undefined)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['selectionRevision'], message: 'Selection requires a revision and hash' });
  }
  const expiration = Date.parse(packet.expiresAt);
  const createdAt = Date.parse(packet.createdAt);
  if (expiration <= createdAt || packet.passages.some(({ rights }) =>
    Date.parse(rights.expiresAt) < expiration || Date.parse(rights.fetchedAt) > createdAt)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['expiresAt'], message: 'Context must remain within source rights' });
  }
});
export type AiContextPacketV1 = z.infer<typeof aiContextPacketV1Schema>;

const cap = (max: number) => z.number().int().min(0).max(max);
export const aiUnifiedRunBudgetV1Schema = z.object({
  ...v1, maxGenerates: cap(AI_UNIFIED_LIMITS.runGenerates), maxCorrectiveRounds: cap(AI_UNIFIED_LIMITS.correctiveRounds),
  maxChildDepth: cap(AI_UNIFIED_LIMITS.childDepth), maxActiveChildren: cap(AI_UNIFIED_LIMITS.activeChildren),
  deadlineMs: z.number().int().positive().max(AI_UNIFIED_LIMITS.runDeadlineMs),
}).strict();
export type AiUnifiedRunBudgetV1 = z.infer<typeof aiUnifiedRunBudgetV1Schema>;

export const aiStudySessionBudgetV1Schema = z.object({
  ...v1, maxGenerates: cap(AI_UNIFIED_LIMITS.sessionGenerates), maxResponses: cap(AI_UNIFIED_LIMITS.sessionResponses),
}).strict();
export type AiStudySessionBudgetV1 = z.infer<typeof aiStudySessionBudgetV1Schema>;

const studyStage = z.enum(['QUESTION', 'FEEDBACK', 'REVEALED', 'SUMMARY']);
export const aiStudySessionStageV1Schema = studyStage;
export type AiStudySessionStageV1 = z.infer<typeof studyStage>;
export const aiStudySessionRefV1Schema = z.object({
  sessionId: uuid, revision, stage: studyStage, sourcePacketHash: hash,
}).strict();
export type AiStudySessionRefV1 = z.infer<typeof aiStudySessionRefV1Schema>;

export const aiCriterionOptionSpecV1Schema = z.object({
  id: identifier,
  productId: identifier,
  release: text(120).optional(),
}).strict();
export type AiCriterionOptionSpecV1 = z.infer<typeof aiCriterionOptionSpecV1Schema>;

export const aiCriterionSpecV1Schema = z.object({
  id: identifier,
  text: text(400),
  applicability: z.object({
    productId: identifier.optional(),
    release: text(120).optional(),
    platform: text(160).optional(),
    topic: text(160).optional(),
  }).strict().optional(),
}).strict();
export type AiCriterionSpecV1 = z.infer<typeof aiCriterionSpecV1Schema>;

export const aiCriterionEvidenceMetadataHintV1Schema = z.object({
  url: z.string().trim().min(1).max(2_048),
  productId: identifier.optional(),
  release: text(120).optional(),
  platform: text(160).optional(),
  topic: text(160).optional(),
  metadataBasis: z.enum(['PINNED_URL', 'EXPLICIT_STATEMENT', 'REVIEWED_SNAPSHOT']),
  metadataSpan: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
}).strict().refine((item) => item.metadataBasis === 'PINNED_URL' || item.metadataSpan !== undefined, {
  message: 'Statement and reviewed metadata require a source span',
});
export type AiCriterionEvidenceMetadataHintV1 = z.infer<typeof aiCriterionEvidenceMetadataHintV1Schema>;

const criterionAssessmentCoreFields = {
  options: z.array(aiCriterionOptionSpecV1Schema).min(2).max(3)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, 'Option IDs must be distinct'),
  criteria: z.array(aiCriterionSpecV1Schema).min(1).max(AI_ANALYSIS_MAX_CRITERIA)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, 'Criterion IDs must be distinct'),
};

export const aiCriterionAssessmentSpecV1Schema = z.object(criterionAssessmentCoreFields).strict();
export type AiCriterionAssessmentSpecV1 = z.infer<typeof aiCriterionAssessmentSpecV1Schema>;

export const aiCriterionAssessmentRequestV1Schema = z.object({
  ...criterionAssessmentCoreFields,
  evidenceMetadata: z.array(aiCriterionEvidenceMetadataHintV1Schema).max(24)
    .refine((items) => new Set(items.map((item) => item.url)).size === items.length, 'Metadata URLs must be distinct').optional(),
}).strict();
export type AiCriterionAssessmentRequestV1 = z.infer<typeof aiCriterionAssessmentRequestV1Schema>;

export const aiFrozenCriterionEvidenceSpecV1Schema = z.object({
  id: identifier,
  url: z.string().trim().min(1).max(2_048),
  excerpt: z.string().min(1).max(1_600),
  excerptHash: hash,
  rightsRef: text(160),
  productId: identifier.optional(),
  release: text(120).optional(),
  platform: text(160).optional(),
  topic: text(160).optional(),
  metadataBasis: z.enum(['PINNED_URL', 'EXPLICIT_STATEMENT', 'REVIEWED_SNAPSHOT']),
  metadataSpan: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
  rightsRecord: z.object({
    sourceKind: z.enum(['EXTERNAL', 'NEXEDU_PUBLIC']),
    publisherKey: text(160),
    normalizedUrl: z.string().trim().min(1).max(2_048),
    entityId: text(160).optional(),
    rightsRef: text(160),
    rightsExpiry: timestamp.optional(),
    contentHash: hash.optional(),
  }).strict(),
}).strict();
export type AiFrozenCriterionEvidenceSpecV1 = z.infer<typeof aiFrozenCriterionEvidenceSpecV1Schema>;

export const aiFrozenCriterionAssessmentV1Schema = z.object({
  methodVersion: z.literal('criterion-evidence-v2'),
  asOf: timestamp,
  packetHash: hash,
  options: z.array(aiCriterionOptionSpecV1Schema).min(2).max(3),
  criteria: z.array(aiCriterionSpecV1Schema).min(1).max(AI_ANALYSIS_MAX_CRITERIA),
  evidence: z.array(aiFrozenCriterionEvidenceSpecV1Schema).max(24),
}).strict();
export type AiFrozenCriterionAssessmentV1 = z.infer<typeof aiFrozenCriterionAssessmentV1Schema>;

const criterionGuardSchema = z.enum(['P_id', 'P_exp', 'P_span', 'P_opt', 'P_ver', 'P_scope']);
const criterionVerdictSchema = z.enum(['SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT', 'CONFLICT']);
export const aiCriterionArtifactViewV1Schema = z.object({
  methodVersion: z.literal('criterion-evidence-v2'),
  packetHash: hash,
  assessmentHash: hash,
  asOf: timestamp,
  draftTopOptionId: identifier.optional(),
  options: z.array(aiCriterionOptionSpecV1Schema).min(2).max(3),
  criteria: z.array(aiCriterionSpecV1Schema).min(1).max(AI_ANALYSIS_MAX_CRITERIA),
  evidence: z.array(z.object({
    id: identifier,
    url: z.string().trim().min(1).max(2_048),
    publisherKey: text(160),
    productId: identifier.optional(),
    release: text(120).optional(),
    platform: text(160).optional(),
    topic: text(160).optional(),
    metadataBasis: z.enum(['PINNED_URL', 'EXPLICIT_STATEMENT', 'REVIEWED_SNAPSHOT']),
  }).strict()).max(24),
  cells: z.array(z.object({
    optionId: identifier,
    criterionId: identifier,
    rawVerdict: criterionVerdictSchema,
    effectiveVerdict: criterionVerdictSchema,
    anchors: z.array(z.object({
      evidenceId: identifier,
      quote: text(1_000),
      relation: z.enum(['SUPPORTS', 'CONTRADICTS']),
      valid: z.boolean(),
      resolvedSpan: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
      checks: z.array(z.object({
        guard: criterionGuardSchema,
        status: z.enum(['PASS', 'FAIL', 'UNAVAILABLE', 'NOT_REQUIRED']),
        reasonSummary: text(240).optional(),
      }).strict()).max(6),
    }).strict()).max(2),
    reasonSummaries: z.array(text(240)).max(8),
  }).strict()).max(AI_ANALYSIS_MAX_CELLS),
  decision: z.union([
    z.object({
      type: z.literal('RECOMMEND'),
      optionId: identifier,
      reason: z.enum(['KEEP', 'RESELECT']),
      summary: text(400),
    }).strict(),
    z.object({
      type: z.literal('DEFER'),
      reason: z.enum(['UNCLEAR', 'NO_FEASIBLE_OPTION', 'CONFLICT', 'INSUFFICIENT']),
      blockingCells: z.array(z.object({ optionId: identifier, criterionId: identifier }).strict()).max(AI_ANALYSIS_MAX_CELLS),
      summary: text(400),
    }).strict(),
  ]),
  structuralNotice: text(400),
}).strict();
export type AiCriterionArtifactViewV1 = z.infer<typeof aiCriterionArtifactViewV1Schema>;

export const aiAnalysisBriefV1Schema = z.object({
  preferences: z.array(text(300)).max(6).optional(),
  focusNotes: z.array(text(300)).max(6).optional(),
}).strict();
export type AiAnalysisBriefV1 = z.infer<typeof aiAnalysisBriefV1Schema>;

export const aiAnalysisOptionLabelsV1Schema = z.record(identifier, text(120))
  .refine((labels) => Object.keys(labels).length <= 3, 'At most 3 option labels');
export type AiAnalysisOptionLabelsV1 = z.infer<typeof aiAnalysisOptionLabelsV1Schema>;

export const aiAnalysisRecommendationConditionV1Schema = z.object({
  text: text(400),
  optionId: identifier.optional(),
  criterionId: identifier.optional(),
}).strict();
export type AiAnalysisRecommendationConditionV1 = z.infer<typeof aiAnalysisRecommendationConditionV1Schema>;

export const aiAnalysisRecommendationV1Schema = z.object({
  optionIds: z.array(identifier).max(3)
    .refine((ids) => new Set(ids).size === ids.length, 'Recommendation option IDs must be distinct'),
  summary: text(1_200),
  conditions: z.array(aiAnalysisRecommendationConditionV1Schema).max(6),
  sourceRefIds: refIds,
}).strict();
export type AiAnalysisRecommendationV1 = z.infer<typeof aiAnalysisRecommendationV1Schema>;

const childIdentity = {
  ...v1, taskId: uuid, revision, parentEpoch: revision, workflowEpoch: revision, writerGeneration: revision,
  goalHash: hash, contextHash: hash,
};
export const childTaskBindingV1Schema = z.object({
  ...childIdentity, parentRunId: uuid, conversationId: uuid, ownerId: identifier, kind: aiUnifiedChildKindV1Schema,
  inputHash: hash, sourceRefIds: refIds, purpose, profileVersion: identifier, allocationId: uuid,
  deadlineAt: timestamp, expiresAt: timestamp, session: aiStudySessionRefV1Schema.optional(),
  goal: learnerText.optional(),
  analysisOutputSchemaRef: z.enum(['ai.analysis.result.v1', 'ai.analysis.result.v2', 'ai.analysis.result.v3']).optional(),
  optionLabels: aiAnalysisOptionLabelsV1Schema.optional(),
  analysisBrief: aiAnalysisBriefV1Schema.optional(),
  followUpChildKind: z.literal('STUDY_COACH').optional(),
  followUpGoal: learnerText.optional(),
  studyPlan: aiStudyPlanV1Schema.optional(),
  handoffFromTaskId: uuid.optional(),
  sourceArtifactId: uuid.optional(),
  criterionAssessment: aiFrozenCriterionAssessmentV1Schema.optional(),
}).strict().refine((binding) => Date.parse(binding.deadlineAt) <= Date.parse(binding.expiresAt)
  && (binding.kind === 'STUDY_COACH' ? binding.purpose === 'STUDY' && binding.session !== undefined
    : binding.purpose === 'ANALYSIS' && binding.session === undefined)
  && (!binding.studyPlan || binding.kind === 'KNOWLEDGE_ANALYST' && binding.followUpChildKind === 'STUDY_COACH'));
export type ChildTaskBindingV1 = z.infer<typeof childTaskBindingV1Schema>;

const unifiedReadCatalogId = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u).max(120);
const artifactContent = { title: text(200), summary: text(2_000), body: text(AI_ANALYSIS_BODY_MAX_CHARS) };
const suggestedIntent = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('APPEND_SKILL'), skillRoadmapId: unifiedReadCatalogId, summary: text(1_000) }).strict(),
  z.object({ kind: z.enum(['CONTINUE_STUDY', 'ROADMAP']), summary: text(1_000) }).strict(),
  z.object({ kind: z.literal('ROADMAP_ITEM_ACTION'), operation: z.enum(['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'RENAME_TITLE']),
    summary: text(1_000) }).strict(),
]);
const childDisposition = z.enum(['COMPLETE', 'PARTIAL', 'INSUFFICIENT_EVIDENCE', 'FAILED']);
export const childResultV1Schema = z.object({
  ...childIdentity, disposition: childDisposition, answer: answerText.optional(), artifact: z.object(artifactContent).strict().optional(),
  criterionVerification: aiCriterionArtifactViewV1Schema.optional(),
  recommendation: aiAnalysisRecommendationV1Schema.optional(),
  optionLabels: aiAnalysisOptionLabelsV1Schema.optional(),
  sourceRefIds: refIds, session: aiStudySessionRefV1Schema.optional(), limitations, suggestedIntent: suggestedIntent.optional(),
}).strict().refine((result) => {
  const hasContent = result.answer !== undefined || result.artifact !== undefined;
  return result.disposition === 'COMPLETE' || result.disposition === 'PARTIAL'
    ? hasContent
    : !hasContent && result.criterionVerification === undefined && result.recommendation === undefined
      && result.optionLabels === undefined && result.suggestedIntent === undefined && result.sourceRefIds.length === 0;
});
export type ChildResultV1 = z.infer<typeof childResultV1Schema>;

const currentChildAuthority = z.object({
  taskId: uuid, childStatus: taskStatus, childCancelled: z.boolean(),
  ownerId: identifier, parentRunId: uuid, conversationId: uuid, revision, parentEpoch: revision, workflowEpoch: revision,
  writerGeneration: revision, contextHash: hash, goalHash: hash, profileVersion: identifier, purpose, now: timestamp,
  parentActive: z.boolean(), rightsValid: z.boolean(), sourceRefIds: refIds, session: aiStudySessionRefV1Schema.optional(),
}).strict();
export type AiChildCurrentAuthorityV1 = z.infer<typeof currentChildAuthority>;

function sameStudyBinding(left?: AiStudySessionRefV1, right?: AiStudySessionRefV1): boolean {
  return left?.sessionId === right?.sessionId && left?.revision === right?.revision && left?.stage === right?.stage
    && left?.sourcePacketHash === right?.sourcePacketHash;
}

export function validateChildResult(bindingInput: unknown, resultInput: unknown, authorityInput: unknown):
  'ACCEPT' | 'STALE' | 'FORBIDDEN' | 'INVALID' {
  const bound = childTaskBindingV1Schema.safeParse(bindingInput);
  const returned = childResultV1Schema.safeParse(resultInput);
  const authority = currentChildAuthority.safeParse(authorityInput);
  if (!bound.success || !returned.success || !authority.success) return 'INVALID';

  const binding = bound.data;
  const result = returned.data;
  const current = authority.data;
  if (current.taskId !== binding.taskId || current.ownerId !== binding.ownerId || current.parentRunId !== binding.parentRunId
    || current.conversationId !== binding.conversationId || current.purpose !== binding.purpose
    || current.profileVersion !== binding.profileVersion || !current.rightsValid
    || binding.sourceRefIds.some((id) => !current.sourceRefIds.includes(id))) return 'FORBIDDEN';
  if (current.childStatus !== 'COMPLETED' || current.childCancelled || !current.parentActive
    || Date.parse(current.now) >= Date.parse(binding.expiresAt)
    || current.revision !== binding.revision || current.parentEpoch !== binding.parentEpoch
    || current.workflowEpoch !== binding.workflowEpoch || current.writerGeneration !== binding.writerGeneration
    || current.contextHash !== binding.contextHash || current.goalHash !== binding.goalHash
    || !sameStudyBinding(current.session, binding.session)) return 'STALE';
  if (result.taskId !== binding.taskId || result.revision !== binding.revision || result.parentEpoch !== binding.parentEpoch
    || result.workflowEpoch !== binding.workflowEpoch || result.writerGeneration !== binding.writerGeneration
    || result.goalHash !== binding.goalHash || result.contextHash !== binding.contextHash
    || !sameStudyBinding(result.session, binding.session)
    || result.sourceRefIds.some((id) => !binding.sourceRefIds.includes(id))) return 'INVALID';
  return 'ACCEPT';
}

export const unifiedReadCallV1Schema = z.union([
  companionReadCallV1Schema,
  z.discriminatedUnion('name', [
    z.object({ name: z.literal('search_public_knowledge'), args: z.object({
      query: z.string().trim().min(1).max(200),
      limit: z.number().int().min(1).max(20).default(6),
    }).strict() }).strict(),
    z.object({ name: z.literal('search_approved_external'), args: z.object({
      query: z.string().trim().min(1).max(200),
      publisherKeys: z.array(unifiedReadCatalogId).max(4).optional(),
      limit: z.number().int().min(1).max(6).default(4),
    }).strict() }).strict(),
    z.object({ name: z.literal('read_approved_external'), args: z.object({
      urls: z.array(z.string().url().max(500)).min(1).max(4),
      query: z.string().max(200).optional(),
    }).strict() }).strict(),
  ]),
]);
export const unifiedReadCallsV1Schema = z.array(unifiedReadCallV1Schema).min(1).max(2)
  .refine((calls) => new Set(calls.map((call) => JSON.stringify(call))).size === calls.length, 'READ calls must be independent');

export const aiRunDecisionV1Schema = z.discriminatedUnion('kind', [
  z.object({ ...v1, kind: z.literal('ANSWER'), text: answerText, sourceRefIds: refIds }).strict(),
  z.object({ ...v1, kind: z.literal('CLARIFY'), question: text(2_000),
    field: companionClarificationFieldSchema.optional(), suggestions: z.array(text(200)).max(1).optional() }).strict(),
  z.object({ ...v1, kind: z.literal('READ'), calls: unifiedReadCallsV1Schema }).strict(),
  z.object({ ...v1, kind: z.literal('PREPARE'), intent: suggestedIntent }).strict(),
  z.object({ ...v1, kind: z.literal('DELEGATE'), childKind: aiUnifiedChildKindV1Schema, goal: learnerText }).strict(),
  z.object({ ...v1, kind: z.literal('STOP'), reason: z.enum(['BUDGET', 'INSUFFICIENT_EVIDENCE', 'UNAVAILABLE']) }).strict(),
]);
export type AiRunDecisionV1 = z.infer<typeof aiRunDecisionV1Schema>;

const suggestedIntentV2 = z.discriminatedUnion('kind', [
  ...suggestedIntent.options,
  z.object({
    kind: z.literal('ROADMAP_COMPOSITION'),
    title: text(200),
    planNote: text(2_000),
    sourceFingerprint: hash.optional(),
    groups: z.array(z.object({
      key: z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{0,79}$/u),
      title: text(200),
      itemIds: z.array(unifiedReadCatalogId).min(1).max(60),
    }).strict()).min(1).max(8),
    items: z.array(z.object({
      itemId: unifiedReadCatalogId,
      sourceRoadmapId: unifiedReadCatalogId,
      sourcePlacementId: text(160),
      importance: z.enum(['REQUIRED', 'RECOMMENDED', 'OPTIONAL']),
      context: z.string().max(5_000).optional(),
    }).strict()).min(1).max(60),
  }).strict(),
  z.object({
    kind: z.literal('ROADMAP_STRUCTURE_EDIT'),
    summary: text(1_000),
    changes: z.array(ownerStructureEditChangeV3Schema).min(1).max(28),
  }).strict(),
]);

const v2 = { schemaVersion: z.literal(2) };
export const aiRunDecisionV2Schema = z.discriminatedUnion('kind', [
  z.object({ ...v2, ...memoryCandidateField, kind: z.literal('ANSWER'), text: answerText, sourceRefIds: refIds, queryPurpose: aiQueryPurposeV1Schema.optional() }).strict(),
  z.object({ ...v2, ...memoryCandidateField, kind: z.literal('CLARIFY'), question: text(2_000),
    field: companionClarificationFieldSchema.optional(), suggestions: z.array(text(200)).max(1).optional() }).strict(),
  z.object({ ...v2, ...memoryCandidateField, kind: z.literal('READ'), calls: unifiedReadCallsV1Schema, queryPurpose: aiQueryPurposeV1Schema.optional() }).strict(),
  z.object({ ...v2, ...memoryCandidateField, kind: z.literal('PREPARE'), intent: suggestedIntentV2 }).strict(),
  z.object({
    ...v2,
    ...memoryCandidateField,
    kind: z.literal('DELEGATE'),
    childKind: aiUnifiedChildKindV1Schema,
    goal: learnerText,
    optionLabels: aiAnalysisOptionLabelsV1Schema.optional(),
    analysisBrief: aiAnalysisBriefV1Schema.optional(),
    followUpChildKind: z.literal('STUDY_COACH').optional(),
    followUpGoal: learnerText.optional(),
    criterionAssessment: aiCriterionAssessmentSpecV1Schema.optional(),
  }).strict(),
  z.object({ ...v2, kind: z.literal('STOP'), reason: z.enum(['UNSUPPORTED_TOPIC', 'BUDGET', 'INSUFFICIENT_EVIDENCE', 'UNAVAILABLE']) }).strict(),
]).superRefine((decision, ctx) => {
  if (decision.kind === 'DELEGATE' && decision.followUpChildKind !== undefined && decision.childKind !== 'KNOWLEDGE_ANALYST') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['followUpChildKind'],
      message: 'followUpChildKind is only supported when childKind is KNOWLEDGE_ANALYST',
    });
  }
  if (decision.kind === 'DELEGATE' && decision.criterionAssessment !== undefined && decision.childKind !== 'KNOWLEDGE_ANALYST') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['criterionAssessment'],
      message: 'criterionAssessment is only supported when childKind is KNOWLEDGE_ANALYST',
    });
  }
  if (decision.kind === 'DELEGATE' && decision.optionLabels !== undefined && decision.childKind !== 'KNOWLEDGE_ANALYST') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['optionLabels'],
      message: 'optionLabels is only supported when childKind is KNOWLEDGE_ANALYST',
    });
  }
  if (decision.kind === 'DELEGATE' && decision.analysisBrief !== undefined && decision.childKind !== 'KNOWLEDGE_ANALYST') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['analysisBrief'],
      message: 'analysisBrief is only supported when childKind is KNOWLEDGE_ANALYST',
    });
  }
  if (decision.kind === 'DELEGATE' && decision.followUpGoal !== undefined && decision.followUpChildKind === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['followUpGoal'],
      message: 'followUpGoal requires followUpChildKind',
    });
  }
});
export type AiRunDecisionV2 = z.infer<typeof aiRunDecisionV2Schema>;

export const aiStudyEvidenceModeV1Schema = z.enum(['CATALOG', 'GENERAL', 'MIXED']);
export type AiStudyEvidenceModeV1 = z.infer<typeof aiStudyEvidenceModeV1Schema>;

export const AI_STUDY_DEPTH_PRESETS = {
  SIMPLE: { questionTarget: 5, maxResponses: 6, maxGenerates: 8 },
  STANDARD: { questionTarget: 10, maxResponses: 8, maxGenerates: 12 },
  DETAILED: { questionTarget: 15, maxResponses: 10, maxGenerates: 16 },
} as const;

export type StudyCountResolution =
  | ({ status: 'RESOLVED' } & AiStudyPlanV1)
  | { status: 'CLARIFY'; candidates?: number[] }
  | { status: 'STOP' | 'INVALID' };

/** Parses a numeric COUNT clarification reply without interpreting arbitrary learner text as control metadata. */
export function parseStudyCountAnswer(input: string): number | undefined {
  const match = /^\s*(\d{1,2})\s*(?:c\u00e2u(?:\s+h\u1ecfi)?|questions?)?\s*$/iu.exec(input);
  const value = match ? Number(match[1]) : undefined;
  return value !== undefined && Number.isSafeInteger(value) && value >= AI_STUDY_QUESTION_COUNT.min
    && value <= AI_STUDY_QUESTION_COUNT.max ? value : undefined;
}

const studyNumberWords: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  một: 1, mốt: 1, hai: 2, ba: 3, bốn: 4, tư: 4, năm: 5, lăm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10,
  'mười một': 11, 'mười hai': 12, 'mười ba': 13, 'mười bốn': 14, 'mười lăm': 15,
  'mười sáu': 16, 'mười bảy': 17, 'mười tám': 18, 'mười chín': 19, 'hai mươi': 20,
};
const studyNumberPattern = `-?\\d+(?:[.,]\\d+)?|${Object.keys(studyNumberWords).sort((a, b) => b.length - a.length).join('|')}`;
const studyCountPattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])(${studyNumberPattern})\\s+(câu(?:\\s+hỏi)?|questions?|quiz(?:zes)?)(?=$|[^\\p{L}\\p{N}])`, 'giu');

function cleanStudyCountText(input: string): string {
  return input.replace(/```[\s\S]*?```/gu, ' ').replace(/`[^`]*`/gu, ' ').replace(/^[ \t]*>[^\r\n]*$/gmu, ' ')
    .replace(/“[^”]*”|‘[^’]*’|"[^"]*"|'[^']*'/gu, ' ');
}

function parseStudyNumber(value: string): number | undefined {
  const normalized = value.toLocaleLowerCase();
  if (Object.hasOwn(studyNumberWords, normalized)) return studyNumberWords[normalized];
  const number = Number(normalized.replace(',', '.'));
  return Number.isFinite(number) ? number : undefined;
}

function studyDepthFromText(input: string): AiStudyDepthV1 | undefined {
  const simple = /(?:\bnhanh\b|\bđơn giản\b|\bquick\b|\bsimple\b|\bbrief\b)/iu.test(input);
  const detailed = /(?:chi tiết|đầy đủ|\bdetailed\b|\bthorough\b|\bcomprehensive\b|\bfull\b)/iu.test(input);
  return simple === detailed ? undefined : simple ? 'SIMPLE' : 'DETAILED';
}

/** Resolves a learner-selected question count without treating versions, time, or quoted text as counts. */
export function resolveStudyCount(
  input: string,
  options: { questionCount?: number; depth?: AiStudyDepthV1; preferredDepth?: AiStudyDepthV1 } = {},
): StudyCountResolution {
  const cleaned = cleanStudyCountText(input)
    .replace(/(?:mỗi\s+(?:lần|lượt)\s+(?:một|1)\s+câu(?:\s+hỏi)?|(?:one|1)\s+question\s+at\s+a\s+time)(?=$|[^\p{L}\p{N}])/giu, ' ');
  if (options.questionCount !== undefined && (!Number.isSafeInteger(options.questionCount)
    || options.questionCount < AI_STUDY_QUESTION_COUNT.min || options.questionCount > AI_STUDY_QUESTION_COUNT.max)) {
    return { status: 'INVALID' };
  }
  const textualDepth = studyDepthFromText(cleaned);
  const depth = options.depth ?? textualDepth;
  if (options.questionCount !== undefined) return { status: 'RESOLVED', questionTarget: options.questionCount, depth, countSource: 'FIELD' };

  const perTopic = cleaned.match(new RegExp(`(${studyNumberPattern})\\s+(?:chủ\\s+đề|topics?)(?=$|[^\\p{L}\\p{N}]).{0,32}?(?:mỗi\\s+(?:chủ\\s+đề|topic)|each\\s+topic)\\s+(${studyNumberPattern})\\s+(?:câu(?:\\s+hỏi)?|questions?)(?=$|[^\\p{L}\\p{N}])`, 'iu'));
  const stopRequested = /(?:không muốn làm (?:thêm )?câu nào nữa|không làm câu nào nữa|don't want to (?:do|answer) any more questions|stop (?:the )?(?:study )?(?:quiz|practice|questions?))/iu.test(cleaned);
  if (perTopic?.[1] && perTopic[2]) {
    if (stopRequested) return { status: 'STOP' };
    const product = (parseStudyNumber(perTopic[1]) ?? NaN) * (parseStudyNumber(perTopic[2]) ?? NaN);
    if (!Number.isSafeInteger(product)) return { status: 'CLARIFY' };
    const target = Math.max(1, Math.min(AI_STUDY_QUESTION_COUNT.max, product));
    return { status: 'RESOLVED', questionTarget: target, depth, countSource: 'TEXT',
      ...(product !== target ? { limitNotice: `Mỗi phiên hỗ trợ từ 1 đến ${AI_STUDY_QUESTION_COUNT.max} câu; phiên sẽ dùng ${target} câu.` } : {}) };
  }

  const candidates: Array<{ value: number; index: number }> = [];
  const alternatives = cleaned.match(new RegExp(`(${studyNumberPattern})\\s+(?:hay|or)\\s+(${studyNumberPattern})\\s+(?:câu(?:\\s+hỏi)?|questions?)(?=$|[^\\p{L}\\p{N}])`, 'iu'));
  if (alternatives && !/(?:thôi|ý mình là|sửa lại|đổi|thay vì|mà|actually|instead|rather|change(?: it)? to|make it)/iu.test(cleaned.slice((alternatives.index ?? 0) + alternatives[0].length))) {
    const candidates = [parseStudyNumber(alternatives[1]!), parseStudyNumber(alternatives[2]!)]
      .filter((value): value is number => value !== undefined && Number.isSafeInteger(value));
    return { status: 'CLARIFY', ...(candidates.length ? { candidates } : {}) };
  }

  for (const match of cleaned.matchAll(studyCountPattern)) {
    const value = match[1] ? parseStudyNumber(match[1]) : undefined;
    if (value === undefined) continue;
    candidates.push({ value, index: match.index ?? 0 });
  }
  let requested: number | undefined;
  if (candidates.length > 1) {
    const values = new Set(candidates.map(candidate => candidate.value));
    const prefix = cleaned.slice(0, candidates.at(-1)!.index + 1);
    const corrected = /(?:thôi|ý mình là|sửa lại|đổi|thay vì|mà|actually|instead|rather|change(?: it)? to|make it)/iu.test(prefix);
    if (values.size > 1 && !corrected) return { status: 'CLARIFY', candidates: [...values] };
    requested = candidates.at(-1)!.value;
  } else {
    requested = candidates[0]?.value;
  }

  if (stopRequested) return { status: 'STOP' };

  if (requested !== undefined) {
    if (!Number.isSafeInteger(requested)) return { status: 'CLARIFY' };
    const target = Math.max(AI_STUDY_QUESTION_COUNT.min, Math.min(AI_STUDY_QUESTION_COUNT.max, requested));
    return { status: 'RESOLVED', questionTarget: target, depth, countSource: 'TEXT',
      ...(target !== requested ? { limitNotice: `Mỗi phiên hỗ trợ từ 1 đến ${AI_STUDY_QUESTION_COUNT.max} câu; phiên sẽ dùng ${target} câu.` } : {}) };
  }
  const preferredDepth = depth ?? options.preferredDepth;
  if (preferredDepth) return { status: 'RESOLVED', questionTarget: AI_STUDY_DEPTH_PRESETS[preferredDepth].questionTarget,
    ...(depth ? { depth } : {}), countSource: depth ? 'DEPTH_PRESET' : 'PREFERENCE' };
  return { status: 'RESOLVED', ...(depth ? { depth } : {}), countSource: 'DEFAULT' };
}

const command = { ...v1, requestId: uuid, expectedRevision: revision };
const commandV2 = { schemaVersion: z.literal(2), requestId: uuid, expectedRevision: revision };
const revisionCommand = z.object(command).strict();
export const aiStudySessionStartV1Schema = z.object({
  ...command, goal: learnerText, sourceRefs: companionContextRefsSchema.optional(),
  timeboxMinutes: z.number().int().min(1).max(120).optional(),
}).strict();
export const aiStudySessionStartV2Schema = z.object({
  ...commandV2,
  goal: learnerText,
  depth: aiStudyDepthV1Schema.optional(),
  questionCount: z.number().int().min(AI_STUDY_QUESTION_COUNT.min).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  sourceRefs: companionContextRefsSchema.optional(),
}).strict();
export const aiStudySessionStartRequestSchema = z.union([aiStudySessionStartV1Schema, aiStudySessionStartV2Schema]);
export const aiStudySessionResponseV1Schema = z.object({ ...command, response: learnerText }).strict();
export const aiStudySessionHintV1Schema = revisionCommand;
export const aiStudySessionRevealV1Schema = revisionCommand;
export const aiStudySessionCancelV1Schema = revisionCommand;
export const aiStudySessionNextV2Schema = z.object({
  ...commandV2,
  questionId: uuid,
  selfExplanation: text(2_000).optional(),
}).strict();
export const aiStudySessionFinishV2Schema = z.object({
  ...commandV2,
  questionId: uuid.optional(),
}).strict();
export type AiStudySessionStartV1 = z.infer<typeof aiStudySessionStartV1Schema>;
export type AiStudySessionStartV2 = z.infer<typeof aiStudySessionStartV2Schema>;
export type AiStudySessionStartRequest = z.infer<typeof aiStudySessionStartRequestSchema>;
export type AiStudySessionResponseV1 = z.infer<typeof aiStudySessionResponseV1Schema>;
export type AiStudySessionHintV1 = z.infer<typeof aiStudySessionHintV1Schema>;
export type AiStudySessionRevealV1 = z.infer<typeof aiStudySessionRevealV1Schema>;
export type AiStudySessionCancelV1 = z.infer<typeof aiStudySessionCancelV1Schema>;
export type AiStudySessionNextV2 = z.infer<typeof aiStudySessionNextV2Schema>;
export type AiStudySessionFinishV2 = z.infer<typeof aiStudySessionFinishV2Schema>;

export const aiStudyAgendaItemV2Schema = z.object({
  index: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max),
  topic: text(200),
  evidenceMode: aiStudyEvidenceModeV1Schema,
  sourceRefIds: refIds.optional(),
}).strict();
export type AiStudyAgendaItemV2 = z.infer<typeof aiStudyAgendaItemV2Schema>;

export const aiStudyQuestionDifficultyV1Schema = z.enum(['BASIC', 'APPLICATION']);
export const aiStudyQuestionTypeV1Schema = z.enum(['RECALL', 'DISTINCTION', 'SCENARIO', 'CODE']);
export const aiStudyQuizItemV1Schema = z.object({
  id: uuid,
  index: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max),
  agendaIndex: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  prompt: text(2_000),
  choices: z.array(text(500)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: text(2_000),
  focusConcept: text(240),
  difficulty: aiStudyQuestionDifficultyV1Schema.optional(),
  questionType: aiStudyQuestionTypeV1Schema.optional(),
  sourceRefIds: refIds.optional(),
}).strict();
export type AiStudyQuizItemV1 = z.infer<typeof aiStudyQuizItemV1Schema>;

export const aiStudyQuizAnswerRecordV1Schema = z.object({
  questionId: uuid,
  index: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max),
  selectedIndex: z.number().int().min(0).max(3),
  isCorrect: z.boolean(),
  focusConcept: text(240),
  answeredAt: timestamp,
}).strict();
export type AiStudyQuizAnswerRecordV1 = z.infer<typeof aiStudyQuizAnswerRecordV1Schema>;

export const aiStudyQuizCurrentAnswerV1Schema = z.object({
  selectedIndex: z.number().int().min(0).max(3),
  correctIndex: z.number().int().min(0).max(3),
  isCorrect: z.boolean(),
  focusConcept: text(240),
  aiAnalysis: text(4_000).optional(),
}).strict();
export type AiStudyQuizCurrentAnswerV1 = z.infer<typeof aiStudyQuizCurrentAnswerV1Schema>;

export const aiStudyQuizProgressV1Schema = z.object({
  answeredCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  correctCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  totalCount: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max),
  answeredQuestionIds: z.array(uuid).max(AI_STUDY_QUESTION_COUNT.max),
}).strict();
export type AiStudyQuizProgressV1 = z.infer<typeof aiStudyQuizProgressV1Schema>;

export const aiStudyQuizSummaryTopicV1Schema = z.object({
  focusConcept: text(240),
  totalCount: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max),
  answeredCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  correctCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  wrongCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  unansweredCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  sourceRefIds: refIds.optional(),
}).strict();
export const aiStudyQuizSummaryReviewItemV1Schema = z.object({
  questionNumber: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max),
  focusConcept: text(240),
  prompt: text(2_000),
  selectedChoice: text(500),
  correctChoice: text(500),
  explanation: text(2_000),
  sourceRefIds: refIds.optional(),
}).strict();
export const aiStudyQuizSummaryV1Schema = z.object({
  targetCount: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max),
  answeredCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  correctCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  wrongCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  unansweredCount: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  topics: z.array(aiStudyQuizSummaryTopicV1Schema).max(AI_STUDY_QUESTION_COUNT.max),
  reviewItems: z.array(aiStudyQuizSummaryReviewItemV1Schema).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  nextStep: text(1_000).optional(),
}).strict();
export type AiStudyQuizSummaryV1 = z.infer<typeof aiStudyQuizSummaryV1Schema>;

export const aiStudyStateV2Schema = z.object({
  schemaVersion: z.literal(2),
  depth: aiStudyDepthV1Schema,
  evidenceMode: aiStudyEvidenceModeV1Schema,
  questionTarget: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max),
  countSource: studyCountSource.optional(),
  limitNotice: text(200).optional(),
  sourceArtifact: z.object({ artifactId: uuid, revision, resultHash: hash }).strict().optional(),
  currentQuestionIndex: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max),
  completedQuestionIds: z.array(uuid).max(AI_STUDY_QUESTION_COUNT.max),
  currentQuestionAttemptCount: z.number().int().min(0).max(2),
  agenda: z.array(aiStudyAgendaItemV2Schema).min(1).max(AI_STUDY_QUESTION_COUNT.max),
  selectedSources: z.array(companionContextRefSchema).max(5).optional(),
  resolvedItemIds: z.array(identifier).max(60).optional(),
  coverageNotes: z.array(text(300)).max(8).optional(),
  selfExplanations: z.array(z.object({ questionId: uuid, note: text(2_000) }).strict()).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  quizMode: z.literal('BATCH_MCQ_V1').optional(),
  quizItems: z.array(aiStudyQuizItemV1Schema).min(1).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  quizAnswers: z.array(aiStudyQuizAnswerRecordV1Schema).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  aiDeepAnalysisByQuestionId: z.record(uuid, text(4_000)).optional(),
}).strict();
export type AiStudyStateV2 = z.infer<typeof aiStudyStateV2Schema>;

const scopedRef = { ...v1, id: uuid, conversationId: uuid, revision, createdAt: timestamp };
export const aiStudySessionViewV1Schema = z.object({
  ...scopedRef, status: z.enum(['ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'REVOKED']), stage: studyStage,
  goal: learnerText.optional(), expiresAt: timestamp, question: question.extend({ id: uuid }).strict().optional(),
  feedback: answerText.optional(), hint: text(2_000).optional(), explanation: answerText.optional(), summary: answerText.optional(),
  quizSummary: aiStudyQuizSummaryV1Schema.optional(),
  pendingTurnId: uuid.optional(),
  sessionVersion: z.union([z.literal(1), z.literal(2)]).optional(),
  depth: aiStudyDepthV1Schema.optional(),
  countSource: studyCountSource.optional(),
  limitNotice: text(200).optional(),
  evidenceMode: aiStudyEvidenceModeV1Schema.optional(),
  questionTarget: z.number().int().min(1).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  currentQuestionIndex: z.number().int().min(0).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  completedQuestionIds: z.array(uuid).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  currentQuestionAttemptCount: z.number().int().min(0).max(2).optional(),
  agenda: z.array(aiStudyAgendaItemV2Schema).max(AI_STUDY_QUESTION_COUNT.max).optional(),
  coverageNotes: z.array(text(300)).max(8).optional(),
  quizMode: z.literal('BATCH_MCQ_V1').optional(),
  currentAnswer: aiStudyQuizCurrentAnswerV1Schema.optional(),
  quizProgress: aiStudyQuizProgressV1Schema.optional(),
  hasAiAnalysis: z.boolean().optional(),
}).strict().refine((view) => (view.stage === 'REVEALED' || (view.explanation === undefined && view.currentAnswer === undefined))
  && (view.status === 'ACTIVE' || view.status === 'COMPLETED' || (view.goal === undefined && view.question === undefined
    && view.feedback === undefined && view.hint === undefined && view.explanation === undefined && view.quizSummary === undefined
    && view.countSource === undefined && view.limitNotice === undefined
    && view.summary === undefined && view.pendingTurnId === undefined && view.agenda === undefined && view.coverageNotes === undefined
    && view.quizMode === undefined && view.currentAnswer === undefined && view.quizProgress === undefined && view.hasAiAnalysis === undefined)));
export type AiStudySessionViewV1 = z.infer<typeof aiStudySessionViewV1Schema>;

export const aiDisplayOpenTargetV1Schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('CONVERSATION'), conversationId: uuid }).strict(),
  z.object({ kind: z.literal('SESSION'), conversationId: uuid, sessionId: uuid }).strict(),
  z.object({ kind: z.literal('ARTIFACT'), conversationId: uuid, artifactId: uuid }).strict(),
  z.object({ kind: z.literal('JOB'), conversationId: uuid, jobId: uuid }).strict(),
  z.object({ kind: z.literal('WORKFLOW'), conversationId: uuid, taskId: uuid }).strict(),
  z.object({ kind: z.literal('LEGACY_RESEARCH_ARCHIVE'), taskId: uuid }).strict(),
  z.object({ kind: z.literal('LEGACY_OPERATOR_ARCHIVE'), taskId: uuid }).strict(),
]);
export type AiDisplayOpenTargetV1 = z.infer<typeof aiDisplayOpenTargetV1Schema>;

export const aiDisplayAllowedActionV1Schema = z.enum(['OPEN', 'CANCEL', 'RETRY', 'VIEW_RESULT', 'DELETE']);
export type AiDisplayAllowedActionV1 = z.infer<typeof aiDisplayAllowedActionV1Schema>;

export const aiDisplaySourceV1Schema = z.object({
  refId: identifier,
  aliasRefIds: z.array(identifier).max(24).optional(),
  label: text(200),
  sectionLabel: text(200),
  href: z.string().max(1_000).optional(),
  kind: z.enum(['CATALOG_ITEM', 'PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'EXTERNAL_DOC', 'OTHER']),
}).strict();
export type AiDisplaySourceV1 = z.infer<typeof aiDisplaySourceV1Schema>;

export const aiDisplayLimitationKindV1Schema = z.enum([
  'SOURCE_UNAVAILABLE',
  'SOURCE_CHANGED',
  'PERMISSION_REQUIRED',
  'NOT_RELEASED',
  'PARTIAL_COVERAGE',
  'CONTENT_LIMIT',
  'GENERAL_KNOWLEDGE',
  'OTHER',
]);
export type AiDisplayLimitationKindV1 = z.infer<typeof aiDisplayLimitationKindV1Schema>;

export const aiDisplayLimitationV1Schema = z.object({
  kind: aiDisplayLimitationKindV1Schema,
  text: text(600),
}).strict();
export type AiDisplayLimitationV1 = z.infer<typeof aiDisplayLimitationV1Schema>;

const displayProjectionFields = {
  title: text(120).optional(),
  goalSummary: text(240).optional(),
  conversationTitle: text(120).optional(),
  updatedAt: timestamp.optional(),
  activityAt: timestamp.optional(),
  allowedActions: z.array(aiDisplayAllowedActionV1Schema).max(6).optional(),
  openTarget: aiDisplayOpenTargetV1Schema.optional(),
  sessionId: uuid.optional(),
  workflowTaskId: uuid.optional(),
};

export const aiUnifiedTaskKindV1Schema = z.enum(['STUDY_COACH', 'KNOWLEDGE_ANALYST', 'STUDY_SESSION', 'ROADMAP_WORKFLOW']);
export type AiUnifiedTaskKindV1 = z.infer<typeof aiUnifiedTaskKindV1Schema>;

export const aiUnifiedTaskRefV1Schema = z.object({
  ...scopedRef, kind: aiUnifiedTaskKindV1Schema, status: taskStatus, artifactId: uuid.optional(),
  ...displayProjectionFields,
}).strict().refine((task) => task.status === 'COMPLETED' || task.artifactId === undefined);
export type AiUnifiedTaskRefV1 = z.infer<typeof aiUnifiedTaskRefV1Schema>;

const artifactRef = {
  ...scopedRef, kind: z.enum(['STUDY_SUMMARY', 'KNOWLEDGE_ANALYSIS']),
  status: z.enum(['AVAILABLE', 'STALE', 'REVOKED', 'EXPIRED', 'DELETED', 'UNAVAILABLE']), expiresAt: timestamp,
};
export const aiUnifiedArtifactRefV1Schema = z.object(artifactRef).strict();
export type AiUnifiedArtifactRefV1 = z.infer<typeof aiUnifiedArtifactRefV1Schema>;
export const aiUnifiedArtifactViewV1Schema = z.object({
  ...artifactRef, resultHash: hash.optional(), title: artifactContent.title.optional(), summary: artifactContent.summary.optional(),
  body: artifactContent.body.optional(), sources: z.array(aiAnySourceRefSchema).max(24).optional(), limitations: limitations.optional(),
  displaySources: z.array(aiDisplaySourceV1Schema).max(24).optional(),
  displayLimitations: z.array(aiDisplayLimitationV1Schema).max(12).optional(),
  criterionVerification: aiCriterionArtifactViewV1Schema.optional(),
  recommendation: aiAnalysisRecommendationV1Schema.optional(),
  optionLabels: aiAnalysisOptionLabelsV1Schema.optional(),
}).strict().refine((artifact) => artifact.status === 'AVAILABLE'
  ? artifact.resultHash !== undefined && artifact.title !== undefined && artifact.summary !== undefined
    && artifact.body !== undefined && artifact.sources !== undefined && artifact.limitations !== undefined
    && new Set(artifact.sources.map((source) => source.refId)).size === artifact.sources.length
  : artifact.resultHash === undefined && artifact.title === undefined && artifact.summary === undefined
    && artifact.body === undefined && artifact.sources === undefined && artifact.limitations === undefined
    && artifact.displaySources === undefined && artifact.displayLimitations === undefined
    && artifact.criterionVerification === undefined && artifact.recommendation === undefined
    && artifact.optionLabels === undefined);
export type AiUnifiedArtifactViewV1 = z.infer<typeof aiUnifiedArtifactViewV1Schema>;

const historyKind = z.enum(['CONVERSATION', 'LEGACY_RESEARCH', 'LEGACY_OPERATOR', 'STUDY_SESSION', 'ARTIFACT', 'CHILD_TASK']);
const historyStatus = z.enum([
  'ACTIVE', 'QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN', 'STALE', 'EXPIRED', 'AVAILABLE', 'REVOKED', 'DELETED',
]);
export const aiUnifiedHistoryRefV1Schema = z.object({
  ...scopedRef, conversationId: uuid.optional(), kind: historyKind, status: historyStatus,
  ...displayProjectionFields,
  artifactId: uuid.optional(), activity: z.object({
    schemaVersion: z.literal(1), state: z.enum(['IDLE', 'QUEUED', 'RUNNING', 'UNKNOWN']),
    activeCount: z.number().int().nonnegative(), observedAt: timestamp,
  }).strict().optional(),
}).strict();
export type AiUnifiedHistoryRefV1 = z.infer<typeof aiUnifiedHistoryRefV1Schema>;

export const aiUnifiedListQueryV1Schema = z.object({
  ...v1, cursor: text(512).optional(), limit: z.number().int().min(1).max(50).optional(),
  conversationId: uuid.optional(), kind: historyKind.optional(), status: historyStatus.optional(), includeActivity: z.boolean().optional(),
}).strict();
export type AiUnifiedListQueryV1 = z.infer<typeof aiUnifiedListQueryV1Schema>;

export const aiUnifiedHistoryPageV1Schema = z.object({
  ...v1, items: z.array(aiUnifiedHistoryRefV1Schema).max(50), nextCursor: text(512).nullable(),
}).strict();
export type AiUnifiedHistoryPageV1 = z.infer<typeof aiUnifiedHistoryPageV1Schema>;
export const aiUnifiedTaskPageV1Schema = z.object({
  ...v1, items: z.array(aiUnifiedTaskRefV1Schema).max(50), nextCursor: text(512).nullable(),
}).strict();
export type AiUnifiedTaskPageV1 = z.infer<typeof aiUnifiedTaskPageV1Schema>;

export const aiUnifiedCancelV1Schema = revisionCommand;
export const aiUnifiedDeleteV1Schema = revisionCommand;
export type AiUnifiedCancelV1 = z.infer<typeof aiUnifiedCancelV1Schema>;
export type AiUnifiedDeleteV1 = z.infer<typeof aiUnifiedDeleteV1Schema>;

export const aiLearnerPreferenceValueV1Schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('GOAL'), value: text(500) }).strict(),
  z.object({ kind: z.literal('AVAILABILITY'), value: z.number().int().min(1).max(1_440) }).strict(),
  z.object({ kind: z.literal('STYLE'), value: z.enum(['BRIEF', 'STEP_BY_STEP', 'PRACTICE_FIRST']) }).strict(),
]);
export type AiLearnerPreferenceValueV1 = z.infer<typeof aiLearnerPreferenceValueV1Schema>;
export const aiLearnerPreferenceConfirmV1Schema = z.object({
  ...command, expectedRevision: cap(2_147_483_647), preference: aiLearnerPreferenceValueV1Schema, confirmed: z.literal(true),
}).strict();
export const aiLearnerPreferenceForgetV1Schema = revisionCommand;
export const aiLearnerPreferenceViewV1Schema = z.object({
  ...v1, id: uuid, revision, preference: aiLearnerPreferenceValueV1Schema, origin: z.literal('LEARNER_CONFIRMED'),
  confirmedAt: timestamp, expiresAt: timestamp,
}).strict().refine((preference) => Date.parse(preference.confirmedAt) < Date.parse(preference.expiresAt));
export type AiLearnerPreferenceConfirmV1 = z.infer<typeof aiLearnerPreferenceConfirmV1Schema>;
export type AiLearnerPreferenceForgetV1 = z.infer<typeof aiLearnerPreferenceForgetV1Schema>;
export type AiLearnerPreferenceViewV1 = z.infer<typeof aiLearnerPreferenceViewV1Schema>;

const profileInterestsSchema = z.array(text(80)).min(1).max(8)
  .refine((items) => new Set(items.map((item) => item.toLocaleLowerCase('en'))).size === items.length, 'Interests must be distinct');

export const aiProfileValueByKeyV2Schemas = {
  GOAL: text(500),
  BACKGROUND: text(500),
  SELF_ASSESSED_LEVEL: z.enum(['BEGINNER', 'FAMILIAR', 'EXPERIENCED']),
  INTERESTS: profileInterestsSchema,
  RESPONSE_DETAIL: z.enum(['BRIEF', 'BALANCED', 'DETAILED']),
  EXPLANATION_STYLE: z.enum(['CONCEPT_FIRST', 'STEP_BY_STEP', 'PRACTICE_FIRST']),
  STUDY_DEPTH: z.enum(['SIMPLE', 'STANDARD', 'DETAILED']),
  AVAILABILITY: z.number().int().min(1).max(1_440),
  ADDITIONAL_INSTRUCTIONS: text(1_000),
} as const;

export const aiLearnerPreferenceValueV2Schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('GOAL'), value: aiProfileValueByKeyV2Schemas.GOAL }).strict(),
  z.object({ kind: z.literal('BACKGROUND'), value: aiProfileValueByKeyV2Schemas.BACKGROUND }).strict(),
  z.object({ kind: z.literal('SELF_ASSESSED_LEVEL'), value: aiProfileValueByKeyV2Schemas.SELF_ASSESSED_LEVEL }).strict(),
  z.object({ kind: z.literal('INTERESTS'), value: aiProfileValueByKeyV2Schemas.INTERESTS }).strict(),
  z.object({ kind: z.literal('RESPONSE_DETAIL'), value: aiProfileValueByKeyV2Schemas.RESPONSE_DETAIL }).strict(),
  z.object({ kind: z.literal('EXPLANATION_STYLE'), value: aiProfileValueByKeyV2Schemas.EXPLANATION_STYLE }).strict(),
  z.object({ kind: z.literal('STUDY_DEPTH'), value: aiProfileValueByKeyV2Schemas.STUDY_DEPTH }).strict(),
  z.object({ kind: z.literal('AVAILABILITY'), value: aiProfileValueByKeyV2Schemas.AVAILABILITY }).strict(),
  z.object({ kind: z.literal('ADDITIONAL_INSTRUCTIONS'), value: aiProfileValueByKeyV2Schemas.ADDITIONAL_INSTRUCTIONS }).strict(),
  z.object({ kind: z.literal('STYLE'), value: z.enum(['BRIEF', 'STEP_BY_STEP', 'PRACTICE_FIRST']) }).strict(),
]);
export type AiLearnerPreferenceValueV2 = z.infer<typeof aiLearnerPreferenceValueV2Schema>;

export const aiProfileFieldStateV2Schema = z.enum(['ACTIVE', 'EXPIRED', 'FORGOTTEN', 'NEVER_SET']);
export const aiProfileFieldOriginV2Schema = z.enum(['LEARNER_CONFIRMED', 'LEGACY_STYLE', 'DEFAULT', 'UNSET']);
export const aiProfileFieldViewV2Schema = z.object({
  key: aiProfileFieldKeyV2Schema,
  id: uuid.optional(),
  revision: z.number().int().min(0).max(2_147_483_647),
  value: z.unknown().optional(),
  state: aiProfileFieldStateV2Schema,
  origin: aiProfileFieldOriginV2Schema,
  confirmedAt: timestamp.optional(),
  expiresAt: timestamp.optional(),
  legacyDependency: z.object({ id: uuid, revision }).strict().optional(),
}).strict();
export type AiProfileFieldViewV2 = z.infer<typeof aiProfileFieldViewV2Schema>;

export const aiProfileViewV2Schema = z.object({
  schemaVersion: z.literal(2),
  setupComplete: z.boolean(),
  fields: z.array(aiProfileFieldViewV2Schema).length(9),
}).strict();
export type AiProfileViewV2 = z.infer<typeof aiProfileViewV2Schema>;

export const aiProfileBatchUpdateItemV2Schema = z.object({
  key: aiProfileFieldKeyV2Schema,
  expectedRevision: z.number().int().min(0).max(2_147_483_647),
  operation: z.enum(['SET', 'FORGET']),
  value: z.unknown().optional(),
  expectedLegacyStyleRevision: revision.optional(),
}).strict().superRefine((item, ctx) => {
  if (item.operation === 'FORGET') {
    if (item.value !== undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: 'FORGET operation must not include a value' });
    }
    return;
  }
  const valueSchema = aiProfileValueByKeyV2Schemas[item.key];
  const parsed = valueSchema.safeParse(item.value);
  if (!parsed.success) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: `Invalid value for ${item.key}` });
  }
});
export type AiProfileBatchUpdateItemV2 = z.infer<typeof aiProfileBatchUpdateItemV2Schema>;

export const aiProfileBatchSaveV2Schema = z.object({
  schemaVersion: z.literal(2),
  requestId: uuid,
  confirmed: z.literal(true),
  updates: z.array(aiProfileBatchUpdateItemV2Schema).min(1).max(10)
    .refine((updates) => new Set(updates.map((u) => u.key)).size === updates.length, 'Updates must target distinct keys'),
}).strict();
export type AiProfileBatchSaveV2 = z.infer<typeof aiProfileBatchSaveV2Schema>;

export const aiPreferencesQuerySchema = z.object({
  schemaVersion: z.enum(['1', '2']).optional(),
}).strict();

export const aiPendingClarificationV1Schema = z.object({
  rootTurnId: uuid,
  questionTurnId: uuid,
  revision,
  field: companionClarificationFieldSchema,
  round: z.number().int().min(1).max(2),
  resolvedFields: z.array(companionClarificationFieldSchema).max(2)
    .refine((fields) => new Set(fields).size === fields.length),
  answerTurnIds: z.array(uuid).max(2).refine((ids) => new Set(ids).size === ids.length),
  selectionEpoch: revision,
  contextHash: hash,
  options: z.array(z.object({ id: uuid, label: text(200), value: text(1_000) }).strict()).max(1),
  optionsHash: hash,
  status: z.enum(['OPEN', 'PROCESSING']),
  responseTurnId: uuid.optional(),
  expiresAt: timestamp,
}).strict().superRefine((pending, context) => {
  if (pending.status === 'PROCESSING' && (!pending.responseTurnId || pending.answerTurnIds.at(-1) !== pending.responseTurnId)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['responseTurnId'], message: 'Processing clarification requires its accepted response turn' });
  }
});
export type AiPendingClarificationV1 = z.infer<typeof aiPendingClarificationV1Schema>;

export const aiConversationWorkingStateV1Schema = z.object({
  ...v1,
  workingRevision: revision,
  selectionEpoch: revision,
  currentGoal: learnerText.optional(),
  explicitConstraints: z.array(text(1_200)).max(16),
  orderedObservedRefs: z.array(z.object({
    ordinal: z.number().int().min(1).max(24),
    ref: companionContextRefSchema,
    title: text(200).optional(),
    selectionEpoch: revision,
  }).strict()).max(24),
  activeOwnerTarget: z.object({
    planId: uuid,
    observedRevision: revision,
    originalTaskId: uuid.optional(),
    receiptRef: identifier.optional(),
    verifiedAt: timestamp.optional(),
  }).strict().optional(),
  selectedSessionRef: z.object({
    id: uuid,
    revision,
    sourcePacketHash: hash,
  }).strict().optional(),
  selectedArtifactRef: z.object({
    id: uuid,
    revision,
    resultHash: hash,
  }).strict().optional(),
  sourceTurnIds: z.array(uuid).max(12),
  summaryHash: hash.optional(),
  preferenceRefs: z.array(z.object({
    id: uuid,
    kind: z.enum(['GOAL', 'AVAILABILITY', 'STYLE', ...AI_PROFILE_V2_KEYS]),
    revision,
    expiresAt: timestamp,
  }).strict()).max(10),
  workflowMode: z.enum(['CHAT', 'ROADMAP']).optional(),
  roadmapWorkflow: roadmapWorkflowV1Schema.optional(),
  pendingClarification: aiPendingClarificationV1Schema.optional(),
}).strict();
export type AiConversationWorkingStateV1 = z.infer<typeof aiConversationWorkingStateV1Schema>;
