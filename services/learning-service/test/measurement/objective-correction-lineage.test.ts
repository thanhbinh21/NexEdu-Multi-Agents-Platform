import { describe, expect, it } from 'vitest';
import { resolveEffectiveObjectiveEvidenceAtCutoff } from '../../src/modules/measurement/capture.js';

describe('18-A3: Objective Assessment Correction Lineage at Cutoff (R18-04)', () => {
  const cutoff = new Date('2026-09-09T12:00:00.000Z');

  it('keeps evidence standing at cutoff even if superseded after cutoff', () => {
    const records = [
      {
        id: 'ev-v1',
        userId: 'user-1',
        attemptId: 'att-1',
        conceptKeys: ['RETRY'],
        createdAt: new Date('2026-09-08T10:00:00.000Z'), // Before cutoff
        supersedesEvidenceId: null,
        scoreEarned: 80,
        isPassed: true,
      },
      {
        id: 'ev-v2',
        userId: 'user-1',
        attemptId: 'att-2',
        conceptKeys: ['RETRY'],
        createdAt: new Date('2026-09-10T10:00:00.000Z'), // Post-cutoff correction/re-attempt
        supersedesEvidenceId: 'ev-v1',
        scoreEarned: 100,
        isPassed: true,
      },
    ];

    // At cutoff (Sept 9), ev-v1 was standing and NOT superseded yet!
    const effective = resolveEffectiveObjectiveEvidenceAtCutoff(records, cutoff);
    expect(effective.length).toBe(1);
    expect(effective[0].id).toBe('ev-v1');
    expect(effective[0].scoreEarned).toBe(80);
  });

  it('properly replaces evidence when superseded before cutoff', () => {
    const records = [
      {
        id: 'ev-v1',
        userId: 'user-1',
        attemptId: 'att-1',
        conceptKeys: ['RETRY'],
        createdAt: new Date('2026-09-08T08:00:00.000Z'),
        supersedesEvidenceId: null,
        scoreEarned: 50,
        isPassed: false,
      },
      {
        id: 'ev-v2',
        userId: 'user-1',
        attemptId: 'att-2',
        conceptKeys: ['RETRY'],
        createdAt: new Date('2026-09-08T11:00:00.000Z'), // Before cutoff
        supersedesEvidenceId: 'ev-v1',
        scoreEarned: 90,
        isPassed: true,
      },
    ];

    const effective = resolveEffectiveObjectiveEvidenceAtCutoff(records, cutoff);
    expect(effective.length).toBe(1);
    expect(effective[0].id).toBe('ev-v2');
    expect(effective[0].scoreEarned).toBe(90);
  });
});
