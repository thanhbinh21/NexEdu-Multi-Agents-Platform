import { describe, expect, it } from 'vitest';
import { createPhase5CasePool } from './phase5-case-pool.js';
import { freezePhase5ResearchSplit } from './research-split-v2.js';

describe('research split v2', () => {
  it('freezes a deterministic public split without exposing held-out oracle data', () => {
    const pool = createPhase5CasePool();
    const first = freezePhase5ResearchSplit(pool, 'source-revision-test', 'split-revision-1');
    const second = freezePhase5ResearchSplit(pool, 'source-revision-test', 'split-revision-1');

    expect(first).toEqual(second);
    expect(first.cases).toHaveLength(pool.length);
    expect(new Set(first.cases.map((item) => item.split))).toEqual(new Set(['DEVELOPMENT', 'PILOT', 'EVALUATION']));
    expect(JSON.stringify(first)).not.toMatch(/oracle|root[_-]?cause|injected|fault|expected/i);
    expect(first.bundleChecksum).toMatch(/^[a-f0-9]{64}$/);
  });
});
