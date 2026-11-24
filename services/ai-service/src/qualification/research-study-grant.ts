import { lstatSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { RESEARCH_GRAPH_BOUNDS } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { APPROVED_PUBLISHERS, matchApprovedPublisherUrl, PUBLISHER_INDEX_POLICY_VERSION } from '../learning-research/publisher-manifest.js';
import { researchStudyCaseSchema, type ResearchStudyCase } from './research-study.js';

const routeSchema = z.object({
  model: z.enum(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']),
  projectId: z.string().regex(/^[a-z0-9-]{6,30}$/u),
  profileVersion: z.string().min(1).max(120),
  termsVersion: z.string().min(1).max(120),
}).strict();

const cap = (maximum: number) => z.number().int().min(1).max(maximum);
const studyLimits = (limits: { calls: number; inputTokens: number; outputTokens: number }) =>
  z.object({
    calls: cap(limits.calls),
    inputTokens: cap(limits.inputTokens),
    outputTokens: cap(limits.outputTokens),
  }).strict();
const MAX_ALLOW_RECORD_BYTES = 16 * 1024;

export const researchStudyGrantSchema = z.object({
  grantId: z.string().uuid(),
  kind: z.literal('TECH_DECISION_SSRC'),
  approvalRef: z.string().trim().min(1).max(160),
  freeTierEvidence: z.object({
    ref: z.string().trim().min(1).max(160),
    projectId: routeSchema.shape.projectId,
    checkedAt: z.string().datetime(),
    billingDisabled: z.literal(true),
  }).strict(),
  actorId: z.string().trim().min(1).max(160),
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  sourcePolicyVersion: z.literal(PUBLISHER_INDEX_POLICY_VERSION),
  mode: z.literal('TECH_DECISION'),
  phaseAllowlist: z.array(z.enum(['PLAN', 'DECIDE', 'SYNTH'])).min(1).max(3),
  route: routeSchema,
  concurrency: z.literal(1),
  maxUsdMicros: z.literal(0),
  capture: z.object({
    rightsRef: z.string().trim().min(1).max(160),
    expiresAt: z.string().datetime(),
    sources: z.array(z.object({
      publisherKey: z.string().trim().min(1).max(120),
      rightsRef: z.string().trim().min(1).max(160),
    }).strict()).min(1).max(APPROVED_PUBLISHERS.length),
    snapshots: z.array(z.object({
      normalizedUrl: z.string().max(2_048).url(),
      contentHash: z.string().regex(/^[0-9a-f]{64}$/u),
    }).strict()).min(1).max(240).optional(),
  }).strict(),
  perCaseCaps: studyLimits({
    calls: RESEARCH_GRAPH_BOUNDS.maxPhysicalCalls,
    inputTokens: RESEARCH_GRAPH_BOUNDS.maxInputTokens,
    outputTokens: RESEARCH_GRAPH_BOUNDS.maxOutputTokens,
  }),
  aggregateCaps: z.object({
    calls: cap(240),
    inputTokens: cap(1_000_000),
    outputTokens: cap(250_000),
  }).strict(),
  cases: z.array(researchStudyCaseSchema).min(1).max(40),
}).strict();

export type ResearchStudyGrantDefinition = z.infer<typeof researchStudyGrantSchema>;

export const researchStudyAllowRecordSchema = z.object({
  approvalRef: z.string().trim().min(1).max(160),
  manifestHash: z.string().regex(/^[0-9a-f]{64}$/u),
  expiresAt: z.string().datetime(),
  revokedAt: z.string().datetime().optional(),
  revokedReason: z.string().trim().min(1).max(240).optional(),
}).strict();
export type ResearchStudyAllowRecord = z.infer<typeof researchStudyAllowRecordSchema>;

export type ResearchStudyGrant = {
  definition: ResearchStudyGrantDefinition;
  grantHash: string;
  startsAt: number;
  expiresAt: number;
};

export function parseResearchStudyGrant(raw: string): ResearchStudyGrant {
  const definition = researchStudyGrantSchema.parse(JSON.parse(raw));
  const startsAt = Date.parse(definition.startsAt);
  const expiresAt = Date.parse(definition.expiresAt);
  const billingCheckedAt = Date.parse(definition.freeTierEvidence.checkedAt);
  const captureExpiresAt = Date.parse(definition.capture.expiresAt);
  if (
    !Number.isFinite(startsAt) ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= startsAt ||
    definition.route.projectId !== definition.freeTierEvidence.projectId ||
    billingCheckedAt > startsAt ||
    !Number.isFinite(captureExpiresAt) ||
    captureExpiresAt <= startsAt ||
    captureExpiresAt < expiresAt
  ) {
    throw new Error('INVALID_RESEARCH_STUDY_GRANT');
  }
  const capturePublishers = new Set<string>();
  for (const source of definition.capture.sources) {
    const publisher = APPROVED_PUBLISHERS.find((candidate) => candidate.publisherKey === source.publisherKey);
    if (capturePublishers.has(source.publisherKey) || !publisher?.allowProviderExport || publisher.rightsRef !== source.rightsRef) {
      throw new Error('INVALID_RESEARCH_STUDY_GRANT');
    }
    capturePublishers.add(source.publisherKey);
  }
  const snapshotUrls = new Set<string>();
  for (const { normalizedUrl } of definition.capture.snapshots ?? []) {
    const publisher = matchApprovedPublisherUrl(normalizedUrl);
    if (!publisher?.allowProviderExport || publisher.normalizedUrl !== normalizedUrl
      || !capturePublishers.has(publisher.publisherKey) || snapshotUrls.has(normalizedUrl)) {
      throw new Error('INVALID_RESEARCH_STUDY_GRANT');
    }
    snapshotUrls.add(normalizedUrl);
  }
  const seenRequests = new Set<string>();
  const seenCases = new Set<string>();
  const naturalPairs = new Map<string, ResearchStudyCase[]>();
  for (const c of definition.cases) {
    if (seenRequests.has(c.researchRequestId) || seenCases.has(c.caseId)) {
      throw new Error('DUPLICATE_STUDY_CASE');
    }
    seenRequests.add(c.researchRequestId);
    seenCases.add(c.caseId);
    if (c.cohort === 'NATURAL') {
      if (!c.pairId || !c.logicalInputHash) throw new Error('INVALID_NATURAL_STUDY_PAIR');
      const pair = naturalPairs.get(c.pairId) ?? [];
      pair.push(c);
      naturalPairs.set(c.pairId, pair);
    }
  }
  for (const pair of naturalPairs.values()) {
    if (pair.length !== 2 || new Set(pair.map((c) => c.variant)).size !== 2
      || pair.some((c) => c.cohort !== 'NATURAL' || c.familyId !== pair[0]!.familyId
        || c.logicalInputHash !== pair[0]!.logicalInputHash || c.asOf !== pair[0]!.asOf
        || c.sourcePolicyVersion !== pair[0]!.sourcePolicyVersion || c.versionConstraint !== pair[0]!.versionConstraint
        || serviceBodyHash(c.options) !== serviceBodyHash(pair[0]!.options)
        || serviceBodyHash(c.criteria) !== serviceBodyHash(pair[0]!.criteria))) {
      throw new Error('INVALID_NATURAL_STUDY_PAIR');
    }
  }
  return {
    definition,
    grantHash: serviceBodyHash(definition),
    startsAt,
    expiresAt,
  };
}

export function readResearchStudyAllowRecord(
  env: NodeJS.ProcessEnv = process.env,
): ResearchStudyAllowRecord | undefined {
  const recordPath = env.NEXEDU_AGENT_RESEARCH_STUDY_ALLOW_RECORD_PATH?.trim();
  if (!recordPath) return undefined;
  try {
    const stat = lstatSync(recordPath);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_ALLOW_RECORD_BYTES) return undefined;
    const raw = readFileSync(recordPath, 'utf8');
    if (Buffer.byteLength(raw, 'utf8') > MAX_ALLOW_RECORD_BYTES) return undefined;
    return researchStudyAllowRecordSchema.parse(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

export function isAllowRecordActiveForGrant(
  grant: ResearchStudyGrant,
  record: ResearchStudyAllowRecord | undefined,
  now: number,
): boolean {
  if (!record) return false;
  if (record.revokedAt) return false;
  if (record.approvalRef !== grant.definition.approvalRef) return false;
  if (record.manifestHash !== grant.grantHash) return false;
  const recordExpiry = Date.parse(record.expiresAt);
  if (!Number.isFinite(recordExpiry) || now >= recordExpiry || now >= grant.expiresAt || now < grant.startsAt) {
    return false;
  }
  return true;
}

export function researchStudyGrant(
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now(),
): ResearchStudyGrant | undefined {
  const raw = env.NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON;
  if (raw === undefined) return undefined;
  if (
    env.NODE_ENV !== 'development' ||
    env.AI_PROCESS_ROLE !== 'combined' ||
    env.NEXEDU_DEV_LOOPBACK_ONLY !== 'true' ||
    env.NEXEDU_OPERATOR_ALLOW_APPLY !== 'false' ||
    env.NEXEDU_INFERENCE_FALLBACK_ENABLED !== 'false' ||
    env.NEXEDU_OPENROUTER_QUALIFIED !== 'false' ||
    env.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON !== undefined ||
    env.NEXEDU_AGENT_BROWSER_LIVE_JSON !== undefined ||
    env.NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON !== undefined ||
    env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON !== undefined ||
    env.AI_QUALIFICATION_MODE !== undefined
  ) {
    return undefined;
  }
  try {
    const grant = parseResearchStudyGrant(raw);
    if (!grant.definition.capture.snapshots && grant.definition.cases.some(c => c.cohort === 'NATURAL')) return undefined;
    const allowRecord = readResearchStudyAllowRecord(env);
    if (!isAllowRecordActiveForGrant(grant, allowRecord, now)) {
      return undefined;
    }
    return grant;
  } catch {
    return undefined;
  }
}

export type ResolvedResearchStudyBinding = {
  grant: ResearchStudyGrant;
  grantHash: string;
  studyCase: ResearchStudyCase;
};

export function researchStudyLogicalInputHash(input: unknown): string | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const { requestId: _requestId, ...logicalInput } = input as Record<string, unknown>;
  return serviceBodyHash(logicalInput);
}

/**
 * Resolves whether an owner + research input matches an active, allow-recorded TECH_DECISION_SSRC study case.
 * Returns undefined for unrelated/ordinary tasks, non-TECH_DECISION modes, or inactive/unapproved grants.
 */
export function resolveResearchStudyCase(
  owner: {
    ownerId: string;
    conversationId?: string | null;
    requestId: string;
    input?: unknown;
    sourcePolicyVersion?: string;
  },
  input: { researchMode?: unknown },
  now = Date.now(),
  env: NodeJS.ProcessEnv = process.env,
): ResolvedResearchStudyBinding | undefined {
  const grant = researchStudyGrant(env, now);
  if (!grant) return undefined;
  if (owner.ownerId !== grant.definition.actorId) return undefined;
  if (owner.sourcePolicyVersion !== grant.definition.sourcePolicyVersion) return undefined;
  if (input.researchMode !== 'TECH_DECISION') return undefined;

  const computedHash = owner.input !== undefined ? serviceBodyHash(owner.input) : undefined;
  if (!computedHash) return undefined;

  const matched = grant.definition.cases.find(
    (c) =>
      c.researchRequestId === owner.requestId &&
      c.conversationId === owner.conversationId &&
      c.researchInputHash === computedHash,
  );
  if (!matched) return undefined;
  const logicalInputHash = researchStudyLogicalInputHash(owner.input);
  if ((owner.input as Record<string, unknown>).versionConstraint !== matched.versionConstraint) return undefined;
  if ((matched.logicalInputHash && matched.logicalInputHash !== logicalInputHash)
    || matched.cohort === 'NATURAL' && (!logicalInputHash || owner.input === undefined
      || (owner.input as Record<string, unknown>).asOf !== matched.asOf.slice(0, 10))) return undefined;

  return {
    grant,
    grantHash: grant.grantHash,
    studyCase: matched,
  };
}
