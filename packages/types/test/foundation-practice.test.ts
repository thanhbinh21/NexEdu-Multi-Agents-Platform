import { describe, expect, it } from 'vitest';
import { gradeFoundationPracticeAnswer, type FoundationPracticeItem } from '../src/foundation-practice.js';

const item: FoundationPracticeItem = {
  key: 'HTTP_STATUS_AND_BODY',
  type: 'MULTIPLE_CHOICE',
  prompt: 'Which result satisfies the published response contract?',
  choices: [
    { key: 'A', text: '200 with {"items":[]}' },
    { key: 'B', text: '200 with {"data":[]}' },
  ],
  expectedAnswer: 'A',
  successFeedback: 'The response has the documented field.',
  explanation: 'An empty items array is a valid result when the contract permits it.',
};

describe('foundation deterministic practice', () => {
  it('grades a selected choice exactly and returns its authored explanation', () => {
    expect(gradeFoundationPracticeAnswer(item, 'A')).toEqual({
      isCorrect: true,
      expectedAnswer: 'A',
      successFeedback: item.successFeedback,
      explanation: item.explanation,
    });
    expect(gradeFoundationPracticeAnswer(item, 'B').isCorrect).toBe(false);
  });

  it('normalizes only whitespace and letter case for text answers', () => {
    const textItem = { ...item, type: 'TEXT' as const, expectedAnswer: 'ERROR_SHAPE' };
    expect(gradeFoundationPracticeAnswer(textItem, ' error_shape ').isCorrect).toBe(true);
    expect(gradeFoundationPracticeAnswer(textItem, 'empty').isCorrect).toBe(false);
  });

  it('accepts only explicitly authored equivalent answers', () => {
    const textItem = { ...item, type: 'TEXT' as const, expectedAnswer: '200 OK', acceptedAnswers: ['200 success'] };
    expect(gradeFoundationPracticeAnswer(textItem, '200   SUCCESS').isCorrect).toBe(true);
    expect(gradeFoundationPracticeAnswer(textItem, '2xx').isCorrect).toBe(false);
  });
});
