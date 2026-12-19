import { serviceBodyHash } from '@lms/nestjs-common';
import { aiStudyStateV2Schema } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';

export type MemorySource = {
  goal?: string | null;
  sourcePacketHash?: string;
  id: string;
  ownerId: string;
  conversationId: string;
  revision: number;
  status: string;
  sessionVersion: number;
  summary: string | null;
  studyState: unknown;
  payloadExpiresAt: Date;
  tombstonedAt: Date | null;
};

export type AiLearnerMemoryObservation = {
  ownerId: string;
  conversationId: string;
  sourceSessionId: string;
  kind: 'FORMATIVE_PROGRESS';
  origin: 'AI_DERIVED';
  topicKey: string;
  topic: string;
  observation: string;
  sourceRevision: number;
  sourceHash: string;
  observedAt: Date;
  expiresAt: Date;
};

export function projectStudyMemoryObservations(session: MemorySource, now = new Date()): AiLearnerMemoryObservation[] {
  if (session.status !== 'COMPLETED' || session.sessionVersion !== 2 || session.tombstonedAt
    || session.payloadExpiresAt <= now || !session.summary || !Number.isSafeInteger(session.revision)) return [];
  const parsed = aiStudyStateV2Schema.safeParse(session.studyState);
  if (!parsed.success || parsed.data.quizMode !== 'BATCH_MCQ_V1' || !parsed.data.quizAnswers?.length) return [];

  const byTopic = new Map<string, { topic: string; answered: number; correct: number; observedAt: Date }>();
  for (const answer of parsed.data.quizAnswers) {
    const topic = answer.focusConcept.trim().replace(/\s+/gu, ' ').slice(0, 200);
    if (!topic) continue;
    const topicKey = topic.normalize('NFKC').toLocaleLowerCase('vi');
    const current = byTopic.get(topicKey) ?? { topic, answered: 0, correct: 0, observedAt: new Date(answer.answeredAt) };
    current.answered += 1;
    current.correct += Number(answer.isCorrect);
    const answeredAt = new Date(answer.answeredAt);
    if (answeredAt > current.observedAt) current.observedAt = answeredAt;
    byTopic.set(topicKey, current);
  }

  return [...byTopic.entries()].slice(0, 20).map(([topicKey, item]) => {
    const observation = `Trong phiên ôn tập đã lưu, người học trả lời đúng ${item.correct}/${item.answered} câu về “${item.topic}”. Đây chỉ là tín hiệu luyện tập của phiên này, chưa xác nhận mức độ thành thạo.`;
    return {
      ownerId: session.ownerId,
      conversationId: session.conversationId,
      sourceSessionId: session.id,
      kind: 'FORMATIVE_PROGRESS',
      origin: 'AI_DERIVED',
      topicKey: serviceBodyHash(topicKey),
      topic: item.topic,
      observation,
      sourceRevision: session.revision,
      sourceHash: serviceBodyHash({ sourceSessionId: session.id, sourceRevision: session.revision,
        summaryHash: serviceBodyHash(session.summary), topicKey, observation }),
      observedAt: item.observedAt,
      expiresAt: session.payloadExpiresAt,
    };
  });
}

export const memorySourceSelect = {
  revision: true, id: true, ownerId: true, conversationId: true, status: true, sessionVersion: true,
  goal: true, sourcePacketHash: true, summary: true, studyState: true, payloadExpiresAt: true, tombstonedAt: true,
} as const;

export function reviewEvidence(session: MemorySource, topicKey: string, hash: string, now: Date) {
  const entry = projectStudyMemoryObservations(session, now).find(item => item.topicKey === topicKey);
  if (!entry || entry.sourceHash !== hash || !session.goal || entry.observedAt > now
    || +now - +entry.observedAt > 30 * 86400000) return;
  const state = aiStudyStateV2Schema.parse(session.studyState);
  const normalize = (value: string) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
  const answers = state.quizAnswers!.filter(answer => normalize(answer.focusConcept) === normalize(entry.topic));
  if (!answers.length) return;
  const prompts = answers.map(answer => state.quizItems?.find(item => item.id === answer.questionId)?.prompt);
  return { scope: serviceBodyHash([normalize(session.goal), session.sourcePacketHash, topicKey]),
    errors: answers.filter(answer => !answer.isCorrect).length, total: answers.length,
    prompts: prompts.flatMap(prompt => prompt ? [serviceBodyHash(normalize(prompt))] : []) };
}

export async function persistStudyMemory(tx: Prisma.TransactionClient, session: MemorySource, now = new Date()) {
  const entries = projectStudyMemoryObservations(session, now);
  const topicKeys = entries.map(entry => entry.topicKey);
  const existing = await tx.aiLearnerMemory.findMany({
    where: { ownerId: session.ownerId, sourceSessionId: session.id },
    select: { id: true, topicKey: true, sourceRevision: true, sourceHash: true, revision: true, observation: true, tombstonedAt: true },
  });
  const byTopic = new Map(existing.map(row => [row.topicKey, row]));
  await tx.aiLearnerMemory.updateMany({
    where: { ownerId: session.ownerId, sourceSessionId: session.id, tombstonedAt: null,
      ...(topicKeys.length ? { topicKey: { notIn: topicKeys } } : {}) },
    data: { observation: null, topic: '', tombstonedAt: now, revision: { increment: 1 } },
  });
  for (const entry of entries) {
    const prior = byTopic.get(entry.topicKey);
    if (prior) {
      // A tombstone is an explicit forget/correction boundary and must never be revived by a replay.
      if (prior.tombstonedAt || !prior.observation) continue;
      if (prior.sourceRevision === entry.sourceRevision && prior.sourceHash === entry.sourceHash) continue;
      await tx.aiLearnerMemory.updateMany({
        where: { id: prior.id, ownerId: session.ownerId, revision: prior.revision, tombstonedAt: null },
        data: { conversationId: entry.conversationId, kind: entry.kind, origin: entry.origin, topic: entry.topic,
          observation: entry.observation, sourceRevision: entry.sourceRevision, sourceHash: entry.sourceHash,
          observedAt: entry.observedAt, expiresAt: entry.expiresAt, revision: { increment: 1 } },
      });
      continue;
    }
    await tx.aiLearnerMemory.create({ data: entry });
  }
  return entries.length;
}
