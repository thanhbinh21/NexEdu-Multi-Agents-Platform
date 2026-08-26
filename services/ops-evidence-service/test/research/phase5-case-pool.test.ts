import { describe, expect, it } from 'vitest';
import {
  checksumPhase5CasePool,
  createPhase5CasePool,
  createPhase5PublicCasePool,
  type Phase5PrivateCase,
} from '../../src/research/phase5-case-pool.js';
import { runD0TreatmentV2 } from '../../src/research/d0-baseline.js';
import { scoreTreatmentV2 } from '../../src/research/research-scorer-v2.js';

const PRIVATE_FIELDS = /injected|fault|root[_-]?cause|oracle|expected|stage/i;

function casesFor(journey: Phase5PrivateCase['fixture']['journey'], pool: Phase5PrivateCase[]) {
  return pool.filter((item) => item.fixture.journey === journey);
}

describe('Phase 5 deterministic case pool', () => {
  it('covers healthy, five fault families, degraded evidence, and delivery variations per journey', () => {
    const pool = createPhase5CasePool();

    for (const journey of ['PAYMENT_ENROLLMENT', 'COMPLETION_CERTIFICATE'] as const) {
      const cases = casesFor(journey, pool);
      expect(cases.filter((item) => item.fixture.scenarioClass === 'HEALTHY')).toHaveLength(1);
      expect(new Set(cases.map((item) => item.family).filter(Boolean)).size).toBeGreaterThanOrEqual(5);
      expect(cases.filter((item) => item.fixture.scenarioClass === 'DEGRADED_EVIDENCE').length).toBeGreaterThanOrEqual(2);
      expect(cases.some((item) => item.variation === 'DUPLICATE_DELIVERY')).toBe(true);
      expect(cases.some((item) => item.variation === 'RETRY')).toBe(true);
      expect(cases.some((item) => item.variation === 'REORDERED_EVENTS')).toBe(true);
    }
  });

  it('keeps injection truth and owner expectations out of public observations', () => {
    const pool = createPhase5CasePool();

    for (const item of pool) {
      expect(item.frozen.publicObservation).toEqual(item.observation);
      expect(JSON.stringify(item.frozen.publicObservation)).not.toMatch(PRIVATE_FIELDS);
      expect(item.injection.mutationPolicy).toBe('NO_DIRECT_STATE_MUTATION');
      expect(item.injection.ownerService).toBeTruthy();
      expect(item.injection.hook).toBeTruthy();
      expect(item.fixture.caseId).toBe(item.observation.caseId);
      expect(item.fixture.caseId).toBe(item.oracle.caseId);
    }

    const publicPool = createPhase5PublicCasePool(pool);
    expect(JSON.stringify(publicPool)).not.toMatch(PRIVATE_FIELDS);
    expect(publicPool.cases).toHaveLength(pool.length);
    expect(publicPool.poolChecksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it('is stable across repeated construction and keeps variants semantically grouped', () => {
    const first = createPhase5CasePool();
    const second = createPhase5CasePool();

    expect(checksumPhase5CasePool(first)).toBe(checksumPhase5CasePool(second));
    const bySemanticCase = new Map<string, Phase5PrivateCase[]>();
    for (const item of first) {
      const group = bySemanticCase.get(item.semanticCaseId) ?? [];
      group.push(item);
      bySemanticCase.set(item.semanticCaseId, group);
    }
    expect([...bySemanticCase.values()].some((group) => group.length >= 3)).toBe(true);
    expect(first.every((item) => item.fixture.cleanup === 'DISPOSABLE_NAMESPACE')).toBe(true);
    expect(first.every((item) => item.artifactPurpose === 'CONTRACT_FIXTURE' && item.runtimeCapture === null)).toBe(true);
  });

  it('validates D0/scorer wiring on contract fixtures without claiming evaluation accuracy', () => {
    const results = createPhase5CasePool().map((item) => {
      const treatment = runD0TreatmentV2(item.observation);
      return scoreTreatmentV2(item.observation, treatment.output, item.oracle, treatment.trace);
    });

    expect(results).not.toHaveLength(0);
    expect(results.every((result) => result.passed)).toBe(true);
  });
});
