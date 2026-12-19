import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  applyBatchQuizOutput,
  applyCoachOutput,
  adaptBatchQuizOrder,
  buildDeterministicBatchSummary,
  coachMessages,
  nextStudyStage,
  projectStudySession,
  resolveBatchChoiceIndex,
} from '../../src/learning-companion/study-coach.js';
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

    // SUMMARY on GENERAL session accepts both valid packet passage refs and []
    expect(applyCoachOutput('FINISH', 'SUMMARY', {
      schemaVersion: 2,
      stage: 'SUMMARY',
      summary: 'Tổng kết với nguồn ngữ cảnh từ gói dữ liệu.',
      sourceRefIds: [refId],
      limitations: ['Tóm tắt ngắn gọn.'],
    }, [refId], { sessionVersion: 2, evidenceMode: 'GENERAL', questionEvidenceMode: 'GENERAL', stage: 'SUMMARY' }).summary)
      .toContain('Tổng kết');

    expect(applyCoachOutput('FINISH', 'SUMMARY', {
      schemaVersion: 2,
      stage: 'SUMMARY',
      summary: 'Tổng kết kiến thức nền tảng.',
      sourceRefIds: [],
      limitations: ['Không có nguồn catalog.'],
    }, [refId], { sessionVersion: 2, evidenceMode: 'GENERAL', questionEvidenceMode: 'GENERAL', stage: 'SUMMARY' }).summary)
      .toContain('Tổng kết');
  });

  it('supports BATCH_MCQ_V1 validation, hidden-answer projection, choice parsing, deterministic summary, and opt-in REVEAL gating', () => {
    const refId = randomUUID();
    const rawQuestions = Array.from({ length: 5 }, (_, idx) => ({
      prompt: `Câu hỏi ${idx + 1}: B-Tree phù hợp cho truy vấn nào?`,
      choices: ['A. Truy vấn phạm vi và sắp xếp', 'B. Chỉ tìm kiếm vector', 'C. Lưu trữ blob nhị phân', 'D. Không cần khóa'],
      correctIndex: 0,
      explanation: `Giải thích ngắn cho câu ${idx + 1}: B-Tree giữ thứ tự khóa.`,
      focusConcept: `Khái niệm B-Tree ${idx + 1}`,
    }));

    const batch = applyBatchQuizOutput({
      schemaVersion: 1,
      questions: rawQuestions,
      sourceRefIds: [refId],
      limitations: [],
    }, [refId], { evidenceMode: 'CATALOG', questionTarget: 5 });

    expect(batch.items).toHaveLength(5);
    expect(batch.items[0]!.id).toMatch(/^[0-9a-f-]{36}$/iu);
    expect(batch.items[0]!.index).toBe(1);

    // Reject foreign refs or extra grade fields
    expect(() => applyBatchQuizOutput({
      schemaVersion: 1,
      questions: rawQuestions,
      sourceRefIds: ['foreign-ref'],
      limitations: [],
    }, [refId], { evidenceMode: 'CATALOG', questionTarget: 5 })).toThrow();

    expect(() => applyBatchQuizOutput({
      schemaVersion: 1,
      questions: [{ ...rawQuestions[0]!, grade: 10 }],
      sourceRefIds: [refId],
      limitations: [],
    }, [refId], { evidenceMode: 'CATALOG', questionTarget: 5 })).toThrow();

    expect(resolveBatchChoiceIndex('a', batch.items[0]!.choices)).toBe(0);
    expect(resolveBatchChoiceIndex('B. Chỉ tìm kiếm vector', batch.items[0]!.choices)).toBe(1);
    expect(resolveBatchChoiceIndex('2', batch.items[0]!.choices)).toBe(2);
    expect(resolveBatchChoiceIndex('Z', batch.items[0]!.choices)).toBeNull();

    const batchState = {
      schemaVersion: 2 as const,
      depth: 'SIMPLE' as const,
      evidenceMode: 'CATALOG' as const,
      questionTarget: 5,
      currentQuestionIndex: 1,
      completedQuestionIds: [] as string[],
      currentQuestionAttemptCount: 0,
      agenda: batch.items.map((item) => ({ index: item.index, topic: item.focusConcept, evidenceMode: 'CATALOG' as const })),
      quizMode: 'BATCH_MCQ_V1' as const,
      quizItems: batch.items,
      quizAnswers: [] as any[],
    };
    const batchSession = {
      ...session,
      sessionVersion: 2,
      stage: 'QUESTION',
      openQuestionId: batch.items[0]!.id,
      question: { id: batch.items[0]!.id, prompt: batch.items[0]!.prompt, choices: batch.items[0]!.choices },
      explanation: null,
      studyState: batchState,
    } as unknown as AiStudySession;

    // Hidden-answer protection before RESPOND
    const beforeAnswerView = projectStudySession(batchSession);
    expect(beforeAnswerView.quizMode).toBe('BATCH_MCQ_V1');
    expect(beforeAnswerView).not.toHaveProperty('quizItems');
    expect(beforeAnswerView).not.toHaveProperty('currentAnswer');
    expect(beforeAnswerView).not.toHaveProperty('explanation');
    expect(() => nextStudyStage(batchSession, 'REVEAL')).toThrow();
    expect(() => nextStudyStage(batchSession, 'NEXT')).toThrow();

    // After answering (REVEALED) -> currentAnswer projected & opt-in REVEAL allowed once
    const answeredState = {
      ...batchState,
      completedQuestionIds: [batch.items[0]!.id],
      currentQuestionAttemptCount: 1,
      quizAnswers: [
        {
          questionId: batch.items[0]!.id,
          index: 1,
          selectedIndex: 1,
          isCorrect: false,
          focusConcept: batch.items[0]!.focusConcept,
          answeredAt: new Date().toISOString(),
        },
        {
          questionId: batch.items[1]!.id,
          index: 2,
          selectedIndex: 0,
          isCorrect: true,
          focusConcept: batch.items[1]!.focusConcept,
          answeredAt: new Date().toISOString(),
        },
      ],
    };
    const revealedSession = {
      ...batchSession,
      stage: 'REVEALED',
      explanation: batch.items[0]!.explanation,
      studyState: answeredState,
    } as unknown as AiStudySession;

    expect(nextStudyStage(revealedSession, 'REVEAL')).toBe('REVEALED');
    expect(nextStudyStage(revealedSession, 'NEXT')).toBe('QUESTION');
    const revealedView = projectStudySession(revealedSession);
    expect(revealedView.currentAnswer).toMatchObject({
      selectedIndex: 1,
      correctIndex: 0,
      isCorrect: false,
      focusConcept: batch.items[0]!.focusConcept,
    });
    expect(revealedView.quizProgress).toMatchObject({ answeredCount: 2, correctCount: 1, totalCount: 5 });

    // Opt-in REVEAL disallowed after AI analysis already exists
    const analyzedSession = {
      ...revealedSession,
      studyState: {
        ...answeredState,
        aiDeepAnalysisByQuestionId: { [batch.items[0]!.id]: 'Phân tích chi tiết từ AI.' },
      },
    } as unknown as AiStudySession;
    expect(() => nextStudyStage(analyzedSession, 'REVEAL')).toThrow();
    expect(projectStudySession(analyzedSession).hasAiAnalysis).toBe(true);
    expect(projectStudySession(analyzedSession).currentAnswer?.aiAnalysis).toBe('Phân tích chi tiết từ AI.');

    // Deterministic summary covers right, missed, unanswered concepts without model call
    const summary = buildDeterministicBatchSummary('PostgreSQL Index', answeredState);
    expect(summary).toContain('2/5');
    expect(summary).toContain('1/2');
    expect(summary).toContain(batch.items[1]!.focusConcept);
    expect(summary).toContain(batch.items[0]!.focusConcept);
    const summaryView = projectStudySession({ ...analyzedSession, status: 'COMPLETED', stage: 'SUMMARY', summary } as AiStudySession);
    expect(summaryView.quizSummary).toMatchObject({
      targetCount: 5, answeredCount: 2, correctCount: 1, wrongCount: 1, unansweredCount: 3,
      topics: expect.arrayContaining([
        expect.objectContaining({ focusConcept: batch.items[0]!.focusConcept, wrongCount: 1, unansweredCount: 0 }),
        expect.objectContaining({ focusConcept: batch.items[1]!.focusConcept, correctCount: 1, unansweredCount: 0 }),
      ]),
    });

    const missed = batch.items.map((item, i) => ({
      questionId: item.id, index: i + 1, selectedIndex: (item.correctIndex + 1) % 4, isCorrect: false,
      focusConcept: item.focusConcept, answeredAt: new Date().toISOString(),
    }));
    const fullReview = projectStudySession({ ...analyzedSession, status: 'COMPLETED', stage: 'SUMMARY', summary,
      studyState: { ...answeredState, quizAnswers: missed },
    } as unknown as AiStudySession);
    expect(fullReview.quizSummary?.reviewItems).toHaveLength(5);
    expect(fullReview.quizSummary?.reviewItems).toContainEqual(expect.objectContaining({
      questionNumber: 5, explanation: batch.items[4]!.explanation,
    }));

    // Cancelled/Expired/Revoked scrubs all batch fields
    const cancelledView = projectStudySession(analyzedSession, 'CANCELLED');
    expect(cancelledView).not.toHaveProperty('quizMode');
    expect(cancelledView).not.toHaveProperty('currentAnswer');
    expect(cancelledView).not.toHaveProperty('quizProgress');
    expect(cancelledView).not.toHaveProperty('explanation');

    // Completed summary persists read-only even after nominal payloadExpiresAt
    const oldCompletedSession = {
      ...analyzedSession,
      status: 'COMPLETED',
      stage: 'SUMMARY',
      summary: 'Tổng kết ổn định.',
      payloadExpiresAt: new Date(Date.now() - 10_000),
      tombstonedAt: null,
    } as unknown as AiStudySession;
    expect(projectStudySession(oldCompletedSession).status).toBe('COMPLETED');
    expect(projectStudySession(oldCompletedSession).summary).toBe('Tổng kết ổn định.');

    // Tombstoned CANCELLED session stays CANCELLED (never falsely reported as EXPIRED)
    const cancelledTombstoned = {
      ...batchSession,
      status: 'CANCELLED',
      tombstonedAt: new Date(),
    } as unknown as AiStudySession;
    expect(projectStudySession(cancelledTombstoned).status).toBe('CANCELLED');

    // Accepts valid EXTERNAL/CATALOG refs and deduplicates repeated valid citations
    const extRefId = randomUUID();
    const dedupBatch = applyBatchQuizOutput({
      schemaVersion: 1,
      questions: rawQuestions,
      sourceRefIds: [extRefId, refId, extRefId],
      limitations: [],
    }, [refId, extRefId], { evidenceMode: 'MIXED', questionTarget: 5 });
    expect(dedupBatch.sourceRefIds).toEqual([extRefId, refId]);
  });

  it('accepts and preserves the exact requested batch size from 1 through 20', () => {
    const refId = randomUUID();
    for (const questionTarget of [1, 3, 5, 8, 10, 15, 20]) {
      const questions = Array.from({ length: questionTarget }, (_, idx) => ({
        agendaIndex: idx + 1,
        prompt: `Distinct question ${questionTarget}-${idx + 1}`,
        choices: ['A. First', 'B. Second', 'C. Third', 'D. Fourth'],
        correctIndex: idx % 4,
        explanation: `Reason ${idx + 1}`,
        focusConcept: `Concept ${idx + 1}`,
        difficulty: idx % 2 ? 'APPLICATION' as const : 'BASIC' as const,
        questionType: idx % 2 ? 'SCENARIO' as const : 'RECALL' as const,
        sourceRefIds: [refId],
      }));
      const result = applyBatchQuizOutput({ schemaVersion: 1, questions, sourceRefIds: [refId], limitations: [] }, [refId], {
        evidenceMode: 'CATALOG', questionTarget,
      });
      expect(result.items).toHaveLength(questionTarget);
      expect(result.items.map(item => item.index)).toEqual(Array.from({ length: questionTarget }, (_, idx) => idx + 1));
    }
    const metaQuestion = {
      prompt: 'How should the Study Coach ask one question at a time?',
      choices: ['A. One', 'B. Two', 'C. Three', 'D. Four'],
      correctIndex: 0,
      explanation: 'It controls pacing.',
      focusConcept: 'Study Coach pacing',
    };
    expect(() => applyBatchQuizOutput({ schemaVersion: 1, questions: [metaQuestion], sourceRefIds: [], limitations: [] }, [], {
      evidenceMode: 'GENERAL', questionTarget: 1,
    })).toThrow();
  });

  it('reorders only unopened questions using the latest answer and carries each question source with it', () => {
    const questionIds = Array.from({ length: 4 }, () => randomUUID());
    const sourceRefs = Array.from({ length: 4 }, () => randomUUID());
    const quizItems = [
      { id: questionIds[0]!, index: 1, agendaIndex: 1, prompt: 'Q1', choices: ['A', 'B', 'C', 'D'], correctIndex: 0,
        explanation: 'E1', focusConcept: 'Redis TTL', difficulty: 'BASIC' as const, questionType: 'RECALL' as const, sourceRefIds: [sourceRefs[0]!] },
      { id: questionIds[1]!, index: 2, agendaIndex: 2, prompt: 'Q2', choices: ['A', 'B', 'C', 'D'], correctIndex: 0,
        explanation: 'E2', focusConcept: 'Redis eviction', difficulty: 'BASIC' as const, questionType: 'RECALL' as const, sourceRefIds: [sourceRefs[1]!] },
      { id: questionIds[2]!, index: 3, agendaIndex: 3, prompt: 'Q3', choices: ['A', 'B', 'C', 'D'], correctIndex: 0,
        explanation: 'E3', focusConcept: 'Redis TTL', difficulty: 'BASIC' as const, questionType: 'SCENARIO' as const, sourceRefIds: [sourceRefs[2]!] },
      { id: questionIds[3]!, index: 4, agendaIndex: 4, prompt: 'Q4', choices: ['A', 'B', 'C', 'D'], correctIndex: 0,
        explanation: 'E4', focusConcept: 'Redis eviction', difficulty: 'APPLICATION' as const, questionType: 'CODE' as const, sourceRefIds: [sourceRefs[3]!] },
    ];
    const state = {
      schemaVersion: 2 as const, depth: 'STANDARD' as const, evidenceMode: 'CATALOG' as const, questionTarget: 4,
      currentQuestionIndex: 1, completedQuestionIds: [questionIds[0]!], currentQuestionAttemptCount: 1,
      agenda: quizItems.map(item => ({ index: item.index, topic: item.focusConcept, evidenceMode: 'CATALOG' as const,
        sourceRefIds: item.sourceRefIds })),
      quizMode: 'BATCH_MCQ_V1' as const, quizItems,
      quizAnswers: [{ questionId: questionIds[0]!, index: 1, selectedIndex: 1, isCorrect: false,
        focusConcept: 'Redis TTL', answeredAt: new Date().toISOString() }],
    };

    const adapted = adaptBatchQuizOrder(state);
    expect(adapted.quizItems?.map(item => item.id)).toEqual([questionIds[0], questionIds[2], questionIds[1], questionIds[3]]);
    expect(adapted.quizItems?.map(item => item.index)).toEqual([1, 2, 3, 4]);
    expect(adapted.quizItems?.map(item => item.agendaIndex)).toEqual([1, 2, 3, 4]);
    expect(adapted.agenda.map(item => item.sourceRefIds?.[0])).toEqual([sourceRefs[0], sourceRefs[2], sourceRefs[1], sourceRefs[3]]);
    expect(adapted.completedQuestionIds).toEqual([questionIds[0]]);
    expect(adapted.quizAnswers?.[0]?.questionId).toBe(questionIds[0]);

    const afterCorrect = adaptBatchQuizOrder({ ...state, quizAnswers: [{ ...state.quizAnswers[0]!, isCorrect: true }] });
    expect(afterCorrect.quizItems?.map(item => item.id)).toEqual([questionIds[0], questionIds[3], questionIds[2], questionIds[1]]);
    expect(afterCorrect.agenda.map(item => item.sourceRefIds?.[0])).toEqual([sourceRefs[0], sourceRefs[3], sourceRefs[2], sourceRefs[1]]);
  });

  it('keeps the requested one-question batch instead of applying the old five-question floor', () => {
    const question = {
      prompt: 'Question 1?',
      choices: ['A. First', 'B. Second', 'C. Third', 'D. Fourth'],
      correctIndex: 0,
      explanation: 'The first choice follows the stated rule.',
      focusConcept: 'Concept 1',
    };
    const batch = applyBatchQuizOutput({ schemaVersion: 1, questions: [question], sourceRefIds: [], limitations: [] }, [], {
      evidenceMode: 'GENERAL', questionTarget: 1,
    });
    expect(batch.items).toHaveLength(1);
  });
});
