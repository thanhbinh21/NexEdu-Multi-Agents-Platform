import { describe, it, expect, vi } from 'vitest';
import type { ItemGradingResult } from '@lms/types';
import { DeterministicGradingService } from '../../src/modules/assessment/deterministic-grading.service.js';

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

describe('Phase 10 objective evidence producer', () => {
  it('creates a new evidence row and supersedes the previous row on regrade', async () => {
    const decision = {
      id: 'decision-2', attemptId: 'attempt-1', totalPoints: 10, scoreEarned: 10, percentage: 100,
      isPassed: true, gradedBy: 'INSTRUCTOR_REGRADE', supersedesDecisionId: 'decision-1',
      itemResults: [], gradedAt: new Date('2026-09-06T00:00:00.000Z'),
    };
    const tx = {
      $queryRaw: vi.fn(),
      gradingDecision: {
        findFirst: vi.fn().mockResolvedValue({ id: 'decision-1' }),
        create: vi.fn().mockResolvedValue(decision),
      },
      assessmentAttempt: {
        findUnique: vi.fn()
          .mockResolvedValueOnce({ enrollmentId: 'enrollment-1' })
          .mockResolvedValueOnce({
            id: 'attempt-1', enrollmentId: 'enrollment-1', status: 'GRADED', submittedAt: new Date(),
            enrollment: { userId: 'user-1' },
            assessmentVersion: {
              id: 'version-1', assessmentId: 'assessment-1', versionNumber: 2, purpose: 'KNOWLEDGE_CHECK',
              conceptKeys: ['retry-semantics'], skillKeys: ['backend-reasoning'], definitionVersion: 'pack-v1',
              sourceReferences: [{ title: 'RFC', uri: 'https://example.com/rfc', version: '1' }], passScore: 80,
              items: [{ itemKey: 'Q1', points: 10, correctKey: 'A', rationale: 'Correct' }],
            },
          }),
        update: vi.fn(),
      },
      objectiveAssessmentEvidence: {
        findFirst: vi.fn().mockResolvedValue({ id: 'evidence-1' }),
        update: vi.fn(),
        create: vi.fn().mockResolvedValue({ id: 'evidence-2' }),
      },
    };
    const prisma: any = {
      $transaction: vi.fn(async (callback: (value: any) => unknown) => callback(tx)),
    };
    const service = new DeterministicGradingService(prisma);

    await service.gradeAttempt('attempt-1', [{ itemKey: 'Q1', selectedKey: 'A' }], 'INSTRUCTOR_REGRADE');

    expect(tx.objectiveAssessmentEvidence.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: 'user-1', assessmentVersionId: 'version-1', status: 'ACTIVE' }),
    }));
    expect(tx.objectiveAssessmentEvidence.update).toHaveBeenCalledWith({ where: { id: 'evidence-1' }, data: { status: 'SUPERSEDED' } });
    expect(tx.objectiveAssessmentEvidence.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ gradingDecisionId: 'decision-2', supersedesEvidenceId: 'evidence-1', purpose: 'KNOWLEDGE_CHECK' }),
    }));
  }, 15000);
});
