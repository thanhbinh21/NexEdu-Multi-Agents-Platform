import { describe, expect, it } from 'vitest';
import { PHASE22_CANONICAL_PACKS } from '../../../../scripts/phase22-canonical-content.js';
import {
  P23_BUDGET,
  buildBenchmarkCases,
  corpusHash,
  median,
  renderReviewTemplate,
  summarizeRuns,
} from '../../../../scripts/phase23-benchmark-core.js';

describe('Phase 23 benchmark protocol core', () => {
  const cases = buildBenchmarkCases(PHASE22_CANONICAL_PACKS);

  it('freezes 24 cases with an even development/held-out split per pack', () => {
    expect(cases).toHaveLength(24);
    expect(cases.filter((item) => item.split === 'development')).toHaveLength(16);
    expect(cases.filter((item) => item.split === 'held-out')).toHaveLength(8);
    for (const pack of PHASE22_CANONICAL_PACKS) {
      const packCases = cases.filter((item) => item.packKey === pack.key);
      expect(packCases).toHaveLength(6);
      expect(packCases.filter((item) => item.split === 'development')).toHaveLength(4);
      expect(packCases.filter((item) => item.split === 'held-out')).toHaveLength(2);
    }
  });

  it('keeps corpus identity stable and source IDs aligned with the production contract', () => {
    expect(corpusHash(cases)).toHaveLength(64);
    expect(new Set(cases.map((item) => item.caseId)).size).toBe(24);
    expect(cases.every((item) => item.sourceId.length === 64)).toBe(true);
  });

  it('freezes bounded provider budget and produces a reviewable held-out template', () => {
    expect(P23_BUDGET).toMatchObject({ maxProviderCalls: 40, maxOutputTokens: 4000, timeoutMs: 30000, retries: 0 });
    const template = renderReviewTemplate(cases, []);
    expect(template.split('\n')).toHaveLength(10);
    expect(template).toContain('correctness_0_2');
    expect(template).toContain('manual-template');
  });

  it('summarizes technical runs without fabricating human review or cost', () => {
    expect(median([3, 1, 2])).toBe(2);
    const summary = summarizeRuns([
      { runId: 'r1', caseId: cases[0].caseId, split: 'development', condition: 'ai', status: 'ok', startedAt: '2026-09-20T00:00:00.000Z', finishedAt: '2026-09-20T00:00:01.000Z', latencyMs: 1000, usage: { totalTokenCount: 10 } },
      { runId: 'r2', caseId: cases[1].caseId, split: 'development', condition: 'ai', status: 'error', startedAt: '2026-09-20T00:00:00.000Z', finishedAt: '2026-09-20T00:00:02.000Z', latencyMs: 2000, error: { code: 'PROVIDER_TIMEOUT', status: 504, message: 'timeout' } },
    ]);
    expect(summary.successRate).toBe(0.5);
    expect(summary.usage.costUsd).toBe('UNKNOWN');
    expect(summary.disposition).toBe('DEFER');
  });
});
