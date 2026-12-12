import { describe, expect, it, vi } from 'vitest';
import { persistStudyMemory, projectStudyMemoryObservations } from '../../src/learning-companion/study-memory.js';

const at = new Date('2026-12-11T10:00:00.000Z');
const session = {
  id: '00000000-0000-4000-8000-000000000001',
  ownerId: 'learner-1',
  conversationId: '00000000-0000-4000-8000-000000000002',
  revision: 4,
  status: 'COMPLETED',
  sessionVersion: 2,
  summary: 'Completed a formative review.',
  payloadExpiresAt: new Date('2027-12-11T10:00:00.000Z'),
  tombstonedAt: null,
  studyState: {
    schemaVersion: 2,
    quizMode: 'BATCH_MCQ_V1',
    quizAnswers: [
      { questionId: '00000000-0000-4000-8000-000000000011', index: 1, selectedIndex: 1, isCorrect: false, focusConcept: 'HTTP caching', answeredAt: at.toISOString() },
      { questionId: '00000000-0000-4000-8000-000000000012', index: 2, selectedIndex: 0, isCorrect: true, focusConcept: 'HTTP caching', answeredAt: at.toISOString() },
      { questionId: '00000000-0000-4000-8000-000000000013', index: 3, selectedIndex: 2, isCorrect: true, focusConcept: 'Authorization', answeredAt: at.toISOString() },
    ],
    depth: 'STANDARD',
    evidenceMode: 'GENERAL',
    questionTarget: 3,
    currentQuestionIndex: 3,
    completedQuestionIds: [],
    currentQuestionAttemptCount: 0,
    agenda: [1, 2, 3].map(index => ({ index, topic: 'Review', evidenceMode: 'GENERAL' })),
  },
};

describe('durable study memory projections', () => {
  it('stores one source-bound formative observation per topic without answer content or a mastery claim', () => {
    const entries = projectStudyMemoryObservations(session as any);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      ownerId: 'learner-1', conversationId: session.conversationId, sourceSessionId: session.id,
      sourceRevision: 4, origin: 'AI_DERIVED', kind: 'FORMATIVE_PROGRESS', topic: 'HTTP caching',
    });
    expect(entries[0].observation).toContain('1/2');
    expect(entries[0].observation).toContain('chưa xác nhận mức độ thành thạo');
    expect(JSON.stringify(entries)).not.toMatch(/selectedIndex|correctIndex|prompt|choices/);
  });

  it('does not materialize active, tombstoned, expired, legacy or unanswered sessions', () => {
    expect(projectStudyMemoryObservations({ ...session, status: 'ACTIVE' } as any)).toEqual([]);
    expect(projectStudyMemoryObservations({ ...session, tombstonedAt: at } as any)).toEqual([]);
    expect(projectStudyMemoryObservations({ ...session, payloadExpiresAt: at } as any)).toEqual([]);
    expect(projectStudyMemoryObservations({ ...session, sessionVersion: 1 } as any)).toEqual([]);
    expect(projectStudyMemoryObservations({ ...session, studyState: { ...session.studyState, quizAnswers: [] } } as any)).toEqual([]);
  });

  it('binds each observation to the source revision and retention deadline', () => {
    const current = projectStudyMemoryObservations(session as any)[0];
    const corrected = projectStudyMemoryObservations({ ...session, revision: 5 } as any)[0];
    expect(current.expiresAt).toEqual(session.payloadExpiresAt);
    expect(corrected.sourceRevision).toBe(5);
    expect(corrected.sourceHash).not.toBe(current.sourceHash);
  });

  it('is idempotent for source replay and never revives forgotten memory', async () => {
    const rows: any[] = [];
    const tx: any = {
      aiLearnerMemory: {
        findMany: vi.fn(async () => rows.map(row => ({ ...row }))),
        create: vi.fn(async ({ data }: any) => { rows.push({ id: `memory-${rows.length + 1}`, revision: 1, tombstonedAt: null, ...data }); }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          const matches = rows.filter(row => row.ownerId === where.ownerId && (!where.sourceSessionId || row.sourceSessionId === where.sourceSessionId)
            && row.tombstonedAt === null && (!where.topicKey?.notIn || !where.topicKey.notIn.includes(row.topicKey))
            && (!where.id || row.id === where.id) && (!where.revision || row.revision === where.revision));
          for (const row of matches) applyMemoryUpdate(row, data);
          return { count: matches.length };
        }),
      },
    };
    await persistStudyMemory(tx, session as any, at);
    const original = rows.map(row => ({ ...row }));
    await persistStudyMemory(tx, session as any, at);
    expect(rows).toEqual(original);
    expect(rows.map(row => row.revision)).toEqual([1, 1]);

    rows[0]!.observation = null;
    rows[0]!.tombstonedAt = at;
    rows[0]!.revision += 1;
    const forgotten = { ...rows[0] };
    await persistStudyMemory(tx, session as any, at);
    expect(rows[0]).toEqual(forgotten);
  });

  it('supersedes corrected source revisions and tombstones topics removed by correction', async () => {
    const rows: any[] = [];
    const tx: any = {
      aiLearnerMemory: {
        findMany: vi.fn(async () => rows.map(row => ({ ...row }))),
        create: vi.fn(async ({ data }: any) => { rows.push({ id: `memory-${rows.length + 1}`, revision: 1, tombstonedAt: null, ...data }); }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          const matches = rows.filter(row => row.ownerId === where.ownerId && (!where.sourceSessionId || row.sourceSessionId === where.sourceSessionId)
            && row.tombstonedAt === null && (!where.topicKey?.notIn || !where.topicKey.notIn.includes(row.topicKey))
            && (!where.id || row.id === where.id) && (!where.revision || row.revision === where.revision));
          for (const row of matches) applyMemoryUpdate(row, data);
          return { count: matches.length };
        }),
      },
    };
    await persistStudyMemory(tx, session as any, at);
    const revisedState = { ...session.studyState, quizAnswers: [session.studyState.quizAnswers[0]] };
    await persistStudyMemory(tx, { ...session, revision: 5, summary: 'Corrected summary', studyState: revisedState } as any, at);
    expect(rows[0]).toMatchObject({ sourceRevision: 5, revision: 2, tombstonedAt: null });
    expect(rows[1]).toMatchObject({ revision: 2, tombstonedAt: at, observation: null });
  });
});

function applyMemoryUpdate(row: any, data: any) {
  for (const [key, value] of Object.entries(data)) row[key] = typeof value === 'object' && value !== null && 'increment' in value
    ? row[key] + (value as { increment: number }).increment : value;
}
