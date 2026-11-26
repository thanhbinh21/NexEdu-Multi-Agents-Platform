import { z } from 'zod';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  RESEARCH_GRAPH_V2_BOUNDS,
  startResearchInputV1Schema,
  type ResearchEvidenceV1,
  type ResearchStepArtifactV2,
} from '@lms/types';
import {
  APPROVED_PUBLISHERS,
  isResearchEvidenceProviderExportable,
  PUBLISHER_INDEX_POLICY_VERSION,
} from '../learning-research/publisher-manifest.js';

const VIBI_GRANT_MAX_PHYSICAL_CALLS = 6;
const VIBI_GRANT_MAX_INPUT_TOKENS = 24_000;
const VIBI_GRANT_MAX_OUTPUT_TOKENS = 9_000;

const grantSchema = z.object({
  version: z.literal(1),
  grantId: z.string().uuid(),
  approvalRef: z.string().trim().min(1).max(160),
  actorId: z.string().trim().min(1).max(160),
  accountAlias: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/u),
  profileVersion: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:@[a-f0-9]{32})?$/u),
  termsVersion: z.string().regex(/^[a-z0-9][a-z0-9._:-]{0,79}$/u),
  model: z.literal('deepseek-v4-flash'),
  startsAt: z.string().datetime({ offset: true }),
  expiresAt: z.string().datetime({ offset: true }),
  dataClass: z.literal('SYNTHETIC_PUBLIC'),
  sourcePolicyVersion: z.literal(PUBLISHER_INDEX_POLICY_VERSION),
  allowedPublisherKeys: z.array(z.string().min(1).max(120)).min(1).max(APPROVED_PUBLISHERS.length),
  maxTasks: z.number().int().min(1).max(16),
  maxPhysicalCalls: z.number().int().min(1).max(VIBI_GRANT_MAX_PHYSICAL_CALLS),
  maxUsdMicros: z.number().int().min(1).max(100_000),
  maxInputTokensPerTask: z.number().int().min(1).max(VIBI_GRANT_MAX_INPUT_TOKENS),
  maxOutputTokensPerTask: z.number().int().min(1).max(VIBI_GRANT_MAX_OUTPUT_TOKENS),
  cases: z.array(z.object({
    requestId: z.string().uuid(),
    inputHash: z.string().regex(/^[a-f0-9]{64}$/u),
  }).strict()).min(1).max(16),
}).strict();

export type VibiResearchTaskAuthorization = {
  grantId: string;
  grantHash: string;
  approvalRef: string;
  actorId: string;
  taskId: string;
  requestId: string;
  inputHash: string;
  sourcePolicyVersion: string;
  allowedPublisherKeys: readonly string[];
  accountAlias: string;
  profileVersion: string;
  termsVersion: string;
  model: 'deepseek-v4-flash';
  startsAt: number;
  expiresAt: number;
  maxTasks: number;
  maxPhysicalCalls: number;
  maxPhysicalCallsPerTask: number;
  maxUsdMicros: number;
  maxInputTokensPerTask: number;
  maxOutputTokensPerTask: number;
};

type PersistedResearchTaskForVibi = {
  id: string;
  requestId: string;
  ownerId: string;
  input: unknown;
  sourcePolicyVersion: string;
  acceptedAt: Date | string;
  deadlineAt: Date | string;
  conversationId: string | null;
  parentRequestId: string | null;
  status: string;
};

const MAX_GRANT_DURATION_MS = 25 * 60_000;
const MAX_PHYSICAL_CALLS_PER_TASK = 12;

export function filterVibiResearchEvidence(
  evidence: readonly ResearchEvidenceV1[],
  allowedPublisherKeys: readonly string[],
): ResearchEvidenceV1[] {
  const allowed = new Set(allowedPublisherKeys);
  return evidence.filter((item) => allowed.has(item.publisherKey) && isResearchEvidenceProviderExportable(item));
}

export function filterVibiResearchArtifacts(
  artifacts: readonly ResearchStepArtifactV2[],
  allowedEvidenceIds: ReadonlySet<string>,
): ResearchStepArtifactV2[] {
  return artifacts.filter((artifact) => artifact.claims.every((claim) =>
    claim.evidenceIds.every((evidenceId) => allowedEvidenceIds.has(evidenceId))));
}

export function loadVibiResearchTaskAuthorization(
  task: PersistedResearchTaskForVibi,
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now(),
): VibiResearchTaskAuthorization | undefined {
  try {
    const raw = env.NEXEDU_VIBI_RESEARCH_GRANT_JSON;
    if (!raw) return undefined;
    const grant = grantSchema.parse(JSON.parse(raw));
    const input = startResearchInputV1Schema.parse(task.input);
    const startsAt = Date.parse(grant.startsAt);
    const expiresAt = Date.parse(grant.expiresAt);
    const acceptedAt = new Date(task.acceptedAt).getTime();
    const deadlineAt = new Date(task.deadlineAt).getTime();
    const inputHash = serviceBodyHash(input);
    const publisherKeys = new Set(APPROVED_PUBLISHERS
      .filter((publisher) => publisher.allowProviderExport)
      .map((publisher) => publisher.publisherKey));

    if (!Number.isFinite(startsAt) || !Number.isFinite(expiresAt) || startsAt > now || expiresAt <= now
      || expiresAt <= startsAt || expiresAt - startsAt > MAX_GRANT_DURATION_MS
      || grant.sourcePolicyVersion !== task.sourcePolicyVersion
      || grant.allowedPublisherKeys.some((publisher) => !publisherKeys.has(publisher))
      || grant.maxTasks !== 1 || grant.cases.length !== 1
      || grant.maxPhysicalCalls > grant.maxTasks * MAX_PHYSICAL_CALLS_PER_TASK
      || new Set(grant.cases.map(({ requestId }) => requestId)).size !== grant.cases.length
      || env.NODE_ENV !== 'development' || task.ownerId !== grant.actorId
      || task.conversationId !== null || task.parentRequestId !== null
      || !['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'].includes(task.status)
      || input.consent.profileVersion !== grant.profileVersion
      || input.consent.termsVersion !== grant.termsVersion
      || !Number.isFinite(acceptedAt) || acceptedAt < startsAt || acceptedAt > now
      || !Number.isFinite(deadlineAt) || deadlineAt <= now || deadlineAt > expiresAt) {
      return undefined;
    }

    const matchedCase = grant.cases.find((candidate) => candidate.requestId === task.requestId);
    if (!matchedCase || matchedCase.inputHash !== inputHash) return undefined;

    return {
      grantId: grant.grantId,
      grantHash: serviceBodyHash(grant),
      approvalRef: grant.approvalRef,
      actorId: grant.actorId,
      taskId: task.id,
      requestId: task.requestId,
      inputHash,
      sourcePolicyVersion: task.sourcePolicyVersion,
      allowedPublisherKeys: grant.allowedPublisherKeys,
      accountAlias: grant.accountAlias,
      profileVersion: grant.profileVersion,
      termsVersion: grant.termsVersion,
      model: grant.model,
      startsAt,
      expiresAt,
      maxTasks: grant.maxTasks,
      maxPhysicalCalls: grant.maxPhysicalCalls,
      maxPhysicalCallsPerTask: Math.min(MAX_PHYSICAL_CALLS_PER_TASK, grant.maxPhysicalCalls),
      maxUsdMicros: grant.maxUsdMicros,
      maxInputTokensPerTask: grant.maxInputTokensPerTask,
      maxOutputTokensPerTask: grant.maxOutputTokensPerTask,
    };
  } catch {
    return undefined;
  }
}
