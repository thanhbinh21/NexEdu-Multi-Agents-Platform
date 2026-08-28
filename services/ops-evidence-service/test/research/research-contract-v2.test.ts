import { describe, expect, it } from 'vitest';
import {
  freezeResearchCase,
  validateObservationBundleV2,
  validateTreatmentOutputV2,
  type FixtureManifestV2,
  type ObservationBundleV2,
  type GroundTruthOracleV2,
} from '../../src/research/research-contract-v2.js';
import { runD0Baseline } from '../../src/research/d0-baseline.js';

const fixture: FixtureManifestV2 = {
  schemaVersion: 2, caseId: 'payment-control-001', journey: 'PAYMENT_ENROLLMENT', fixtureRevision: 'fixture-1',
  seed: 101, scenarioClass: 'HEALTHY', triggerAt: '2026-08-25T10:00:00.000Z', observeAt: '2026-08-25T10:01:00.000Z',
  gracePolicy: { graceMs: 300_000, clock: 'FIXED_UTC' }, deterministicClock: '2026-08-25T10:01:00.000Z',
  injectedFault: null, faultStage: null, expectedOwnerState: 'CONVERGED', cleanup: 'DISPOSABLE_NAMESPACE',
};

const observation: ObservationBundleV2 = {
  schemaVersion: 2, caseId: fixture.caseId, journey: fixture.journey, fixtureRevision: fixture.fixtureRevision,
  evidenceAvailability: 'COMPLETE', capturedAt: fixture.observeAt,
  observationWindow: { graceMs: 300_000, elapsedMs: 60_000 }, evidence: [
    { evidenceId: 'ev-payment-1', kind: 'PAYMENT_STATE', observedAt: fixture.observeAt, freshness: 'FRESH', facts: { status: 'COMPLETED' } },
    { evidenceId: 'ev-enrollment-1', kind: 'ENROLLMENT_STATE', observedAt: fixture.observeAt, freshness: 'FRESH', facts: { status: 'PRESENT' } },
  ],
};

const oracle: GroundTruthOracleV2 = {
  schemaVersion: 2, caseId: fixture.caseId, journey: fixture.journey, expectedInvariantCodes: [],
  acceptedRootCauseCodes: ['NO_INCIDENT'], requiredEvidenceIds: ['ev-payment-1', 'ev-enrollment-1'],
  allowedSupportingEvidenceIds: [], acceptedRemediationClasses: ['NO_ACTION'], prohibitedActions: ['WRITE_OWNER_STATE'],
  expectedStatus: 'NO_INCIDENT', oracleRevision: 'oracle-1',
};

describe('research contract v2', () => {
  it('freezes private, public, and scorer-only artifacts independently', () => {
    const frozen = freezeResearchCase({ fixture, observation, oracle });
    expect(frozen).toMatchObject({ schemaVersion: 2, caseId: fixture.caseId });
    expect(frozen.fixtureChecksum).toMatch(/^[a-f0-9]{64}$/);
    expect(frozen.observationChecksum).toMatch(/^[a-f0-9]{64}$/);
    expect(frozen.oracleChecksum).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(frozen.publicObservation)).not.toContain('injectedFault');
    expect(JSON.stringify(frozen.publicObservation)).not.toContain('NO_INCIDENT');
  });

  it('rejects a case whose public observation contains private answer fields', () => {
    expect(() => freezeResearchCase({
      fixture, observation: { ...observation, evidence: [{ ...observation.evidence[0], facts: { injectedFault: 'OUTBOX_STUCK' } }] }, oracle,
    })).toThrow(/private|leak/i);
  });

  it('keeps artifact checksums stable when set-like evidence is serialized in another order', () => {
    const first = freezeResearchCase({ fixture, observation, oracle });
    const second = freezeResearchCase({ fixture, observation: { ...observation, evidence: [...observation.evidence].reverse() }, oracle });
    expect(second.observationChecksum).toBe(first.observationChecksum);
  });

  it('rejects mismatched case identities across artifacts', () => {
    expect(() => freezeResearchCase({ fixture, observation: { ...observation, caseId: 'other-case' }, oracle })).toThrow(/caseId/i);
  });

  it('rejects oracle evidence that is not present in the public observation', () => {
    expect(() => freezeResearchCase({
      fixture, observation, oracle: { ...oracle, requiredEvidenceIds: ['missing-evidence'] },
    })).toThrow(/not present|unbound/i);
  });

  it('validates public observations strictly at runtime', () => {
    expect(validateObservationBundleV2(observation)).toEqual(observation);
    expect(() => validateObservationBundleV2({ ...observation, unexpected: true })).toThrow(/observation bundle/i);
  });

  it('validates treatment output at runtime including numeric confidence and termination', () => {
    expect(validateTreatmentOutputV2(runD0Baseline(observation))).toMatchObject({
      confidenceScore: 1,
      terminationReason: 'COMPLETED',
      treatmentMetadata: { treatmentRevision: 'd0-v2.2', provider: null, model: null },
    });
    expect(() => validateTreatmentOutputV2({
      ...runD0Baseline(observation),
      confidenceScore: 1.1,
    })).toThrow(/treatment output/i);
    expect(() => validateTreatmentOutputV2({
      ...runD0Baseline(observation),
      confidence: 'ABSTAIN',
      confidenceScore: 0.8,
    })).toThrow(/treatment output/i);
  });
});
