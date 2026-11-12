import { describe, expect, it } from 'vitest';
import {
  classifyRetrievalPurpose,
  deterministicRetrievalGrader,
  nextFixedRetrievalState,
  type RetrievalPurpose,
} from '../../src/modules/roadmap-knowledge/knowledge/retrieval-policy.js';

const now = new Date('2026-09-07T00:00:00.000Z');

describe('retrieval policy', () => {
  it('normalizes deterministic answers on the server policy', () => {
    expect(deterministicRetrievalGrader('Idempotency  Key', '  idempotency key ')).toEqual({
      isCorrect: true,
      serverGraded: true,
      graderVersion: 'deterministic-v1',
    });
  });

  it('normalizes trailing punctuation and quotes', () => {
    expect(deterministicRetrievalGrader(
      'Không. Cần kiểm tra side effect count, trace, failure class, deadline và behavior khi request lặp hoặc đến trễ.',
      'không, cần kiểm tra side effect count, trace, failure class, deadline và behavior khi request lặp hoặc đến trễ'
    )).toEqual({
      isCorrect: true,
      serverGraded: true,
      graderVersion: 'deterministic-v1',
    });
  });

  it('keeps free-text concept overlap ungraded without an accepted-answer rubric', () => {
    const expected = 'Khi failure có khả năng tạm thời, operation có boundary lặp an toàn, còn deadline và budget, đồng thời có signal để dừng.';
    const responseValid = 'Failure có khả năng tạm thời, operation có boundary lặp an toàn, còn deadline budget và có signal dừng';
    expect(deterministicRetrievalGrader(expected, responseValid)).toEqual({
      isCorrect: false,
      serverGraded: false,
      graderVersion: 'deterministic-v1',
    });

    const responseIrrelevant = 'Tôi không nhớ rõ nhưng nghĩ là cứ thử lại';
    expect(deterministicRetrievalGrader(expected, responseIrrelevant)).toEqual({
      isCorrect: false,
      serverGraded: false,
      graderVersion: 'deterministic-v1',
    });
  });

  it('does not treat negated keyword overlap as a correct answer', () => {
    expect(deterministicRetrievalGrader('encrypt sensitive data', 'do not encrypt sensitive data')).toEqual({
      isCorrect: false,
      serverGraded: false,
      graderVersion: 'deterministic-v1',
    });
  });

  it('supports multiple acceptable candidates via pipe or json array', () => {
    expect(deterministicRetrievalGrader('Opt A | Opt B', 'opt b')).toEqual({
      isCorrect: true,
      serverGraded: true,
      graderVersion: 'deterministic-v1',
    });
    expect(deterministicRetrievalGrader(JSON.stringify(['First Choice', 'Second Choice']), 'second choice')).toEqual({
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

  it('does not award authoritative correctness from keyword coverage', () => {
    const expected = 'Exponential backoff jitter';
    const response = 'Sử dụng exponential backoff jitter';
    expect(deterministicRetrievalGrader(expected, response)).toEqual({
      isCorrect: false,
      serverGraded: false,
      graderVersion: 'deterministic-v1',
    });
  });

  it('avoids false-positive pass from sub-word substring matches', () => {
    const expected = 'Outbox pattern commit';
    // 'gian lận' contains 'an' and 'lận', which should not match words like 'outbox' or 'pattern'
    const responseWrong = 'Tôi gian lận khi làm bài thi';
    expect(deterministicRetrievalGrader(expected, responseWrong)).toEqual({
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
