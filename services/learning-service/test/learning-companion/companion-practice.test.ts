import { describe, expect, it } from 'vitest';
import { parseCompanionPractice, parseStoredCompanionPractice, projectCompanionPractice } from '../../src/agent-owner/learning-companion/companion-practice.js';
const raw = {questions: [{kind: 'MCQ', prompt: 'Choose a valid statement', options: ['One', 'Two', 'Three', 'Four'], answer: 1, hint: 'Think carefully', explanation: 'The second statement holds.', citationRefs: []}], groundingStatus: 'GENERAL'};
describe('informal companion practice', () => {
  it('omits all answer keys before reveal and keeps reveal monotonic', () => {
    const result = parseCompanionPractice(raw, {count: 3, format: 'MCQ'});
    const initial = projectCompanionPractice(result, {});
    expect(initial.actualCount).toBe(1);
    expect(initial.questions[0]).not.toHaveProperty('hint');
    expect(initial.questions[0]).not.toHaveProperty('answer');
    expect(initial.questions[0]).not.toHaveProperty('explanation');
    const id = result.questions[0]!.id;
    const revealed = projectCompanionPractice(result, {[id]: 'EXPLANATION'});
    expect(revealed.questions[0]!.answer).toBe(result.questions[0]!.options![1]!.id);
    expect(revealed.questions[0]!.revealedStage).toBe('EXPLANATION');
  });
  it('rejects malformed options, keys, counts, formats and unsupported citations', () => {
    for (const question of [{...raw.questions[0], options: ['One']}, {...raw.questions[0], options: ['Same', 'Same', 'Three', 'Four']}, {...raw.questions[0], answer: 4}, {...raw.questions[0], citationRefs: ['invented']}]) {
      expect(() => parseCompanionPractice({...raw, questions: [question]}, {count: 3, format: 'MCQ'})).toThrow();
    }
    expect(() => parseCompanionPractice(raw, {count: 0, format: 'MCQ'})).toThrow();
    expect(() => parseCompanionPractice(raw, {count: 1, format: 'SHORT_ANSWER'})).toThrow();
    expect(() => parseCompanionPractice({...raw, questions: []}, {count: 3, format: 'MCQ'})).toThrow();
  });
  it('accepts only the strict server-owned stored result with opaque IDs and valid MCQ answers', () => {
    const stored = parseCompanionPractice(raw, {count: 3, format: 'MCQ'});
    expect(parseStoredCompanionPractice(stored)).toEqual(stored);
    expect(() => parseStoredCompanionPractice({...stored, questions: [{...stored.questions[0]!, id: 'model-id'}]})).toThrow();
    expect(() => parseStoredCompanionPractice({...stored, questions: [{...stored.questions[0]!, answer: 'not-an-option-id'}]})).toThrow();
    expect(() => parseStoredCompanionPractice({...stored, questions: [{...stored.questions[0]!, options: stored.questions[0]!.options!.map(option => ({...option, text: 'duplicate'}))}]})).toThrow();
    expect(() => parseStoredCompanionPractice({...stored, questions: [{...stored.questions[0]!, citationRefs: ['11111111-1111-4111-8111-111111111111']}]})).toThrow();
    expect(() => parseStoredCompanionPractice({...stored, requestedCount: 2, questions: [stored.questions[0]!, {...stored.questions[0]!}]})).toThrow();
    expect(() => parseStoredCompanionPractice({...stored, questions: [{...stored.questions[0]!, options: stored.questions[0]!.options!.map((option, index) => ({...option, id: index ? option.id : stored.questions[0]!.options![1]!.id}))}]})).toThrow();
    expect(() => parseStoredCompanionPractice({...stored, unexpected: true})).toThrow();
  });
});
