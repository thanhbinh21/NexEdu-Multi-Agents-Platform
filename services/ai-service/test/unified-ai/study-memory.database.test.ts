import { spawnSync } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { persistConversationMemory } from '../../src/learning-companion/conversation-memory.js';
import { UnifiedCompanionService } from '../../src/learning-companion/unified-companion.service.js';
import { UnifiedWorkspaceService } from '../../src/learning-companion/unified-workspace.service.js';
import { persistStudyMemory } from '../../src/learning-companion/study-memory.js';
import { CompanionService } from '../../src/learning-companion/companion.service.js';
import { projectLearnerMemory } from '../../src/learning-companion/unified-context.js';

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI long-term memory lifecycle on Development PostgreSQL', () => {
  const ownerId = randomUUID();
  const conversationId = randomUUID();
  const currentConversationId = randomUUID();
  const sessionId = randomUUID();
  const memoryOwnerId = randomUUID();
  const memoryConversationIds = [randomUUID(), randomUUID()];
  const finishConversationId = randomUUID();
  const validUntil = new Date(Date.now() + 60 * 60_000);
  const studyState = {
    schemaVersion: 2,
    quizMode: 'BATCH_MCQ_V1',
    quizAnswers: [
      { questionId: randomUUID(), index: 1, selectedIndex: 1, isCorrect: false, focusConcept: 'HTTP caching', answeredAt: new Date().toISOString() },
      { questionId: randomUUID(), index: 2, selectedIndex: 0, isCorrect: true, focusConcept: 'HTTP caching', answeredAt: new Date().toISOString() },
      { questionId: randomUUID(), index: 3, selectedIndex: 2, isCorrect: true, focusConcept: 'Authorization', answeredAt: new Date().toISOString() },
    ],
    depth: 'STANDARD', evidenceMode: 'GENERAL', questionTarget: 3, currentQuestionIndex: 3,
    completedQuestionIds: [], currentQuestionAttemptCount: 0,
    agenda: [1, 2, 3].map(index => ({ index, topic: 'Review', evidenceMode: 'GENERAL' })),
  };
  let prisma: PrismaService | undefined;

  beforeAll(async () => {
    const target = resolveDevelopmentTarget('ai');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL_AI).toBe(target.connectionString);
    prisma = new PrismaService();
  });

  afterAll(async () => {
    if (!prisma) prisma = new PrismaService();
    await prisma.aiLearnerMemory.deleteMany({ where: { ownerId: { in: [ownerId, memoryOwnerId] } } });
    await prisma.aiStudySession.deleteMany({ where: { id: sessionId, ownerId } });
    await prisma.learningCompanionConversation.deleteMany({ where: { id: { in: [conversationId, currentConversationId] }, ownerId } });
    await prisma.learningCompanionConversation.deleteMany({ where: { id: { in: [...memoryConversationIds, finishConversationId] }, ownerId: memoryOwnerId } });
    await prisma.$disconnect();
  });

  it('persists, replays idempotently, corrects, survives a fresh process, and forgets with its source conversation', async () => {
    const db = prisma!;
    for (const id of [conversationId, currentConversationId]) {
      await db.learningCompanionConversation.create({ data: { id, ownerId, requestId: randomUUID(), requestHash: 'study-memory-conversation',
        status: 'ACTIVE', engineVersion: 'UNIFIED_V1', profileVersion: 'fixture-profile', termsVersion: 'fixture-terms',
        payloadExpiresAt: validUntil, metadataExpiresAt: validUntil } });
    }
    const source = await db.aiStudySession.create({ data: {
      id: sessionId, ownerId, conversationId, requestId: randomUUID(), requestHash: 'study-memory-fixture',
      goalHash: 'study-goal-hash', sourcePacketHash: 'study-source-hash', goal: 'Review HTTP caching and authorization',
      stage: 'SUMMARY', status: 'COMPLETED', revision: 4, sessionVersion: 2, summary: 'Completed a formative quiz.',
      studyState, profileVersion: 'fixture-profile', termsVersion: 'fixture-terms', policyVersion: 'fixture-policy',
      consentRevision: 1, payloadExpiresAt: validUntil, metadataExpiresAt: validUntil,
    } });
    await db.$transaction(tx => persistStudyMemory(tx, source));
    const initial = await db.aiLearnerMemory.findMany({ where: { ownerId, sourceSessionId: sessionId }, orderBy: { topicKey: 'asc' } });
    expect(initial).toHaveLength(2);
    expect(initial.every(row => row.observation && row.tombstonedAt === null)).toBe(true);

    await db.$transaction(tx => persistStudyMemory(tx, source));
    const replayed = await db.aiLearnerMemory.findMany({ where: { ownerId, sourceSessionId: sessionId }, orderBy: { topicKey: 'asc' } });
    expect(replayed.map(row => ({ id: row.id, revision: row.revision, sourceHash: row.sourceHash })))
      .toEqual(initial.map(row => ({ id: row.id, revision: row.revision, sourceHash: row.sourceHash })));

    const workspace = new UnifiedWorkspaceService({ prisma, consentProfile: async () =>
      ({ profileVersion: 'fixture-profile', termsVersion: 'fixture-terms' }) } as any);
    const actor = { userId: ownerId } as any;
    const { items } = await workspace.memories(actor);
    expect(items).toHaveLength(2);
    const memory = items.find(item => item.topic === 'Authorization')!;
    await expect(workspace.forgetMemory({ userId: memoryOwnerId } as any, memory.id, memory.revision)).rejects.toThrow();
    await expect(workspace.forgetMemory(actor, memory.id, memory.revision + 1)).rejects.toThrow();
    await workspace.forgetMemory(actor, memory.id, memory.revision);
    await workspace.forgetMemory(actor, memory.id, memory.revision);
    await db.$transaction(tx => persistStudyMemory(tx, source));
    expect((await workspace.memories(actor)).items.map(item => item.topic)).toEqual(['HTTP caching']);
    expect(await db.aiStudySession.findUnique({ where: { id: sessionId } })).toMatchObject({ summary: source.summary });

    const correctedState = { ...studyState, quizAnswers: [studyState.quizAnswers[0]!] };
    const corrected = await db.aiStudySession.update({ where: { id: sessionId }, data: {
      revision: 5, summary: 'Corrected formative quiz summary.', studyState: correctedState,
    } });
    await db.$transaction(tx => persistStudyMemory(tx, corrected));
    const superseded = await db.aiLearnerMemory.findMany({ where: { ownerId, sourceSessionId: sessionId }, orderBy: { topicKey: 'asc' } });
    expect(superseded.find(row => row.topicKey === serviceBodyHash('http caching'))).toMatchObject({ sourceRevision: 5, revision: 2, tombstonedAt: null });
    expect(superseded.find(row => row.topicKey === serviceBodyHash('authorization'))).toMatchObject({ observation: null, revision: 2 });
    expect(superseded.find(row => row.topicKey === serviceBodyHash('authorization'))?.tombstonedAt).toBeInstanceOf(Date);

    const crossConversationRows = await db.aiLearnerMemory.findMany({ where: { ownerId, tombstonedAt: null,
      expiresAt: { gt: new Date() }, sourceSession: { is: { ownerId, status: 'COMPLETED', sessionVersion: 2,
        tombstonedAt: null, payloadExpiresAt: { gt: new Date() } } } }, include: { sourceSession: { select: { revision: true } } } });
    const activeSourceConversations = await db.learningCompanionConversation.findMany({ where: {
      id: { in: [...new Set(crossConversationRows.map(row => row.conversationId))] }, ownerId, status: 'ACTIVE', payloadExpiresAt: { gt: new Date() },
    }, select: { id: true } });
    const activeSourceIds = new Set(activeSourceConversations.map(conversation => conversation.id));
    expect(currentConversationId).not.toBe(conversationId);
    expect(projectLearnerMemory(crossConversationRows.filter(row => activeSourceIds.has(row.conversationId)),
      'Nêu điểm yếu của tôi ở HTTP caching.').refs).toHaveLength(1);

    await db.$disconnect();
    prisma = undefined;
    const prismaUrl = new URL('../../src/generated/prisma/index.js', import.meta.url).href;
    const childSource = `
      const { PrismaClient } = await import(${JSON.stringify(prismaUrl)});
      const { PrismaPg } = await import('@prisma/adapter-pg');
      const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_AI }), log: [] });
      try {
        const beforeForget = await prisma.aiLearnerMemory.findMany({ where: { ownerId: ${JSON.stringify(ownerId)}, sourceSessionId: ${JSON.stringify(sessionId)} }, orderBy: { topicKey: 'asc' } });
        process.stdout.write(JSON.stringify(beforeForget));
      } finally { await prisma.$disconnect(); }
    `;
    const processRead = spawnSync(process.execPath, ['--input-type=module', '-e', childSource], {
      cwd: process.cwd(), env: process.env, encoding: 'utf8', timeout: 30_000,
    });
    prisma = new PrismaService();
    expect(processRead.status, processRead.stderr).toBe(0);
    const restartedRows = JSON.parse(processRead.stdout) as Array<Record<string, unknown>>;
    expect(restartedRows).toHaveLength(2);
    expect(restartedRows.find(row => row.topicKey === serviceBodyHash('http caching'))).toMatchObject({ sourceRevision: 5, revision: 2 });

    await prisma.learningCompanionConversation.update({ where: { id: conversationId }, data: { status: 'DELETED' } });
    const inaccessible = await prisma.aiLearnerMemory.findMany({ where: { ownerId, tombstonedAt: null, expiresAt: { gt: new Date() },
      sourceSession: { is: { ownerId, status: 'COMPLETED', sessionVersion: 2, tombstonedAt: null, payloadExpiresAt: { gt: new Date() } } } },
      include: { sourceSession: { select: { revision: true } } } });
    const noActiveSource = await prisma.learningCompanionConversation.findMany({ where: { id: { in: [...new Set(inaccessible.map(row => row.conversationId))] },
      ownerId, status: 'ACTIVE', payloadExpiresAt: { gt: new Date() } }, select: { id: true } });
    const noActiveSourceIds = new Set(noActiveSource.map(conversation => conversation.id));
    expect(projectLearnerMemory(inaccessible.filter(row => noActiveSourceIds.has(row.conversationId)),
      'Nêu điểm yếu của tôi ở HTTP caching.').refs).toEqual([]);
    const companion = new CompanionService(prisma, {} as any, {} as any, {} as any);
    await prisma.$transaction(tx => (companion as any).scrubUnifiedConversationPayloads(tx, conversationId, ownerId, new Date(), false));
    const forgotten = await prisma.aiLearnerMemory.findMany({ where: { ownerId, sourceSessionId: sessionId } });
    expect(forgotten.every(row => row.observation === null && row.tombstonedAt !== null)).toBe(true);
  }, 60_000);

  it('compares two independent sessions for chat and direct review and removes forgotten evidence', async () => {
    const id = randomUUID();
    const scope = { profileVersion: 'fixture-profile', termsVersion: 'fixture-terms' };
    const actor = { userId: id, userRole: 'learner' as const, traceId: randomUUID() };
    const sessions = [randomUUID(), randomUUID()];
    const db = prisma!;
    const runtime = new UnifiedCompanionService(db, {
      getUnifiedConsentProfile: async () => ({ ...scope, routeSet: { approvedRoutes: [{ dataClasses: ['OWNER_SCOPED_READ'] }] } }),
    } as never, {} as never, {} as never, { enabled: () => true, assertActive: async () => {} });
    const manager = new UnifiedWorkspaceService(runtime);
    const goal = 'Ôn tiếp phần mình từng sai về HTTP caching';
    const project = (task: 'STUDY_TURN' | 'GROUNDED_CHAT') => runtime.personalizationFor(actor, scope as never, goal, task);
    try {
      for (const sessionId of sessions) {
        await db.learningCompanionConversation.create({ data: { id: sessionId, ownerId: id, requestId: randomUUID(),
          requestHash: 'two-session-study', status: 'ACTIVE', engineVersion: 'UNIFIED_V1', ...scope,
          payloadExpiresAt: validUntil, metadataExpiresAt: validUntil } });
        const source = await db.aiStudySession.create({ data: {
          id: sessionId, ownerId: id, conversationId: sessionId, requestId: randomUUID(), requestHash: 'memory-progress',
          goalHash: 'goal', sourcePacketHash: 'scope', goal: 'HTTP caching', stage: 'SUMMARY', status: 'COMPLETED',
          sessionVersion: 2, summary: 'Practice only', studyState: { ...studyState, quizAnswers: [studyState.quizAnswers[0]] },
          ...scope, policyVersion: 'fixture-policy', consentRevision: 1, payloadExpiresAt: validUntil, metadataExpiresAt: validUntil,
        } });
        await db.$transaction(tx => persistStudyMemory(tx, source));
        const expected = sessionId === sessions[0] ? 'kiểm tra lại' : 'ưu tiên củng cố';
        expect((await project('STUDY_TURN')).memoryConstraints[0]).toContain(expected);
        expect((await project('GROUNDED_CHAT')).memoryConstraints[0]).toContain(expected);
      }
      const items = (await manager.memories(actor)).items;
      expect(items).toHaveLength(2);
      for (const item of items) await manager.forgetMemory(actor, item.id, item.revision);
      expect((await project('STUDY_TURN')).memoryConstraints).toEqual([]);
      expect((await project('GROUNDED_CHAT')).personalizationWithMemory?.memoryRefs).toEqual([]);
    } finally {
      await db.aiLearnerMemory.deleteMany({ where: { ownerId: id, sourceSessionId: { in: sessions } } });
      await db.aiStudySession.deleteMany({ where: { ownerId: id, id: { in: sessions } } });
      await db.learningCompanionConversation.deleteMany({ where: { ownerId: id, id: { in: sessions } } });
    }
  });

  it('persists opaque conversation memories across turns and forgets them without reviving stale sources', async () => {
    const db = prisma!;
    const [firstConversationId, laterConversationId] = memoryConversationIds as [string, string];
    for (const id of memoryConversationIds) {
      await db.learningCompanionConversation.create({ data: { id, ownerId: memoryOwnerId, requestId: randomUUID(),
        requestHash: `conversation-memory-${id}`, status: 'ACTIVE', engineVersion: 'UNIFIED_V1',
        profileVersion: 'fixture-profile', termsVersion: 'fixture-terms', payloadExpiresAt: validUntil, metadataExpiresAt: validUntil } });
    }

    const createSource = async (conversationId: string, sequence: number, inputText: string, acceptedAt: Date,
      payloadExpiresAt = validUntil) => {
      const turn = await db.learningCompanionTurn.create({ data: { id: randomUUID(), conversationId, ownerId: memoryOwnerId,
        requestId: randomUUID(), requestHash: `conversation-memory-turn-${sequence}-${randomUUID()}`, sequence,
        conversationRevision: sequence, status: 'COMPLETED', revision: 1, input: { text: inputText }, acceptedAt,
        payloadExpiresAt, metadataExpiresAt: validUntil } });
      return { id: turn.id, ownerId: turn.ownerId, conversationId: turn.conversationId, revision: turn.revision,
        status: turn.status, inputText, acceptedAt: turn.acceptedAt, payloadExpiresAt: turn.payloadExpiresAt };
    };
    const candidate = (topic: string, sourceQuote: string, supersedesTopic?: string) => [{
      kind: 'SELF_REPORTED_GOAL', topic, sourceQuote, ...(supersedesTopic ? { supersedesTopic } : {}),
    }];

    const firstAcceptedAt = new Date('2026-12-11T09:00:00.000Z');
    const firstText = 'Mình muốn học backend.';
    const firstSource = await createSource(firstConversationId, 1, firstText, firstAcceptedAt);
    await db.$transaction(tx => persistConversationMemory(tx, firstSource, candidate('Backend', firstText)));
    const first = await db.aiLearnerMemory.findFirst({ where: { ownerId: memoryOwnerId, sourceTurnId: firstSource.id }, include: {
      sourceTurn: { select: { id: true, ownerId: true, conversationId: true } },
    } });
    expect(first).toMatchObject({ ownerId: memoryOwnerId, conversationId: firstConversationId, sourceTurnId: firstSource.id,
      sourceSessionId: null, sourceRevision: 1, revision: 1, kind: 'SELF_REPORTED_GOAL', origin: 'AI_DERIVED',
      topic: 'Backend', observation: firstText, observedAt: firstAcceptedAt, tombstonedAt: null,
      sourceTurn: { id: firstSource.id, ownerId: memoryOwnerId, conversationId: firstConversationId } });
    expect(first?.memoryKey).toMatch(/^[a-f0-9]{64}$/u);
    expect(first?.topicKey).toMatch(/^[a-f0-9]{64}$/u);
    expect(first?.memoryKey).not.toContain('backend');
    expect(first?.topicKey).not.toContain('backend');

    await db.$transaction(tx => persistConversationMemory(tx, firstSource, candidate('Backend', firstText)));
    const replayed = await db.aiLearnerMemory.findUniqueOrThrow({ where: { id: first!.id } });
    expect(replayed).toMatchObject({ revision: 1, sourceHash: first!.sourceHash, sourceTurnId: firstSource.id });

    const laterAcceptedAt = new Date('2026-12-11T10:00:00.000Z');
    const laterSource = await createSource(laterConversationId, 1, firstText, laterAcceptedAt);
    await db.$transaction(tx => persistConversationMemory(tx, laterSource, candidate('Backend', firstText)));
    const later = await db.aiLearnerMemory.findUniqueOrThrow({ where: { id: first!.id }, include: {
      sourceTurn: { select: { id: true, ownerId: true, conversationId: true } },
    } });
    expect(later).toMatchObject({ id: first!.id, conversationId: laterConversationId, sourceTurnId: laterSource.id,
      sourceRevision: 1, revision: 2, observedAt: laterAcceptedAt,
      sourceTurn: { id: laterSource.id, ownerId: memoryOwnerId, conversationId: laterConversationId } });

    await db.$transaction(tx => persistConversationMemory(tx, firstSource, candidate('Backend', firstText)));
    expect(await db.aiLearnerMemory.findUniqueOrThrow({ where: { id: first!.id } }))
      .toMatchObject({ sourceTurnId: laterSource.id, conversationId: laterConversationId, revision: 2, observedAt: laterAcceptedAt });

    const correctionText = 'Mình đổi mục tiêu từ backend sang data engineering.';
    const correctionSource = await createSource(laterConversationId, 2, correctionText, new Date('2026-12-11T11:00:00.000Z'));
    await db.$transaction(tx => persistConversationMemory(tx, correctionSource,
      candidate('Data engineering', correctionText, 'backend')));
    const corrected = await db.aiLearnerMemory.findFirst({ where: { ownerId: memoryOwnerId, sourceTurnId: correctionSource.id } });
    const oldTopic = await db.aiLearnerMemory.findUniqueOrThrow({ where: { id: first!.id } });
    expect(corrected).toMatchObject({ topic: 'Data engineering', sourceTurnId: correctionSource.id, revision: 1,
      supersedesMemoryKey: oldTopic.memoryKey, tombstonedAt: null });
    expect(oldTopic).toMatchObject({ observation: null, topic: '', revision: 3 });
    expect(oldTopic.tombstonedAt).toBeInstanceOf(Date);

    await db.$transaction(tx => persistConversationMemory(tx, laterSource, candidate('Backend', firstText)));
    await db.$transaction(tx => persistConversationMemory(tx, correctionSource,
      candidate('Data engineering', correctionText, 'backend')));
    expect(await db.aiLearnerMemory.findUniqueOrThrow({ where: { id: first!.id } }))
      .toMatchObject({ observation: null, tombstonedAt: oldTopic.tombstonedAt, revision: 3 });
    expect(await db.aiLearnerMemory.findUniqueOrThrow({ where: { id: corrected!.id } })).toMatchObject({ revision: 1 });

    const expiredAt = new Date(Date.now() - 60_000);
    const expiredText = 'Mình muốn học data engineering.';
    const expiredSource = await createSource(firstConversationId, 2, expiredText, new Date(expiredAt.getTime() - 60_000), expiredAt);
    await db.$transaction(tx => persistConversationMemory(tx, expiredSource, candidate('Data engineering', expiredText), new Date()));
    expect(await db.aiLearnerMemory.findMany({ where: { ownerId: memoryOwnerId, sourceTurnId: expiredSource.id } })).toEqual([]);

    const mismatchedMemoryKey = randomUUID();
    await expect(db.aiLearnerMemory.create({ data: { ownerId: memoryOwnerId, conversationId: firstConversationId,
      sourceSessionId: null, sourceTurnId: laterSource.id, memoryKey: mismatchedMemoryKey, supersedesMemoryKey: null,
      kind: 'SELF_REPORTED_GOAL', origin: 'AI_DERIVED', topicKey: randomUUID(), topic: 'Invalid fixture',
      observation: 'Mình muốn học backend.', sourceRevision: 1, sourceHash: randomUUID(), revision: 1,
      observedAt: laterAcceptedAt, expiresAt: validUntil } })).rejects.toMatchObject({ code: 'P2003' });
    expect(await db.aiLearnerMemory.findUnique({ where: { ownerId_memoryKey: { ownerId: memoryOwnerId, memoryKey: mismatchedMemoryKey } } }))
      .toBeNull();

    expect(await db.learningCompanionConversation.findMany({ where: { id: { in: memoryConversationIds }, ownerId: memoryOwnerId },
      select: { profileVersion: true, termsVersion: true } })).toEqual([
      { profileVersion: 'fixture-profile', termsVersion: 'fixture-terms' },
      { profileVersion: 'fixture-profile', termsVersion: 'fixture-terms' },
    ]);

    await db.$disconnect();
    prisma = undefined;
    const prismaUrl = new URL('../../src/generated/prisma/index.js', import.meta.url).href;
    const childSource = `
      const { PrismaClient } = await import(${JSON.stringify(prismaUrl)});
      const { PrismaPg } = await import('@prisma/adapter-pg');
      const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_AI }), log: [] });
      try {
        const rows = await prisma.aiLearnerMemory.findMany({ where: { ownerId: ${JSON.stringify(memoryOwnerId)} },
          orderBy: { memoryKey: 'asc' }, select: { memoryKey: true, topicKey: true, sourceTurnId: true, revision: true, tombstonedAt: true, observation: true } });
        process.stdout.write(JSON.stringify(rows));
      } finally { await prisma.$disconnect(); }
    `;
    const processRead = spawnSync(process.execPath, ['--input-type=module', '-e', childSource], {
      cwd: process.cwd(), env: process.env, encoding: 'utf8', timeout: 30_000,
    });
    prisma = new PrismaService();
    expect(processRead.status, processRead.stderr).toBe(0);
    const restartedRows = JSON.parse(processRead.stdout) as Array<{ memoryKey: string; topicKey: string; sourceTurnId: string;
      revision: number; tombstonedAt: string | null; observation: string | null }>;
    expect(restartedRows).toHaveLength(2);
    expect(restartedRows.every(row => /^[a-f0-9]{64}$/u.test(row.memoryKey) && /^[a-f0-9]{64}$/u.test(row.topicKey))).toBe(true);
    expect(restartedRows.find(row => row.sourceTurnId === laterSource.id)).toMatchObject({ revision: 3, observation: null });
    expect(restartedRows.find(row => row.sourceTurnId === laterSource.id)?.tombstonedAt).toBeTypeOf('string');
    expect(restartedRows.find(row => row.sourceTurnId === correctionSource.id)).toMatchObject({ revision: 1,
      tombstonedAt: null, observation: correctionText });
    const companion = new CompanionService(prisma, {} as any, {} as any, {} as any);
    await prisma.$transaction(tx => (companion as any).scrubUnifiedConversationPayloads(tx, laterConversationId, memoryOwnerId, new Date(), false));
    const scrubbed = await prisma.aiLearnerMemory.findMany({ where: { ownerId: memoryOwnerId, conversationId: laterConversationId } });
    expect(scrubbed).toHaveLength(2);
    expect(scrubbed.every(row => row.observation === null && row.tombstonedAt instanceof Date)).toBe(true);
    await prisma.$transaction(tx => persistConversationMemory(tx, correctionSource,
      candidate('Data engineering', correctionText, 'backend')));
    expect(await prisma.aiLearnerMemory.findMany({ where: { ownerId: memoryOwnerId, conversationId: laterConversationId,
      tombstonedAt: null } })).toEqual([]);
  }, 60_000);

  it('commits conversation memory with finish at the final turn revision without calling a provider', async () => {
    const db = prisma!;
    const now = new Date();
    const payloadExpiresAt = new Date(now.getTime() + 60 * 60_000);
    const turnId = randomUUID();
    const requestId = randomUUID();
    const leaseToken = 7;
    const writerGeneration = 3;
    const workerSlot = randomInt(1_000_000_000, 2_147_483_647);
    const inputText = 'Mình muốn học API design.';
    const acceptedAt = new Date(now.getTime() - 1_000);
    await db.learningCompanionConversation.create({ data: { id: finishConversationId, ownerId: memoryOwnerId,
      requestId: randomUUID(), requestHash: 'conversation-memory-finish-fixture', status: 'ACTIVE', engineVersion: 'UNIFIED_V1',
      profileVersion: 'fixture-profile', termsVersion: 'fixture-terms', payloadExpiresAt, metadataExpiresAt: payloadExpiresAt } });
    await db.learningCompanionTurn.create({ data: { id: turnId, conversationId: finishConversationId, ownerId: memoryOwnerId,
      requestId, requestHash: 'conversation-memory-finish-turn', sequence: 1, conversationRevision: 1, status: 'RUNNING',
      revision: 4, input: { text: inputText }, acceptedAt, payloadExpiresAt, metadataExpiresAt: payloadExpiresAt,
      leaseToken, writerGeneration, workerSlot, leaseUntil: payloadExpiresAt } });

    const provider = { getUsageProjection: vi.fn(), generateCompanionAnswer: vi.fn() };
    const companion = new CompanionService(db, {} as any, provider as any, {} as any);
    const answer = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'Backend is a useful starting point.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const bundle = { query: inputText, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' as const };
    const candidates = [{ kind: 'SELF_REPORTED_GOAL', topic: 'API design', sourceQuote: inputText }];
    await (companion as any).finish({ turnId, conversationId: finishConversationId, ownerId: memoryOwnerId,
      leaseToken, writerGeneration, workerSlot }, 'COMPLETED', undefined, 'SENT', answer, undefined, bundle, false,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, candidates);

    const finalTurn = await db.learningCompanionTurn.findUniqueOrThrow({ where: { id: turnId } });
    const memory = await db.aiLearnerMemory.findFirst({ where: { ownerId: memoryOwnerId, sourceTurnId: turnId } });
    expect(finalTurn).toMatchObject({ status: 'COMPLETED', revision: 5, dispatchState: 'SENT', leaseToken: 8,
      writerGeneration, workerSlot: null, input: { text: inputText } });
    expect(memory).toMatchObject({ ownerId: memoryOwnerId, conversationId: finishConversationId, sourceTurnId: turnId,
      sourceSessionId: null, sourceRevision: finalTurn.revision, observedAt: acceptedAt, observation: inputText,
      revision: 1, tombstonedAt: null });
    expect(provider.getUsageProjection).not.toHaveBeenCalled();
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
    expect(await db.learningCompanionConversation.findUniqueOrThrow({ where: { id: finishConversationId } }))
      .toMatchObject({ profileVersion: 'fixture-profile', termsVersion: 'fixture-terms' });
  }, 60_000);
});
