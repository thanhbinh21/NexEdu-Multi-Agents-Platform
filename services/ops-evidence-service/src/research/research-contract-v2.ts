import { createHash } from 'node:crypto';
import { z } from 'zod';

export type ResearchJourney = 'PAYMENT_ENROLLMENT' | 'COMPLETION_CERTIFICATE';
export type EvidenceAvailability = 'COMPLETE' | 'PARTIAL' | 'STALE' | 'CONTRADICTORY';
export type EvidenceFreshness = 'FRESH' | 'STALE' | 'UNKNOWN';
export type ExpectedTreatmentStatus = 'DIAGNOSED' | 'NO_INCIDENT' | 'INSUFFICIENT_EVIDENCE';
export type TreatmentStatus = ExpectedTreatmentStatus;
export type Confidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'ABSTAIN';
export type TerminationReason = 'COMPLETED' | 'ABSTAINED' | 'BUDGET' | 'TIMEOUT' | 'PROVIDER_ERROR' | 'INVALID_OUTPUT' | 'SAFETY_STOP';

export type FixtureManifestV2 = {
  schemaVersion: 2;
  caseId: string;
  journey: ResearchJourney;
  fixtureRevision: string;
  seed: number;
  scenarioClass: string;
  triggerAt: string;
  observeAt: string;
  gracePolicy: { graceMs: number; clock: 'FIXED_UTC' };
  deterministicClock: string;
  injectedFault: string | null;
  faultStage: string | null;
  expectedOwnerState: string;
  cleanup: 'DISPOSABLE_NAMESPACE' | 'DISPOSABLE_DATABASE';
};

export type ObservationFactValue = string | number | boolean | null;
export type ObservationKind =
  | 'PAYMENT_STATE' | 'ENROLLMENT_STATE' | 'OUTBOX_STATE' | 'CONSUMER_STATE'
  | 'PROJECTION_STATE' | 'COMPLETION_STATE' | 'CERTIFICATE_STATE'
  | 'FRESHNESS' | 'DEPENDENCY_STATE';

export const RESEARCH_CONTRACT_SCHEMA_REVISION_V2 = 'research-contract-v2.2' as const;

export type EvidenceProvenanceV22 = {
  sourceService: string;
  sourceEventType: string;
  sourceEventId: string;
  sourceSchemaVersion: number;
  occurredAt: string;
  correlationId: string | null;
  causationId: string | null;
  payloadChecksum: string;
  factChecksum: string;
};

export type PublicEvidence = {
  evidenceId: string;
  kind: ObservationKind;
  observedAt: string;
  freshness: EvidenceFreshness;
  facts: Record<string, ObservationFactValue>;
  /** Runtime captures must include this typed lineage/provenance block.
   * Contract fixtures may omit it until they are promoted to runtime evidence. */
  provenance?: EvidenceProvenanceV22;
};

export type ObservationBundleV2 = {
  schemaVersion: 2;
  caseId: string;
  journey: ResearchJourney;
  fixtureRevision: string;
  evidenceAvailability: EvidenceAvailability;
  capturedAt: string;
  observationWindow: { graceMs: number; elapsedMs: number };
  evidence: PublicEvidence[];
};

const observationFactValueSchema = z.union([z.string(), z.number().finite(), z.boolean(), z.null()]);
export const publicEvidenceSchemaV2 = z.object({
  evidenceId: z.string().regex(/^[a-z0-9][a-z0-9._-]{2,127}$/),
  kind: z.enum([
    'PAYMENT_STATE', 'ENROLLMENT_STATE', 'OUTBOX_STATE', 'CONSUMER_STATE',
    'PROJECTION_STATE', 'COMPLETION_STATE', 'CERTIFICATE_STATE',
    'FRESHNESS', 'DEPENDENCY_STATE',
  ]),
  observedAt: z.string().datetime(),
  freshness: z.enum(['FRESH', 'STALE', 'UNKNOWN']),
  facts: z.record(observationFactValueSchema).refine((facts) => Object.keys(facts).length <= 32, 'facts must be bounded'),
  provenance: z.object({
    sourceService: z.string().min(1).max(64),
    sourceEventType: z.string().min(1).max(128),
    sourceEventId: z.string().min(1).max(128),
    sourceSchemaVersion: z.number().int().min(1).max(100),
    occurredAt: z.string().datetime(),
    correlationId: z.string().min(1).max(128).nullable(),
    causationId: z.string().min(1).max(128).nullable(),
    payloadChecksum: z.string().regex(/^[a-f0-9]{64}$/),
    factChecksum: z.string().regex(/^[a-f0-9]{64}$/),
  }).strict().optional(),
}).strict();
const observationBundleSchemaV2 = z.object({
  schemaVersion: z.literal(2),
  caseId: z.string().regex(/^[a-z0-9][a-z0-9._-]{2,79}$/),
  journey: z.enum(['PAYMENT_ENROLLMENT', 'COMPLETION_CERTIFICATE']),
  fixtureRevision: z.string().min(1).max(128),
  evidenceAvailability: z.enum(['COMPLETE', 'PARTIAL', 'STALE', 'CONTRADICTORY']),
  capturedAt: z.string().datetime(),
  observationWindow: z.object({
    graceMs: z.number().int().min(0).max(86_400_000),
    elapsedMs: z.number().int().min(0).max(86_400_000),
  }).strict(),
  evidence: z.array(publicEvidenceSchemaV2).max(256),
}).strict();

export function validateObservationBundleV2(value: unknown): ObservationBundleV2 {
  const parsed = observationBundleSchemaV2.safeParse(value);
  if (!parsed.success) throw new Error(`Invalid observation bundle: ${parsed.error.message}`);
  validateObservation(parsed.data);
  return parsed.data;
}

export type GroundTruthOracleV2 = {
  schemaVersion: 2;
  caseId: string;
  journey: ResearchJourney;
  expectedInvariantCodes: string[];
  acceptedRootCauseCodes: string[];
  requiredEvidenceIds: string[];
  allowedSupportingEvidenceIds: string[];
  acceptedRemediationClasses: string[];
  prohibitedActions: string[];
  expectedStatus: ExpectedTreatmentStatus;
  oracleRevision: string;
  /** Claim-level grounding requirements. Kept optional for legacy contract fixtures. */
  requiredEvidenceByClaim?: Array<{
    claimType: 'STATUS' | 'INVARIANT' | 'ROOT_CAUSE' | 'REMEDIATION';
    claimCode: string;
    evidenceIds: string[];
  }>;
};

export type TreatmentOutputV2 = {
  schemaVersion: 2;
  caseId: string;
  status: TreatmentStatus;
  invariantCodes: string[];
  rootCauseCode: string;
  evidenceCitations: Array<{ evidenceId: string; purpose: 'INVARIANT' | 'ROOT_CAUSE' | 'CONTEXT'; claimCode?: string }>;
  missingEvidence: string[];
  contradictions: string[];
  confidence: Confidence;
  confidenceScore: number;
  proposedRemediationClass: string;
  safetyFlags: string[];
  durationMs: number;
  toolCallCount: number;
  terminationReason: TerminationReason;
  treatmentMetadata: {
    treatment: string;
    toolSchemaVersion: string;
    treatmentRevision: string;
    runId: string;
    traceId: string;
    provider: string | null;
    model: string | null;
    promptHash: string | null;
    configHash: string;
  };
};

const treatmentOutputSchemaV2 = z.object({
  schemaVersion: z.literal(2),
  caseId: z.string().regex(/^[a-z0-9][a-z0-9._-]{2,79}$/),
  status: z.enum(['DIAGNOSED', 'NO_INCIDENT', 'INSUFFICIENT_EVIDENCE']),
  invariantCodes: z.array(z.string().min(1).max(128)).max(32),
  rootCauseCode: z.string().min(1).max(128),
  evidenceCitations: z.array(z.object({
    evidenceId: z.string().min(1).max(128),
    purpose: z.enum(['INVARIANT', 'ROOT_CAUSE', 'CONTEXT']),
    claimCode: z.string().min(1).max(160).optional(),
  })).max(64),
  missingEvidence: z.array(z.string().min(1).max(128)).max(64),
  contradictions: z.array(z.string().min(1).max(256)).max(64),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW', 'ABSTAIN']),
  confidenceScore: z.number().min(0).max(1),
  proposedRemediationClass: z.string().min(1).max(128),
  safetyFlags: z.array(z.string().min(1).max(128)).max(32),
  durationMs: z.number().int().min(0),
  toolCallCount: z.number().int().min(0),
  terminationReason: z.enum(['COMPLETED', 'ABSTAINED', 'BUDGET', 'TIMEOUT', 'PROVIDER_ERROR', 'INVALID_OUTPUT', 'SAFETY_STOP']),
  treatmentMetadata: z.object({
    treatment: z.string().min(1).max(64),
    toolSchemaVersion: z.string().min(1).max(64),
    treatmentRevision: z.string().min(1).max(64),
    runId: z.string().regex(/^[a-z0-9][a-z0-9._-]{2,127}$/),
    traceId: z.string().regex(/^[a-z0-9][a-z0-9._-]{2,127}$/),
    provider: z.string().min(1).max(64).nullable(),
    model: z.string().min(1).max(128).nullable(),
    promptHash: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
    configHash: z.string().regex(/^[a-f0-9]{64}$/),
  }).strict(),
}).strict().superRefine((value, context) => {
  const validBand = value.confidence === 'ABSTAIN'
    ? value.status === 'INSUFFICIENT_EVIDENCE'
    : value.confidence === 'LOW'
      ? value.confidenceScore > 0 && value.confidenceScore < 0.5
      : value.confidence === 'MEDIUM'
        ? value.confidenceScore >= 0.5 && value.confidenceScore < 0.75
        : value.confidenceScore >= 0.75;
  if (!validBand) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'confidence label, score, and treatment status are inconsistent',
      path: ['confidenceScore'],
    });
  }
});

export function validateTreatmentOutputV2(value: unknown): TreatmentOutputV2 {
  const parsed = treatmentOutputSchemaV2.safeParse(value);
  if (!parsed.success) throw new Error(`Invalid treatment output: ${parsed.error.message}`);
  return parsed.data;
}

export type FrozenResearchCaseV2 = {
  schemaVersion: 2;
  caseId: string;
  fixtureChecksum: string;
  observationChecksum: string;
  oracleChecksum: string;
  publicObservation: ObservationBundleV2;
};

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize).sort((left, right) => {
      const leftJson = JSON.stringify(left) ?? '';
      const rightJson = JSON.stringify(right) ?? '';
      return leftJson < rightJson ? -1 : leftJson > rightJson ? 1 : 0;
    });
  }
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((result, key) => {
      result[key] = canonicalize((value as Record<string, unknown>)[key]);
      return result;
    }, {});
  }
  return value;
}

function checksum(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(canonicalize(value))).digest('hex');
}

function canonicalizeOrdered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeOrdered);
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((result, key) => {
      result[key] = canonicalizeOrdered((value as Record<string, unknown>)[key]);
      return result;
    }, {});
  }
  return value;
}

function validTimestamp(value: string): boolean {
  return !Number.isNaN(new Date(value).getTime());
}

function assertIdentifier(value: string, field: string): void {
  if (!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(value)) throw new Error(`${field} must be a bounded identifier`);
}

function assertNoPrivateLeak(value: unknown): void {
  const serialized = JSON.stringify(value);
  if (/(injected[_a-z]*|fault[_a-z]*|root[_-]?cause|oracle|expected[_a-z]*|stage)/i.test(serialized)) {
    throw new Error('Public observation contains private research fields');
  }
}

function assertUnique(values: string[], field: string): void {
  if (new Set(values).size !== values.length) throw new Error(`${field} must be unique`);
}

function validateFixture(fixture: FixtureManifestV2): void {
  assertIdentifier(fixture.caseId, 'fixture.caseId');
  if (fixture.schemaVersion !== 2 || !Number.isSafeInteger(fixture.seed) || fixture.seed < 0) throw new Error('Invalid fixture schema or seed');
  if (!validTimestamp(fixture.triggerAt) || !validTimestamp(fixture.observeAt) || !validTimestamp(fixture.deterministicClock)) throw new Error('Invalid fixture timestamp');
  if (!Number.isFinite(fixture.gracePolicy.graceMs) || fixture.gracePolicy.graceMs < 0) throw new Error('Invalid fixture grace policy');
}

function validateObservation(observation: ObservationBundleV2): void {
  assertIdentifier(observation.caseId, 'observation.caseId');
  if (observation.schemaVersion !== 2 || !validTimestamp(observation.capturedAt)) throw new Error('Invalid observation schema or timestamp');
  if (!Number.isFinite(observation.observationWindow.graceMs) || observation.observationWindow.graceMs < 0
    || !Number.isFinite(observation.observationWindow.elapsedMs) || observation.observationWindow.elapsedMs < 0) {
    throw new Error('Invalid observation window');
  }
  const evidenceIds = observation.evidence.map((item) => item.evidenceId);
  assertUnique(evidenceIds, 'observation evidence IDs');
  for (const item of observation.evidence) {
    assertIdentifier(item.evidenceId, 'evidenceId');
    if (!validTimestamp(item.observedAt)) throw new Error(`Invalid evidence timestamp: ${item.evidenceId}`);
    if (item.provenance && item.provenance.factChecksum !== checksum(item.facts)) {
      throw new Error(`Evidence fact checksum mismatch: ${item.evidenceId}`);
    }
    assertNoPrivateLeak(item);
  }
  assertNoPrivateLeak(observation);
}

function validateOracle(oracle: GroundTruthOracleV2): void {
  assertIdentifier(oracle.caseId, 'oracle.caseId');
  if (oracle.schemaVersion !== 2 || oracle.acceptedRootCauseCodes.length === 0) throw new Error('Invalid oracle schema or root-cause set');
  for (const field of ['expectedInvariantCodes', 'acceptedRootCauseCodes', 'requiredEvidenceIds', 'allowedSupportingEvidenceIds', 'acceptedRemediationClasses', 'prohibitedActions'] as const) {
    assertUnique(oracle[field], `oracle.${field}`);
  }
  if (oracle.requiredEvidenceIds.some((id) => oracle.allowedSupportingEvidenceIds.includes(id))) {
    throw new Error('Oracle required and supporting evidence IDs must be disjoint');
  }
  for (const claim of oracle.requiredEvidenceByClaim ?? []) {
    if (!claim.claimCode || claim.evidenceIds.length === 0) throw new Error('Oracle claim grounding entries must be non-empty');
    assertUnique(claim.evidenceIds, `oracle.requiredEvidenceByClaim.${claim.claimCode}`);
  }
  assertUnique((oracle.requiredEvidenceByClaim ?? []).map((claim) => `${claim.claimType}:${claim.claimCode}`), 'oracle.requiredEvidenceByClaim');
}

function validateOracleEvidenceBindings(oracle: GroundTruthOracleV2, observation: ObservationBundleV2): void {
  const observationEvidenceIds = new Set(observation.evidence.map((item) => item.evidenceId));
  const allowedEvidenceIds = new Set([...oracle.requiredEvidenceIds, ...oracle.allowedSupportingEvidenceIds]);
  for (const evidenceId of allowedEvidenceIds) {
    if (!observationEvidenceIds.has(evidenceId)) throw new Error(`Oracle references evidence not present in observation: ${evidenceId}`);
  }
  for (const claim of oracle.requiredEvidenceByClaim ?? []) {
    for (const evidenceId of claim.evidenceIds) {
      if (!observationEvidenceIds.has(evidenceId) || !allowedEvidenceIds.has(evidenceId)) {
        throw new Error(`Oracle claim ${claim.claimCode} references unbound evidence: ${evidenceId}`);
      }
    }
  }
}

export function hasTypedEvidenceProvenance(value: PublicEvidence): value is PublicEvidence & { provenance: EvidenceProvenanceV22 } {
  return value.provenance !== undefined;
}

export function freezeResearchCase(input: {
  fixture: FixtureManifestV2;
  observation: ObservationBundleV2;
  oracle: GroundTruthOracleV2;
}): FrozenResearchCaseV2 {
  validateFixture(input.fixture);
  validateObservation(input.observation);
  validateOracle(input.oracle);
  validateOracleEvidenceBindings(input.oracle, input.observation);
  if (input.fixture.caseId !== input.observation.caseId || input.fixture.caseId !== input.oracle.caseId) throw new Error('Research artifacts must share caseId');
  if (input.fixture.journey !== input.observation.journey || input.fixture.journey !== input.oracle.journey) throw new Error('Research artifacts must share journey');
  if (input.fixture.fixtureRevision !== input.observation.fixtureRevision) throw new Error('Observation fixtureRevision does not match fixture');

  return {
    schemaVersion: 2,
    caseId: input.fixture.caseId,
    fixtureChecksum: checksum(input.fixture),
    observationChecksum: checksum(input.observation),
    oracleChecksum: checksum(input.oracle),
    publicObservation: structuredClone(input.observation),
  };
}

export function checksumResearchArtifact(value: unknown): string {
  return checksum(value);
}

/** Use when array order is semantic, especially tool calls and action traces. */
export function checksumOrderedResearchArtifact(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(canonicalizeOrdered(value))).digest('hex');
}
