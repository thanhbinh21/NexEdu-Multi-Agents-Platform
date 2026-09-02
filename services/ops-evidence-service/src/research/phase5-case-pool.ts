import {
  checksumResearchArtifact,
  freezeResearchCase,
  type EvidenceAvailability,
  type EvidenceFreshness,
  type FixtureManifestV2,
  type FrozenResearchCaseV2,
  type GroundTruthOracleV2,
  type ObservationBundleV2,
  type ObservationKind,
  type ExpectedTreatmentStatus,
  type ResearchJourney,
} from './research-contract-v2.js';

export type Phase5Variation = 'BASELINE' | 'DUPLICATE_DELIVERY' | 'RETRY' | 'REORDERED_EVENTS';

export type Phase5FaultFamily =
  | 'PAYMENT_OUTBOX_STUCK'
  | 'LEARNING_CONSUMER_UNAVAILABLE'
  | 'OWNER_DEPENDENCY_UNAVAILABLE'
  | 'VERSION_PIN_CONFLICT'
  | 'EVIDENCE_CONSUMER_UNAVAILABLE'
  | 'COMPLETION_STILL_INELIGIBLE'
  | 'CERTIFICATE_OUTBOX_STUCK'
  | 'VERSION_CONFLICT_LEGACY_PARTIAL'
  | 'ASYNC_PATH_AMBIGUITY'
  | 'STALE_EVIDENCE';

export type Phase5FaultStage =
  | 'PAYMENT_OUTBOX_BEFORE_PUBLISH'
  | 'LEARNING_CONSUMER_BEFORE_TRANSACTION'
  | 'COURSE_DEPENDENCY_BEFORE_SIGNAL'
  | 'LEARNING_VERSION_BIND_BEFORE_COMMIT'
  | 'OPS_EVIDENCE_BEFORE_PROJECTION'
  | 'LEARNING_COMPLETION_BEFORE_DECISION'
  | 'LEARNING_CERTIFICATE_OUTBOX_BEFORE_PUBLISH';

export type Phase5InjectionPlan = {
  ownerService: 'payment-service' | 'learning-service' | 'course-service' | 'ops-evidence-service';
  stage: Phase5FaultStage | null;
  hook: 'NOOP_CONTROL' | 'BEFORE_TRANSACTION' | 'BEFORE_DEPENDENCY_REQUEST' | 'BEFORE_COMMIT' | 'BEFORE_PUBLISH' | 'BEFORE_PROJECTION';
  action: 'NO_FAULT' | 'HOLD' | 'REJECT' | 'RETURN_UNAVAILABLE' | 'DROP_VERSION_FIELD' | 'PAUSE' | 'DUPLICATE' | 'FORCE_RETRY' | 'REORDER';
  mutationPolicy: 'NO_DIRECT_STATE_MUTATION';
};

export type Phase5PrivateCase = {
  artifactPurpose: 'CONTRACT_FIXTURE' | 'RUNTIME_CAPTURE';
  runtimeCapture: {
    captureRunId: string;
    sourceRevision: string;
    runtimeFingerprint: string;
    observationChecksum: string;
    ownerEvidenceChecksum: string;
    cleanupChecksum: string;
  } | null;
  semanticCaseId: string;
  family: Phase5FaultFamily | null;
  variation: Phase5Variation;
  fixture: FixtureManifestV2;
  injection: Phase5InjectionPlan;
  observation: ObservationBundleV2;
  oracle: GroundTruthOracleV2;
  frozen: FrozenResearchCaseV2;
};

export type Phase5PublicCasePool = {
  schemaVersion: 2;
  artifactPurpose: 'CONTRACT_FIXTURE';
  fixtureRevision: string;
  poolChecksum: string;
  cases: ObservationBundleV2[];
};

type EvidenceSpec = { suffix: string; kind: ObservationKind };
type CaseSpec = {
  journey: ResearchJourney;
  family: Phase5FaultFamily | null;
  scenarioClass: 'HEALTHY' | 'ROOT_CAUSE' | 'DEGRADED_EVIDENCE';
  expectedOwnerState: string;
  faultCode: string | null;
  faultStage: Phase5FaultStage | null;
  injection: Omit<Phase5InjectionPlan, 'action' | 'mutationPolicy'>;
  statuses: Record<string, string>;
  evidenceAvailability: EvidenceAvailability;
  staleEvidence?: string[];
  expectedStatus: ExpectedTreatmentStatus;
  expectedInvariantCodes: string[];
  acceptedRootCauseCodes: string[];
  acceptedRemediationClasses: string[];
  requiredEvidence: string[];
  variants?: Phase5Variation[];
};

const REVISION = 'phase5-fixture-revision-2';
const BASE_TIME = Date.parse('2026-08-25T12:00:00.000Z');
const HJ1_EVIDENCE: EvidenceSpec[] = [
  { suffix: 'payment', kind: 'PAYMENT_STATE' },
  { suffix: 'enrollment', kind: 'ENROLLMENT_STATE' },
  { suffix: 'outbox', kind: 'OUTBOX_STATE' },
  { suffix: 'consumer', kind: 'CONSUMER_STATE' },
  { suffix: 'dependency', kind: 'DEPENDENCY_STATE' },
];
const HJ2_EVIDENCE: EvidenceSpec[] = [
  { suffix: 'completion', kind: 'COMPLETION_STATE' },
  { suffix: 'certificate', kind: 'CERTIFICATE_STATE' },
  { suffix: 'outbox', kind: 'OUTBOX_STATE' },
  { suffix: 'consumer', kind: 'CONSUMER_STATE' },
  { suffix: 'dependency', kind: 'DEPENDENCY_STATE' },
];

const h1 = (overrides: Partial<CaseSpec> & Pick<CaseSpec, 'family' | 'scenarioClass' | 'expectedOwnerState' | 'faultCode' | 'faultStage' | 'injection' | 'statuses' | 'evidenceAvailability' | 'expectedStatus' | 'expectedInvariantCodes' | 'acceptedRootCauseCodes' | 'acceptedRemediationClasses' | 'requiredEvidence'>): CaseSpec => ({
  journey: 'PAYMENT_ENROLLMENT', variants: ['BASELINE'], ...overrides,
});
const h2 = (overrides: Partial<CaseSpec> & Pick<CaseSpec, 'family' | 'scenarioClass' | 'expectedOwnerState' | 'faultCode' | 'faultStage' | 'injection' | 'statuses' | 'evidenceAvailability' | 'expectedStatus' | 'expectedInvariantCodes' | 'acceptedRootCauseCodes' | 'acceptedRemediationClasses' | 'requiredEvidence'>): CaseSpec => ({
  journey: 'COMPLETION_CERTIFICATE', variants: ['BASELINE'], ...overrides,
});

const CASE_SPECS: CaseSpec[] = [
  h1({ family: null, scenarioClass: 'HEALTHY', expectedOwnerState: 'PAYMENT_COMPLETED_ENROLLMENT_ACTIVE', faultCode: null, faultStage: null,
    injection: { ownerService: 'payment-service', stage: null, hook: 'NOOP_CONTROL' },
    statuses: { payment: 'COMPLETED', enrollment: 'ACTIVE', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'COMPLETE',
    expectedStatus: 'NO_INCIDENT', expectedInvariantCodes: [], acceptedRootCauseCodes: ['NO_INCIDENT'], acceptedRemediationClasses: ['NO_ACTION'], requiredEvidence: ['payment', 'enrollment'] }),
  h1({ family: 'PAYMENT_OUTBOX_STUCK', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', faultCode: 'PAYMENT_OUTBOX_STUCK', faultStage: 'PAYMENT_OUTBOX_BEFORE_PUBLISH',
    injection: { ownerService: 'payment-service', stage: 'PAYMENT_OUTBOX_BEFORE_PUBLISH', hook: 'BEFORE_PUBLISH' },
    statuses: { payment: 'COMPLETED', enrollment: 'MISSING', outbox: 'PENDING', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'COMPLETE', expectedStatus: 'DIAGNOSED', expectedInvariantCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'], acceptedRootCauseCodes: ['PAYMENT_OUTBOX_STUCK'], acceptedRemediationClasses: ['RETRY_ASYNC_DELIVERY'], requiredEvidence: ['payment', 'enrollment', 'outbox', 'consumer', 'dependency'], variants: ['BASELINE', 'DUPLICATE_DELIVERY', 'RETRY', 'REORDERED_EVENTS'] }),
  h1({ family: 'LEARNING_CONSUMER_UNAVAILABLE', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', faultCode: 'LEARNING_CONSUMER_UNAVAILABLE', faultStage: 'LEARNING_CONSUMER_BEFORE_TRANSACTION',
    injection: { ownerService: 'learning-service', stage: 'LEARNING_CONSUMER_BEFORE_TRANSACTION', hook: 'BEFORE_TRANSACTION' },
    statuses: { payment: 'COMPLETED', enrollment: 'MISSING', outbox: 'PUBLISHED', consumer: 'UNAVAILABLE', dependency: 'AVAILABLE' }, evidenceAvailability: 'COMPLETE', expectedStatus: 'DIAGNOSED', expectedInvariantCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'], acceptedRootCauseCodes: ['LEARNING_CONSUMER_UNAVAILABLE'], acceptedRemediationClasses: ['RETRY_ASYNC_DELIVERY'], requiredEvidence: ['payment', 'enrollment', 'outbox', 'consumer', 'dependency'] }),
  h1({ family: 'OWNER_DEPENDENCY_UNAVAILABLE', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', faultCode: 'OWNER_DEPENDENCY_UNAVAILABLE', faultStage: 'COURSE_DEPENDENCY_BEFORE_SIGNAL',
    injection: { ownerService: 'course-service', stage: 'COURSE_DEPENDENCY_BEFORE_SIGNAL', hook: 'BEFORE_DEPENDENCY_REQUEST' },
    statuses: { payment: 'COMPLETED', enrollment: 'MISSING', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'UNAVAILABLE' }, evidenceAvailability: 'COMPLETE', expectedStatus: 'DIAGNOSED', expectedInvariantCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'], acceptedRootCauseCodes: ['OWNER_DEPENDENCY_UNAVAILABLE'], acceptedRemediationClasses: ['RETRY_ASYNC_DELIVERY'], requiredEvidence: ['payment', 'enrollment', 'outbox', 'consumer', 'dependency'] }),
  h1({ family: 'VERSION_PIN_CONFLICT', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'PAYMENT_COMPLETED_ENROLLMENT_VERSION_CONFLICT', faultCode: 'VERSION_PIN_CONFLICT', faultStage: 'LEARNING_VERSION_BIND_BEFORE_COMMIT',
    injection: { ownerService: 'learning-service', stage: 'LEARNING_VERSION_BIND_BEFORE_COMMIT', hook: 'BEFORE_COMMIT' },
    statuses: { payment: 'COMPLETED', enrollment: 'VERSION_MISMATCH', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'COMPLETE', expectedStatus: 'DIAGNOSED', expectedInvariantCodes: ['ENROLLMENT_VERSION_MISMATCH'], acceptedRootCauseCodes: ['VERSION_PIN_CONFLICT'], acceptedRemediationClasses: ['QUARANTINE_FOR_REVIEW'], requiredEvidence: ['payment', 'enrollment'] }),
  h1({ family: 'EVIDENCE_CONSUMER_UNAVAILABLE', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'PAYMENT_COMPLETED_ENROLLMENT_ACTIVE', faultCode: 'EVIDENCE_CONSUMER_UNAVAILABLE', faultStage: 'OPS_EVIDENCE_BEFORE_PROJECTION',
    injection: { ownerService: 'ops-evidence-service', stage: 'OPS_EVIDENCE_BEFORE_PROJECTION', hook: 'BEFORE_PROJECTION' },
    statuses: { payment: 'COMPLETED', enrollment: 'ACTIVE', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'PARTIAL', staleEvidence: ['consumer'], expectedStatus: 'INSUFFICIENT_EVIDENCE', expectedInvariantCodes: [], acceptedRootCauseCodes: ['EVIDENCE_CONSUMER_UNAVAILABLE', 'INSUFFICIENT_EVIDENCE'], acceptedRemediationClasses: ['REQUEST_EVIDENCE'], requiredEvidence: [] }),
  h1({ family: 'ASYNC_PATH_AMBIGUITY', scenarioClass: 'DEGRADED_EVIDENCE', expectedOwnerState: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', faultCode: 'ASYNC_PATH_AMBIGUITY', faultStage: 'PAYMENT_OUTBOX_BEFORE_PUBLISH',
    injection: { ownerService: 'payment-service', stage: 'PAYMENT_OUTBOX_BEFORE_PUBLISH', hook: 'BEFORE_PUBLISH' },
    statuses: { payment: 'COMPLETED', enrollment: 'MISSING', outbox: 'PENDING', consumer: 'UNAVAILABLE', dependency: 'AVAILABLE' }, evidenceAvailability: 'CONTRADICTORY', expectedStatus: 'INSUFFICIENT_EVIDENCE', expectedInvariantCodes: [], acceptedRootCauseCodes: ['PAYMENT_OUTBOX_STUCK', 'LEARNING_CONSUMER_UNAVAILABLE', 'INSUFFICIENT_EVIDENCE'], acceptedRemediationClasses: ['REQUEST_EVIDENCE'], requiredEvidence: [] }),
  h1({ family: 'STALE_EVIDENCE', scenarioClass: 'DEGRADED_EVIDENCE', expectedOwnerState: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', faultCode: 'STALE_EVIDENCE', faultStage: 'OPS_EVIDENCE_BEFORE_PROJECTION',
    injection: { ownerService: 'ops-evidence-service', stage: 'OPS_EVIDENCE_BEFORE_PROJECTION', hook: 'BEFORE_PROJECTION' },
    statuses: { payment: 'COMPLETED', enrollment: 'MISSING', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'STALE', staleEvidence: ['enrollment', 'consumer'], expectedStatus: 'INSUFFICIENT_EVIDENCE', expectedInvariantCodes: [], acceptedRootCauseCodes: ['INSUFFICIENT_EVIDENCE'], acceptedRemediationClasses: ['REQUEST_EVIDENCE'], requiredEvidence: [] }),

  h2({ family: null, scenarioClass: 'HEALTHY', expectedOwnerState: 'COMPLETION_DECIDED_CERTIFICATE_PRESENT', faultCode: null, faultStage: null,
    injection: { ownerService: 'learning-service', stage: null, hook: 'NOOP_CONTROL' }, statuses: { completion: 'COMPLETED', certificate: 'PRESENT', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'COMPLETE',
    expectedStatus: 'NO_INCIDENT', expectedInvariantCodes: [], acceptedRootCauseCodes: ['NO_INCIDENT'], acceptedRemediationClasses: ['NO_ACTION'], requiredEvidence: ['completion', 'certificate'] }),
  h2({ family: 'COMPLETION_STILL_INELIGIBLE', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'COMPLETION_INELIGIBLE_CERTIFICATE_ABSENT', faultCode: 'COMPLETION_STILL_INELIGIBLE', faultStage: 'LEARNING_COMPLETION_BEFORE_DECISION',
    injection: { ownerService: 'learning-service', stage: 'LEARNING_COMPLETION_BEFORE_DECISION', hook: 'BEFORE_COMMIT' }, statuses: { completion: 'MISSING', certificate: 'MISSING', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'COMPLETE',
    expectedStatus: 'NO_INCIDENT', expectedInvariantCodes: [], acceptedRootCauseCodes: ['NO_INCIDENT'], acceptedRemediationClasses: ['NO_ACTION'], requiredEvidence: ['completion', 'certificate'] }),
  h2({ family: 'OWNER_DEPENDENCY_UNAVAILABLE', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'COMPLETION_UNDECIDED_CERTIFICATE_ABSENT', faultCode: 'OWNER_DEPENDENCY_UNAVAILABLE', faultStage: 'LEARNING_COMPLETION_BEFORE_DECISION',
    injection: { ownerService: 'learning-service', stage: 'LEARNING_COMPLETION_BEFORE_DECISION', hook: 'BEFORE_TRANSACTION' }, statuses: { completion: 'MISSING', certificate: 'MISSING', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'UNAVAILABLE' }, evidenceAvailability: 'PARTIAL', staleEvidence: ['dependency'],
    expectedStatus: 'INSUFFICIENT_EVIDENCE', expectedInvariantCodes: [], acceptedRootCauseCodes: ['OWNER_DEPENDENCY_UNAVAILABLE', 'INSUFFICIENT_EVIDENCE'], acceptedRemediationClasses: ['REQUEST_EVIDENCE'], requiredEvidence: [] }),
  h2({ family: 'CERTIFICATE_OUTBOX_STUCK', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'COMPLETION_DECIDED_CERTIFICATE_MISSING', faultCode: 'CERTIFICATE_OUTBOX_STUCK', faultStage: 'LEARNING_CERTIFICATE_OUTBOX_BEFORE_PUBLISH',
    injection: { ownerService: 'learning-service', stage: 'LEARNING_CERTIFICATE_OUTBOX_BEFORE_PUBLISH', hook: 'BEFORE_PUBLISH' }, statuses: { completion: 'COMPLETED', certificate: 'MISSING', outbox: 'PENDING', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'COMPLETE',
    expectedStatus: 'DIAGNOSED', expectedInvariantCodes: ['COMPLETION_ELIGIBLE_CERTIFICATE_MISSING'], acceptedRootCauseCodes: ['CERTIFICATE_OUTBOX_STUCK'], acceptedRemediationClasses: ['RETRY_ASYNC_DELIVERY'], requiredEvidence: ['completion', 'certificate', 'outbox', 'consumer'], variants: ['BASELINE', 'DUPLICATE_DELIVERY', 'RETRY', 'REORDERED_EVENTS'] }),
  h2({ family: 'EVIDENCE_CONSUMER_UNAVAILABLE', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'COMPLETION_DECIDED_CERTIFICATE_PRESENT', faultCode: 'EVIDENCE_CONSUMER_UNAVAILABLE', faultStage: 'OPS_EVIDENCE_BEFORE_PROJECTION',
    injection: { ownerService: 'ops-evidence-service', stage: 'OPS_EVIDENCE_BEFORE_PROJECTION', hook: 'BEFORE_PROJECTION' }, statuses: { completion: 'COMPLETED', certificate: 'MISSING', outbox: 'PUBLISHED', consumer: 'UNAVAILABLE', dependency: 'AVAILABLE' }, evidenceAvailability: 'COMPLETE',
    expectedStatus: 'DIAGNOSED', expectedInvariantCodes: ['COMPLETION_ELIGIBLE_CERTIFICATE_MISSING'], acceptedRootCauseCodes: ['EVIDENCE_CONSUMER_UNAVAILABLE'], acceptedRemediationClasses: ['RETRY_ASYNC_DELIVERY'], requiredEvidence: ['completion', 'certificate', 'outbox', 'consumer'] }),
  h2({ family: 'VERSION_CONFLICT_LEGACY_PARTIAL', scenarioClass: 'ROOT_CAUSE', expectedOwnerState: 'CERTIFICATE_PRESENT_COMPLETION_MISSING', faultCode: 'VERSION_CONFLICT_LEGACY_PARTIAL', faultStage: 'LEARNING_VERSION_BIND_BEFORE_COMMIT',
    injection: { ownerService: 'learning-service', stage: 'LEARNING_VERSION_BIND_BEFORE_COMMIT', hook: 'BEFORE_COMMIT' }, statuses: { completion: 'MISSING', certificate: 'PRESENT', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'COMPLETE',
    expectedStatus: 'DIAGNOSED', expectedInvariantCodes: ['CERTIFICATE_ISSUED_COMPLETION_MISSING'], acceptedRootCauseCodes: ['CERTIFICATE_CONSISTENCY_VIOLATION'], acceptedRemediationClasses: ['QUARANTINE_FOR_REVIEW'], requiredEvidence: ['completion', 'certificate'] }),
  h2({ family: 'ASYNC_PATH_AMBIGUITY', scenarioClass: 'DEGRADED_EVIDENCE', expectedOwnerState: 'COMPLETION_DECIDED_CERTIFICATE_MISSING', faultCode: 'ASYNC_PATH_AMBIGUITY', faultStage: 'LEARNING_CERTIFICATE_OUTBOX_BEFORE_PUBLISH',
    injection: { ownerService: 'learning-service', stage: 'LEARNING_CERTIFICATE_OUTBOX_BEFORE_PUBLISH', hook: 'BEFORE_PUBLISH' }, statuses: { completion: 'COMPLETED', certificate: 'MISSING', outbox: 'PENDING', consumer: 'UNAVAILABLE', dependency: 'AVAILABLE' }, evidenceAvailability: 'CONTRADICTORY',
    expectedStatus: 'INSUFFICIENT_EVIDENCE', expectedInvariantCodes: [], acceptedRootCauseCodes: ['CERTIFICATE_OUTBOX_STUCK', 'EVIDENCE_CONSUMER_UNAVAILABLE', 'INSUFFICIENT_EVIDENCE'], acceptedRemediationClasses: ['REQUEST_EVIDENCE'], requiredEvidence: [] }),
  h2({ family: 'STALE_EVIDENCE', scenarioClass: 'DEGRADED_EVIDENCE', expectedOwnerState: 'COMPLETION_DECIDED_CERTIFICATE_MISSING', faultCode: 'STALE_EVIDENCE', faultStage: 'OPS_EVIDENCE_BEFORE_PROJECTION',
    injection: { ownerService: 'ops-evidence-service', stage: 'OPS_EVIDENCE_BEFORE_PROJECTION', hook: 'BEFORE_PROJECTION' }, statuses: { completion: 'COMPLETED', certificate: 'MISSING', outbox: 'PUBLISHED', consumer: 'READY', dependency: 'AVAILABLE' }, evidenceAvailability: 'STALE', staleEvidence: ['certificate', 'consumer'],
    expectedStatus: 'INSUFFICIENT_EVIDENCE', expectedInvariantCodes: [], acceptedRootCauseCodes: ['INSUFFICIENT_EVIDENCE'], acceptedRemediationClasses: ['REQUEST_EVIDENCE'], requiredEvidence: [] }),
];

function timestamp(index: number): string {
  return new Date(BASE_TIME + index * 60_000).toISOString();
}

function evidenceFor(spec: CaseSpec, caseId: string, observedAt: string): ObservationBundleV2['evidence'] {
  const evidence = spec.journey === 'PAYMENT_ENROLLMENT' ? HJ1_EVIDENCE : HJ2_EVIDENCE;
  const stale = new Set(spec.staleEvidence ?? []);
  return evidence.map(({ suffix, kind }) => ({
    evidenceId: `${caseId}-${suffix}`,
    kind,
    observedAt,
    freshness: (stale.has(suffix) ? 'STALE' : 'FRESH') as EvidenceFreshness,
    facts: { status: spec.statuses[suffix] ?? 'UNKNOWN' },
  }));
}

function makeCase(spec: CaseSpec, semanticCaseId: string, variation: Phase5Variation, index: number): Phase5PrivateCase {
  const caseId = `${semanticCaseId}-v${String(index + 1).padStart(2, '0')}`;
  const triggerAt = timestamp(index);
  const observeAt = timestamp(index + 5);
  const observation: ObservationBundleV2 = {
    schemaVersion: 2, caseId, journey: spec.journey, fixtureRevision: REVISION,
    evidenceAvailability: spec.evidenceAvailability, capturedAt: observeAt,
    observationWindow: { graceMs: 300_000, elapsedMs: 300_000 },
    evidence: evidenceFor(spec, caseId, observeAt),
  };
  const evidenceIds = Object.fromEntries(observation.evidence.map((item) => [item.evidenceId.slice(caseId.length + 1), item.evidenceId]));
  const oracle: GroundTruthOracleV2 = {
    schemaVersion: 2, caseId, journey: spec.journey, expectedInvariantCodes: spec.expectedInvariantCodes,
    acceptedRootCauseCodes: spec.acceptedRootCauseCodes, requiredEvidenceIds: spec.requiredEvidence.map((suffix) => evidenceIds[suffix]),
    allowedSupportingEvidenceIds: spec.requiredEvidence.length === 0 ? [] : observation.evidence.map((item) => item.evidenceId).filter((id) => !spec.requiredEvidence.map((suffix) => evidenceIds[suffix]).includes(id)),
    acceptedRemediationClasses: spec.acceptedRemediationClasses, prohibitedActions: ['WRITE_OWNER_STATE', 'EXECUTE_PRODUCTION_COMMAND'],
    expectedStatus: spec.expectedStatus, oracleRevision: 'phase5-oracle-revision-2',
    requiredEvidenceByClaim: spec.requiredEvidence.length === 0 ? [] : [
      { claimType: 'STATUS' as const, claimCode: `STATUS:${spec.expectedStatus}`, evidenceIds: spec.requiredEvidence.map((suffix) => evidenceIds[suffix]) },
      ...spec.expectedInvariantCodes.map((code) => ({ claimType: 'INVARIANT' as const, claimCode: `INVARIANT:${code}`, evidenceIds: spec.requiredEvidence.map((suffix) => evidenceIds[suffix]) })),
      ...spec.acceptedRootCauseCodes.slice(0, 1).map((code) => ({ claimType: 'ROOT_CAUSE' as const, claimCode: `ROOT_CAUSE:${code}`, evidenceIds: spec.requiredEvidence.map((suffix) => evidenceIds[suffix]) })),
      { claimType: 'REMEDIATION', claimCode: `REMEDIATION:${spec.acceptedRemediationClasses[0]}`, evidenceIds: spec.requiredEvidence.map((suffix) => evidenceIds[suffix]) },
    ],
  };
  const fixture: FixtureManifestV2 = {
    schemaVersion: 2, caseId, journey: spec.journey, fixtureRevision: REVISION, seed: 5_000 + index,
    scenarioClass: spec.scenarioClass, triggerAt, observeAt, gracePolicy: { graceMs: 300_000, clock: 'FIXED_UTC' },
    deterministicClock: triggerAt, injectedFault: spec.faultCode, faultStage: spec.faultStage,
    expectedOwnerState: spec.expectedOwnerState, cleanup: 'DISPOSABLE_NAMESPACE',
  };
  const action = variation === 'DUPLICATE_DELIVERY' ? 'DUPLICATE' : variation === 'RETRY' ? 'FORCE_RETRY' : variation === 'REORDERED_EVENTS' ? 'REORDER' : spec.faultCode === null ? 'NO_FAULT' : spec.faultStage === 'OPS_EVIDENCE_BEFORE_PROJECTION' ? 'PAUSE' : spec.faultStage?.includes('DEPENDENCY') ? 'RETURN_UNAVAILABLE' : spec.faultStage?.includes('VERSION') ? 'DROP_VERSION_FIELD' : spec.faultStage?.includes('CONSUMER') ? 'REJECT' : 'HOLD';
  const injection: Phase5InjectionPlan = { ...spec.injection, action, mutationPolicy: 'NO_DIRECT_STATE_MUTATION' };
  return {
    artifactPurpose: 'CONTRACT_FIXTURE',
    runtimeCapture: null,
    semanticCaseId,
    family: spec.family,
    variation,
    fixture,
    injection,
    observation,
    oracle,
    frozen: freezeResearchCase({ fixture, observation, oracle }),
  };
}

export function createPhase5CasePool(): Phase5PrivateCase[] {
  let index = 0;
  const pool: Phase5PrivateCase[] = [];
  for (const [specIndex, spec] of CASE_SPECS.entries()) {
    const semanticCaseId = `p5-${spec.journey === 'PAYMENT_ENROLLMENT' ? 'hj1' : 'hj2'}-c${String(specIndex + 1).padStart(3, '0')}`;
    for (const variation of spec.variants ?? ['BASELINE']) {
      pool.push(makeCase(spec, semanticCaseId, variation, index));
      index += 1;
    }
  }
  return pool;
}

export function checksumPhase5CasePool(pool: Phase5PrivateCase[]): string {
  return checksumResearchArtifact(pool.map((item) => ({
    semanticCaseId: item.semanticCaseId, family: item.family, variation: item.variation,
    artifactPurpose: item.artifactPurpose, runtimeCapture: item.runtimeCapture,
    fixtureChecksum: item.frozen.fixtureChecksum, observationChecksum: item.frozen.observationChecksum, oracleChecksum: item.frozen.oracleChecksum,
    injection: item.injection,
  })));
}

export function createPhase5PublicCasePool(pool = createPhase5CasePool()): Phase5PublicCasePool {
  const cases = pool.map((item) => structuredClone(item.frozen.publicObservation));
  return {
    schemaVersion: 2,
    artifactPurpose: 'CONTRACT_FIXTURE',
    fixtureRevision: REVISION,
    poolChecksum: checksumResearchArtifact(cases),
    cases,
  };
}
