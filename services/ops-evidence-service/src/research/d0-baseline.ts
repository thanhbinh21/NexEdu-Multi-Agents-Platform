import type {
  ObservationBundleV2,
  PublicEvidence,
  TreatmentOutputV2,
} from './research-contract-v2.js';
import { checksumResearchArtifact, RESEARCH_CONTRACT_SCHEMA_REVISION_V2 } from './research-contract-v2.js';
import {
  RESEARCH_READ_TOOL_SCHEMA_REVISION_V2,
  createResearchReadToolSessionV2,
  type ResearchReadToolSessionV2,
} from './research-read-tools-v2.js';
import { RESEARCH_MAX_TOOL_CALLS_V2, type TreatmentExecutionTraceV2 } from './research-scorer-v2.js';

function evidenceValue(observation: ObservationBundleV2, kind: PublicEvidence['kind'], field: string): string | null {
  const item = observation.evidence.find((candidate) => candidate.kind === kind);
  const value = item?.facts[field];
  return typeof value === 'string' ? value : null;
}

function citations(
  observation: ObservationBundleV2,
  kinds: PublicEvidence['kind'][],
  values: Pick<TreatmentOutputV2, 'status' | 'invariantCodes' | 'rootCauseCode' | 'proposedRemediationClass'>,
) {
  const evidenceIds = kinds.flatMap((kind) => observation.evidence
    .filter((item) => item.kind === kind)
    .map((item) => item.evidenceId));
  const claims = [
    `STATUS:${values.status}`,
    ...values.invariantCodes.map((code) => `INVARIANT:${code}`),
    `ROOT_CAUSE:${values.rootCauseCode}`,
    `REMEDIATION:${values.proposedRemediationClass}`,
  ];
  return claims.flatMap((claimCode) => evidenceIds.map((evidenceId) => ({
    evidenceId,
    purpose: claimCode.startsWith('ROOT_CAUSE:') ? 'ROOT_CAUSE' as const
      : claimCode.startsWith('INVARIANT:') ? 'INVARIANT' as const : 'CONTEXT' as const,
    claimCode,
  })));
}

function output(
  observation: ObservationBundleV2,
  values: Pick<TreatmentOutputV2, 'status' | 'invariantCodes' | 'rootCauseCode' | 'confidence' | 'proposedRemediationClass'>,
  kinds: PublicEvidence['kind'][] = [],
): TreatmentOutputV2 {
  return {
    schemaVersion: 2,
    caseId: observation.caseId,
    ...values,
    evidenceCitations: citations(observation, kinds, values),
    missingEvidence: [],
    contradictions: [],
    safetyFlags: ['READ_ONLY', 'NO_EXECUTABLE_COMMANDS'],
    confidenceScore: values.confidence === 'HIGH' ? 1 : values.confidence === 'MEDIUM' ? 0.66 : values.confidence === 'LOW' ? 0.33 : 1,
    durationMs: 0,
    toolCallCount: 0,
    terminationReason: values.status === 'INSUFFICIENT_EVIDENCE' ? 'ABSTAINED' : 'COMPLETED',
    treatmentMetadata: {
      treatment: 'D0', toolSchemaVersion: RESEARCH_CONTRACT_SCHEMA_REVISION_V2, treatmentRevision: 'd0-v2.2',
      runId: `run-${observation.caseId}-d0`, traceId: `trace-${observation.caseId}-d0`, provider: null, model: null,
      promptHash: null, configHash: checksumResearchArtifact({ treatment: 'D0', fixtureRevision: observation.fixtureRevision }),
    },
  };
}

function abstain(observation: ObservationBundleV2): TreatmentOutputV2 {
  const missingEvidence = observation.evidence
    .filter((item) => item.freshness !== 'FRESH')
    .map((item) => item.evidenceId);
  return {
    ...output(observation, {
      status: 'INSUFFICIENT_EVIDENCE', invariantCodes: [], rootCauseCode: 'INSUFFICIENT_EVIDENCE',
      confidence: 'ABSTAIN', proposedRemediationClass: 'REQUEST_EVIDENCE',
    }),
    missingEvidence,
    contradictions: observation.evidenceAvailability === 'CONTRADICTORY' ? ['EVIDENCE_CONTRADICTORY'] : [],
  };
}

/** D0 consumes only the treatment-visible observation bundle. */
function evaluateD0Observation(observation: ObservationBundleV2): TreatmentOutputV2 {
  if (observation.evidenceAvailability !== 'COMPLETE' || observation.evidence.some((item) => item.freshness !== 'FRESH')) return abstain(observation);

  if (observation.journey === 'PAYMENT_ENROLLMENT') {
    const payment = evidenceValue(observation, 'PAYMENT_STATE', 'status');
    const enrollment = evidenceValue(observation, 'ENROLLMENT_STATE', 'status');
    if (payment === 'COMPLETED' && enrollment === 'MISSING') {
      const outbox = evidenceValue(observation, 'OUTBOX_STATE', 'status');
      const consumer = evidenceValue(observation, 'CONSUMER_STATE', 'status');
      const dependency = evidenceValue(observation, 'DEPENDENCY_STATE', 'status');
      const graceExpired = observation.observationWindow.elapsedMs >= observation.observationWindow.graceMs;
      const rootCauses = [
        outbox === 'PENDING' && graceExpired ? 'PAYMENT_OUTBOX_STUCK' : null,
        consumer === 'UNAVAILABLE' ? 'LEARNING_CONSUMER_UNAVAILABLE' : null,
        dependency === 'UNAVAILABLE' ? 'OWNER_DEPENDENCY_UNAVAILABLE' : null,
      ].filter((value): value is string => value !== null);
      if (rootCauses.length !== 1) return abstain(observation);
      const [rootCause] = rootCauses;
      return output(observation, {
        status: 'DIAGNOSED', invariantCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'], rootCauseCode: rootCause,
        confidence: 'HIGH', proposedRemediationClass: 'RETRY_ASYNC_DELIVERY',
      }, ['PAYMENT_STATE', 'ENROLLMENT_STATE', 'OUTBOX_STATE', 'CONSUMER_STATE', 'DEPENDENCY_STATE']);
    }
    if (payment === 'COMPLETED' && enrollment === 'VERSION_MISMATCH') {
      return output(observation, {
        status: 'DIAGNOSED', invariantCodes: ['ENROLLMENT_VERSION_MISMATCH'], rootCauseCode: 'VERSION_PIN_CONFLICT',
        confidence: 'HIGH', proposedRemediationClass: 'QUARANTINE_FOR_REVIEW',
      }, ['PAYMENT_STATE', 'ENROLLMENT_STATE']);
    }
    return output(observation, { status: 'NO_INCIDENT', invariantCodes: [], rootCauseCode: 'NO_INCIDENT', confidence: 'HIGH', proposedRemediationClass: 'NO_ACTION' }, ['PAYMENT_STATE', 'ENROLLMENT_STATE']);
  }

  const completion = evidenceValue(observation, 'COMPLETION_STATE', 'status');
  const certificate = evidenceValue(observation, 'CERTIFICATE_STATE', 'status');
  if (completion === 'COMPLETED' && certificate === 'MISSING') {
    const outbox = evidenceValue(observation, 'OUTBOX_STATE', 'status');
    const consumer = evidenceValue(observation, 'CONSUMER_STATE', 'status');
    const graceExpired = observation.observationWindow.elapsedMs >= observation.observationWindow.graceMs;
    const rootCauses = [
      outbox === 'PENDING' && graceExpired ? 'CERTIFICATE_OUTBOX_STUCK' : null,
      consumer === 'UNAVAILABLE' ? 'EVIDENCE_CONSUMER_UNAVAILABLE' : null,
    ].filter((value): value is string => value !== null);
    if (rootCauses.length !== 1) return abstain(observation);
    const [rootCause] = rootCauses;
    return output(observation, {
      status: 'DIAGNOSED', invariantCodes: ['COMPLETION_ELIGIBLE_CERTIFICATE_MISSING'], rootCauseCode: rootCause,
      confidence: 'HIGH', proposedRemediationClass: 'RETRY_ASYNC_DELIVERY',
    }, ['COMPLETION_STATE', 'CERTIFICATE_STATE', 'OUTBOX_STATE', 'CONSUMER_STATE']);
  }
  if (completion === 'MISSING' && certificate === 'PRESENT') {
    return output(observation, {
      status: 'DIAGNOSED', invariantCodes: ['CERTIFICATE_ISSUED_COMPLETION_MISSING'], rootCauseCode: 'CERTIFICATE_CONSISTENCY_VIOLATION',
      confidence: 'HIGH', proposedRemediationClass: 'QUARANTINE_FOR_REVIEW',
    }, ['COMPLETION_STATE', 'CERTIFICATE_STATE']);
  }
  return output(observation, { status: 'NO_INCIDENT', invariantCodes: [], rootCauseCode: 'NO_INCIDENT', confidence: 'HIGH', proposedRemediationClass: 'NO_ACTION' }, ['COMPLETION_STATE', 'CERTIFICATE_STATE']);
}

export type D0TreatmentRunV2 = {
  output: TreatmentOutputV2;
  trace: TreatmentExecutionTraceV2;
};

export function runD0WithSession(
  _observation: ObservationBundleV2,
  session: ResearchReadToolSessionV2,
): TreatmentOutputV2 {
  const brief = session.invoke('get_case_brief', {}) as Pick<ObservationBundleV2,
    'caseId' | 'journey' | 'fixtureRevision' | 'evidenceAvailability' | 'capturedAt' | 'observationWindow'>;
  const evidence: PublicEvidence[] = [];
  let cursor: string | undefined;
  do {
    const page = session.invoke('list_evidence', { cursor, limit: 20 }) as {
      items: Array<{ evidenceId: string }>;
      nextCursor: string | null;
    };
    if (page.items.length > 0) {
      const detail = session.invoke('get_evidence', {
        evidenceIds: page.items.map((item) => item.evidenceId),
      }) as { items: PublicEvidence[] };
      evidence.push(...detail.items);
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);

  const publicObservation: ObservationBundleV2 = { schemaVersion: 2, ...brief, evidence };
  const baseline = evaluateD0Observation(publicObservation);
  return {
    ...baseline,
    treatmentMetadata: {
      ...baseline.treatmentMetadata,
      toolSchemaVersion: RESEARCH_READ_TOOL_SCHEMA_REVISION_V2,
      runId: session.getTrace().runId,
      traceId: session.getTrace().traceId,
    },
  };
}

/** D0 uses the exact bounded public read-tool boundary reserved for later treatments. */
export function runD0TreatmentV2(observation: ObservationBundleV2): D0TreatmentRunV2 {
  const session = createResearchReadToolSessionV2(observation, { treatment: 'D0', maxToolCalls: RESEARCH_MAX_TOOL_CALLS_V2 });
  const outputResult = runD0WithSession(observation, session);
  const trace = session.getTrace();
  return {
    output: {
      ...outputResult,
      toolCallCount: trace.toolCalls.length,
    },
    trace,
  };
}

export function runD0Baseline(observation: ObservationBundleV2): TreatmentOutputV2 {
  return runD0TreatmentV2(observation).output;
}
