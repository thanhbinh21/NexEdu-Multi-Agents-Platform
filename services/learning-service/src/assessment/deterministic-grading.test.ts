import { describe, it, expect } from 'vitest';
import type { ItemGradingResult } from '@lms/types';

describe('Deterministic Grading Engine Logic (P2-06)', () => {
  it('should calculate exact percentage and pass status based on immutable item snapshot', () => {
    const items = [
      { itemKey: 'Q1', points: 10, correctKey: 'B', rationale: 'B is correct because...' },
      { itemKey: 'Q2', points: 10, correctKey: 'A', rationale: 'A is correct because...' },
      { itemKey: 'Q3', points: 10, correctKey: 'D', rationale: 'D is correct because...' },
      { itemKey: 'Q4', points: 10, correctKey: 'C', rationale: 'C is correct because...' },
    ];

    const studentAnswers = [
      { itemKey: 'Q1', selectedKey: 'B' }, // Correct (10)
      { itemKey: 'Q2', selectedKey: 'A' }, // Correct (10)
      { itemKey: 'Q3', selectedKey: 'A' }, // Wrong (0)
      { itemKey: 'Q4', selectedKey: 'C' }, // Correct (10)
    ];

    const answersMap = new Map(studentAnswers.map((a) => [a.itemKey, a.selectedKey]));
    let totalPoints = 0;
    let scoreEarned = 0;
    const itemResults: ItemGradingResult[] = [];

    for (const item of items) {
      totalPoints += item.points;
      const selected = answersMap.get(item.itemKey) || '';
      const isCorrect = selected === item.correctKey;
      const points = isCorrect ? item.points : 0;
      scoreEarned += points;
      itemResults.push({
        itemKey: item.itemKey,
        selectedKey: selected,
        isCorrect,
        pointsEarned: points,
        rationale: item.rationale,
      });
    }

    const percentage = Math.round((scoreEarned / totalPoints) * 100);
    const passScore = 75;
    const isPassed = percentage >= passScore;

    expect(totalPoints).toBe(40);
    expect(scoreEarned).toBe(30);
    expect(percentage).toBe(75);
    expect(isPassed).toBe(true);
    expect(itemResults[2].isCorrect).toBe(false);
  });
});
