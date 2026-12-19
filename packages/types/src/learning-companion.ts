import { z } from 'zod';
import { agentAvailabilityStateSchema, aiHarnessProjectionSchema, aiHarnessStateSchema, aiPendingActionV1Schema, backupConsentProfileSchema } from './ai-harness.js';
import { companionReadCallsV1Schema } from './companion-read-contract.js';
import { ownerComposedRoadmapInputV3Schema, ownerEditRecipeInputV1Schema, ownerItemActionInputV2Schema,
  ownerStructureEditChangeV3Schema, ownerStructureEditInputV3Schema } from './owner-edit.js';
import { researchUseSelectionV1Schema, researchUseV1Schema } from './learning-research.js';
import {
  companionTurnPresentationV1Schema,
  delegationDecisionV1Schema,
  researchDelegationRefV1Schema,
} from './agent-collaboration.js';

export const COMPANION_BOUNDS = {
  textChars: 4_000,
  requestBytes: 16 * 1024,
  answerChars: 12_000,
  answerTokens: 3_000,
  historyMessages: 16,
  inputTokens: 12_000,
  passages: 6,
  contextRefs: 5,
  supportingCards: 3,
  relatedCards: 3,
  turnTimeoutMs: 90_000,
  retrievalTimeoutMs: 3_000,
  turnsPerActorDay: null,
  turnsPerProfileDay: null,
  payloadRetentionDays: 365,
  metadataRetentionDays: 365,
} as const;

const uuid = z.string().uuid();
const positiveRevision = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const catalogId = z.string().regex(/^[a-z0-9][a-z0-9._-]{1,119}$/);
const nonblank = z.string().refine((value) => value.trim().length > 0, 'Must not be blank');
const boundedNonblank = (max: number) => z.string().min(1).max(max).refine((value) => value.trim().length > 0, 'Must not be blank');
const boundedText = nonblank.refine((value) => Array.from(value).length <= COMPANION_BOUNDS.textChars, 'Text exceeds character limit');
const isoDateTime = z.string().datetime({ offset: true });
const contentHash = z.string().regex(/^[a-f0-9]{64}$/);
const companionContextRefSchemaBase = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('MY_ROADMAP'), id: uuid }).strict(),
  z.object({ kind: z.literal('PUBLIC_ROADMAP'), id: catalogId }).strict(),
  z.object({ kind: z.literal('SKILL_ROADMAP'), id: catalogId }).strict(),
  z.object({ kind: z.literal('ITEM'), id: catalogId, roadmapId: uuid.optional() }).strict(),
  z.object({ kind: z.literal('LESSON'), courseId: uuid, lessonId: boundedNonblank(140) }).strict(),
]);

function requestBody<T extends z.ZodTypeAny>(schema: T) {
  return schema.superRefine((value, context) => {
    if (new TextEncoder().encode(JSON.stringify(value)).byteLength > COMPANION_BOUNDS.requestBytes) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Request exceeds byte limit' });
    }
  });
}

const consentSchema = z.object({
  termsVersion: z.string().trim().min(1).max(100),
  profileVersion: z.string().trim().min(1).max(100),
  accepted: z.literal(true),
}).strict();

export const companionClarificationFieldSchema = z.enum(['TOPIC', 'SOURCE', 'TARGET', 'COUNT', 'GOAL_DETAILS']);
export type CompanionClarificationField = z.infer<typeof companionClarificationFieldSchema>;

export const companionConsentScopeSchema = z.enum(['CHAT_ONLY', 'CHAT_AND_ROADMAP_SUGGESTIONS']);
export type CompanionConsentScope = z.infer<typeof companionConsentScopeSchema>;
export const COMPANION_SHARED_CONSENT_SCOPE: CompanionConsentScope = 'CHAT_AND_ROADMAP_SUGGESTIONS';

const conversationConsentSchema = z.object({
  termsVersion: z.string().trim().min(1).max(100),
  profileVersion: z.string().trim().min(1).max(100),
  accepted: z.literal(true),
  scope: companionConsentScopeSchema.default('CHAT_ONLY'),
  operatorConsent: consentSchema.optional(),
}).strict().superRefine((consent, context) => {
  if (consent.scope === COMPANION_SHARED_CONSENT_SCOPE && !consent.operatorConsent) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['operatorConsent'], message: 'Shared consent requires current operator terms and profile claims' });
  }
  if (consent.scope === 'CHAT_ONLY' && consent.operatorConsent) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['operatorConsent'], message: 'Operator claims require shared consent scope' });
  }
});

export const roadmapWorkflowStageSchema = z.enum([
  'BRIEF',
  'DISCOVERY',
  'DRAFT',
  'WAITING_INPUT',
  'WAITING_CONFIRMATION',
  'VERIFYING',
  'SAVED',
  'UNKNOWN',
]);
export type RoadmapWorkflowStage = z.infer<typeof roadmapWorkflowStageSchema>;

export const roadmapWorkflowV1Schema = z.object({
  mode: z.literal('ROADMAP'),
  workflowRevision: positiveRevision,
  stage: roadmapWorkflowStageSchema,
  activeGoal: boundedText,
  assumptions: z.array(boundedNonblank(400)).max(8),
  activeTarget: z.object({
    planId: uuid,
    observedRevision: positiveRevision,
    originalTaskId: uuid.optional(),
    receiptRef: boundedNonblank(200).optional(),
  }).strict().optional(),
  draftRef: z.object({
    taskId: uuid,
    proposalRevision: positiveRevision,
    recipeHash: contentHash,
    previewHash: contentHash,
  }).strict().optional(),
  pendingQuestion: z.object({
    originatingTurnId: uuid,
    field: boundedNonblank(120),
    candidateRefs: z.array(boundedNonblank(160)).max(20),
  }).strict().optional(),
  recentChange: z.object({
    placementIds: z.array(uuid).max(60),
    groupIds: z.array(uuid).max(20),
    committedRevision: positiveRevision.optional(),
  }).strict().optional(),
  sourceMode: z.enum(['SUGGESTED', 'SELECTED']).optional(),
  targetDepth: z.enum(['SIMPLE', 'STANDARD', 'DETAILED']).optional(),
  pendingIntent: z.object({
    kind: z.enum(['COMPOSED_CREATE', 'EDIT', 'APPEND_SKILL']),
    requiredField: boundedNonblank(120),
    originatingTurnId: uuid.optional(),
  }).strict().optional(),
}).strict();
export type RoadmapWorkflowV1 = z.infer<typeof roadmapWorkflowV1Schema>;

export const createCompanionConversationRequestSchema = requestBody(z.object({
  requestId: uuid,
  engineVersion: z.literal('UNIFIED_V1').optional(),
  workflowMode: z.enum(['CHAT', 'ROADMAP']).optional(),
  initialGoal: boundedText.optional(),
  contextRefs: z.array(companionContextRefSchemaBase).min(1).max(COMPANION_BOUNDS.contextRefs).optional(),
  targetPlanId: uuid.optional(),
  targetDepth: z.enum(['SIMPLE', 'STANDARD', 'DETAILED']).optional(),
  sourcePreference: z.enum(['SUGGESTED', 'SELECTED']).optional(),
  consent: conversationConsentSchema,
}).strict());
export type CreateCompanionConversationRequest = z.input<typeof createCompanionConversationRequestSchema>;

export const updateCompanionConversationConsentRequestSchema = requestBody(z.object({
  expectedRevision: positiveRevision,
  consent: conversationConsentSchema,
}).strict());
export type UpdateCompanionConversationConsentRequest = z.input<typeof updateCompanionConversationConsentRequestSchema>;

export const createCompanionTextTurnRequestSchema = requestBody(z.object({
  requestId: uuid,
  backupConsent: consentSchema.optional(),
  expectedRevision: positiveRevision,
  text: boundedText,
  mode: z.enum(['CHAT', 'PRACTICE']).optional(),
  contextRefs: z.array(companionContextRefSchemaBase).min(1).max(COMPANION_BOUNDS.contextRefs).optional(),
  contextSnapshot: z.array(z.object({ ref: companionContextRefSchemaBase, contentHash, roadmapRevision: positiveRevision.optional() }).strict()).min(1).max(COMPANION_BOUNDS.contextRefs).optional(),
  practice: z.object({ count: z.number().int().min(1).max(5), format: z.enum(['MCQ', 'SHORT_ANSWER']) }).strict().optional(),
  selectedSessionId: uuid.optional(),
  selectedArtifactId: uuid.optional(),
  imageRefs: z.array(z.object({ attachmentId: uuid }).strict()).length(1).optional(),
  imageConsent: consentSchema.optional(),
}).strict().superRefine((value, context) => {
  if (!!value.contextRefs !== !!value.contextSnapshot) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['contextSnapshot'], message: 'Context refs and snapshots must be supplied together' });
  }
  if (value.contextRefs && value.contextSnapshot
    && (value.contextRefs.length !== value.contextSnapshot.length
      || value.contextRefs.some((ref, index) => JSON.stringify(ref) !== JSON.stringify(value.contextSnapshot![index]!.ref)))) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['contextSnapshot'], message: 'Context snapshot refs must match request refs in order' });
  }
  if (value.contextRefs && new Set(value.contextRefs.map((ref) => JSON.stringify(ref))).size !== value.contextRefs.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['contextRefs'], message: 'Context refs must be unique' });
  }
  value.contextSnapshot?.forEach((snapshot, index) => {
    if ((snapshot.ref.kind === 'MY_ROADMAP') !== (snapshot.roadmapRevision !== undefined)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['contextSnapshot', index, 'roadmapRevision'], message: 'Owned roadmaps require a revision' });
    }
  });
  if ((value.mode ?? 'CHAT') === 'PRACTICE' && !value.practice) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['practice'], message: 'Practice settings are required' });
  }
  if ((value.mode ?? 'CHAT') === 'CHAT' && value.practice) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['practice'], message: 'Practice settings require PRACTICE mode' });
  }
  if (!!value.imageRefs !== !!value.imageConsent) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['imageConsent'], message: 'Image references and consent must be supplied together' });
  }
  if (value.imageRefs && (value.contextRefs || value.practice || (value.mode ?? 'CHAT') === 'PRACTICE')) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['imageRefs'], message: 'Image attachments are mutually exclusive with practice and context references' });
  }
}));
export type CreateCompanionTextTurnRequest = z.infer<typeof createCompanionTextTurnRequestSchema>;

export const createCompanionClarificationReplyRequestSchema = requestBody(z.object({
  requestId: uuid,
  expectedRevision: positiveRevision,
  clarificationReply: z.object({
    rootTurnId: uuid,
    questionTurnId: uuid,
    revision: positiveRevision,
    answer: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('OPTION'), optionId: uuid }).strict(),
      z.object({ kind: z.literal('TEXT'), text: z.string().trim().min(1).max(1_000) }).strict(),
    ]),
  }).strict(),
}).strict());
export type CreateCompanionClarificationReplyRequest = z.infer<typeof createCompanionClarificationReplyRequestSchema>;

export const createCompanionTurnRequestSchema = requestBody(z.union([
  createCompanionTextTurnRequestSchema,
  createCompanionClarificationReplyRequestSchema,
]));
export type CreateCompanionTurnRequest = z.infer<typeof createCompanionTurnRequestSchema>;
export const companionContextRefSchema = companionContextRefSchemaBase;
export type CompanionContextRef = z.infer<typeof companionContextRefSchema>;
export const companionContextRefsSchema = z.array(companionContextRefSchema).min(1).max(COMPANION_BOUNDS.contextRefs);

export const companionReadEntityRefV1Schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('MY_ROADMAP'), id: uuid }).strict(),
  z.object({ kind: z.enum(['PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM']), id: catalogId }).strict(),
]);
export type CompanionReadEntityRefV1 = z.infer<typeof companionReadEntityRefV1Schema>;

const companionRoadmapMatchV1Schema = z.object({
  itemRef: z.object({ kind: z.literal('ITEM'), id: catalogId }).strict(),
  title: boundedNonblank(200),
  matchBasis: z.enum(['TITLE', 'SUMMARY']),
}).strict();
const companionRoadmapScopeSummaryV1Schema = z.object({
  audience: z.string().max(400),
  inScope: z.array(z.string().max(300)).max(12),
  outOfScope: z.array(z.string().max(300)).max(12),
  entryAssumptions: z.array(z.string().max(300)).max(10),
  outcomes: z.array(z.string().max(300)).max(20),
}).strict();
const companionRoadmapLinkSummaryV1Schema = z.object({
  type: z.enum(['PREREQUISITE', 'FURTHER_LEARNING', 'RELATED']),
  targetRoadmapId: catalogId,
  label: z.string().max(200).optional(),
}).strict();
export const companionPublicRoadmapReadSummaryV1Schema = z.object({
  id: catalogId,
  type: z.literal('PUBLIC_ROADMAP'),
  scope: z.literal('PUBLIC'),
  kind: z.enum(['ROLE_BASED', 'SKILL_BASED']),
  title: boundedNonblank(200),
  status: z.enum(['PREVIEW', 'SUPPORTED']),
  revisionOrFingerprint: z.union([positiveRevision, contentHash]),
  matchedItems: z.array(companionRoadmapMatchV1Schema).max(20),
  roadmapScope: companionRoadmapScopeSummaryV1Schema.optional(),
  links: z.array(companionRoadmapLinkSummaryV1Schema).max(20).optional(),
}).strict();
export const companionOwnedRoadmapReadSummaryV1Schema = z.object({
  id: uuid,
  type: z.literal('MY_ROADMAP'),
  scope: z.literal('OWNED'),
  title: boundedNonblank(200),
  status: z.enum(['ACTIVE', 'ARCHIVED']),
  revisionOrFingerprint: z.union([positiveRevision, contentHash]),
  matchedItems: z.array(companionRoadmapMatchV1Schema).max(20),
}).strict();
export const companionRoadmapReadSummaryV1Schema = z.discriminatedUnion('type', [
  companionPublicRoadmapReadSummaryV1Schema,
  companionOwnedRoadmapReadSummaryV1Schema,
]);
export type CompanionRoadmapReadSummaryV1 = z.infer<typeof companionRoadmapReadSummaryV1Schema>;

export const companionReadViewV1Schema = z.object({
  version: z.literal(1),
  searchCapability: z.enum(['search_public_roadmaps', 'search_owned_roadmaps']),
  queryFingerprint: contentHash,
  candidates: z.array(companionRoadmapReadSummaryV1Schema).max(20),
  nextCursor: z.string().min(1).max(512).optional(),
  candidateLedgerOmitted: z.literal(true).optional(),
  complete: z.boolean(),
}).strict().superRefine((view, context) => {
  if (view.complete && view.nextCursor !== undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['nextCursor'], message: 'Complete read views cannot continue' });
  }
});
export type CompanionReadViewV1 = z.infer<typeof companionReadViewV1Schema>;

const compositionBudgetSchema = z.object({
  generationSlotsReserved: z.number().int().min(0).max(8),
  generationsUsed: z.number().int().min(0).max(8),
  countTokensDispatched: z.number().int().min(0).max(24),
  generationUnknown: z.number().int().min(0).max(8),
  readsUsed: z.number().int().min(0).max(8),
  toolsUsed: z.number().int().min(0).max(12),
  activeUsedMs: z.number().int().min(0).max(120_000),
}).strict().superRefine((budget, context) => {
  if (budget.generationsUsed > budget.generationSlotsReserved) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['generationSlotsReserved'], message: 'Generation dispatch requires a reserved slot' });
  }
  if (budget.generationUnknown > budget.generationsUsed) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['generationUnknown'], message: 'Unknown generations must have been dispatched' });
  }
});

const compositionStepV1Schema = z.object({
  id: boundedNonblank(64),
  kind: z.enum(['READ', 'CHOOSE', 'PREPARE', 'AWAIT_CONFIRMATION', 'VERIFY', 'REPORT']),
  state: aiHarnessStateSchema,
  dependsOn: boundedNonblank(64).optional(),
  observationRefs: z.array(boundedNonblank(200)).max(20),
  selectedRefs: z.array(companionReadEntityRefV1Schema).max(2),
  actionRef: aiPendingActionV1Schema.optional(),
}).strict();

const compositionRequestRefV1Schema = z.object({
  turnId: uuid,
  requestId: uuid,
  phase: z.enum(['DECIDE', 'INITIAL_ADVANCED', 'REFINE', 'SYNTHESIZE']),
  dispatchState: z.enum(['NOT_SENT', 'SENT', 'UNKNOWN']),
}).strict();

const compositionProviderUsageRefV1Schema = z.object({
  attemptId: uuid,
  phase: z.enum(['COUNT_TOKENS', 'GENERATE']),
  state: z.enum(['SENT', 'UNKNOWN']),
}).strict();

const composedAppendDestinationV1Schema = z.object({ kind: z.literal('APPEND'), planId: uuid, expectedRevision: positiveRevision }).strict();

const compositionSelectionV1Schema = z.object({
  operation: z.enum(['CLONE', 'CREATE', 'APPEND']),
  ref: companionReadEntityRefV1Schema,
  sourceFingerprint: contentHash,
  destination: composedAppendDestinationV1Schema.optional(),
}).strict().superRefine((selection, context) => {
  if (selection.operation === 'APPEND' && (!selection.destination || selection.ref.kind !== 'SKILL_ROADMAP')) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['destination'], message: 'APPEND requires a Skill and exact destination' });
  }
  if (selection.operation !== 'APPEND' && selection.destination) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['destination'], message: 'Only APPEND has an existing destination' });
  }
});
export type AgentCompositionSelectionV1 = z.infer<typeof compositionSelectionV1Schema>;

const compositionChildUsageRefV1Schema = z.object({
  taskId: uuid,
  attemptId: uuid,
  phase: boundedNonblank(64),
  dispatchState: z.enum(['NOT_SENT', 'SENT', 'UNKNOWN']),
}).strict();

export const agentCompositionV1Schema = z.object({
  version: z.literal(1),
  id: uuid,
  revision: positiveRevision,
  status: aiHarnessStateSchema,
  origin: z.object({ conversationId: uuid, turnId: uuid, conversationRevision: positiveRevision }).strict(),
  displayedSetFingerprint: contentHash.optional(),
  selection: compositionSelectionV1Schema.optional(),
  selectionReceipt: z.object({ requestId: uuid, requestHash: contentHash, phase: z.enum(['REVALIDATING', 'VALIDATED', 'SELECTED']) }).strict().optional(),
  activeStartedAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  steps: z.array(compositionStepV1Schema).min(1).max(6),
  budget: compositionBudgetSchema,
  requestRefs: z.array(compositionRequestRefV1Schema).max(24),
  providerUsageRefs: z.array(compositionProviderUsageRefV1Schema).max(48),
  providerUsageReconciled: z.boolean(),
  readCallIds: z.array(uuid).max(8),
  toolCallIds: z.array(uuid).max(12),
  childUsageRefs: z.array(compositionChildUsageRefV1Schema).max(24),
  childUsage: z.object({ taskId: uuid, used: z.object({ generationSlots: z.number().int().min(0).max(8),
    readSlots: z.number().int().min(0).max(8), toolSlots: z.number().int().min(0).max(12), activeMs: z.number().int().min(0).max(120_000) }).strict() }).strict().optional(),
}).strict().superRefine((composition, context) => {
  if (composition.id !== composition.origin.turnId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['origin', 'turnId'], message: 'Composition id must be its originating turn' });
  }
  const stepIds = new Set<string>();
  composition.steps.forEach((step, index) => {
    if (stepIds.has(step.id)) context.addIssue({ code: z.ZodIssueCode.custom, path: ['steps', index, 'id'], message: 'Step ids must be unique' });
    if (step.dependsOn !== undefined && !stepIds.has(step.dependsOn)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['steps', index, 'dependsOn'], message: 'A step may depend only on an earlier step' });
    }
    stepIds.add(step.id);
  });
  const requestKeys = composition.requestRefs.map(({ turnId, requestId, phase }) => `${turnId}:${requestId}:${phase}`);
  if (new Set(requestKeys).size !== requestKeys.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['requestRefs'], message: 'Composition request refs must be unique' });
  }
  if (new Set(composition.readCallIds).size !== composition.readCallIds.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['readCallIds'], message: 'Composition READ refs must be unique' });
  }
  const providerKeys = composition.providerUsageRefs.map(({ attemptId, phase }) => `${attemptId}:${phase}`);
  if (new Set(providerKeys).size !== providerKeys.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['providerUsageRefs'], message: 'Composition provider usage refs must be unique' });
  }
  if (new Set(composition.toolCallIds).size !== composition.toolCallIds.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['toolCallIds'], message: 'Composition tool refs must be unique' });
  }
  const childKeys = composition.childUsageRefs.map(({ taskId, attemptId, phase }) => `${taskId}:${attemptId}:${phase}`);
  if (new Set(childKeys).size !== childKeys.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['childUsageRefs'], message: 'Composition child usage refs must be unique' });
  }
});
export type AgentCompositionV1 = z.infer<typeof agentCompositionV1Schema>;

export const companionCompositionProgressV1Schema = z.object({
  version: z.literal(1),
  id: uuid,
  revision: positiveRevision,
  status: aiHarnessStateSchema,
  origin: z.object({ conversationId: uuid, turnId: uuid, conversationRevision: positiveRevision }).strict(),
  displayedSetFingerprint: contentHash.optional(),
  selection: compositionSelectionV1Schema.optional(),
  steps: z.array(z.object({
    id: boundedNonblank(64),
    kind: z.enum(['READ', 'CHOOSE', 'PREPARE', 'AWAIT_CONFIRMATION', 'VERIFY', 'REPORT']),
    state: aiHarnessStateSchema,
    dependsOn: boundedNonblank(64).optional(),
  }).strict()).min(1).max(6),
}).strict().superRefine((composition, context) => {
  if (composition.id !== composition.origin.turnId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['origin', 'turnId'], message: 'Composition id must be its originating turn' });
  }
});
export type CompanionCompositionProgressV1 = z.infer<typeof companionCompositionProgressV1Schema>;

export const companionCompositionRefV1Schema = z.object({ turnId: uuid, revision: positiveRevision }).strict();
export type CompanionCompositionRefV1 = z.infer<typeof companionCompositionRefV1Schema>;

const composedActionSelectionV1Schema = z.object({
  originTurnId: uuid,
  expectedTurnRevision: positiveRevision,
  compositionRevision: positiveRevision,
  displayedSetFingerprint: contentHash,
  ref: companionReadEntityRefV1Schema,
}).strict();

const preparedComposedOperatorConsentSchema = consentSchema;

export const selectComposedActionV1Schema = requestBody(z.object({
  action: z.literal('SELECT_COMPOSED_ACTION'),
  requestId: uuid,
  expectedRevision: positiveRevision,
  selection: composedActionSelectionV1Schema,
  operation: z.enum(['CLONE', 'CREATE', 'APPEND']),
  operatorConsent: preparedComposedOperatorConsentSchema.optional(),
  destination: composedAppendDestinationV1Schema.optional(),
}).strict().superRefine((request, context) => {
  if (request.operation === 'CLONE') {
    if (request.operatorConsent || request.destination) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['operation'], message: 'CLONE does not use Operator consent or destination' });
    }
    if (request.selection.ref.kind === 'MY_ROADMAP' || request.selection.ref.kind === 'ITEM') {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['selection', 'ref'], message: 'CLONE requires an exact public Roadmap' });
    }
  }
  if (request.operation === 'CREATE' && (!request.operatorConsent || request.destination)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['operatorConsent'], message: 'CREATE requires consent and no existing target' });
  }
  if (request.operation === 'APPEND' && (!request.operatorConsent || !request.destination)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['destination'], message: 'APPEND requires consent and an exact target' });
  }
  if (request.operation === 'APPEND' && request.selection.ref.kind !== 'SKILL_ROADMAP') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['selection', 'ref'], message: 'APPEND requires an exact Skill Roadmap' });
  }
}));
export type SelectComposedActionV1 = z.infer<typeof selectComposedActionV1Schema>;

const preparedComposedOperatorAdmissionV1Schema = z.object({
  actorId: boundedNonblank(160),
  conversationId: uuid,
  turnId: uuid,
  requestId: uuid,
  taskId: uuid,
  taskRequestHash: contentHash,
  consent: preparedComposedOperatorConsentSchema,
}).strict();

export const selectComposedActionResultV1Schema = z.object({
  composition: companionCompositionProgressV1Schema,
  action: z.discriminatedUnion('lane', [
    z.object({ lane: z.literal('NATIVE_CLONE'), originatingTurnId: uuid, sourceRoadmapId: catalogId, sourceFingerprint: contentHash }).strict(),
    z.object({ lane: z.literal('OPERATOR'), prepared: preparedComposedOperatorAdmissionV1Schema }).strict(),
  ]),
}).strict();
export type SelectComposedActionResultV1 = z.infer<typeof selectComposedActionResultV1Schema>;

export const companionContextSnapshotSchema = z.object({
  ref: companionContextRefSchema,
  contentHash,
  roadmapRevision: positiveRevision.optional(),
}).strict().superRefine((snapshot, context) => {
  if ((snapshot.ref.kind === 'MY_ROADMAP') !== (snapshot.roadmapRevision !== undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['roadmapRevision'], message: 'Only owned roadmap snapshots require a roadmap revision' });
  }
});
export type CompanionContextSnapshot = z.infer<typeof companionContextSnapshotSchema>;
export const companionProviderDispositionSchema = z.enum(['LOCAL_ONLY', 'ELIGIBLE']);
export const companionContextRejectionReasonSchema = z.enum(['NOT_FOUND_OR_UNAVAILABLE', 'PROVIDER_POLICY_REQUIRED', 'SOURCE_UNAVAILABLE']);
export const companionLearnerFactsV1Schema = z.object({
  schemaVersion: z.literal(1), approvalRef: z.literal('po-unified-personalization-development-20261204'),
  progressRevision: z.number().int().min(0).max(2_147_483_647),
  total: z.number().int().min(0).max(2_000), completed: z.number().int().min(0).max(2_000), inProgress: z.number().int().min(0).max(2_000),
  cursorItemId: boundedNonblank(120).optional(), nextItemIds: z.array(boundedNonblank(120)).max(3),
}).strict().refine(value => value.completed + value.inProgress <= value.total);
export const companionLearningEvidenceV1Schema = z.object({
  origin: z.literal('LEARNING_EVIDENCE'),
  kind: z.enum(['VERIFIED_MASTERY', 'DETERMINISTIC_REVIEW']),
  sourceId: boundedNonblank(160), topicKey: boundedNonblank(120),
  observedAt: z.string().datetime(), policyVersion: boundedNonblank(160),
  claimLevel: z.number().int().min(0).max(100).optional(),
  evidenceLevel: z.number().int().min(0).max(100).optional(),
  score: z.number().int().min(0).max(100).optional(), isCorrect: z.boolean().optional(),
}).strict().superRefine((value, ctx) => {
  if (value.kind === 'DETERMINISTIC_REVIEW' && (value.isCorrect === undefined || value.claimLevel !== undefined || value.evidenceLevel !== undefined || value.score !== undefined)) {
    ctx.addIssue({ code: 'custom', message: 'Review observations cannot assert mastery' });
  }
  if (value.kind === 'VERIFIED_MASTERY' && value.isCorrect !== undefined) ctx.addIssue({ code: 'custom', message: 'Mastery is not a single review outcome' });
});
export type CompanionLearningEvidenceV1 = z.infer<typeof companionLearningEvidenceV1Schema>;
export const resolvedCompanionContextSchema = z.object({
  ref: companionContextRefSchema,
  title: boundedNonblank(200),
  scope: boundedNonblank(500),
  freshness: z.object({ contentHash, roadmapRevision: positiveRevision.optional() }).strict(),
  readable: z.literal(true),
  providerDisposition: companionProviderDispositionSchema,
  learnerFacts: companionLearnerFactsV1Schema.optional(),
  learningEvidence: z.array(companionLearningEvidenceV1Schema).max(20).optional(),
  omittedFields: z.array(boundedNonblank(80)).max(32),
  sourceSummary: z.array(z.object({ id: boundedNonblank(140), kind: z.enum(['ROADMAP', 'SKILL', 'ITEM', 'LESSON']), locator: boundedNonblank(160) }).strict()).max(6),
}).strict();
export type ResolvedCompanionContext = z.infer<typeof resolvedCompanionContextSchema>;
export const companionContextResolutionSchema = z.object({
  contexts: z.array(resolvedCompanionContextSchema).max(COMPANION_BOUNDS.contextRefs),
  rejected: z.array(z.object({ index: z.number().int().min(0).max(COMPANION_BOUNDS.contextRefs - 1), reason: companionContextRejectionReasonSchema }).strict()).max(COMPANION_BOUNDS.contextRefs),
}).strict();
export type CompanionContextResolution = z.infer<typeof companionContextResolutionSchema>;

export const cancelCompanionTurnRequestSchema = requestBody(z.object({
  requestId: uuid,
  expectedRevision: positiveRevision,
}).strict());
export type CancelCompanionTurnRequest = z.infer<typeof cancelCompanionTurnRequestSchema>;

export const companionConversationQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
}).strict();
export type CompanionConversationQuery = z.infer<typeof companionConversationQuerySchema>;

export const companionConversationListQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
}).strict();
export type CompanionConversationListQuery = z.infer<typeof companionConversationListQuerySchema>;

const safeSkillCatalogId = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u).max(120);

export const createCompanionRoadmapActionRequestSchema = requestBody(z.object({
  requestId: uuid,
  expectedRevision: positiveRevision,
  goal: boundedText,
  unifiedTurnId: uuid.optional(),
  selectedSkillRoadmapIds: z.array(safeSkillCatalogId).min(1).max(3).refine((ids) => new Set(ids).size === ids.length).optional(),
  compositionDraft: ownerComposedRoadmapInputV3Schema.optional(),
  append: z.object({ planId: uuid, expectedRevision: positiveRevision, skillRoadmapId: catalogId }).strict().optional(),
  operatorConsent: z.object({
    termsVersion: z.string().trim().min(1).max(100),
    profileVersion: z.string().trim().min(1).max(100),
    accepted: z.literal(true),
  }).strict(),
  backupConsent: consentSchema.optional(),
}).strict());
export type CreateCompanionRoadmapActionRequest = z.infer<typeof createCompanionRoadmapActionRequestSchema>;

export const recoverCompanionRoadmapActionRequestSchema = requestBody(z.object({
  recovery: z.literal(true),
  requestId: uuid,
  expectedRevision: positiveRevision.optional(),
  operatorConsent: z.object({
    termsVersion: z.string().trim().min(1).max(100),
    profileVersion: z.string().trim().min(1).max(100),
    accepted: z.literal(true),
  }).strict().optional(),
}).strict());
export type RecoverCompanionRoadmapActionRequest = z.infer<typeof recoverCompanionRoadmapActionRequestSchema>;

export const prepareCompanionItemEditActionRequestSchema = requestBody(z.object({
  action: z.literal('PREPARE_ITEM_EDIT'),
  requestId: uuid,
  expectedRevision: positiveRevision,
  unifiedTurnId: uuid,
  operation: z.enum(['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'RENAME_TITLE', 'REMOVE_PLACEMENTS', 'REORDER_PLACEMENTS', 'EDIT_COMPOSED_STRUCTURE']),
  recipe: z.union([ownerItemActionInputV2Schema, ownerEditRecipeInputV1Schema, ownerStructureEditInputV3Schema]),
  operatorConsent: z.object({
    termsVersion: z.string().trim().min(1).max(100),
    profileVersion: z.string().trim().min(1).max(100),
    accepted: z.literal(true),
  }).strict(),
}).strict().refine((req) => req.recipe.mode === req.operation));
export type PrepareCompanionItemEditActionRequest = z.infer<typeof prepareCompanionItemEditActionRequestSchema>;

export const companionRoadmapActionRequestSchema = z.union([
  createCompanionRoadmapActionRequestSchema,
  recoverCompanionRoadmapActionRequestSchema,
  selectComposedActionV1Schema,
  prepareCompanionItemEditActionRequestSchema,
]);
export type CompanionRoadmapActionRequest = z.infer<typeof companionRoadmapActionRequestSchema>;

export const companionRoadmapActionAcceptedSchema = z.object({
  conversationId: uuid,
  turnId: uuid,
  taskId: uuid,
  revision: positiveRevision,
}).strict();
export type CompanionRoadmapActionAccepted = z.infer<typeof companionRoadmapActionAcceptedSchema>;

export const companionConversationCreatedSchema = z.object({
  conversationId: uuid,
  revision: positiveRevision,
}).strict();
export type CompanionConversationCreated = z.infer<typeof companionConversationCreatedSchema>;

export const companionTurnAcceptedSchema = z.object({
  conversationId: uuid,
  turnId: uuid,
  revision: positiveRevision,
}).strict();
export type CompanionTurnAccepted = z.infer<typeof companionTurnAcceptedSchema>;

export const companionTurnStatusSchema = z.enum(['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN']);
export type CompanionTurnStatus = z.infer<typeof companionTurnStatusSchema>;
export const companionConversationStatusSchema = z.enum(['ACTIVE', 'DELETED', 'EXPIRED']);
export type CompanionConversationStatus = z.infer<typeof companionConversationStatusSchema>;
export const companionGroundingStatusSchema = z.enum(['GROUNDED', 'GENERAL', 'INSUFFICIENT_EVIDENCE', 'SOURCE_UNAVAILABLE']);
export const companionEvidenceSchema = z.enum(['GROUNDED', 'GENERAL']);

export const companionConversationSummarySchema = z.object({
  id: uuid,
  title: boundedNonblank(80),
  createdAt: isoDateTime,
  lastActivity: isoDateTime,
  status: companionConversationStatusSchema,
  turnCount: z.number().int().min(0),
}).strict();
export type CompanionConversationSummary = z.infer<typeof companionConversationSummarySchema>;

export const companionConversationListSchema = z.object({
  items: z.array(companionConversationSummarySchema).max(50),
  nextCursor: z.string().min(1).max(512).nullable(),
}).strict();
export type CompanionConversationList = z.infer<typeof companionConversationListSchema>;

const companionAnswerBlockSchema = z.object({
  text: boundedNonblank(COMPANION_BOUNDS.answerChars),
  evidence: companionEvidenceSchema,
  citationRefs: z.array(z.string().uuid()).max(COMPANION_BOUNDS.passages).refine((refs) => new Set(refs).size === refs.length, 'Citation refs must be unique'),
}).strict().superRefine((block, context) => {
  if (block.evidence === 'GROUNDED' && block.citationRefs.length === 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['citationRefs'], message: 'Grounded blocks need citations' });
  }
  if (block.evidence === 'GENERAL' && block.citationRefs.length > 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['citationRefs'], message: 'General blocks cannot have citations' });
  }
});

const companionAnswerBlocksSchema = z.array(companionAnswerBlockSchema).min(1).max(32).superRefine((blocks, context) => {
  if (blocks.reduce((total, block) => total + Array.from(block.text).length, 0) > COMPANION_BOUNDS.answerChars) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Answer exceeds character limit' });
  }
});

export const companionReadModelNarrativeV1Schema = z.object({
  blocks: companionAnswerBlocksSchema,
  targetRefs: z.array(companionReadEntityRefV1Schema).min(1).max(2).refine((refs) =>
    refs.every((ref) => ref.kind !== 'ITEM') && new Set(refs.map((ref) => `${ref.kind}:${ref.id}`)).size === refs.length),
}).strict().superRefine((narrative, context) => {
  if (narrative.blocks.some((block) => block.evidence !== 'GROUNDED')) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['blocks'], message: 'Model narrative must stay grounded' });
  }
});
export type CompanionReadModelNarrativeV1 = z.infer<typeof companionReadModelNarrativeV1Schema>;

export const companionActionDecisionV2Schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('CHAT') }).strict(),
  z.object({ kind: z.literal('READ'), calls: companionReadCallsV1Schema }).strict(),
  z.object({ kind: z.literal('READ_MY_ROADMAPS'), scope: z.enum(['ACTIVE', 'ARCHIVED', 'ALL']).optional() }).strict(),
  z.object({
    kind: z.literal('PREPARE_CREATE'),
    goal: boundedNonblank(COMPANION_BOUNDS.textChars),
    compositionDraft: ownerComposedRoadmapInputV3Schema.optional(),
  }).strict(),
  z.object({
    kind: z.literal('PREPARE_ITEM_EDIT'),
    operation: z.enum(['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'RENAME_TITLE', 'EDIT_COMPOSED_STRUCTURE']),
    summary: boundedNonblank(1_000),
    target: z.object({ kind: z.literal('MY_ROADMAP'), planId: uuid, expectedRevision: positiveRevision }).strict(),
    changes: z.array(ownerStructureEditChangeV3Schema).min(1).max(28).optional(),
  }).strict(),
  z.object({ kind: z.literal('PREPARE_CLONE'), sourceRef: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('PUBLIC_ROADMAP'), id: catalogId }).strict(),
    z.object({ kind: z.literal('SKILL_ROADMAP'), id: catalogId }).strict(),
  ]), targetTitle: boundedNonblank(200).optional() }).strict(),
  z.object({ kind: z.literal('PREPARE_APPEND'), roadmapId: uuid, skillRoadmapId: catalogId, expectedRevision: z.number().int().positive().optional() }).strict(),
  z.object({
    kind: z.literal('CLARIFY'),
    operation: z.enum(['CREATE', 'CLONE', 'APPEND', 'UNKNOWN']).optional(),
    unresolvedFields: z.array(boundedNonblank(80)).max(10),
    message: boundedNonblank(1_000).optional(),
    candidateOptions: z.object({
      ownedRoadmaps: z.array(z.object({ roadmapId: uuid, title: boundedNonblank(200) })).max(20).optional(),
      publicSkills: z.array(z.object({ skillRoadmapId: catalogId, title: boundedNonblank(200) })).max(20).optional(),
      publicRoadmaps: z.array(z.object({ roadmapId: catalogId, title: boundedNonblank(200) })).max(20).optional(),
    }).strict().optional(),
  }).strict(),
  z.object({
    kind: z.literal('UNSUPPORTED'),
    attemptedOperation: z.enum(['UPDATE', 'REMOVE', 'OTHER']),
    message: boundedNonblank(1_000).optional(),
  }).strict(),
  delegationDecisionV1Schema,
]);
export type CompanionActionDecisionV2 = z.infer<typeof companionActionDecisionV2Schema>;

export const companionPendingIntentSchema = z.object({
  operation: z.enum(['CREATE', 'CLONE', 'APPEND']),
  sourceRef: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('PUBLIC_ROADMAP'), id: catalogId }).strict(),
    z.object({ kind: z.literal('SKILL_ROADMAP'), id: catalogId }).strict(),
  ]).optional(),
  targetRoadmapId: uuid.optional(),
  skillRoadmapId: catalogId.optional(),
  goal: boundedNonblank(COMPANION_BOUNDS.textChars).optional(),
  unresolvedFields: z.array(boundedNonblank(80)).max(10),
  originatingTurnId: uuid,
  stateRevision: positiveRevision,
  status: z.enum(['NEEDS_CLARIFICATION', 'READY_TO_PREVIEW', 'TERMINAL_CANCELLED']),
}).strict();
export type CompanionPendingIntent = z.infer<typeof companionPendingIntentSchema>;

export const legacyCompanionActionDecisionSchema = z.union([
  z.object({ kind: z.literal('CHAT') }).strict(),
  z.object({ kind: z.literal('READ_MY_ROADMAPS') }).strict(),
  z.object({ kind: z.literal('PREPARE_ROADMAP'), goal: boundedNonblank(COMPANION_BOUNDS.textChars),
    destination: z.object({ kind: z.literal('CREATE') }).strict() }).strict(),
  z.object({ kind: z.literal('PREPARE_ROADMAP'),
    destination: z.object({ kind: z.literal('APPEND'), roadmapId: uuid, skillRoadmapId: catalogId }).strict() }).strict(),
  z.object({ kind: z.literal('PREPARE_ROADMAP'),
    destination: z.object({ kind: z.literal('CLONE'), sourceRoadmapId: catalogId }).strict() }).strict(),
]);

export const companionActionDecisionSchema = z.union([
  companionActionDecisionV2Schema,
  legacyCompanionActionDecisionSchema,
]);
export type CompanionActionDecision = z.infer<typeof companionActionDecisionSchema>;

export function normalizeActionDecision(decision: CompanionActionDecision): CompanionActionDecisionV2 {
  if (decision.kind === 'PREPARE_ROADMAP') {
    if (decision.destination.kind === 'CREATE') {
      const goal = 'goal' in decision && typeof decision.goal === 'string' ? decision.goal : 'Lộ trình mới';
      return { kind: 'PREPARE_CREATE', goal };
    }
    if (decision.destination.kind === 'CLONE') {
      return { kind: 'PREPARE_CLONE', sourceRef: { kind: 'PUBLIC_ROADMAP', id: decision.destination.sourceRoadmapId } };
    }
    return { kind: 'PREPARE_APPEND', roadmapId: decision.destination.roadmapId, skillRoadmapId: decision.destination.skillRoadmapId };
  }
  return decision;
}

export const companionPrepareRoadmapToolArgsSchema = z.union([
  z.object({
    goal: boundedNonblank(COMPANION_BOUNDS.textChars),
    destination: z.object({ kind: z.literal('CREATE') }).strict(),
  }).strict(),
  z.object({
    goal: boundedNonblank(COMPANION_BOUNDS.textChars).optional(),
    sourceRoadmapId: catalogId.optional(),
    destination: z.object({ kind: z.literal('CLONE'), sourceRoadmapId: catalogId }).strict(),
  }).strict(),
  z.object({
    goal: boundedNonblank(COMPANION_BOUNDS.textChars).optional(),
    destination: z.object({ kind: z.literal('APPEND'), roadmapId: uuid, skillRoadmapId: catalogId }).strict(),
  }).strict(),
]);

export const companionClarifyToolArgsSchema = z.object({
  operation: z.enum(['CREATE', 'CLONE', 'APPEND', 'UNKNOWN']).optional(),
  message: boundedNonblank(1_000),
  unresolvedFields: z.array(boundedNonblank(80)).max(10).optional(),
}).strict();
export type CompanionClarifyToolArgs = z.infer<typeof companionClarifyToolArgsSchema>;

export const companionUnsupportedToolArgsSchema = z.object({
  attemptedOperation: z.enum(['UPDATE', 'REMOVE', 'OTHER']),
  message: boundedNonblank(1_000),
}).strict();
export type CompanionUnsupportedToolArgs = z.infer<typeof companionUnsupportedToolArgsSchema>;

export const companionActionOptionsSchema = z.object({
  ownedRoadmaps: z.array(z.object({ roadmapId: uuid, title: boundedNonblank(200), status: boundedNonblank(40), revision: positiveRevision }).strict()).max(20),
  publicSkills: z.array(z.object({ skillRoadmapId: catalogId, title: boundedNonblank(200), status: z.enum(['PREVIEW', 'SUPPORTED']) }).strict()).max(20),
  publicRoadmaps: z.array(z.object({ roadmapId: catalogId, title: boundedNonblank(200), status: z.enum(['PREVIEW', 'SUPPORTED']) }).strict()).max(20).optional(),
}).strict();
export type CompanionActionOptions = z.infer<typeof companionActionOptionsSchema>;

const companionAnswerCoreSchema = z.object({
  blocks: companionAnswerBlocksSchema,
  groundingStatus: companionGroundingStatusSchema,
  actionDecision: companionActionDecisionSchema.optional(),
}).strict().superRefine((answer, context) => {
  const hasGroundedBlock = answer.blocks.some((block) => block.evidence === 'GROUNDED');
  if (answer.groundingStatus === 'GROUNDED' && !hasGroundedBlock) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['blocks'], message: 'Grounded answer needs grounded evidence' });
  }
  if (answer.groundingStatus !== 'GROUNDED' && hasGroundedBlock) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['groundingStatus'], message: 'Only grounded answers may contain grounded blocks' });
  }
});

export const companionDraftAnswerSchema = companionAnswerCoreSchema;
export type CompanionDraftAnswer = z.infer<typeof companionDraftAnswerSchema>;

export const companionReadAnswerV1Schema = z.object({
  blocks: companionAnswerBlocksSchema,
  groundingStatus: z.literal('GROUNDED'),
}).strict().superRefine((answer, context) => {
  if (answer.blocks.some((block) => block.evidence !== 'GROUNDED')) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['blocks'], message: 'READ answers must be grounded' });
  }
});
export type CompanionReadAnswerV1 = z.infer<typeof companionReadAnswerV1Schema>;

const companionSourceCardFields = {
  title: boundedNonblank(200),
  href: z.string().min(1).max(2_048).refine(isSafeCompanionHref, 'Unsafe source link'),
  citationRefs: z.array(z.string().uuid()).min(1).max(COMPANION_BOUNDS.passages).refine((refs) => new Set(refs).size === refs.length),
};
export const companionSourceCardSchema = z.union([
  z.object({ itemId: catalogId, ...companionSourceCardFields }).strict(),
  z.object({ kind: z.enum(['ITEM', 'ROADMAP', 'SKILL', 'MY_ROADMAP', 'LESSON']), sourceId: z.string().regex(/^[a-z0-9][a-z0-9._:-]{1,159}$/u),
    ...companionSourceCardFields }).strict(),
]);
export type CompanionSourceCard = z.infer<typeof companionSourceCardSchema>;

export const companionRelatedResourceCardSchema = z.object({
  itemId: catalogId,
  resourceId: catalogId,
  title: boundedNonblank(200),
  href: z.string().min(1).max(2_048).refine(isSafeCompanionHref, 'Unsafe resource link'),
  kind: z.enum(['ARTICLE', 'VIDEO', 'TUTORIAL', 'DOCUMENTATION', 'COURSE']),
  language: boundedNonblank(80),
  level: boundedNonblank(80),
  access: z.enum(['FREE', 'PREMIUM']),
  reason: boundedNonblank(500),
}).strict();
export type CompanionRelatedResourceCard = z.infer<typeof companionRelatedResourceCardSchema>;

const roadmapSlug = z.string().regex(/^[a-z0-9][a-z0-9._-]{1,119}$/);
export const companionRelatedLearningCardSchema = z.object({
  kind: z.enum(['ROADMAP', 'SKILL']),
  roadmapId: catalogId,
  slug: roadmapSlug,
  title: boundedNonblank(200),
  href: z.string().max(130).regex(/^\/roadmaps\/[a-z0-9][a-z0-9._-]{1,119}$/),
  reason: boundedNonblank(500),
}).strict().superRefine((card, context) => {
  if (card.href !== `/roadmaps/${card.slug}`) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['href'], message: 'Roadmap link must match its canonical slug' });
  }
});
export type CompanionRelatedLearningCard = z.infer<typeof companionRelatedLearningCardSchema>;

function relatedResourceCardsAreUnique(cards: Array<{ resourceId: string; href: string }>): boolean {
  return new Set(cards.map((card) => card.resourceId)).size === cards.length
    && new Set(cards.map((card) => card.href)).size === cards.length;
}

function relatedLearningCardsAreUnique(cards: Array<{ roadmapId: string; href: string }>): boolean {
  return new Set(cards.map((card) => card.roadmapId)).size === cards.length
    && new Set(cards.map((card) => card.href)).size === cards.length;
}

export const companionAnswerSchema = z.object({
  blocks: companionAnswerBlocksSchema,
  supportingSources: z.array(companionSourceCardSchema).max(COMPANION_BOUNDS.supportingCards),
  relatedResources: z.array(companionRelatedResourceCardSchema).max(COMPANION_BOUNDS.relatedCards),
  relatedLearning: z.array(companionRelatedLearningCardSchema).max(COMPANION_BOUNDS.relatedCards).optional(),
  readView: companionReadViewV1Schema.optional(),
  modelNarrative: companionReadModelNarrativeV1Schema.optional(),
  groundingStatus: companionGroundingStatusSchema,
  actionDecision: companionActionDecisionSchema.optional(),
}).strict().superRefine((answer, context) => {
  const hasGroundedBlock = answer.blocks.some((block) => block.evidence === 'GROUNDED');
  if (answer.groundingStatus === 'GROUNDED' && (!hasGroundedBlock || answer.supportingSources.length === 0)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['supportingSources'], message: 'Grounded answers need grounded evidence cards' });
  }
  if (answer.groundingStatus !== 'GROUNDED' && (hasGroundedBlock || answer.supportingSources.length > 0)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['supportingSources'], message: 'Non-grounded answers cannot have supporting sources' });
  }
  if (answer.modelNarrative && (answer.groundingStatus !== 'GROUNDED'
    || answer.modelNarrative.blocks.some((block) => block.citationRefs.some((ref) => !answer.supportingSources
      .some((source) => source.citationRefs.includes(ref)))))) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['modelNarrative'], message: 'Model narrative must use current grounded answer citations' });
  }
  if (new Set(answer.supportingSources.map(companionSourceCardIdentity)).size !== answer.supportingSources.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['supportingSources'], message: 'Supporting source cards must be deduplicated' });
  }
  if (!relatedResourceCardsAreUnique(answer.relatedResources)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['relatedResources'], message: 'Related resources must have unique IDs and URLs' });
  }
  if (answer.relatedLearning && !relatedLearningCardsAreUnique(answer.relatedLearning)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['relatedLearning'], message: 'Related learning cards must have unique roadmap IDs and URLs' });
  }
  const answerRefs = new Set(answer.blocks.flatMap((block) => block.citationRefs));
  const cardRefs = new Set(answer.supportingSources.flatMap((source) => source.citationRefs));
  if (answerRefs.size !== cardRefs.size || [...answerRefs].some((ref) => !cardRefs.has(ref))) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['supportingSources'], message: 'Source cards must match answer citations' });
  }
});
export type CompanionAnswer = z.infer<typeof companionAnswerSchema>;

function companionSourceCardIdentity(source: CompanionSourceCard): string {
  return 'itemId' in source ? `ITEM:${source.itemId}` : `${source.kind}:${source.sourceId}`;
}

export const companionKnowledgePassageSchema = z.object({
  refId: uuid,
  target: z.union([
    z.object({ kind: z.literal('ITEM'), itemId: catalogId }).strict(),
    z.object({ kind: z.literal('CONTEXT'), ref: companionContextRefSchema, fingerprint: contentHash }).strict(),
  ]),
  locator: boundedNonblank(160),
  text: boundedText,
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  retrievedAt: isoDateTime,
  sourceIds: z.array(catalogId).min(1).max(20).refine((ids) => new Set(ids).size === ids.length).optional(),
  access: z.literal('PUBLIC'),
  providerUseEligible: z.literal(true),
}).strict().superRefine((passage, context) => {
  if (passage.target.kind === 'ITEM' && !passage.sourceIds?.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceIds'], message: 'Catalog Item passages require source lineage' });
  }
  if (passage.target.kind === 'CONTEXT' && passage.sourceIds !== undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceIds'], message: 'Context passages use a verified context lineage' });
  }
});
export type CompanionKnowledgePassage = z.infer<typeof companionKnowledgePassageSchema>;

export const companionRetrievalReasonSchema = z.enum(['MATCH', 'NO_MATCH', 'SOURCE_UNAVAILABLE']);
export const companionKnowledgeBundleSchema = z.object({
  query: boundedText,
  relatedResourceQuery: boundedText.optional(),
  passages: z.array(companionKnowledgePassageSchema).max(24),
  relatedResources: z.array(companionRelatedResourceCardSchema).max(COMPANION_BOUNDS.relatedCards),
  relatedLearning: z.array(companionRelatedLearningCardSchema).max(COMPANION_BOUNDS.relatedCards).optional(),
  retrievalReason: companionRetrievalReasonSchema,
}).strict().superRefine((bundle, context) => {
  if (new Set(bundle.passages.map((passage) => passage.refId)).size !== bundle.passages.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['passages'], message: 'Passage refs must be unique' });
  }
  if (bundle.retrievalReason === 'MATCH' && bundle.passages.length === 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['retrievalReason'], message: 'MATCH requires eligible passages' });
  }
  if (bundle.retrievalReason !== 'MATCH' && bundle.passages.length > 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['retrievalReason'], message: 'Eligible passages require MATCH' });
  }
  if (!relatedResourceCardsAreUnique(bundle.relatedResources)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['relatedResources'], message: 'Related resources must have unique IDs and URLs' });
  }
  if (bundle.relatedLearning && !relatedLearningCardsAreUnique(bundle.relatedLearning)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['relatedLearning'], message: 'Related learning cards must have unique roadmap IDs and URLs' });
  }
});
export type CompanionKnowledgeBundle = z.infer<typeof companionKnowledgeBundleSchema>;

export function hasValidCompanionAnswerReferences(
  answer: unknown,
  bundle: CompanionKnowledgeBundle | unknown,
): answer is CompanionDraftAnswer {
  const parsedAnswer = companionDraftAnswerSchema.safeParse(answer);
  const parsedBundle = companionKnowledgeBundleSchema.safeParse(bundle);
  if (!parsedAnswer.success || !parsedBundle.success) return false;
  const passagesByRef = new Map(parsedBundle.data.passages.map((passage) => [passage.refId, passage]));
  const refs = parsedAnswer.data.blocks.flatMap((block) => block.citationRefs);
  if (refs.some((ref) => {
    const passage = passagesByRef.get(ref);
    return !passage || passage.access !== 'PUBLIC' || !passage.providerUseEligible;
  })) return false;
  if (parsedAnswer.data.groundingStatus === 'GROUNDED') {
    const sources = new Set(refs.map((ref) => {
      const target = passagesByRef.get(ref)!.target;
      return target.kind === 'ITEM' ? `ITEM:${target.itemId}` : `CONTEXT:${JSON.stringify(target.ref)}`;
    }));
    return sources.size > 0 && sources.size <= COMPANION_BOUNDS.supportingCards;
  }
  return refs.length === 0;
}

export const companionConversationViewSchema = z.object({
  conversationId: uuid,
  engineVersion: z.enum(['LEGACY_V1', 'UNIFIED_V1']).optional(),
  workflowMode: z.enum(['CHAT', 'ROADMAP']).optional(),
  roadmapWorkflow: roadmapWorkflowV1Schema.optional(),
  revision: positiveRevision,
  status: companionConversationStatusSchema,
  consent: z.object({ profileVersion: boundedNonblank(120), termsVersion: boundedNonblank(120),
    scope: companionConsentScopeSchema,
    operatorConsent: z.object({ profileVersion: boundedNonblank(120), termsVersion: boundedNonblank(120) }).strict().optional(),
    expiresAt: z.string().datetime({ offset: true }) }).strict().optional(),
  turns: z.array(z.lazy(() => companionTurnViewSchema)).max(50),
  nextCursor: z.string().min(1).max(512).nullable(),
  attachmentPurgePending: z.boolean().optional(),
}).strict().superRefine((view, context) => {
  const sequences = view.turns.map((turn) => turn.sequence);
  if (new Set(sequences).size !== sequences.length || sequences.some((sequence, index) => index > 0 && sequence <= sequences[index - 1]!)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['turns'], message: 'Turns must have unique, increasing sequence numbers' });
  }
});
export type CompanionConversationView = z.infer<typeof companionConversationViewSchema>;

export const aiTurnAgentActivityStatusSchema = z.enum([
  'QUEUED',
  'RUNNING',
  'ACTIVE',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'UNKNOWN',
  'STALE',
  'EXPIRED',
  'REVOKED',
]);
export type AiTurnAgentActivityStatusV1 = z.infer<typeof aiTurnAgentActivityStatusSchema>;

export const aiTurnAgentActivityItemSchema = z.object({
  taskId: uuid,
  kind: z.enum(['KNOWLEDGE_ANALYST', 'STUDY_COACH']),
  status: aiTurnAgentActivityStatusSchema,
  goal: boundedText,
  sessionId: uuid.optional(),
  sessionStage: z.enum(['QUESTION', 'FEEDBACK', 'REVEALED', 'SUMMARY']).optional(),
  artifactId: uuid.optional(),
  artifactTitle: boundedNonblank(240).optional(),
  artifactSummary: boundedNonblank(2_000).optional(),
  handoffFromTaskId: uuid.optional(),
  followUpPlanned: z.boolean().optional(),
  startedAt: isoDateTime,
  updatedAt: isoDateTime,
  completedAt: isoDateTime.optional(),
}).strict();
export type AiTurnAgentActivityItemV1 = z.infer<typeof aiTurnAgentActivityItemSchema>;

export const aiTurnAgentActivitySchema = z.object({
  overallStatus: z.enum(['RUNNING', 'HANDING_OFF', 'COMPLETED', 'FAILED', 'CANCELLED']),
  agents: z.array(aiTurnAgentActivityItemSchema).min(1).max(4),
}).strict();
export type AiTurnAgentActivityV1 = z.infer<typeof aiTurnAgentActivitySchema>;

export const companionClarificationStatusSchema = z.enum([
  'OPEN', 'RESPONDED', 'PROCESSING', 'RESOLVED', 'FAILED', 'CANCELLED', 'UNKNOWN', 'SUPERSEDED', 'EXPIRED',
]);
export const companionClarificationViewSchema = z.object({
  rootTurnId: uuid,
  questionTurnId: uuid,
  revision: positiveRevision,
  field: companionClarificationFieldSchema,
  question: boundedNonblank(2_000),
  options: z.array(z.object({ id: uuid, label: boundedNonblank(200) }).strict()).max(1),
  status: companionClarificationStatusSchema,
  expiresAt: isoDateTime,
  responseTurnId: uuid.optional(),
}).strict();
export type CompanionClarificationView = z.infer<typeof companionClarificationViewSchema>;

export const companionTurnViewSchema = z.object({
  turnId: uuid,
  sequence: positiveRevision,
  status: companionTurnStatusSchema,
  revision: positiveRevision,
  createdAt: isoDateTime,
  inputText: boundedText.optional(),
  result: companionAnswerSchema.optional(),
  actionDecision: companionActionDecisionSchema.optional(),
  clarification: companionClarificationViewSchema.optional(),
  answerOrigin: z.enum(['GEMINI', 'OPENROUTER', 'GROQ', 'DEEPSEEK', 'VIBI', 'OPENAI_COMPATIBLE', 'LOCAL', 'UNKNOWN', 'SCRIPTED']).optional(),
  answerPurpose: z.enum(['CATALOG_LOOKUP', 'PERSONAL_ROADMAP_READ']).optional(),
  reason: boundedNonblank(120).optional(),
  truncated: z.boolean().optional(),
  mode: z.enum(['CHAT', 'PRACTICE']).optional(),
  contextSummary: z.array(z.object({ ref: companionContextRefSchema, title: boundedNonblank(200), providerDisposition: companionProviderDispositionSchema }).strict()).max(COMPANION_BOUNDS.contextRefs).optional(),
  practice: z.lazy(() => companionPracticeViewSchema).optional(),
  actionRef: z.object({
    kind: z.literal('ROADMAP'),
    taskId: uuid,
  }).strict().optional(),
  pendingAction: aiPendingActionV1Schema.optional(),
  harness: aiHarnessProjectionSchema.optional(),
  agentActivity: aiTurnAgentActivitySchema.nullable().optional(),
  actionRecovery: z.object({
    turnId: uuid,
    requestId: uuid,
    phase: z.enum(['PREPARED', 'BOUND']),
    reviewedGoal: boundedNonblank(COMPANION_BOUNDS.textChars),
    taskId: uuid.optional(),
    recoveryAvailable: z.boolean(),
    expectedRevision: positiveRevision.optional(),
    operatorConsent: z.object({
      termsVersion: z.string().trim().min(1).max(100),
      profileVersion: z.string().trim().min(1).max(100),
      accepted: z.literal(true),
    }).strict().optional(),
  }).strict().optional(),
  composition: companionCompositionProgressV1Schema.optional(),
  compositionRef: companionCompositionRefV1Schema.optional(),
  researchUse: z.array(researchUseV1Schema).max(3).optional(),
  researchDelegationRef: researchDelegationRefV1Schema.optional(),
  presentation: companionTurnPresentationV1Schema.optional(),
  imageRefs: z.array(z.object({
    attachmentId: uuid,
    filename: boundedNonblank(120).optional(),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
    size: z.number().int().min(1).max(5242880).optional(),
  }).strict()).max(1).optional(),
}).strict();
export type CompanionTurnView = z.infer<typeof companionTurnViewSchema>;

export const companionAttachmentMimeTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type CompanionAttachmentMimeType = typeof companionAttachmentMimeTypes[number];

export const initCompanionAttachmentRequestSchema = z.object({
  requestId: uuid,
  filename: boundedNonblank(120),
  mimeType: z.enum(companionAttachmentMimeTypes),
  size: z.number().int().min(1).max(5242880),
  consent: consentSchema,
}).strict();
export type InitCompanionAttachmentRequest = z.infer<typeof initCompanionAttachmentRequestSchema>;

export const initCompanionAttachmentResponseSchema = z.object({
  attachmentId: uuid,
  status: z.literal('ALLOCATED'),
  uploadPath: boundedNonblank(256),
  expiresAt: isoDateTime,
}).strict();
export type InitCompanionAttachmentResponse = z.infer<typeof initCompanionAttachmentResponseSchema>;

export const completeCompanionAttachmentRequestSchema = z.object({
  requestId: uuid,
}).strict();
export type CompleteCompanionAttachmentRequest = z.infer<typeof completeCompanionAttachmentRequestSchema>;

export const companionAttachmentViewSchema = z.object({
  attachmentId: uuid,
  status: z.enum(['ALLOCATED', 'READY', 'FAILED', 'EXPIRED', 'REVOKED', 'PURGED']),
  mimeType: z.enum(companionAttachmentMimeTypes),
  size: z.number().int().min(1).max(5242880),
  width: z.number().int().min(1).max(8192).optional(),
  height: z.number().int().min(1).max(8192).optional(),
  expiresAt: isoDateTime,
}).strict();
export type CompanionAttachmentView = z.infer<typeof companionAttachmentViewSchema>;

const companionPracticeQuestionViewSchema = z.object({
  id: uuid,
  kind: z.enum(['MCQ', 'SHORT_ANSWER']),
  prompt: boundedNonblank(800),
  options: z.array(z.object({ id: uuid, text: boundedNonblank(300) }).strict()).length(4).optional(),
  revealedStage: z.enum(['QUESTION', 'HINT', 'EXPLANATION']),
  hint: boundedNonblank(500).optional(),
  answer: boundedNonblank(1_000).optional(),
  explanation: boundedNonblank(1_500).optional(),
  citationRefs: z.array(uuid).max(COMPANION_BOUNDS.passages),
}).strict().superRefine((question, context) => {
  if ((question.kind === 'MCQ') !== !!question.options) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['options'], message: 'Options are required only for MCQ questions' });
  }
  if (question.revealedStage === 'QUESTION' && (question.hint !== undefined || question.answer !== undefined || question.explanation !== undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['revealedStage'], message: 'Unrevealed practice fields must not be projected' });
  }
  if (question.revealedStage === 'HINT' && (question.hint === undefined || question.answer !== undefined || question.explanation !== undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['revealedStage'], message: 'Hint stage may reveal only the hint' });
  }
  if (question.revealedStage === 'EXPLANATION' && (question.hint === undefined || question.answer === undefined || question.explanation === undefined)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['revealedStage'], message: 'Explanation stage requires its revealed fields' });
  }
});
export const companionPracticeViewSchema = z.object({
  questions: z.array(companionPracticeQuestionViewSchema).min(1).max(5),
  requestedCount: z.number().int().min(1).max(5),
  actualCount: z.number().int().min(1).max(5),
  label: z.literal('Luyện tập AI — không phải đánh giá chính thức'),
}).strict().superRefine((view, context) => {
  if (view.questions.length !== view.actualCount || view.actualCount > view.requestedCount) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['actualCount'], message: 'Practice counts must match projected questions' });
  }
  const totalChars = view.questions.reduce((total, question) => total + question.prompt.length
    + (question.options?.reduce((sum, option) => sum + option.text.length, 0) ?? 0)
    + (question.hint?.length ?? 0) + (question.answer?.length ?? 0) + (question.explanation?.length ?? 0), 0);
  if (totalChars > COMPANION_BOUNDS.answerChars) context.addIssue({ code: z.ZodIssueCode.custom, path: ['questions'], message: 'Practice output exceeds character limit' });
});
export type CompanionPracticeView = z.infer<typeof companionPracticeViewSchema>;

const companionBoundsSchema = z.object({
  textChars: z.literal(COMPANION_BOUNDS.textChars),
  requestBytes: z.literal(COMPANION_BOUNDS.requestBytes),
  answerChars: z.literal(COMPANION_BOUNDS.answerChars),
  answerTokens: z.literal(COMPANION_BOUNDS.answerTokens),
  historyMessages: z.literal(COMPANION_BOUNDS.historyMessages),
  inputTokens: z.literal(COMPANION_BOUNDS.inputTokens),
  passages: z.literal(COMPANION_BOUNDS.passages),
  contextRefs: z.literal(COMPANION_BOUNDS.contextRefs).default(COMPANION_BOUNDS.contextRefs),
  supportingCards: z.literal(COMPANION_BOUNDS.supportingCards),
  relatedCards: z.literal(COMPANION_BOUNDS.relatedCards),
  turnTimeoutMs: z.literal(COMPANION_BOUNDS.turnTimeoutMs),
  retrievalTimeoutMs: z.literal(COMPANION_BOUNDS.retrievalTimeoutMs),
  turnsPerActorDay: z.null(),
  turnsPerProfileDay: z.null(),
  payloadRetentionDays: z.literal(COMPANION_BOUNDS.payloadRetentionDays),
  metadataRetentionDays: z.literal(COMPANION_BOUNDS.metadataRetentionDays),
}).strict();

export const companionAccountConsentSchema = z.object({
  accepted: z.boolean(),
  termsVersion: z.string().trim().min(1).max(100).nullable(),
  profileVersion: z.string().trim().min(1).max(100).nullable(),
  acceptedAt: z.string().datetime().nullable(),
  revokedAt: z.string().datetime().nullable(),
}).strict().superRefine((consent, context) => {
  if (consent.accepted && (!consent.termsVersion || !consent.profileVersion || !consent.acceptedAt || consent.revokedAt)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['accepted'], message: 'Accepted account consent requires current policy versions and no revocation.' });
  }
});

export const acceptCompanionAccountConsentRequestSchema = z.object({
  termsVersion: boundedNonblank(100),
  profileVersion: boundedNonblank(100),
  accepted: z.literal(true),
}).strict();

export const companionCapabilitiesSchema = z.object({
  enabled: z.boolean(),
  unifiedEnabled: z.boolean().optional(),
  unifiedConsentProfile: z.object({
    termsVersion: boundedNonblank(100),
    profileVersion: boundedNonblank(100),
    disclosure: boundedNonblank(2_000),
    consentSummary: boundedNonblank(500).optional(),
    disclosureSections: z.array(z.object({
      slot: boundedNonblank(60),
      providerId: boundedNonblank(80),
      modelId: boundedNonblank(120),
      disclosure: boundedNonblank(600),
      region: boundedNonblank(120),
      retention: boundedNonblank(240),
    }).strict()).max(12).optional(),
  }).strict().optional(),
  mode: z.enum(['OFF', 'READ_ONLY']),
  reason: z.enum(['OFF', 'POLICY_NOT_APPROVED', 'CONFIG_MISSING', 'DEPENDENCY_UNAVAILABLE', 'READY']),
  availabilityState: agentAvailabilityStateSchema.optional(),
  availabilityReason: z.string().trim().min(1).max(120).optional(),
  createAuthorized: z.boolean().optional(),
  developmentPreview: z.boolean().optional(),
  termsVersion: z.string().trim().min(1).max(100).nullable(),
  profileVersion: z.string().trim().min(1).max(100).nullable(),
  accountConsent: companionAccountConsentSchema.optional(),
  backupConsentProfile: backupConsentProfileSchema.optional(),
  features: z.object({
    history: z.boolean(),
    actions: z.boolean(),
    context: z.boolean(),
    practice: z.boolean(),
    images: z.boolean(),
    memory: z.boolean(),
  }).strict(),
  contextPolicy: z.object({
    maxRefs: z.literal(3),
    lanes: z.object({ public: z.boolean(), ownedRoadmap: z.boolean(), enrolledLesson: z.boolean() }).strict(),
    policyVersion: boundedNonblank(100),
  }).strict().optional(),
  practicePolicy: z.object({
    maxQuestions: z.literal(5),
    modes: z.array(z.enum(['MCQ', 'SHORT_ANSWER'])).min(1).max(2),
    generalEnabled: z.boolean(),
    contextualEnabled: z.boolean(),
    policyVersion: boundedNonblank(100),
  }).strict().optional(),
  imagePolicy: z.object({
    enabled: z.boolean(),
    termsVersion: boundedNonblank(100),
    profileVersion: boundedNonblank(100),
    maxImages: z.literal(1),
    maxBytes: z.literal(5242880),
    maxPixels: z.literal(20000000),
    maxDimension: z.literal(8192),
    payloadTtlSeconds: z.literal(86400),
  }).strict().optional(),
  bounds: companionBoundsSchema,
}).strict().superRefine((capabilities, context) => {
  if (capabilities.enabled !== (capabilities.mode === 'READ_ONLY')) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['mode'], message: 'Mode must match enabled state' });
  }
  if (capabilities.enabled && capabilities.reason !== 'READY') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['reason'], message: 'Enabled capabilities require READY' });
  }
  if (!capabilities.enabled && capabilities.reason === 'READY') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['reason'], message: 'READY capabilities must be enabled' });
  }
  const unifiedMemory = capabilities.unifiedEnabled && capabilities.unifiedConsentProfile;
  if (!capabilities.enabled && Object.entries(capabilities.features).some(([feature, available]) =>
    available && feature !== 'history' && !(feature === 'memory' && unifiedMemory))) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['features'], message: 'Disabled capabilities cannot expose enabled features' });
  }
});
export type CompanionAccountConsent = z.infer<typeof companionAccountConsentSchema>;
export type AcceptCompanionAccountConsentRequest = z.infer<typeof acceptCompanionAccountConsentRequestSchema>;
export type CompanionCapabilities = z.infer<typeof companionCapabilitiesSchema>;

export const companionResearchContextItemSchema = z.object({
  childTaskId: uuid,
  resultHash: contentHash,
  workflowEpoch: positiveRevision,
  disposition: z.enum(['ANSWER', 'CLARIFY', 'PARTIAL']),
  summary: boundedNonblank(1_500),
  findings: z.array(z.object({
    findingId: boundedNonblank(120),
    claim: boundedNonblank(600),
    status: z.enum(['SUPPORTED', 'CONFLICTING']),
    scopeOrVersion: boundedNonblank(200),
  }).strict()).max(8),
  blueprintSummary: boundedNonblank(1_500).optional(),
}).strict();
export type CompanionResearchContextItem = z.infer<typeof companionResearchContextItemSchema>;

export const companionGenerationInputSchema = z.object({
  approvedProfile: z.object({ id: catalogId, version: z.string().trim().min(1).max(100) }).strict(),
  query: boundedText,
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), text: boundedText }).strict()).max(COMPANION_BOUNDS.historyMessages),
  passages: z.array(companionKnowledgePassageSchema).max(COMPANION_BOUNDS.passages),
  retrievalReason: companionRetrievalReasonSchema,
  actionOptions: companionActionOptionsSchema.optional(),
  readView: companionReadViewV1Schema.optional(),
  researchContext: z.array(companionResearchContextItemSchema).max(3).optional(),
  researchAdvisorUnavailable: z.literal(true).optional(),
  delegationOptions: z.object({
    enabled: z.literal(true),
    availableCapabilities: z.array(z.literal('research.advisor')).min(1).max(1),
    observedContextRefs: z.array(z.object({
      id: z.string().trim().min(1).max(120),
      type: z.enum(['PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM', 'MY_ROADMAP', 'USER_CLARIFICATION']),
      title: boundedNonblank(200),
    }).strict()).max(12).optional(),
  }).strict().optional(),
}).strict().superRefine((input, context) => {
  if (input.retrievalReason === 'MATCH' && input.passages.length === 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['retrievalReason'], message: 'MATCH requires eligible passages' });
  }
  if (input.retrievalReason !== 'MATCH' && input.passages.length > 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['retrievalReason'], message: 'Eligible passages require MATCH' });
  }
});
export type CompanionGenerationInput = z.infer<typeof companionGenerationInputSchema>;

export const companionGenerationResultSchema = z.object({
  answer: companionDraftAnswerSchema,
  actionDecision: companionActionDecisionSchema.default({ kind: 'CHAT' }),
  researchUseSelection: researchUseSelectionV1Schema.optional(),
  truncated: z.boolean().optional(),
  usage: z.object({
    inputTokens: z.number().int().min(0).max(COMPANION_BOUNDS.inputTokens),
    outputTokens: z.number().int().min(0).max(COMPANION_BOUNDS.answerTokens),
  }).strict(),
  dispatch: z.object({
    provider: boundedNonblank(40),
    model: boundedNonblank(120),
    state: z.enum(['NOT_SENT', 'SENT', 'UNKNOWN']),
  }).strict(),
}).strict();
export type CompanionGenerationResult = z.infer<typeof companionGenerationResultSchema>;

function isSafeCompanionHref(value: string): boolean {
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) {
    try {
      return new URL(value, 'https://nexedu.invalid').origin === 'https://nexedu.invalid';
    } catch {
      return false;
    }
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export const revealCompanionPracticeRequestSchema = requestBody(z.object({
  requestId: uuid, expectedRevision: positiveRevision, questionId: uuid, stage: z.enum(['HINT', 'EXPLANATION']),
}).strict());
export type RevealCompanionPracticeRequest = z.infer<typeof revealCompanionPracticeRequestSchema>;
