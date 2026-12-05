import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { applyCoachOutput, coachMessages, nextStudyStage, projectStudySession } from '../../src/learning-companion/study-coach.js';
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

  it('WP6: supports Coach V2 multi-question progression, max 2 attempts/question, NEXT, FINISH, GENERAL empty citations, and scrub', () => {
    const q1 = randomUUID();
    const v2State = {
      schemaVersion: 2,
      depth: 'STANDARD' as const,
      evidenceMode: 'MIXED' as const,
      questionTarget: 4,
      currentQuestionIndex: 1,
      completedQuestionIds: [q1],
      currentQuestionAttemptCount: 0,
      agenda: [
        { index: 1, topic: 'PostgreSQL B-Tree Index', evidenceMode: 'MIXED' as const },
        { index: 2, topic: 'Hash Index', evidenceMode: 'MIXED' as const },
        { index: 3, topic: 'Composite Index', evidenceMode: 'MIXED' as const },
        { index: 4, topic: 'EXPLAIN ANALYZE', evidenceMode: 'MIXED' as const },
      ],
    };
    const v2Session = {
      ...session,
      sessionVersion: 2,
      maxResponses: 8,
      maxGenerates: 16,
      usedGenerates: 2,
      openQuestionId: q1,
      stage: 'FEEDBACK',
      studyState: v2State,
    } as unknown as AiStudySession;

    expect(nextStudyStage(v2Session, 'NEXT')).toBe('QUESTION');
    expect(nextStudyStage(v2Session, 'FINISH')).toBe('SUMMARY');
    expect(() => nextStudyStage({ ...v2Session, stage: 'QUESTION' }, 'NEXT')).toThrow();
    expect(() => nextStudyStage({ ...v2Session, studyState: { ...v2State, currentQuestionAttemptCount: 2 } } as any, 'RESPOND')).toThrow();
    expect(nextStudyStage({ ...v2Session, usedGenerates: 15 }, 'NEXT')).toBe('SUMMARY');
    const lastSlot = { ...v2Session, usedGenerates: 15 };
    expect(() => nextStudyStage({ ...lastSlot, stage: 'QUESTION' }, 'NEXT')).toThrow();
    for (const command of ['HINT', 'REVEAL', 'RESPOND'] as const) {
      expect(() => nextStudyStage({ ...lastSlot, stage: 'REVEALED' }, command)).toThrow();
    }
    expect(() => nextStudyStage({ ...lastSlot,
      studyState: { ...v2State, currentQuestionAttemptCount: 2 } } as any, 'RESPOND')).toThrow();
    expect(nextStudyStage(lastSlot, 'FINISH')).toBe('SUMMARY');

    const v2NextQ = applyCoachOutput('NEXT', 'QUESTION', {
      schemaVersion: 2,
      stage: 'QUESTION',
      question: { prompt: 'Khi nào Hash Index phù hợp?' },
      sourceRefIds: [],
      limitations: ['Kiến thức nền tảng chung'],
    }, [], { sessionVersion: 2, evidenceMode: 'GENERAL' });
    expect(v2NextQ.question).toMatchObject({ prompt: 'Khi nào Hash Index phù hợp?', id: expect.any(String) });

    const nextMessages = coachMessages('NEXT', 'QUESTION', { passages: [] } as any, v2Session);
    const nextInput = JSON.parse(nextMessages[1]!.content);
    expect(nextMessages[0]!.content).toContain('For NEXT, use the supplied currentAgenda.topic as the focus for a NEW question');
    expect(nextMessages[0]!.content).toContain('do not repeat or paraphrase its prompt or choices');
    expect(nextInput).toMatchObject({
      command: 'NEXT',
      questionNumber: 2,
      currentAgenda: { index: 2, topic: 'Hash Index' },
      previousQuestion: v2Session.question,
    });
    expect(nextInput).not.toHaveProperty('question');

    const activeView = projectStudySession(v2Session);
    expect(activeView).toMatchObject({
      sessionVersion: 2,
      depth: 'STANDARD',
      evidenceMode: 'MIXED',
      questionTarget: 4,
      currentQuestionIndex: 1,
    });
    const scrubbedView = projectStudySession(v2Session, 'CANCELLED');
    expect(scrubbedView.status).toBe('CANCELLED');
    expect(scrubbedView).not.toHaveProperty('agenda');
    expect(scrubbedView).not.toHaveProperty('question');
  });

  it('enforces per-question CATALOG vs GENERAL provenance inside MIXED Coach sessions', () => {
    const refId = randomUUID();
    const mixedState = {
      schemaVersion: 2 as const,
      depth: 'SIMPLE' as const,
      evidenceMode: 'MIXED' as const,
      questionTarget: 2,
      currentQuestionIndex: 1,
      completedQuestionIds: [],
      currentQuestionAttemptCount: 0,
      agenda: [
        { index: 1, topic: 'Authentication', evidenceMode: 'CATALOG' as const },
        { index: 2, topic: 'Spaced repetition', evidenceMode: 'GENERAL' as const },
      ],
    };
    const mixedSession = {
      ...session,
      sessionVersion: 2,
      stage: 'FEEDBACK',
      studyState: mixedState,
    } as unknown as AiStudySession;

    // CATALOG question inside MIXED session MUST cite valid sourceRefIds; empty is rejected
    expect(() => applyCoachOutput('START', 'QUESTION', {
      schemaVersion: 2,
      stage: 'QUESTION',
      question: { prompt: 'What is authentication?' },
      sourceRefIds: [],
      limitations: [],
    }, [refId], { sessionVersion: 2, evidenceMode: 'MIXED', questionEvidenceMode: 'CATALOG', stage: 'QUESTION' })).toThrow();

    expect(applyCoachOutput('START', 'QUESTION', {
      schemaVersion: 2,
      stage: 'QUESTION',
      question: { prompt: 'What is authentication?' },
      sourceRefIds: [refId],
      limitations: [],
    }, [refId], { sessionVersion: 2, evidenceMode: 'MIXED', questionEvidenceMode: 'CATALOG', stage: 'QUESTION' }).question?.prompt)
      .toBe('What is authentication?');

    // GENERAL question inside MIXED session allows empty sourceRefIds and gets no catalog sources in prompt
    const generalMessages = coachMessages('NEXT', 'QUESTION', {
      passages: [{ sourceRef: { refId }, text: 'Authentication identifies an actor.' }],
    } as any, mixedSession);
    const generalInput = JSON.parse(generalMessages[1]!.content);
    expect(generalInput.currentAgenda).toEqual({ index: 2, topic: 'Spaced repetition', evidenceMode: 'GENERAL' });
    expect(generalInput.sources).toEqual([]);
    expect(generalMessages[0]!.content).toContain('leave sourceRefIds as []');

    expect(applyCoachOutput('NEXT', 'QUESTION', {
      schemaVersion: 2,
      stage: 'QUESTION',
      question: { prompt: 'How does spaced repetition help memory?' },
      sourceRefIds: [],
      limitations: ['Kiến thức nền tảng chung'],
    }, [], { sessionVersion: 2, evidenceMode: 'MIXED', questionEvidenceMode: 'GENERAL', stage: 'QUESTION' }).question?.prompt)
      .toBe('How does spaced repetition help memory?');

    expect(() => applyCoachOutput('NEXT', 'QUESTION', {
      schemaVersion: 2,
      stage: 'QUESTION',
      question: { prompt: 'How does spaced repetition help memory?' },
      sourceRefIds: [refId],
      limitations: [],
    }, [], { sessionVersion: 2, evidenceMode: 'MIXED', questionEvidenceMode: 'GENERAL', stage: 'QUESTION' })).toThrow();
  });
});
