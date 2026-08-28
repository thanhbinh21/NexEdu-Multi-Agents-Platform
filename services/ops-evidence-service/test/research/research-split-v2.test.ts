import { describe, expect, it } from 'vitest';
import { createPhase5CasePool } from '../../src/research/phase5-case-pool.js';
import { freezePhase5ResearchSplit } from '../../src/research/research-split-v2.js';
import { checksumResearchArtifact, freezeResearchCase } from '../../src/research/research-contract-v2.js';

const SOURCE_REVISION = 'd'.repeat(40);

function runtimeCapturedPool() {
  return createPhase5CasePool().map((item) => {
    const observation = {
      ...item.observation,
      evidence: item.observation.evidence.map((evidence) => ({
        ...evidence,
        provenance: {
          sourceService: 'test-runtime', sourceEventType: `test.${evidence.kind.toLowerCase()}`,
          sourceEventId: evidence.evidenceId, sourceSchemaVersion: 1, occurredAt: evidence.observedAt,
          correlationId: item.semanticCaseId, causationId: null, payloadChecksum: 'e'.repeat(64),
          factChecksum: checksumResearchArtifact(evidence.facts),
        },
      })),
    };
    return {
      ...item,
      observation,
      frozen: freezeResearchCase({ fixture: item.fixture, observation, oracle: item.oracle }),
      artifactPurpose: 'RUNTIME_CAPTURE' as const,
      runtimeCapture: {
      captureRunId: 'runtime-capture-test',
      sourceRevision: SOURCE_REVISION,
      runtimeFingerprint: 'a'.repeat(64),
      observationChecksum: checksumResearchArtifact(observation),
      ownerEvidenceChecksum: 'b'.repeat(64),
      cleanupChecksum: 'c'.repeat(64),
      },
    };
  });
}

describe('research split v2', () => {
  it('freezes a deterministic public split without exposing held-out oracle data', () => {
    const pool = runtimeCapturedPool();
    const first = freezePhase5ResearchSplit(pool, SOURCE_REVISION, 'split-revision-1');
    const second = freezePhase5ResearchSplit(pool, SOURCE_REVISION, 'split-revision-1');

    expect(first).toEqual(second);
    expect(first.cases).toHaveLength(pool.length);
    expect(new Set(first.cases.map((item) => item.split))).toEqual(new Set(['DEVELOPMENT', 'PILOT', 'EVALUATION']));
    expect(JSON.stringify(first)).not.toMatch(/oracle|root[_-]?cause|injected|fault|expected/i);
    expect(first.bundleChecksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it('keeps every variation of one semantic case in the same split', () => {
    const pool = runtimeCapturedPool();
    const split = freezePhase5ResearchSplit(pool, SOURCE_REVISION, 'split-revision-1');
    const assignments = new Map<string, Set<string>>();

    pool.forEach((item, index) => {
      const values = assignments.get(item.semanticCaseId) ?? new Set<string>();
      values.add(split.cases[index].split);
      assignments.set(item.semanticCaseId, values);
    });

    expect([...assignments.values()].every((values) => values.size === 1)).toBe(true);
  });

  it('refuses to freeze contract fixtures as held-out evaluation evidence', () => {
    expect(() => freezePhase5ResearchSplit(
      createPhase5CasePool(),
      SOURCE_REVISION,
      'split-revision-1',
    )).toThrow(/runtime-captured/i);
  });

  it('refuses semantic variants that cross strata', () => {
    const pool = runtimeCapturedPool();
    const first = pool[0];
    const second = pool.find((item) => item.semanticCaseId !== first.semanticCaseId)!;
    const crossStratum = {
      ...second,
      semanticCaseId: first.semanticCaseId,
      fixture: { ...second.fixture, scenarioClass: 'DEGRADED_EVIDENCE' },
    };
    expect(() => freezePhase5ResearchSplit([first, crossStratum], SOURCE_REVISION, 'split-revision-1'))
      .toThrow(/multiple strata/i);
  });
});
