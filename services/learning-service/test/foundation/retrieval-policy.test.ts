import { describe, expect, it } from 'vitest';
import {
  classifyRetrievalPurpose,
  deterministicRetrievalGrader,
  nextFixedRetrievalState,
  type RetrievalPurpose,
} from '../../src/foundation/retrieval-policy.js';

const now = new Date('2026-09-07T00:00:00.000Z');

describe('retrieval policy', () => {
  it('normalizes deterministic answers on the server policy', () => {
    expect(deterministicRetrievalGrader('Idempotency  Key', '  idempotency key ')).toEqual({
      isCorrect: true,
      serverGraded: true,
      graderVersion: 'deterministic-v1',
    });
  });

  it('does not claim correctness when an item has no answer key', () => {
    expect(deterministicRetrievalGrader(null, 'anything')).toEqual({
      isCorrect: false,
      serverGraded: false,
      graderVersion: 'deterministic-v1',
    });
  });

  it.each([
    [false, 0, 1],
    [true, 0, 1],
    [true, 1, 3],
    [true, 2, 7],
    [true, 3, 14],
    [true, 8, 14],
  ])('uses fixed-v2 interval policy for correct=%s repetitions=%s', (isCorrect, repetitions, intervalDays) => {
    const result = nextFixedRetrievalState({ intervalDays: 7, repetitions, easeFactor: 2.5 }, isCorrect, now);
    expect(result.intervalDays).toBe(intervalDays);
    expect(result.dueAt).toEqual(new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000));
    expect(result.schedulerVersion).toBe('fixed-v2');
  });

  it('maps explicit and legacy item purpose deterministically', () => {
    const purposes: RetrievalPurpose[] = ['PERSONAL', 'TRAINING', 'DELAYED_RECALL', 'OUTCOME'];
    for (const purpose of purposes) expect(classifyRetrievalPurpose({ purpose })).toBe(purpose);
    expect(classifyRetrievalPurpose({ outcomeItem: true })).toBe('OUTCOME');
    expect(classifyRetrievalPurpose({ hasCohort: true })).toBe('DELAYED_RECALL');
    expect(classifyRetrievalPurpose({})).toBe('TRAINING');
  });
});
