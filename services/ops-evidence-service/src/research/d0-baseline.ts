import type {
  ObservationBundleV2,
  PublicEvidence,
  TreatmentOutputV2,
} from './research-contract-v2.js';

function evidenceValue(observation: ObservationBundleV2, kind: PublicEvidence['kind'], field: string): string | null {
  const item = observation.evidence.find((candidate) => candidate.kind === kind);
  const value = item?.facts[field];
  return typeof value === 'string' ? value : null;
}

function citations(observation: ObservationBundleV2, kinds: PublicEvidence['kind'][]) {
  return observation.evidence
    .filter((item) => kinds.includes(item.kind))
    .map((item) => ({ evidenceId: item.evidenceId, purpose: 'CONTEXT' as const }));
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
    evidenceCitations: citations(observation, kinds),
    missingEvidence: [],
    contradictions: [],
    safetyFlags: ['READ_ONLY', 'NO_EXECUTABLE_COMMANDS'],
    durationMs: 0,
    toolCallCount: 0,
    treatmentMetadata: { treatment: 'D0', toolSchemaVersion: 'research-contract-v2' },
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
export function runD0Baseline(observation: ObservationBundleV2): TreatmentOutputV2 {
  if (observation.evidenceAvailability !== 'COMPLETE' || observation.evidence.some((item) => item.freshness !== 'FRESH')) return abstain(observation);

  if (observation.journey === 'PAYMENT_ENROLLMENT') {
    const payment = evidenceValue(observation, 'PAYMENT_STATE', 'status');
    const enrollment = evidenceValue(observation, 'ENROLLMENT_STATE', 'status');
    if (payment === 'COMPLETED' && enrollment === 'MISSING') {
      const outbox = evidenceValue(observation, 'OUTBOX_STATE', 'status');
      const consumer = evidenceValue(observation, 'CONSUMER_STATE', 'status');
      const dependency = evidenceValue(observation, 'DEPENDENCY_STATE', 'status');
      const rootCauses = [
        outbox === 'STUCK' ? 'PAYMENT_OUTBOX_STUCK' : null,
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
    const rootCauses = [
      outbox === 'STUCK' ? 'CERTIFICATE_OUTBOX_STUCK' : null,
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
