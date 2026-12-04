import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { applyCoachOutput, nextStudyStage, projectStudySession } from '../../src/learning-companion/study-coach.js';
import type { AiStudySession } from '../../src/generated/prisma/index.js';

const now = new Date();
const id = randomUUID();
const session = {
  id, ownerId: 'learner', conversationId: randomUUID(), stage: 'QUESTION', status: 'ACTIVE', revision: 2,
  goal: 'Explain interfaces', question: { id: randomUUID(), prompt: 'What is an interface?' },
  openQuestionId: randomUUID(), feedback: null, hint: null, explanation: null, summary: null,
  pendingTurnId: null, responseCount: 0, maxResponses: 12, usedGenerates: 1, reservedGenerates: 0,
  maxGenerates: 24, tombstonedAt: null, createdAt: now, payloadExpiresAt: new Date(+now + 60_000),
} as unknown as AiStudySession;
const base = { schemaVersion: 1, sourceRefIds: ['passage'], limitations: [] };

describe('Study Coach stage and source authority', () => {
  it('assigns its own question id and refuses early explanations, foreign refs and grade fields', () => {
    const output = { ...base, stage: 'QUESTION', question: { prompt: 'Give an example.' } };
    expect(applyCoachOutput('START', 'QUESTION', output, ['passage']).question).toMatchObject({ prompt: 'Give an example.', id: expect.any(String) });
    for (const changed of [{ explanation: 'The answer' }, { sourceRefIds: ['foreign'] }, { grade: 100 },
      { question: { prompt: 'Give an example.', correctOption: 1 } }, { summary: 'Spoiler' }]) {
      expect(() => applyCoachOutput('START', 'QUESTION', { ...output, ...changed }, ['passage'])).toThrow();
    }
  });
  it('does not replace an open question with a new model question when providing a hint', () => {
    expect(applyCoachOutput('HINT', 'FEEDBACK', { ...base, stage: 'FEEDBACK', hint: 'Think of a contract.', feedback: 'Try again.' }, ['passage']))
      .toEqual({ hint: 'Think of a contract.' });
  });
  it('requires a current open question and ends the final allowed response with a bounded summary', () => {
    expect(nextStudyStage(session, 'RESPOND')).toBe('FEEDBACK');
    expect(nextStudyStage({ ...session, responseCount: 11 }, 'RESPOND')).toBe('SUMMARY');
    expect(() => nextStudyStage({ ...session, pendingTurnId: randomUUID() }, 'RESPOND')).toThrow();
    expect(() => nextStudyStage({ ...session, openQuestionId: null }, 'REVEAL')).toThrow();
  });
  it('withholds expired, cancelled or revoked content on reload, even if old fields are still present', () => {
    for (const status of ['REVOKED', 'CANCELLED'] as const) {
      expect(projectStudySession(session, status)).not.toHaveProperty('question');
    }
    expect(projectStudySession({ ...session, payloadExpiresAt: now })).toMatchObject({ status: 'EXPIRED' });
    expect(projectStudySession({ ...session, payloadExpiresAt: now })).not.toHaveProperty('goal');
    expect(projectStudySession({ ...session, explanation: 'private' })).not.toHaveProperty('explanation');
  });
  it('ignores nullish optional keys while rejecting non-empty disallowed keys for the stage', () => {
    const startOutput = {
      ...base,
      stage: 'QUESTION',
      question: { prompt: 'Explain interface contracts.', choices: null },
      feedback: null,
      hint: undefined,
      explanation: null,
      summary: null,
    };
    expect(applyCoachOutput('START', 'QUESTION', startOutput, ['passage']).question)
      .toMatchObject({ prompt: 'Explain interface contracts.', id: expect.any(String) });
    expect(() => applyCoachOutput('START', 'QUESTION', { ...startOutput, explanation: 'Answer spoiler' }, ['passage'])).toThrow();
    expect(() => applyCoachOutput('START', 'QUESTION', { ...startOutput, feedback: 'Premature feedback' }, ['passage'])).toThrow();
  });
});
