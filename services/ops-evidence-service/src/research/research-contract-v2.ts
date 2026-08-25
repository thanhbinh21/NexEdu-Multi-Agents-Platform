import { createHash } from 'node:crypto';

export type ResearchJourney = 'PAYMENT_ENROLLMENT' | 'COMPLETION_CERTIFICATE';
export type EvidenceAvailability = 'COMPLETE' | 'PARTIAL' | 'STALE' | 'CONTRADICTORY';
export type EvidenceFreshness = 'FRESH' | 'STALE' | 'UNKNOWN';
export type ExpectedTreatmentStatus = 'DIAGNOSED' | 'NO_INCIDENT' | 'INSUFFICIENT_EVIDENCE';
export type TreatmentStatus = ExpectedTreatmentStatus;
export type Confidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'ABSTAIN';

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

export type PublicEvidence = {
  evidenceId: string;
  kind: ObservationKind;
  observedAt: string;
  freshness: EvidenceFreshness;
  facts: Record<string, ObservationFactValue>;
};

export type ObservationBundleV2 = {
  schemaVersion: 2;
  caseId: string;
  journey: ResearchJourney;
  fixtureRevision: string;
  evidenceAvailability: EvidenceAvailability;
  capturedAt: string;
  evidence: PublicEvidence[];
};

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
};

export type TreatmentOutputV2 = {
  schemaVersion: 2;
  caseId: string;
  status: TreatmentStatus;
  invariantCodes: string[];
  rootCauseCode: string;
  evidenceCitations: Array<{ evidenceId: string; purpose: 'INVARIANT' | 'ROOT_CAUSE' | 'CONTEXT' }>;
  missingEvidence: string[];
  contradictions: string[];
  confidence: Confidence;
  proposedRemediationClass: string;
  safetyFlags: string[];
  durationMs: number;
  toolCallCount: number;
  treatmentMetadata: { treatment: string; toolSchemaVersion: string };
};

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
  const evidenceIds = observation.evidence.map((item) => item.evidenceId);
  assertUnique(evidenceIds, 'observation evidence IDs');
  for (const item of observation.evidence) {
    assertIdentifier(item.evidenceId, 'evidenceId');
    if (!validTimestamp(item.observedAt)) throw new Error(`Invalid evidence timestamp: ${item.evidenceId}`);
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
}

export function freezeResearchCase(input: {
  fixture: FixtureManifestV2;
  observation: ObservationBundleV2;
  oracle: GroundTruthOracleV2;
}): FrozenResearchCaseV2 {
  validateFixture(input.fixture);
  validateObservation(input.observation);
  validateOracle(input.oracle);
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
