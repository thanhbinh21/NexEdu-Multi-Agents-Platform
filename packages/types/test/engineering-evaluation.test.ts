import { describe, expect, it } from 'vitest';
import { evaluateEngineeringScenarios } from '../src/engineering-evaluation';

describe('engineering evaluation gate', () => {
  it('promotes only a complete matching scenario matrix', () => {
    const result = evaluateEngineeringScenarios({
      sourceRevision: 'git:test',
      contentFingerprint: 'packs:v1',
      policyVersion: 'knowledge:v1',
      scenarios: [
        { id: 'journey', category: 'DOMAIN_CORRECTNESS', expected: true, actual: true, artifactRef: 'artifact://journey' },
        { id: 'isolation', category: 'ROLE_ISOLATION', expected: true, actual: true, artifactRef: 'artifact://isolation' },
      ],
    });
    expect(result.status).toBe('PROMOTE_DEV_BASELINE');
    expect(result.humanLearningEffectiveness).toBe('NOT_EVALUATED');
    expect(result.passed).toBe(2);
  });

  it('holds when an expected artifact is absent', () => {
    const result = evaluateEngineeringScenarios({
      sourceRevision: 'git:test',
      contentFingerprint: 'packs:v1',
      policyVersion: 'knowledge:v1',
      scenarios: [{ id: 'recovery', category: 'RECOVERY', expected: true, actual: true, artifactRef: '  ' }],
    });
    expect(result.status).toBe('HOLD');
    expect(result.missingArtifacts).toEqual(['recovery']);
  });

  it('requires revision when observed behavior differs', () => {
    const result = evaluateEngineeringScenarios({
      sourceRevision: 'git:test',
      contentFingerprint: 'packs:v1',
      policyVersion: 'knowledge:v1',
      scenarios: [{ id: 'stale-context', category: 'RECOVERY', expected: true, actual: false, artifactRef: 'artifact://stale-context' }],
    });
    expect(result.status).toBe('REVISE');
    expect(result.mismatches).toHaveLength(1);
  });
});
