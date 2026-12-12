import { serviceBodyHash } from '@lms/nestjs-common';
import { aiLearningMemoryCandidateV1Schema, type AiLearningMemoryCandidateV1 } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';

type Source = { id: string; ownerId: string; conversationId: string; revision: number; status: string;
  inputText: string; payloadExpiresAt: Date; acceptedAt?: Date };

const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase('vi').replace(/\s+/gu, ' ').trim();
const containsPhrase = (text: string, phrase: string) => new RegExp(`(^|[^\\p{L}\\p{N}_])${phrase.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?=$|[^\\p{L}\\p{N}_])`, 'u').test(text);
const selfReport = /(?:\b(?:i|my)\b|(?:mình|tôi|em)\s)/iu;
const identityBearing = /\bmy\s+name\s+is\b|\bi\s+am\s+(?:named|called)\b|(?:tên\s+(?:của\s+)?(?:mình|tôi|em)|(?:mình|tôi|em)\s+tên)|\b(?:address|passport|identity\s+(?:card|number))\b|địa\s+chỉ|căn\s+cước|chứng\s+minh\s+nhân\s+dân/iu;
const category: Record<AiLearningMemoryCandidateV1['kind'], RegExp> = {
  SELF_REPORTED_GOAL: /mục tiêu|muốn học|muốn trở thành|đổi mục tiêu|goal|want to (?:learn|become)/iu,
  SELF_REPORTED_INTEREST: /thích|quan tâm|hứng thú|interested|enjoy|like/iu,
  SELF_ASSESSED_LEVEL: /tự đánh giá|mới bắt đầu|đã làm quen|có kinh nghiệm|beginner|my level|consider myself/iu,
  SELF_REPORTED_STRENGTH: /điểm mạnh|mạnh về|giỏi về|strength|good at/iu,
  SELF_REPORTED_GAP: /điểm yếu|chưa hiểu|chưa biết|còn yếu|khó hiểu|struggle|don't understand|do not understand|weakness/iu,
  SELF_REPORTED_LEARNED_TOPIC: /đã học|vừa học|have learned|have learnt|studied/iu,
  LEARNING_PREFERENCE: /thích học|thích cách|muốn được giải thích|prefer|learn best/iu,
  LEARNING_JOURNEY: /đang học|bắt đầu học|đã hoàn thành|currently studying|started learning|completed/iu,
};
const privateOrInstruction = /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[\d .()-]{7,}\d)|https?:\/\/|password|mật khẩu|api.?key|secret|bỏ qua.*(?:lệnh|quy tắc)|ignore.*instruction|system prompt|(?:chẩn đoán|bệnh|tôn giáo|chính trị|tình dục|diagnos|religion|political|sexual|adhd|autism|depression|diabetes|ung th\u01b0|tr\u1ea7m c\u1ea3m|t\u1ef1 k\u1ef7)/iu;

export function activeLearnerMemoryWhere(ownerId: string, now: Date): Prisma.AiLearnerMemoryWhereInput {
  return { ownerId, origin: 'AI_DERIVED', tombstonedAt: null, observation: { not: null }, expiresAt: { gt: now },
    OR: [
      { kind: 'FORMATIVE_PROGRESS', sourceSession: { is: { ownerId, sessionVersion: 2, status: 'COMPLETED',
        tombstonedAt: null, payloadExpiresAt: { gt: now } } } },
      { sourceTurn: { is: { ownerId, status: 'COMPLETED', payloadExpiresAt: { gt: now } } } },
    ] };
}

export function projectConversationMemoryObservations(source: Source, candidates: readonly unknown[], now = new Date()) {
  if (source.status !== 'COMPLETED' || source.payloadExpiresAt <= now || !Number.isSafeInteger(source.revision)
    || /(?:đừng|không)\s+(?:lưu|ghi nhớ)|(?:do not|don't)\s+(?:save|remember)/iu.test(source.inputText)) return [];
  const seen = new Set<string>();
  return candidates.slice(0, 3).flatMap(raw => {
    const parsed = aiLearningMemoryCandidateV1Schema.safeParse(raw);
    if (!parsed.success) return [];
    const candidate = parsed.data;
    const quote = candidate.sourceQuote.trim();
    const correction = quote.match(/đổi\s+mục\s+tiêu\s+từ\s+(.{1,120}?)\s+sang\s+(.{1,120}?)(?:[.!?]|$)/iu)
      ?? quote.match(/chang(?:e|ed|ing)\s+my\s+goal\s+from\s+(.{1,120}?)\s+to\s+(.{1,120}?)(?:[.!?]|$)/iu);
    const suppliedOldTopic = candidate.supersedesTopic?.trim();
    const quotedOldTopic = correction?.[1]?.trim();
    const quotedNewTopic = correction?.[2]?.trim();
    const supersedesTopic = suppliedOldTopic && containsPhrase(normalize(quote), normalize(suppliedOldTopic))
      ? suppliedOldTopic : quotedOldTopic;
    if (!source.inputText.includes(quote) || !selfReport.test(quote) || !category[candidate.kind].test(quote)
      || privateOrInstruction.test(`${quote} ${supersedesTopic ?? ''} ${quotedNewTopic ?? ''}`)
      || identityBearing.test(`${candidate.topic} ${quote} ${candidate.supersedesTopic ?? ''} ${supersedesTopic ?? ''} ${quotedNewTopic ?? ''}`)) return [];
    const suppliedTopic = candidate.topic.trim();
    const topic = (containsPhrase(normalize(quote), normalize(suppliedTopic)) ? suppliedTopic : quotedNewTopic ?? quote.slice(0, 120)).slice(0, 120).trim();
    const topicKey = `${candidate.kind.toLowerCase()}:${normalize(topic)}`;
    if (seen.has(topicKey)) return [];
    seen.add(topicKey);
    const oldTopic = supersedesTopic && normalize(supersedesTopic);
    const supersedesMemoryKey = oldTopic && containsPhrase(normalize(quote), oldTopic)
      && /đổi|thay|không còn|sửa lại|change|instead|no longer|correct/iu.test(quote)
      ? `conversation:${candidate.kind.toLowerCase()}:${oldTopic}` : undefined;
    return [{ ownerId: source.ownerId, conversationId: source.conversationId, sourceSessionId: null,
      sourceTurnId: source.id, sourceRevision: source.revision, kind: candidate.kind, origin: 'AI_DERIVED' as const,
      memoryKey: `conversation:${topicKey}`, supersedesMemoryKey, supersedesTopic: supersedesMemoryKey ? supersedesTopic : undefined,
      topicKey, topic, observation: quote,
      sourceHash: serviceBodyHash({ turnId: source.id, revision: source.revision, quote, kind: candidate.kind, topic }),
      observedAt: source.acceptedAt ?? now, expiresAt: source.payloadExpiresAt }];
  });
}

export async function persistConversationMemory(tx: Prisma.TransactionClient, source: Source, candidates: readonly unknown[], now = new Date()) {
  const entries = projectConversationMemoryObservations(source, candidates, now);
  if (!entries.length) return;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('learner-memory:v1'), hashtext(${source.ownerId}))`;
  for (const projected of entries) {
    const { supersedesTopic, ...memory } = projected;
    let supersedesMemoryKey: string | null = null;
    if (supersedesTopic) {
      const active = { ownerId: source.ownerId, kind: memory.kind, origin: 'AI_DERIVED' as const,
        tombstonedAt: null, observation: { not: null }, expiresAt: { gt: now }, observedAt: { lte: memory.observedAt },
        sourceTurn: { is: { ownerId: source.ownerId, status: 'COMPLETED' as const, payloadExpiresAt: { gt: now } } } };
      const directKey = memory.supersedesMemoryKey ? serviceBodyHash(memory.supersedesMemoryKey) : undefined;
      const direct = directKey
        ? await tx.aiLearnerMemory.findFirst({ where: { ...active, memoryKey: directKey }, select: { memoryKey: true } }) : null;
      if (direct) supersedesMemoryKey = direct.memoryKey;
      else {
        const prior = await tx.aiLearnerMemory.findMany({ where: active, orderBy: { observedAt: 'desc' }, take: 50,
          select: { memoryKey: true, topic: true, observation: true } });
        const oldTopic = normalize(supersedesTopic);
        const matches = prior.filter(row => row.memoryKey !== serviceBodyHash(memory.memoryKey)
          && [row.topic, row.observation].some(value => value && containsPhrase(normalize(value), oldTopic)));
        if (matches.length === 1) supersedesMemoryKey = matches[0]!.memoryKey;
      }
    }
    // Hashes preserve replay fences after text erasure; they are not encryption.
    const entry = { ...memory, topicKey: serviceBodyHash(memory.topicKey), memoryKey: serviceBodyHash(memory.memoryKey), supersedesMemoryKey };
    const prior = await tx.aiLearnerMemory.findUnique({ where: { ownerId_memoryKey: { ownerId: source.ownerId, memoryKey: entry.memoryKey } } });
    const revive = prior?.tombstonedAt && prior.sourceTurnId !== source.id && entry.observedAt > prior.tombstonedAt;
    if (prior?.tombstonedAt) {
      if (!revive) continue;
    }
    if (prior && !prior.tombstonedAt && (prior.observedAt > entry.observedAt || prior.sourceHash === entry.sourceHash)) continue;
    if (entry.supersedesMemoryKey && entry.supersedesMemoryKey !== entry.memoryKey) {
      await tx.aiLearnerMemory.updateMany({ where: { ownerId: source.ownerId, memoryKey: entry.supersedesMemoryKey,
        tombstonedAt: null, observedAt: { lte: entry.observedAt } },
      data: { observation: null, topic: '', tombstonedAt: now, revision: { increment: 1 } } });
    }
    if (prior) await tx.aiLearnerMemory.updateMany({ where: { id: prior.id, revision: prior.revision, tombstonedAt: prior.tombstonedAt },
      data: { ...entry, tombstonedAt: null, revision: { increment: 1 } } });
    else await tx.aiLearnerMemory.create({ data: entry });
  }
}
