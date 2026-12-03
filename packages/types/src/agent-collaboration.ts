import { z } from 'zod';
import {
  RESEARCH_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V1,
  researchFindingSchema,
  researchHandoffStatusSchema,
  researchProvenanceModeSchema,
  researchSourceSummarySchema,
  researchTaskStatusSchema,
  researchViewV1Schema,
} from './learning-research.js';
import { researchReportAssertionV1Schema } from './research-report-document.js';

const uuid = z.string().uuid();
const sha256 = z.string().regex(/^[a-f0-9]{64}$/u);
const isoDateTime = z.string().datetime({ offset: true });
const positiveRevision = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const safeRef = z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/u);
const safeVersion = z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:@[a-f0-9]{32})?$/u);
const boundedNonblank = (max: number) => z.string().trim().min(1).max(max);

export const AGENT_COLLABORATION_BOUNDS = {
  maxFocusQuestions: 8,
  maxFocusQuestionChars: 500,
  maxContextRefs: 12,
  maxContextPacketBytes: 32 * 1024,
  maxContextPacketTokens: 6_000,
  maxKnowledgePacketBytes: 24 * 1024,
  maxKnowledgePacketTokens: 4_000,
  maxSummaryChars: 1_600,
  maxExcerpts: 4,
  maxExcerptChars: 800,
  maxCanonicalAssertionsInPacket: 12,
  maxDisplayTitleChars: 160,
  maxDelegationListPageSize: 20,
  proposalConsentWindowMs: 15 * 60 * 1000,
} as const;

/** Tool argument schema projected to providers for delegate_research@1 (no authority fields). */
export const delegateResearchToolArgsV1Schema = z.object({
  goal: boundedNonblank(RESEARCH_BOUNDS.maxGoalLength),
  deliverable: z.literal('TECH_RESEARCH_REPORT').default('TECH_RESEARCH_REPORT'),
  language: z.enum(['vi', 'en']),
  focusQuestions: z.array(boundedNonblank(AGENT_COLLABORATION_BOUNDS.maxFocusQuestionChars))
    .max(AGENT_COLLABORATION_BOUNDS.maxFocusQuestions)
    .default([]),
  contextRefIds: z.array(safeRef)
    .max(AGENT_COLLABORATION_BOUNDS.maxContextRefs)
    .refine((ids) => new Set(ids).size === ids.length, 'contextRefIds must be distinct')
    .default([]),
}).strict();
export type DelegateResearchToolArgsV1 = z.infer<typeof delegateResearchToolArgsV1Schema>;

/** Typed supervisor delegation decision produced by Copilot model + validated by server. */
export const delegationDecisionV1Schema = z.object({
  kind: z.literal('DELEGATE_RESEARCH'),
  capability: z.literal('research.advisor'),
  capabilityVersion: z.literal(1),
  goal: boundedNonblank(RESEARCH_BOUNDS.maxGoalLength),
  deliverable: z.literal('TECH_RESEARCH_REPORT'),
  language: z.enum(['vi', 'en']),
  focusQuestions: z.array(boundedNonblank(AGENT_COLLABORATION_BOUNDS.maxFocusQuestionChars))
    .max(AGENT_COLLABORATION_BOUNDS.maxFocusQuestions),
  contextRefIds: z.array(safeRef)
    .max(AGENT_COLLABORATION_BOUNDS.maxContextRefs)
    .refine((ids) => new Set(ids).size === ids.length, 'contextRefIds must be distinct'),
}).strict();
export type DelegationDecisionV1 = z.infer<typeof delegationDecisionV1Schema>;

export const trustedDelegationOriginSchema = z.object({
  ownerId: boundedNonblank(160),
  conversationId: uuid,
  originTurnId: uuid,
  originRequestId: uuid,
  originRevision: positiveRevision,
  decisionOrdinal: z.literal(0),
  traceId: boundedNonblank(128),
}).strict();
export type TrustedDelegationOrigin = z.infer<typeof trustedDelegationOriginSchema>;

export const delegationObservationV1Schema = z.object({
  version: z.literal(1),
  delegationId: uuid,
  revision: positiveRevision,
  disposition: z.enum(['AWAITING_CONSENT', 'ACCEPTED', 'REJECTED']),
  researchTaskId: uuid.nullable(),
  safeReason: boundedNonblank(160).nullable(),
}).strict();
export type DelegationObservationV1 = z.infer<typeof delegationObservationV1Schema>;

export const researchDelegationRefV1Schema = z.object({
  delegationId: uuid,
}).strict();
export type ResearchDelegationRefV1 = z.infer<typeof researchDelegationRefV1Schema>;

export const researchDelegationStateSchema = z.enum([
  'PROPOSED',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
  'REVOKED',
]);
export type ResearchDelegationState = z.infer<typeof researchDelegationStateSchema>;

export const researchContextConstraintV1Schema = z.object({
  text: boundedNonblank(400),
  basis: z.enum(['USER_PROVIDED', 'ADVISOR_ASSUMPTION']),
}).strict();
export type ResearchContextConstraintV1 = z.infer<typeof researchContextConstraintV1Schema>;

export const researchSelectedContextRefV1Schema = z.object({
  id: safeRef,
  type: z.enum(['PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM', 'MY_ROADMAP', 'USER_CLARIFICATION']),
  title: boundedNonblank(200),
  revisionOrFingerprint: z.union([positiveRevision, sha256]),
  fetchedAt: isoDateTime,
  rightsRef: safeRef,
  exportClass: z.enum(['PUBLIC_CATALOG', 'OWNER_SCOPED_EXPORTABLE', 'USER_INPUT']),
  sourceLocator: boundedNonblank(240),
  excerpt: boundedNonblank(2_000),
}).strict();
export type ResearchSelectedContextRefV1 = z.infer<typeof researchSelectedContextRefV1Schema>;

export const researchContextOmissionV1Schema = z.object({
  category: z.enum(['HISTORY', 'PRIVATE_CONTEXT', 'LESSON_ATTACHMENT', 'UNOBSERVED_REF', 'TRUNCATED_EXCERPT', 'EXPORT_DENIED']),
  reason: boundedNonblank(240),
}).strict();
export type ResearchContextOmissionV1 = z.infer<typeof researchContextOmissionV1Schema>;

export const researchContextExportBindingV1Schema = z.object({
  purpose: z.literal('research-text'),
  profileVersion: safeVersion,
  termsVersion: safeRef,
  sourcePolicyVersion: safeRef,
  allowedSourceKinds: z.array(z.enum(['EXTERNAL', 'NEXEDU_PUBLIC'])).min(1).max(2),
  consentHash: sha256,
}).strict();
export type ResearchContextExportBindingV1 = z.infer<typeof researchContextExportBindingV1Schema>;

export const researchContextPacketV1Schema = z.object({
  version: z.literal(1),
  packetHash: sha256,
  goal: boundedNonblank(RESEARCH_BOUNDS.maxGoalLength),
  deliverable: z.literal('TECH_RESEARCH_REPORT'),
  language: z.enum(['vi', 'en']),
  focusQuestions: z.array(boundedNonblank(AGENT_COLLABORATION_BOUNDS.maxFocusQuestionChars))
    .max(AGENT_COLLABORATION_BOUNDS.maxFocusQuestions),
  seedUrls: z.array(z.string().url().max(2_048)).max(RESEARCH_BOUNDS.maxSeeds).optional(),
  constraints: z.array(researchContextConstraintV1Schema).max(12),
  selectedContext: z.array(researchSelectedContextRefV1Schema)
    .max(AGENT_COLLABORATION_BOUNDS.maxContextRefs),
  omissions: z.array(researchContextOmissionV1Schema).max(16),
  exportBinding: researchContextExportBindingV1Schema,
  estimatedTokens: z.number().int().nonnegative().max(AGENT_COLLABORATION_BOUNDS.maxContextPacketTokens),
}).strict().superRefine((packet, ctx) => {
  const bytes = new TextEncoder().encode(JSON.stringify(packet)).byteLength;
  if (bytes > AGENT_COLLABORATION_BOUNDS.maxContextPacketBytes) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `ResearchContextPacketV1 exceeds ${AGENT_COLLABORATION_BOUNDS.maxContextPacketBytes} bytes`,
    });
  }
  const refIds = packet.selectedContext.map((r) => r.id);
  if (new Set(refIds).size !== refIds.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['selectedContext'],
      message: 'selectedContext ref ids must be unique',
    });
  }
});
export type ResearchContextPacketV1 = z.infer<typeof researchContextPacketV1Schema>;

export const researchExecutionStateSchema = z.enum(['ACTIVE', 'WAIT_CAPACITY', 'RECOVERING', 'TERMINAL']);
export type ResearchExecutionState = z.infer<typeof researchExecutionStateSchema>;

export const researchDisplayStateSchema = z.enum([
  'QUEUED',
  'RUNNING',
  'WAIT_CAPACITY',
  'CHECKING_OUTCOME',
  'COMPLETED',
  'PARTIAL',
  'CANCELLED',
  'EXPIRED',
  'FAILED',
]);
export type ResearchDisplayState = z.infer<typeof researchDisplayStateSchema>;

export const researchTaskSummaryV1Schema = z.object({
  id: uuid,
  conversationId: uuid.nullable(),
  originTurnId: uuid.nullable(),
  displayTitle: boundedNonblank(AGENT_COLLABORATION_BOUNDS.maxDisplayTitleChars),
  delegationId: uuid.nullable(),
  revision: positiveRevision,
  workflowEpoch: positiveRevision,
  status: researchTaskStatusSchema,
  executionState: researchExecutionStateSchema,
  displayState: researchDisplayStateSchema,
  deliveryState: researchHandoffStatusSchema,
  payloadExpiresAt: isoDateTime,
  reportAvailable: z.boolean(),
  acceptedAt: isoDateTime,
  updatedAt: isoDateTime,
  canCancel: z.boolean(),
  safeMessageCode: boundedNonblank(80),
}).strict();
export type ResearchTaskSummaryV1 = z.infer<typeof researchTaskSummaryV1Schema>;

export const researchDelegationConsentPreviewV1Schema = z.object({
  purpose: z.literal('research-text'),
  profileVersion: safeVersion,
  termsVersion: safeRef,
  disclosure: boundedNonblank(600),
  payloadRetentionDays: z.number().int().positive().max(30),
  metadataRetentionDays: z.number().int().positive().max(90),
}).strict();
export type ResearchDelegationConsentPreviewV1 = z.infer<typeof researchDelegationConsentPreviewV1Schema>;

export const researchDelegationViewV1Schema = z.object({
  id: uuid,
  conversationId: uuid,
  originTurnId: uuid,
  capability: z.literal('research.advisor'),
  capabilityVersion: z.literal(1),
  proposalRevision: positiveRevision,
  revision: positiveRevision,
  state: researchDelegationStateSchema,
  proposalHash: sha256,
  packetHash: sha256,
  brief: z.object({
    goal: boundedNonblank(RESEARCH_BOUNDS.maxGoalLength),
    deliverable: z.literal('TECH_RESEARCH_REPORT'),
    language: z.enum(['vi', 'en']),
    focusQuestions: z.array(boundedNonblank(AGENT_COLLABORATION_BOUNDS.maxFocusQuestionChars))
      .max(AGENT_COLLABORATION_BOUNDS.maxFocusQuestions),
    constraints: z.array(researchContextConstraintV1Schema).max(12),
    selectedContext: z.array(researchSelectedContextRefV1Schema).max(AGENT_COLLABORATION_BOUNDS.maxContextRefs),
    omissions: z.array(researchContextOmissionV1Schema).max(16),
  }).strict().nullable(),
  consentPreview: researchDelegationConsentPreviewV1Schema.nullable(),
  researchTaskId: uuid.nullable(),
  taskSummary: researchTaskSummaryV1Schema.nullable(),
  createdAt: isoDateTime,
  expiresAt: isoDateTime,
  payloadExpiresAt: isoDateTime,
  payloadExpired: z.boolean(),
}).strict();
export type ResearchDelegationViewV1 = z.infer<typeof researchDelegationViewV1Schema>;

export const acceptResearchDelegationResultV1Schema = z.object({
  delegation: researchDelegationViewV1Schema,
  task: researchViewV1Schema,
}).strict();
export type AcceptResearchDelegationResultV1 = z.infer<typeof acceptResearchDelegationResultV1Schema>;

export const researchDelegationListV1Schema = z.object({
  items: z.array(researchDelegationViewV1Schema).max(AGENT_COLLABORATION_BOUNDS.maxDelegationListPageSize),
  nextCursor: z.string().min(1).max(512).nullable(),
}).strict();
export type ResearchDelegationListV1 = z.infer<typeof researchDelegationListV1Schema>;

export const acceptResearchDelegationV1Schema = z.object({
  version: z.literal(1),
  requestId: uuid,
  expectedRevision: positiveRevision,
  proposalHash: sha256,
  consent: z.object({
    accepted: z.literal(true),
    purpose: z.literal('research-text'),
    profileVersion: safeVersion,
    termsVersion: safeRef,
    packetHash: sha256,
  }).strict(),
}).strict();
export type AcceptResearchDelegationV1 = z.infer<typeof acceptResearchDelegationV1Schema>;

export const declineResearchDelegationV1Schema = z.object({
  requestId: uuid,
  expectedRevision: positiveRevision,
  proposalHash: sha256,
}).strict();
export type DeclineResearchDelegationV1 = z.infer<typeof declineResearchDelegationV1Schema>;

export const researchArtifactRepresentationV1Schema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('TEXT_REPORT'),
    contentVersion: z.literal(1).optional(),
    reportTextHash: sha256,
  }).strict(),
  z.object({
    kind: z.literal('CANONICAL_DOCUMENT'),
  }).strict(),
  z.object({
    kind: z.literal('LEGACY_RESULT'),
  }).strict(),
]);
export type ResearchArtifactRepresentationV1 = z.infer<typeof researchArtifactRepresentationV1Schema>;

export const researchArtifactRefV1Schema = z.object({
  version: z.literal(1),
  taskId: uuid,
  workflowEpoch: positiveRevision,
  resultHash: sha256,
  resultSchema: z.literal('ResearchResultV1'),
  createdAt: isoDateTime,
  payloadExpiresAt: isoDateTime,
  representation: researchArtifactRepresentationV1Schema,
}).strict();
export type ResearchArtifactRefV1 = z.infer<typeof researchArtifactRefV1Schema>;

export const researchSelectionV1Schema = z.object({
  purpose: z.literal('UC1_COMPLETION'),
}).strict();
export type ResearchSelectionV1 = z.infer<typeof researchSelectionV1Schema>;

export const researchTextExcerptV1Schema = z.object({
  excerptId: safeRef,
  startUtf16: z.number().int().nonnegative(),
  endUtf16: z.number().int().positive(),
  text: boundedNonblank(AGENT_COLLABORATION_BOUNDS.maxExcerptChars),
  citationNumbers: z.array(z.number().int().positive().max(RESEARCH_QUALITY_BOUNDS_V1.maxSources))
    .max(RESEARCH_QUALITY_BOUNDS_V1.maxSources)
    .refine((nums) => new Set(nums).size === nums.length, 'citationNumbers must be unique'),
}).strict().superRefine((excerpt, ctx) => {
  if (excerpt.endUtf16 <= excerpt.startUtf16) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endUtf16'],
      message: 'endUtf16 must be strictly greater than startUtf16',
    });
  }
});
export type ResearchTextExcerptV1 = z.infer<typeof researchTextExcerptV1Schema>;

export const researchKnowledgeSourceV1Schema = z.object({
  number: z.number().int().positive().max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
  source: researchSourceSummarySchema,
  contentHash: sha256.nullable(),
  rightsExpiry: isoDateTime.nullable(),
  stale: z.boolean(),
}).strict();
export type ResearchKnowledgeSourceV1 = z.infer<typeof researchKnowledgeSourceV1Schema>;

export const researchKnowledgeContentV1Schema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('TEXT_REPORT'),
    summaryText: boundedNonblank(AGENT_COLLABORATION_BOUNDS.maxSummaryChars),
    excerpts: z.array(researchTextExcerptV1Schema).max(AGENT_COLLABORATION_BOUNDS.maxExcerpts),
    omittedContent: z.boolean(),
  }).strict(),
  z.object({
    kind: z.literal('REPORT_DOCUMENT'),
    assertions: z.array(researchReportAssertionV1Schema).max(AGENT_COLLABORATION_BOUNDS.maxCanonicalAssertionsInPacket),
    omittedAssertionIds: z.array(safeRef).max(80),
  }).strict(),
  z.object({
    kind: z.literal('LEGACY'),
    findings: z.array(researchFindingSchema).max(RESEARCH_BOUNDS.maxFindings),
    omittedFindingIds: z.array(safeRef).max(RESEARCH_BOUNDS.maxFindings),
  }).strict(),
]);
export type ResearchKnowledgeContentV1 = z.infer<typeof researchKnowledgeContentV1Schema>;

export const researchKnowledgePacketV1Schema = z.object({
  version: z.literal(1),
  purpose: z.literal('UC1_COMPLETION'),
  artifact: researchArtifactRefV1Schema,
  content: researchKnowledgeContentV1Schema,
  sources: z.array(researchKnowledgeSourceV1Schema).max(RESEARCH_QUALITY_BOUNDS_V1.maxSources),
  provenanceMode: researchProvenanceModeSchema.nullable(),
  limitations: z.array(z.string().trim().min(1).max(500)).max(8),
  asOf: isoDateTime,
}).strict().superRefine((packet, ctx) => {
  const bytes = new TextEncoder().encode(JSON.stringify(packet)).byteLength;
  if (bytes > AGENT_COLLABORATION_BOUNDS.maxKnowledgePacketBytes) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `ResearchKnowledgePacketV1 exceeds ${AGENT_COLLABORATION_BOUNDS.maxKnowledgePacketBytes} bytes`,
    });
  }
  const sourceNumbers = new Set<number>();
  let prevNum = 0;
  for (let i = 0; i < packet.sources.length; i++) {
    const num = packet.sources[i]!.number;
    if (sourceNumbers.has(num) || num <= prevNum) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sources', i, 'number'],
        message: 'Sources must have strictly ascending unique original citation numbers',
      });
    }
    sourceNumbers.add(num);
    prevNum = num;
  }
  if (packet.content.kind === 'TEXT_REPORT') {
    if (packet.artifact.representation.kind !== 'TEXT_REPORT') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['content', 'kind'],
        message: 'TEXT_REPORT content requires TEXT_REPORT artifact representation',
      });
    }
    for (let i = 0; i < packet.content.excerpts.length; i++) {
      const excerpt = packet.content.excerpts[i]!;
      for (const citeNum of excerpt.citationNumbers) {
        if (!sourceNumbers.has(citeNum)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['content', 'excerpts', i, 'citationNumbers'],
            message: `Excerpt citation number [${citeNum}] is not present in packet sources`,
          });
        }
      }
    }
  } else if (packet.content.kind === 'REPORT_DOCUMENT' && packet.artifact.representation.kind !== 'CANONICAL_DOCUMENT') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['content', 'kind'],
      message: 'REPORT_DOCUMENT content requires CANONICAL_DOCUMENT artifact representation',
    });
  } else if (packet.content.kind === 'LEGACY' && packet.artifact.representation.kind !== 'LEGACY_RESULT') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['content', 'kind'],
      message: 'LEGACY content requires LEGACY_RESULT artifact representation',
    });
  }
});
export type ResearchKnowledgePacketV1 = z.infer<typeof researchKnowledgePacketV1Schema>;

export const companionTurnPresentationV1Schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('CHAT') }).strict(),
  z.object({
    kind: z.literal('RESEARCH_RESULT'),
    originTurnId: uuid,
    delegationId: uuid,
    artifact: researchArtifactRefV1Schema,
    knowledgePacket: researchKnowledgePacketV1Schema,
    status: z.enum(['COMPLETED', 'PARTIAL']),
  }).strict(),
  z.object({
    kind: z.literal('RESEARCH_RESULT_EXPIRED'),
    originTurnId: uuid,
    delegationId: uuid,
    taskId: uuid,
    status: z.enum(['COMPLETED', 'PARTIAL']),
  }).strict(),
]);
export type CompanionTurnPresentationV1 = z.infer<typeof companionTurnPresentationV1Schema>;

export const researchCapacityPolicyV1Schema = z.object({
  revision: positiveRevision,
  researchSlots: z.number().int().min(1).max(32),
  interactiveReservedSlots: z.number().int().min(1).max(32),
  maxOutstandingResearch: z.number().int().min(1).max(200),
  maxOutstandingResearchPerActor: z.number().int().min(1).max(64),
  researchExecutionsPerActor: z.number().int().min(1).max(8),
  leaseMs: z.number().int().min(5_000).max(120_000),
}).strict().superRefine((policy, ctx) => {
  if (policy.maxOutstandingResearchPerActor > policy.maxOutstandingResearch) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['maxOutstandingResearchPerActor'],
      message: 'Per-actor outstanding research cap cannot exceed global cap',
    });
  }
  if (policy.researchExecutionsPerActor > policy.researchSlots) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['researchExecutionsPerActor'],
      message: 'Per-actor concurrent research executions cannot exceed researchSlots',
    });
  }
});
export type ResearchCapacityPolicyV1 = z.infer<typeof researchCapacityPolicyV1Schema>;

export const researchTasksListQueryV1Schema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  scope: z.enum(['all', 'active']).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional(),
}).strict();
export type ResearchTasksListQueryV1 = z.infer<typeof researchTasksListQueryV1Schema>;
