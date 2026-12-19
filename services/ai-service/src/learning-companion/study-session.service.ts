import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  COMPANION_BOUNDS, AI_STUDY_DEPTH_PRESETS, AI_UNIFIED_ENGINE_VERSION, AI_UNIFIED_LIMITS, aiContextPacketV1Schema, aiStudySessionCancelV1Schema,
  aiStudySessionFinishV2Schema, aiStudySessionHintV1Schema, aiStudySessionNextV2Schema, aiStudySessionResponseV1Schema,
  aiStudySessionRevealV1Schema, aiStudySessionStageV1Schema, aiStudySessionStartRequestSchema, aiStudySessionStartV1Schema,
  aiStudyStateV2Schema, aiBackgroundJobV4Schema, childTaskBindingV1Schema, companionContextRefsSchema, orderedRoadmapGroups,
  resolveStudyCount, type AiContextPacketV1, type AiRunDecisionV1, type AiRunDecisionV2, type AiStudyDepthV1, type AiStudyEvidenceModeV1,
  type AiStudyPlanV1, type AiStudySessionCancelV1,
  type AiStudySessionFinishV2, type AiStudySessionHintV1, type AiStudySessionNextV2, type AiStudySessionResponseV1,
  type AiStudySessionRevealV1, type AiStudySessionStartRequest, type AiStudySessionViewV1, type AiStudyStateV2,
  type AiBackgroundJob, type CompanionContextRef, type CompanionDraftAnswer, type CompanionKnowledgeBundle,
} from '@lms/types';
import { Prisma, type AiStudySession, type LearningCompanionTurn, type AiUnifiedRun } from '../generated/prisma/index.js';
import type { AiInferenceIntentV1 } from '../agent-core/policies/canonical-routes.js';
import { operatorAdmissionLock, operatorError, type TaskActor } from '../learning-operator/operator-task.service.js';
import { readBackgroundTransportLane } from '../learning-operator/jobs/background-job-lane.js';
import { getPublicRoadmapCatalog } from './course-roadmap.source.js';
import { extractQueryConceptTokens } from './companion-grounding.js';
import type { CompanionLease } from './companion.service.js';
import { UnifiedCompanionService, persistUnifiedInvocation, type PriorStudyAnalysis, type StudyHandoffContext } from './unified-companion.service.js';
import { publicRoadmapSnapshotFingerprint } from './unified-context.js';
import { selectPersonalizationScope } from './unified-context.js';
import { persistStudyMemory } from './study-memory.js';
import { backgroundJobMatches } from '../learning-operator/jobs/background-job-claim.js';
import { AiCapabilityError } from '../capabilities/ai-capability.service.js';
import {
  applyBatchQuizOutput,
  applyCoachOutput,
  adaptBatchQuizOrder,
  buildDeterministicBatchSummary,
  coachBatchMessages,
  coachMessages,
  projectPacketPersonalization,
  nextStudyStage,
  parseStudyStateV2,
  projectStudySession,
  resolveBatchChoiceIndex,
  type StudyInvocation,
} from './study-coach.js';

type Tx = Prisma.TransactionClient;
type StudyCommand = StudyInvocation | 'CANCEL';
type StudyRequest = AiStudySessionStartRequest | AiStudySessionResponseV1 | AiStudySessionCancelV1 | AiStudySessionNextV2 | AiStudySessionFinishV2;
type StudyOutcome = { status: 'COMPLETED' | 'FAILED' | 'UNKNOWN'; reason?: string; dispatchState: 'SENT' | 'UNKNOWN' | 'NOT_SENT';
  answer?: CompanionDraftAnswer; bundle?: CompanionKnowledgeBundle };
const json = (value: unknown) => value as Prisma.InputJsonValue;
const code = (error: unknown) => error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
const unavailable = () => operatorError('SOURCE_UNAVAILABLE');
const noPayload = { goal: null, sourceRefs: Prisma.DbNull, studyState: Prisma.DbNull, question: Prisma.DbNull, openQuestionId: null, feedback: null,
  hint: null, explanation: null, summary: null, pendingTurnId: null };
const sessionLink = (conversationId: string, sessionId: string) => '/ai?conversation=' + conversationId + '&session=' + sessionId;

function publicItems(input: unknown) {
  const parsed = companionContextRefsSchema.safeParse(input);
  if (!parsed.success || parsed.data.some(ref => ref.kind !== 'ITEM' || ref.roadmapId)) throw unavailable();
  const refs = parsed.data as { kind: 'ITEM'; id: string }[];
  if (refs.length > 3 || new Set(refs.map(ref => ref.id)).size !== refs.length) throw unavailable();
  return refs;
}

function v2StoredRefs(input: unknown): CompanionContextRef[] {
  const parsed = companionContextRefsSchema.safeParse(input);
  return parsed.success ? parsed.data : [];
}

function goalSegments(goal: string): string[] {
  return goal
    .split(/\s*(?:,|;|và|\bvới\b|\band\b|vs\.?|so sánh|\+)\s*/iu)
    .map(p => p.trim())
    .filter(p => p.length >= 2);
}

function studyGoalConcepts(goal: string): string[][] {
  return goalSegments(goal.replace(/^\s*(?:quiz|test)\s+(?:me\s+)?(?:on|about)\s+/iu, ''))
    .map(extractQueryConceptTokens)
    .filter(tokens => tokens.length > 0);
}

function cleanStudyAgendaGoal(goal: string): string {
  const numberWords = '(?:\\d+(?:[.,]\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|một|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|tám|chín|mười(?:\\s+(?:một|hai|ba|bốn|tư|năm|lăm|sáu|bảy|tám|chín))?|hai\\s+mươi)';
  return goal.normalize('NFKC')
    .replace(/```[\s\S]*?```/gu, ' ').replace(/`[^`]*`/gu, ' ')
    .replace(/^\s*(?:please\s+)?(?:give|generate|create|ask)\s+me\s+/iu, '')
    .replace(new RegExp(`(?:^|[,;\\s])(?:${numberWords})\\s+(?:chủ\\s+đề|topics?)\\s*[,;]?\\s*mỗi\\s+(?:chủ\\s+đề|topic)\\s+(?:${numberWords})\\s+câu(?:\\s+hỏi)?(?=$|[^\\p{L}\\p{N}])`, 'giu'), ' ')
    .replace(/(?:mỗi\s+lần\s+(?:một|1)\s+câu(?:\s+hỏi)?|(?:ask\s+(?:me\s+)?)?(?:one|a|1)\s+question\s+(?:at\s+a\s+time|per\s+(?:turn|message)))/giu, ' ')
    .replace(new RegExp(`(?:^|[,;\\s])(?:${numberWords})\\s+câu(?:\\s+hỏi)?(?:\\s+trắc\\s+nghiệm)?(?=$|[^\\p{L}\\p{N}])`, 'giu'), ' ')
    .replace(new RegExp(`(?:^|[,;\\s])(?:${numberWords})\\s+(?:(?:multiple[- ]choice|MCQ)\\s+)?(?:questions?|quizzes?)(?=$|[^\\p{L}\\p{N}])`, 'giu'), ' ')
    .replace(/\b(?:with|using|với|cùng)\s+(?:the\s+)?study\s+coach\b/giu, ' ')
    .replace(/^\s*(?:please\s+)?(?:ôn\s+tập|luyện\s+tập|review|practice|study|quiz|test)(?:\s+me)?\s+(?:(?:on|about|về)\s+)?/iu, '')
    .replace(/^\s*(?:on|about|về)\s+/iu, '')
    .replace(/\b(?:in|for)\s+\d+\s+minutes?\b/giu, ' ')
    .replace(/(?:ôn\s+)?\d+\s*(?:phút|minutes?)/giu, ' ')
    .replace(/[,;]\s*(?:do not|don't|never|không|đừng)\s+(?:show|reveal|give|hiện|đưa|tiết lộ)\s+(?:the\s+)?(?:answers?|đáp án)(?:\s+(?:before|until|trước khi)[^,;]*)?\.?\s*$/iu, '')
    .replace(/[,:;!?]+|\.(?=\s|$)/gu, ' ')
    .replace(/\s+(?:with|using|với|cùng|and|và)\s*$/iu, '')
    .replace(/\s+/gu, ' ').trim();
}

export function splitGoalConcepts(goal: string, targetCount: number, fallbackTitles: string[]): string[] {
  const cleanGoal = cleanStudyAgendaGoal(goal);
  const rawParts = goalSegments(cleanGoal).filter(part => !/^(?:the\s+)?study\s+coach$/iu.test(part));
  const pool = [...new Set([...rawParts, ...fallbackTitles])];
  const result: string[] = [];
  for (let i = 0; i < targetCount; i++) {
    const topic = pool[i % Math.max(1, pool.length)] ?? (cleanGoal || 'Chủ đề ôn tập');
    result.push(topic.slice(0, 200));
  }
  return result.length ? result : [cleanGoal.slice(0, 200) || 'Chủ đề ôn tập'];
}

function containsTokenPhrase(tokens: string[], phrase: string[]): boolean {
  return tokens.some((_, start) => phrase.every((token, offset) => tokens[start + offset] === token));
}

function supportedStudyConcepts(
  concepts: string[][],
  item: { title: string; aliases?: string[]; tags?: string[] },
  passages: Array<{ text: string }>,
): Set<number> {
  const itemTokens = new Set(extractQueryConceptTokens([item.title, ...(item.aliases ?? []), ...(item.tags ?? [])].join(' ')));
  const passageTokens = passages.map(passage => extractQueryConceptTokens(passage.text));
  return new Set(concepts.flatMap((concept, index) => concept.every(token => itemTokens.has(token))
    || passageTokens.some(tokens => containsTokenPhrase(tokens, concept)) ? [index] : []));
}

function packetSources(packet: AiContextPacketV1) {
  const items = new Map<string, string>();
  if (!packet.passages.length || packet.passages.some(({ rights, sourceRef, text }) =>
    rights.accessScope !== 'PUBLIC' || rights.exportScope !== 'APPROVED' || rights.releaseStage !== 'CONTENT' ||
    sourceRef.sourceOwner !== 'CATALOG' || !text || !/^(?:item\.(?:summary|scope)|coreIdea:|example:)/u.test(sourceRef.sectionLocator))) throw unavailable();
  for (const { sourceRef } of packet.passages) {
    const prior = items.get(sourceRef.entityId);
    if (prior && prior !== sourceRef.contentFingerprint) throw unavailable();
    items.set(sourceRef.entityId, sourceRef.contentFingerprint);
  }
  return { refs: publicItems([...items.keys()].map(id => ({kind: 'ITEM', id}))),
    hash: serviceBodyHash([...items.entries()].sort(([a], [b]) => a.localeCompare(b))) };
}

function packetSourcesV2(packet: AiContextPacketV1, state: AiStudyStateV2) {
  const items = new Map<string, string>();
  if (!packet.passages.length && state.evidenceMode !== 'GENERAL') throw unavailable();
  for (const { rights, sourceRef, text } of packet.passages) {
    if (rights.accessScope !== 'PUBLIC' || rights.exportScope !== 'APPROVED' || rights.releaseStage !== 'CONTENT'
      || sourceRef.sourceOwner !== 'CATALOG' || !text
      || !/^(?:item\.(?:summary|scope)|(?:public_roadmap|skill_roadmap)\.(?:summary|relations|overview)|coreIdea:|example:)/u.test(sourceRef.sectionLocator)) {
      throw unavailable();
    }
    const prior = items.get(sourceRef.entityId);
    if (prior && prior !== sourceRef.contentFingerprint) throw unavailable();
    items.set(sourceRef.entityId, sourceRef.contentFingerprint);
  }
  return {
    refs: state.selectedSources ?? v2StoredRefs(state.resolvedItemIds?.slice(0, 5).map(id => ({ kind: 'ITEM' as const, id }))),
    hash: serviceBodyHash({ version: 2, evidenceMode: state.evidenceMode, passages: [...items.entries()].sort(([a], [b]) => a.localeCompare(b)) }),
  };
}

function bindBatchAgendaToPacket(agenda: AiStudyStateV2['agenda'], packet: AiContextPacketV1): AiStudyStateV2['agenda'] {
  return agenda.map(item => {
    if (item.evidenceMode === 'GENERAL') return item;
    const topicTokenSets = studyGoalConcepts(item.topic);
    const sourceRefIds = packet.passages.filter(passage => {
      if (passage.sourceRef.sourceOwner !== 'CATALOG' || !passage.text) return false;
      const passageTokens = new Set(extractQueryConceptTokens(passage.text));
      return topicTokenSets.some(tokens => tokens.length > 0 && tokens.every(token => passageTokens.has(token)));
    }).map(passage => passage.sourceRef.refId);
    if (!sourceRefIds.length) throw operatorError('SOURCE_UNAVAILABLE', 409);
    return { ...item, sourceRefIds: [...new Set(sourceRefIds)].slice(0, 12) };
  });
}

function completed(session: AiStudySession, dispatchState: StudyOutcome['dispatchState']): StudyOutcome {
  return { status: 'COMPLETED', dispatchState, answer: { groundingStatus: 'GENERAL', blocks: [{ evidence: 'GENERAL', citationRefs: [],
    text: 'Mở phiên ôn tập để xem tiến độ: ' + sessionLink(session.conversationId, session.id) }] },
    bundle: { query: 'Phiên ôn tập', retrievalReason: 'NO_MATCH', passages: [], relatedResources: [] } };
}

export class StudySessionService {
  constructor(private readonly runtime: UnifiedCompanionService) {}
  private get db() { return this.runtime.prisma; }

  private async findSession(db: Tx, ownerId: string, conversationId: string, id: string) {
    const row = await db.aiStudySession.findFirst({ where: { id, ownerId, conversationId } });
    if (!row) throw operatorError('NOT_FOUND', 404);
    return row;
  }

  private async priorResponses(actor: TaskActor, session: AiStudySession) {
    const expiresAt = new Date();
    const runs = await this.db.aiUnifiedRun.findMany({
      where: { ownerId: actor.userId, conversationId: session.conversationId, sessionId: session.id, purpose: 'STUDY',
        status: 'COMPLETED', tombstonedAt: null, payloadExpiresAt: { gt: expiresAt } },
      orderBy: { createdAt: 'desc' }, take: AI_UNIFIED_LIMITS.sessionGenerates, select: { turnId: true },
    });
    if (!runs.length) return [];
    const turns = await this.db.learningCompanionTurn.findMany({
      where: { id: { in: runs.map(run => run.turnId) }, ownerId: actor.userId, conversationId: session.conversationId,
        status: 'COMPLETED', payloadExpiresAt: { gt: expiresAt } },
      orderBy: { sequence: 'asc' }, select: { sequence: true, input: true },
    });
    const responses: Array<{ responseNumber: number; text: string; truncated?: true }> = [];
    for (const turn of turns) {
      const input = turn.input && typeof turn.input === 'object' && !Array.isArray(turn.input)
        ? turn.input as { text?: unknown; unified?: { sessionId?: unknown; commandKind?: unknown } } : undefined;
      if (input?.unified?.sessionId !== session.id || input.unified.commandKind !== 'RESPOND'
        || typeof input.text !== 'string' || !input.text.trim()) continue;
      const text = input.text.trim();
      responses.push({ responseNumber: responses.length + 1, text: text.slice(0, 1_000), ...(text.length > 1_000 ? { truncated: true } : {}) });
    }
    return responses.slice(-AI_STUDY_DEPTH_PRESETS.DETAILED.maxResponses);
  }

  private async sources(actor: TaskActor, goal: string, input: CompanionContextRef[] | undefined, signal: AbortSignal) {
    let refs = input ? publicItems(input) : undefined;
    await getPublicRoadmapCatalog(signal, { fresh: true });
    if (!refs) {
      const bundle = await this.runtime.grounding.retrieveCompanionKnowledge(goal, signal);
      const ids = bundle.passages.flatMap(p => p.target.kind === 'ITEM' && p.providerUseEligible && p.access === 'PUBLIC' ? [p.target.itemId] : []);
      refs = publicItems([...new Set(ids)].slice(0, 3).map(id => ({ kind: 'ITEM', id })));
    }
    const resolved = await this.runtime.contexts.resolveCompanionContexts(actor, refs, signal);
    if (refs.some(ref => !resolved.contexts.some(c => c.ref.kind === 'ITEM' && !c.ref.roadmapId && c.ref.id === ref.id
      && c.readable && c.providerDisposition === 'ELIGIBLE'))) throw unavailable();
    const bundle = await this.runtime.grounding.retrieveCompanionKnowledge(goal, signal, { selectedItemIds: refs.map(ref => ref.id) });
    const fingerprints = refs.map(ref => {
      const p = bundle.passages.find(p => p.target.kind === 'ITEM' && p.target.itemId === ref.id && p.providerUseEligible && p.access === 'PUBLIC');
      if (!p) throw unavailable();
      return [ref.id, p.contentHash];
    });
    return { refs, hash: serviceBodyHash(fingerprints.sort(([a], [b]) => a.localeCompare(b))) };
  }

  private async sourcesV2(
    actor: TaskActor,
    goal: string,
    depthInput: AiStudyDepthV1 | undefined,
    inputRefs: CompanionContextRef[] | undefined,
    signal: AbortSignal,
    analysisArtifactId?: string,
    studyPlan?: AiStudyPlanV1,
  ): Promise<{
    depth: AiStudyDepthV1;
    questionTarget: number;
    maxResponses: number;
    maxGenerates: number;
    evidenceMode: AiStudyEvidenceModeV1;
    contextRefs: CompanionContextRef[];
    resolvedItemIds: string[];
    agenda: AiStudyStateV2['agenda'];
    coverageNotes: string[];
    countSource: AiStudyPlanV1['countSource'];
    limitNotice?: string;
    hash: string;
  }> {
    let depth: AiStudyDepthV1 = studyPlan?.depth ?? depthInput ?? 'STANDARD';
    let hasPreferredDepth = false;
    if (!studyPlan?.depth && !depthInput && typeof this.db.aiLearnerPreference?.findFirst === 'function') {
      const depthRow = await this.db.aiLearnerPreference.findFirst({
        where: { ownerId: actor.userId, kind: 'STUDY_DEPTH', tombstonedAt: null, expiresAt: { gt: new Date() } },
      }).catch(() => null);
      if (depthRow && (depthRow.value === 'SIMPLE' || depthRow.value === 'STANDARD' || depthRow.value === 'DETAILED')) {
        depth = depthRow.value;
        hasPreferredDepth = true;
      }
    }
    const preset = AI_STUDY_DEPTH_PRESETS[depth];
    const questionTarget = studyPlan?.questionTarget ?? preset.questionTarget;
    const countSource = studyPlan?.questionTarget ? studyPlan.countSource
      : studyPlan?.depth ? studyPlan.countSource : hasPreferredDepth ? 'PREFERENCE' : studyPlan?.countSource ?? 'DEFAULT';
    const limitNotice = studyPlan?.limitNotice;
    // The verified report supplies the quiz material unless the learner also selected catalog sources.
    if (analysisArtifactId && !inputRefs?.length) {
      return {
        depth, questionTarget, maxResponses: questionTarget, maxGenerates: preset.maxGenerates, countSource,
        ...(limitNotice ? { limitNotice } : {}), evidenceMode: 'GENERAL', contextRefs: [], resolvedItemIds: [], coverageNotes: [],
        agenda: splitGoalConcepts(goal, questionTarget, []).map((topic, i) => ({ index: i + 1, topic, evidenceMode: 'GENERAL' })),
        hash: serviceBodyHash({ version: 2, analysisArtifactId }),
      };
    }
    const catalog = await getPublicRoadmapCatalog(signal, { fresh: true });
    const itemById = new Map(catalog.dataset.items.map(item => [item.id, item]));
    const roadmapById = new Map(catalog.dataset.roadmaps.filter(r => ['SUPPORTED', 'PREVIEW'].includes(r.status)).map(r => [r.id, r]));

    const resolvedItemIds: string[] = [];
    const fallbackTitles: string[] = [];
    const coverageNotes: string[] = [];
    let fingerprints: Array<[string, string]> = [];
    let contextRefs: CompanionContextRef[] = [];
    let evidenceMode: AiStudyEvidenceModeV1 = 'CATALOG';
    const eligibleItems: Array<{ item: (typeof catalog.dataset.items)[number]; passages: Array<{ text: string }> }> = [];

    if (inputRefs?.length) {
      if (inputRefs.some(ref => ref.kind !== 'ITEM' && ref.kind !== 'PUBLIC_ROADMAP' && ref.kind !== 'SKILL_ROADMAP')) {
        throw unavailable();
      }
      contextRefs = inputRefs;
      const resolved = await this.runtime.contexts.resolveCompanionContexts(actor, inputRefs, signal);
      for (const ref of inputRefs) {
        const match = resolved.contexts.find(c => JSON.stringify(c.ref) === JSON.stringify(ref));
        if (!match || !match.readable || (ref.kind !== 'MY_ROADMAP' && match.providerDisposition !== 'ELIGIBLE')) {
          throw unavailable();
        }
        let sourceItemCount = 0;
        if (ref.kind === 'ITEM') {
          const item = itemById.get(ref.id);
          if (!item) throw unavailable();
          sourceItemCount = 1;
          if (!resolvedItemIds.includes(item.id)) resolvedItemIds.push(item.id);
          fallbackTitles.push(item.title);
          fingerprints.push([`ITEM:${item.id}`, serviceBodyHash(item)]);
        } else if (ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP') {
          const roadmap = roadmapById.get(ref.id);
          if (!roadmap) throw unavailable();
          fallbackTitles.push(roadmap.title);
          const orderedGroups = orderedRoadmapGroups(roadmap.groups ?? []);
          const groupOrder = new Map(orderedGroups.map((g, idx) => [g.id, idx]));
          const sortedPlacements = [...roadmap.placements].sort((a, b) =>
            (groupOrder.get(a.groupId ?? '') ?? 999) - (groupOrder.get(b.groupId ?? '') ?? 999) || a.order - b.order);
          for (const pl of sortedPlacements) {
            const item = itemById.get(pl.itemId);
            if (item) {
              sourceItemCount += 1;
              if (resolvedItemIds.length < 60 && !resolvedItemIds.includes(pl.itemId)) {
                resolvedItemIds.push(pl.itemId);
                fallbackTitles.push(item.title);
              }
            }
          }
          fingerprints.push([`${ref.kind}:${roadmap.id}`, publicRoadmapSnapshotFingerprint(ref, roadmap, catalog.dataset)]);
        }
        if (sourceItemCount === 0) throw unavailable();
      }
    } else {
      const retrieval = typeof this.runtime.grounding?.retrieveCompanionKnowledgeWithDiagnostics === 'function'
        ? await this.runtime.grounding.retrieveCompanionKnowledgeWithDiagnostics(goal, signal, { purpose: 'STUDY' })
        : typeof this.runtime.grounding?.retrieveCompanionKnowledge === 'function'
          ? { bundle: await this.runtime.grounding.retrieveCompanionKnowledge(goal, signal) }
          : { bundle: { query: goal, retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] } };
      const concepts = studyGoalConcepts(goal);
      const passagesByItem = new Map<string, Array<{ text: string }>>();
      for (const passage of retrieval.bundle.passages) {
        if (passage.target.kind !== 'ITEM' || !passage.providerUseEligible || passage.access !== 'PUBLIC') continue;
        const id = passage.target.itemId;
        passagesByItem.set(id, [...(passagesByItem.get(id) ?? []), passage]);
      }
      const conceptSupportByItem = new Map<string, Set<number>>();
      const matchedIds = [...passagesByItem.keys()].filter(id => {
        const item = itemById.get(id);
        if (!item) return false;
        const support = supportedStudyConcepts(concepts, item, passagesByItem.get(id)!);
        if (!support.size) return false;
        conceptSupportByItem.set(id, support);
        return true;
      }).slice(0, 12);
      if (matchedIds.length) {
        const candidateRefs = matchedIds.slice(0, 5).map(id => ({ kind: 'ITEM' as const, id }));
        const resolved = await this.runtime.contexts.resolveCompanionContexts(actor, candidateRefs, signal);
        const eligibleIds = matchedIds.filter(id => resolved.contexts.some(c =>
          c.ref.kind === 'ITEM' && c.ref.id === id && c.readable && c.providerDisposition === 'ELIGIBLE'));
        for (const id of eligibleIds) {
          resolvedItemIds.push(id);
          const item = itemById.get(id);
          if (item) {
            eligibleItems.push({ item, passages: passagesByItem.get(id) ?? [] });
            fallbackTitles.push(item.title);
            fingerprints.push([`ITEM:${id}`, serviceBodyHash(item)]);
          }
        }
        contextRefs = resolvedItemIds.slice(0, 5).map(id => ({ kind: 'ITEM' as const, id }));
        const coveredConcepts = new Set(eligibleIds.flatMap(id => [...(conceptSupportByItem.get(id) ?? [])]));
        if (coveredConcepts.size < concepts.length) evidenceMode = 'MIXED';
      }
      if (!resolvedItemIds.length) {
        evidenceMode = 'GENERAL';
        coverageNotes.push('Chủ đề chưa có nguồn giáo trình NexEdu khớp trực tiếp; câu hỏi sử dụng kiến thức nền tảng chung.');
      } else if (evidenceMode === 'MIXED') {
        coverageNotes.push('Một phần khái niệm trong mục tiêu được kết hợp giữa nguồn NexEdu và kiến thức nền tảng chung.');
      }
    }

    const agendaTopics = splitGoalConcepts(goal, questionTarget, fallbackTitles);
    const agenda = agendaTopics.map((topic, idx) => {
      if (evidenceMode !== 'MIXED') return { index: idx + 1, topic, evidenceMode };
      const topicConcepts = studyGoalConcepts(topic);
      const conceptsToCheck = topicConcepts.length ? topicConcepts : [extractQueryConceptTokens(topic)].filter(t => t.length > 0);
      const backed = fallbackTitles.includes(topic) || (conceptsToCheck.length > 0 && eligibleItems.some(entry =>
        supportedStudyConcepts(conceptsToCheck, entry.item, entry.passages).size > 0));
      return {
        index: idx + 1,
        topic,
        evidenceMode: backed ? 'CATALOG' as const : 'GENERAL' as const,
      };
    });
    const hash = serviceBodyHash({
      version: 2,
      refs: contextRefs,
      fingerprints: fingerprints.sort(([a], [b]) => a.localeCompare(b)),
    });
    return {
      depth,
      questionTarget,
      maxResponses: questionTarget,
      maxGenerates: preset.maxGenerates,
      countSource,
      ...(limitNotice ? { limitNotice } : {}),
      evidenceMode,
      contextRefs,
      resolvedItemIds,
      agenda,
      coverageNotes,
      hash,
    };
  }

  private async assertSessionSources(actor: TaskActor, session: AiStudySession) {
    if (session.sessionVersion === 2) {
      const state = parseStudyStateV2(session);
      if (!session.goal || !state) throw unavailable();
      if (state.selectedSources?.length) {
        const check = await this.sourcesV2(actor, session.goal, state.depth, state.selectedSources, AbortSignal.timeout(10_000));
        if (check.hash !== session.sourcePacketHash) throw unavailable();
      }
    } else {
      if (!session.goal || (await this.sources(actor, session.goal, publicItems(session.sourceRefs), AbortSignal.timeout(10_000))).hash !== session.sourcePacketHash)
        throw unavailable();
    }
  }

  async get(actor: TaskActor, conversationId: string, id: string): Promise<AiStudySessionViewV1> {
    await this.runtime.options.assertActive(actor);
    const session = await this.findSession(this.db, actor.userId, conversationId, id);
    try {
      await this.runtime.assertConversation(actor, conversationId);
      if (session.status === 'COMPLETED' && !session.tombstonedAt) {
        return projectStudySession(session);
      }
      if (['CANCELLED', 'REVOKED', 'EXPIRED'].includes(session.status) || session.tombstonedAt || session.payloadExpiresAt <= new Date())
        return projectStudySession(session);
      await this.assertSessionSources(actor, session);
    } catch (error) {
      if (code(error) === 'EXPIRED') return projectStudySession(session, 'EXPIRED');
      if (['CONSENT_STALE','SOURCE_UNAVAILABLE','NOT_FOUND','FORBIDDEN'].includes(code(error))) return projectStudySession(session, 'REVOKED');
      throw error;
    }
    const current = await this.findSession(this.db, actor.userId, conversationId, id);
    if (current.sourcePacketHash !== session.sourcePacketHash) return projectStudySession(current, 'REVOKED');
    return projectStudySession(current);
  }

  start(actor: TaskActor, c: string, body: AiStudySessionStartRequest) {
    return this.command(actor, c, undefined, 'START', aiStudySessionStartRequestSchema.parse(body));
  }
  respond(actor: TaskActor, c: string, s: string, body: AiStudySessionResponseV1) {
    return this.command(actor, c, s, 'RESPOND', aiStudySessionResponseV1Schema.parse(body));
  }
  hint(actor: TaskActor, c: string, s: string, body: AiStudySessionHintV1) {
    return this.command(actor, c, s, 'HINT', aiStudySessionHintV1Schema.parse(body));
  }
  reveal(actor: TaskActor, c: string, s: string, body: AiStudySessionRevealV1) {
    return this.command(actor, c, s, 'REVEAL', aiStudySessionRevealV1Schema.parse(body));
  }
  next(actor: TaskActor, c: string, s: string, body: AiStudySessionNextV2) {
    return this.command(actor, c, s, 'NEXT', aiStudySessionNextV2Schema.parse(body));
  }
  finish(actor: TaskActor, c: string, s: string, body: AiStudySessionFinishV2) {
    return this.command(actor, c, s, 'FINISH', aiStudySessionFinishV2Schema.parse(body));
  }
  cancel(actor: TaskActor, c: string, s: string, body: AiStudySessionCancelV1) {
    return this.command(actor, c, s, 'CANCEL', aiStudySessionCancelV1Schema.parse(body));
  }

  private async command(actor: TaskActor, conversationId: string, id: string | undefined, kind: StudyCommand, request: StudyRequest) {
    const conversation = await this.runtime.assertConversation(actor, conversationId);
    const requestHash = serviceBodyHash({ ownerId: actor.userId, conversationId, sessionId: id ?? null, kind, request });
    const key = { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } };
    const checkReplay = (prior: { kind: string; conversationId: string; sessionId: string; requestHash: string }) => {
      if (prior.kind !== kind || prior.conversationId !== conversationId || id && prior.sessionId !== id || prior.requestHash !== requestHash)
        throw operatorError('REQUEST_MISMATCH');
    };
    const previous = await this.db.aiStudySessionCommand.findUnique({ where: key });
    if (previous) {
      checkReplay(previous);
      return this.replay(actor, conversationId, previous);
    }
    const isStartV2 = kind === 'START' && 'schemaVersion' in request && request.schemaVersion === 2;
    const countResolution = isStartV2 && 'goal' in request
      ? resolveStudyCount(request.goal, { ...('questionCount' in request && request.questionCount !== undefined ? { questionCount: request.questionCount } : {}),
        ...('depth' in request && request.depth ? { depth: request.depth } : {}) })
      : undefined;
    if (countResolution && countResolution.status !== 'RESOLVED') throw operatorError('INVALID_INPUT', 400);
    const studyPlan = countResolution?.status === 'RESOLVED' ? countResolution : undefined;
    const selectedV1 = kind === 'START' && !isStartV2 && 'goal' in request
      ? await this.sources(actor, request.goal, request.sourceRefs, AbortSignal.timeout(10_000))
      : undefined;
    const selectedV2 = isStartV2 && 'goal' in request
      ? await this.sourcesV2(actor, request.goal, request.depth, request.sourceRefs, AbortSignal.timeout(10_000), undefined, studyPlan)
      : undefined;
    let validatedHash: string | undefined;
    if (id && kind === 'RESPOND') {
      const current = await this.findSession(this.db, actor.userId, conversationId, id);
      if (current.status !== 'ACTIVE' || current.revision !== request.expectedRevision || current.tombstonedAt
        || current.payloadExpiresAt <= new Date()) throw operatorError('STALE_TASK');
      await this.assertSessionSources(actor, current);
      validatedHash = current.sourcePacketHash;
    } else if (id && kind !== 'CANCEL') {
      const current = await this.get(actor, conversationId, id);
      if (current.status !== 'ACTIVE' || current.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
    }
    const saved = await this.db.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${conversationId} FOR UPDATE`;
      const current = await tx.learningCompanionConversation.findUnique({ where: { id: conversationId } });
      if (!current || current.ownerId !== actor.userId || current.engineVersion !== AI_UNIFIED_ENGINE_VERSION) throw operatorError('NOT_FOUND',404);
      if (current.status !== 'ACTIVE' || current.payloadExpiresAt <= new Date() || current.profileVersion !== conversation.profileVersion
        || current.termsVersion !== conversation.termsVersion) throw operatorError('CONSENT_STALE');
      const prior = await tx.aiStudySessionCommand.findUnique({ where: key });
      if (prior) { checkReplay(prior); return { command: prior }; }
      if (await tx.learningCompanionTurn.findUnique({ where: key, select: { id: true } })) throw operatorError('REQUEST_MISMATCH');
      if (id) await tx.$queryRaw`SELECT id FROM ai_study_sessions WHERE id = ${id} FOR UPDATE`;
      let session = id ? await this.findSession(tx, actor.userId, conversationId, id) : undefined;
      if ((session?.revision ?? current.revision) !== request.expectedRevision || session && (session.status !== 'ACTIVE' || session.tombstonedAt
        || (validatedHash !== undefined && session.sourcePacketHash !== validatedHash)
        || session.payloadExpiresAt <= new Date() || session.profileVersion !== current.profileVersion || session.termsVersion !== current.termsVersion))
        throw operatorError('STALE_TASK');
      let turnId: string | undefined, runId: string | undefined;
      if (kind === 'CANCEL' && session) {
        if (session.pendingTurnId) {
          await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE id = ${session.pendingTurnId} FOR UPDATE`;
          const pendingTurn = await tx.learningCompanionTurn.findUnique({ where: { id: session.pendingTurnId } });
          const turnInput = pendingTurn && pendingTurn.input && typeof pendingTurn.input === 'object' && !Array.isArray(pendingTurn.input)
            ? pendingTurn.input as Record<string, unknown> : undefined;
          const unified = turnInput?.unified && typeof turnInput.unified === 'object' && !Array.isArray(turnInput.unified)
            ? turnInput.unified as Record<string, unknown> : undefined;
          if (pendingTurn?.ownerId === actor.userId && pendingTurn.conversationId === conversationId
            && pendingTurn.status === 'QUEUED' && typeof unified?.runId === 'string') {
            const cancellation = await this.runtime.ledger.cancelQueuedRunIn(tx, { runId: unified.runId,
              turnId: pendingTurn.id, ownerId: actor.userId, conversationId, sessionId: session.id });
            if (cancellation) {
              const uncertain = cancellation.status === 'UNKNOWN';
              const changed = await tx.learningCompanionTurn.updateMany({ where: { id: pendingTurn.id, ownerId: actor.userId,
                conversationId, status: 'QUEUED' }, data: { status: cancellation.status, reason: uncertain ? 'UNKNOWN_OUTCOME' : 'CANCELLED',
                dispatchState: cancellation.dispatchState, revision: { increment: 1 }, workerSlot: null, leaseUntil: null,
                heartbeatAt: null, leaseToken: { increment: 1 }, ...(uncertain ? { input: Prisma.DbNull, result: Prisma.DbNull } : {}) } });
              if (changed.count !== 1) throw operatorError('STALE_TASK');
            }
          }
        }
        session = await tx.aiStudySession.update({ where: { id: session.id }, data: { ...noPayload,
          status: 'CANCELLED', revision: { increment: 1 }, tombstonedAt: new Date() } });
      } else {
        const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
        if (!authority || authority.state !== 'ACTIVE') throw operatorError('UNAVAILABLE',503);
        const existingV2State = session ? parseStudyStateV2(session as { sessionVersion?: unknown; studyState?: unknown }) : undefined;
        const isDeterministicBatchAction = Boolean(
          session
          && existingV2State?.quizMode === 'BATCH_MCQ_V1'
          && existingV2State.quizItems?.length
          && (kind === 'RESPOND' || kind === 'NEXT' || kind === 'FINISH'),
        );
        if (!isDeterministicBatchAction) {
          if (!await readBackgroundTransportLane(tx)) throw operatorError('UNAVAILABLE',503);
          if (await tx.learningCompanionTurn.findFirst({ where: { ownerId: actor.userId, status: { in: ['QUEUED','RUNNING'] } }, select:{id:true} }))
            throw operatorError('BUSY',429);
        }
        if (!session && 'goal' in request && selectedV2) {
          const studyState: AiStudyStateV2 = {
            schemaVersion: 2,
            depth: selectedV2.depth,
            evidenceMode: selectedV2.evidenceMode,
            questionTarget: selectedV2.questionTarget,
            countSource: selectedV2.countSource,
            ...(selectedV2.limitNotice ? { limitNotice: selectedV2.limitNotice } : {}),
            currentQuestionIndex: 0,
            completedQuestionIds: [],
            currentQuestionAttemptCount: 0,
            agenda: selectedV2.agenda,
            ...(selectedV2.contextRefs.length ? { selectedSources: selectedV2.contextRefs } : {}),
            ...(selectedV2.resolvedItemIds.length ? { resolvedItemIds: selectedV2.resolvedItemIds } : {}),
            ...(selectedV2.coverageNotes.length ? { coverageNotes: selectedV2.coverageNotes } : {}),
          };
          session = await tx.aiStudySession.create({ data: {
            ownerId: actor.userId, conversationId, requestId: request.requestId, requestHash,
            goal: request.goal, goalHash: serviceBodyHash(request.goal),
            sourceRefs: json(selectedV2.contextRefs), sourcePacketHash: selectedV2.hash,
            sessionVersion: 2, studyState: json(studyState),
            maxResponses: selectedV2.maxResponses, maxGenerates: selectedV2.maxGenerates,
            writerGeneration: authority.generation, profileVersion: current.profileVersion, termsVersion: current.termsVersion,
            policyVersion: 'unified-ai-v1', consentRevision: current.revision, metadataExpiresAt: current.metadataExpiresAt,
            payloadExpiresAt: current.payloadExpiresAt,
          } });
        } else if (!session && 'goal' in request && selectedV1) {
          const parsedV1 = aiStudySessionStartV1Schema.parse(request);
          session = await tx.aiStudySession.create({ data: { ownerId: actor.userId, conversationId, requestId: request.requestId, requestHash,
            goal: parsedV1.goal, goalHash: serviceBodyHash(parsedV1.goal), sourceRefs: json(selectedV1.refs), sourcePacketHash: selectedV1.hash,
            writerGeneration: authority.generation, profileVersion: current.profileVersion, termsVersion: current.termsVersion,
            policyVersion: 'unified-ai-v1', consentRevision: current.revision, metadataExpiresAt: current.metadataExpiresAt,
            payloadExpiresAt: new Date(Math.min(+current.payloadExpiresAt, parsedV1.timeboxMinutes ? Date.now() + parsedV1.timeboxMinutes * 60_000 : Infinity)) } });
        } else if (session && kind !== 'START' && kind !== 'CANCEL' && isDeterministicBatchAction && existingV2State) {
          if ('questionId' in request && request.questionId && session.openQuestionId !== request.questionId) {
            throw operatorError('STALE_TASK');
          }
          const stage = nextStudyStage(session, kind);
          const items = existingV2State.quizItems!;
          const answers = existingV2State.quizAnswers ?? [];
          if (kind === 'RESPOND') {
            const currentItem = items.find((q) => q.id === session!.openQuestionId);
            if (!currentItem) throw operatorError('STALE_TASK');
            const selectedIndex = 'response' in request ? resolveBatchChoiceIndex(request.response, currentItem.choices) : null;
            if (selectedIndex === null) throw operatorError('INVALID_INPUT', 400);
            const isCorrect = selectedIndex === currentItem.correctIndex;
            const correctLetter = String.fromCharCode(65 + currentItem.correctIndex);
            const feedback = isCorrect
              ? `Chính xác! Bạn đã chọn đúng đáp án ${correctLetter}.`
              : `Chưa chính xác. Đáp án đúng là ${correctLetter}.`;
            const nextState: AiStudyStateV2 = {
              ...existingV2State,
              currentQuestionAttemptCount: 1,
              completedQuestionIds: existingV2State.completedQuestionIds.includes(currentItem.id)
                ? existingV2State.completedQuestionIds
                : [...existingV2State.completedQuestionIds, currentItem.id],
              quizAnswers: [
                ...answers,
                {
                  questionId: currentItem.id,
                  index: currentItem.index,
                  selectedIndex,
                  isCorrect,
                  focusConcept: currentItem.focusConcept,
                  answeredAt: new Date().toISOString(),
                },
              ],
            };
            session = await tx.aiStudySession.update({ where: { id: session.id }, data: {
              stage,
              feedback,
              hint: null,
              explanation: currentItem.explanation,
              studyState: json(nextState),
              pendingTurnId: null,
              revision: { increment: 1 },
              consentRevision: current.revision,
              writerGeneration: authority.generation,
              responseCount: { increment: 1 },
            } });
          } else if (kind === 'NEXT') {
            let nextState: AiStudyStateV2 = existingV2State;
            if ('selfExplanation' in request && request.selfExplanation && 'questionId' in request && request.questionId) {
              nextState = {
                ...nextState,
                selfExplanations: [...(nextState.selfExplanations ?? []), { questionId: request.questionId, note: request.selfExplanation }].slice(-nextState.questionTarget),
              };
            }
            if (stage === 'QUESTION') nextState = adaptBatchQuizOrder(nextState);
            const orderedItems = nextState.quizItems ?? [];
            const nextItem = stage === 'QUESTION'
              ? (orderedItems.find((q) => q.index === nextState.currentQuestionIndex + 1) ?? orderedItems[nextState.currentQuestionIndex])
              : undefined;
            if (stage === 'QUESTION' && nextItem) {
              nextState = {
                ...nextState,
                currentQuestionIndex: nextItem.index,
                currentQuestionAttemptCount: 0,
              };
              session = await tx.aiStudySession.update({ where: { id: session.id }, data: {
                stage: 'QUESTION',
                question: json({ id: nextItem.id, prompt: nextItem.prompt, choices: nextItem.choices }),
                openQuestionId: nextItem.id,
                feedback: null,
                hint: null,
                explanation: null,
                studyState: json(nextState),
                pendingTurnId: null,
                revision: { increment: 1 },
                consentRevision: current.revision,
                writerGeneration: authority.generation,
              } });
            } else {
              const summary = buildDeterministicBatchSummary(session.goal, nextState);
              session = await tx.aiStudySession.update({ where: { id: session.id }, data: {
                stage: 'SUMMARY',
                status: 'COMPLETED',
                summary,
                feedback: null,
                hint: null,
                explanation: null,
                studyState: json(nextState),
                pendingTurnId: null,
                revision: { increment: 1 },
                consentRevision: current.revision,
                writerGeneration: authority.generation,
              } });
            }
          } else {
            const summary = buildDeterministicBatchSummary(session.goal, existingV2State);
            session = await tx.aiStudySession.update({ where: { id: session.id }, data: {
              stage: 'SUMMARY',
              status: 'COMPLETED',
              summary,
              feedback: null,
              hint: null,
              explanation: null,
              pendingTurnId: null,
              revision: { increment: 1 },
              consentRevision: current.revision,
              writerGeneration: authority.generation,
            } });
          }
        } else if (session && kind !== 'START' && kind !== 'CANCEL') {
          const isV2Session = (session as { sessionVersion?: unknown }).sessionVersion === 2;
          if ((kind === 'NEXT' || kind === 'FINISH') && !isV2Session) throw operatorError('STALE_TASK');
          if ('questionId' in request && request.questionId && session.openQuestionId !== request.questionId) {
            throw operatorError('STALE_TASK');
          }
          const stage = nextStudyStage(session, kind);
          let nextStateUpdate: Prisma.InputJsonValue | undefined;
          if (isV2Session) {
            const state = parseStudyStateV2(session as { sessionVersion?: unknown; studyState?: unknown });
            if (state && kind === 'NEXT' && 'selfExplanation' in request && request.selfExplanation) {
              nextStateUpdate = json({
                ...state,
                selfExplanations: [...(state.selfExplanations ?? []), { questionId: request.questionId, note: request.selfExplanation }].slice(-state.questionTarget),
              });
            }
          }
          session = await tx.aiStudySession.update({ where: { id: session.id }, data: {
            stage,
            ...(kind === 'REVEAL' && existingV2State?.quizMode === 'BATCH_MCQ_V1' ? {} : { explanation: null }),
            ...(kind === 'NEXT' || kind === 'FINISH' ? { feedback: null, hint: null } : {}),
            ...(nextStateUpdate ? { studyState: nextStateUpdate } : {}),
            revision: { increment: 1 }, consentRevision: current.revision, writerGeneration: authority.generation,
            ...(kind === 'RESPOND' ? { responseCount: { increment: 1 } } : {}),
          } });
        } else throw operatorError('INVALID_INPUT',400);
        if (!isDeterministicBatchAction) {
          const turnRefs = (session as { sessionVersion?: unknown }).sessionVersion === 2
            ? v2StoredRefs(session.sourceRefs)
            : publicItems(session.sourceRefs);
          const admitted = await persistUnifiedInvocation(tx, actor, current, { requestId: request.requestId, requestHash,
            text: 'response' in request ? request.response : session.goal!, contextRefs: turnRefs, purpose: 'STUDY', commandKind: kind,
            session: { id: session.id, revision: session.revision, stage: session.stage, sourcePacketHash: session.sourcePacketHash } }, authority.generation);
          ({turnId, runId} = admitted);
          session = await tx.aiStudySession.update({ where: { id: session.id }, data: { pendingTurnId: turnId } });
        }
        if (session.sessionVersion === 2 && session.status === 'COMPLETED') {
          await persistStudyMemory(tx, session);
        }
      }
      const command = await tx.aiStudySessionCommand.create({ data: { ownerId: actor.userId, conversationId, sessionId: session.id,
        kind, requestId: request.requestId, requestHash, expectedRevision: request.expectedRevision, resultRevision: session.revision, turnId, runId } });
      // Only a fresh deterministic answer has its final, validated state in this transaction.
      return kind === 'RESPOND' && !turnId ? { command, graded: session } : { command };
    }, { timeout: 15_000 });
    if ('graded' in saved && saved.graded) return projectStudySession(saved.graded);
    return this.replay(actor, conversationId, saved.command);
  }

  private async replay(actor: TaskActor, conversationId: string, saved: {sessionId: string; resultRevision: number; turnId: string | null}) {
    const view = await this.get(actor, conversationId, saved.sessionId);
    if (view.status === 'ACTIVE' && saved.turnId && view.revision !== saved.resultRevision) {
      const run = await this.db.aiUnifiedRun.findUnique({where:{turnId:saved.turnId}});
      if (run?.sessionId === view.id) return {schemaVersion: 1 as const, id:view.id, conversationId, createdAt:view.createdAt, expiresAt:view.expiresAt,
        revision:saved.resultRevision, status:'ACTIVE' as const, stage:aiStudySessionStageV1Schema.parse(run.sessionStage), pendingTurnId:saved.turnId,
        ...(view.sessionVersion ? { sessionVersion: view.sessionVersion } : {}),
        ...(view.depth ? { depth: view.depth } : {}),
        ...(view.evidenceMode ? { evidenceMode: view.evidenceMode } : {}),
        ...(view.questionTarget ? { questionTarget: view.questionTarget } : {}),
        ...(view.currentQuestionIndex !== undefined ? { currentQuestionIndex: view.currentQuestionIndex } : {}),
        ...(view.completedQuestionIds ? { completedQuestionIds: view.completedQuestionIds } : {}),
        ...(view.currentQuestionAttemptCount !== undefined ? { currentQuestionAttemptCount: view.currentQuestionAttemptCount } : {}),
        ...(view.agenda ? { agenda: view.agenda } : {}),
        ...(view.coverageNotes ? { coverageNotes: view.coverageNotes } : {}),
      };
    }
    return view;
  }

  private async checkLease(tx: Tx, lease: CompanionLease) {
    await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE id = ${lease.turnId} FOR UPDATE`;
    const turn = await tx.learningCompanionTurn.findFirst({ where: { id:lease.turnId, ownerId:lease.ownerId, conversationId:lease.conversationId,
      status:'RUNNING', leaseToken:lease.leaseToken, workerSlot:lease.workerSlot, writerGeneration:lease.writerGeneration, leaseUntil:{gt:new Date()} } });
    if (!turn) throw operatorError('STALE_TASK');
  }

  async delegateFromMain(
    actor: TaskActor,
    parent: AiUnifiedRun,
    decision: Extract<AiRunDecisionV1 | AiRunDecisionV2, { kind: 'DELEGATE' }>,
    packet: AiContextPacketV1,
    parentSignal?: AbortSignal,
    handoffContext?: StudyHandoffContext,
    priorAnalysis?: PriorStudyAnalysis,
    studyPlanOverride?: AiStudyPlanV1,
  ): Promise<{ text: string; sessionId: string }> {
    if (parent.purpose !== 'MAIN' || parent.ownerId !== actor.userId || decision.childKind !== 'STUDY_COACH'
      || !packet.allowedCapabilities.includes('STUDY_COACH') || packet.packetHash !== parent.contextHash
      || packet.runId !== parent.id || packet.ownerId !== actor.userId || packet.conversationId !== parent.conversationId
      || packet.turnId !== parent.turnId || packet.purpose !== 'MAIN') throw operatorError('FORBIDDEN', 403);
    const isBackgroundHandoff = Boolean(handoffContext?.isBackgroundHandoff);
    const stageDeadlineAt = isBackgroundHandoff
      ? new Date(Math.min(Date.now() + AI_UNIFIED_LIMITS.runDeadlineMs, parent.payloadExpiresAt.getTime()))
      : parent.deadlineAt;
    if (+stageDeadlineAt <= Date.now()) throw operatorError('EXPIRED');
    const timeout = AbortSignal.timeout(Math.max(isBackgroundHandoff ? 10_000 : 1, +stageDeadlineAt - Date.now()));
    const signal = parentSignal ? AbortSignal.any([parentSignal, timeout]) : timeout;
    await this.runtime.assertPacketCurrent(actor, packet, signal);

    const analysis = handoffContext ?? priorAnalysis;
    const studyGoal = priorAnalysis
      ? `${priorAnalysis.title} — ${packet.goal}`.slice(0, COMPANION_BOUNDS.textChars)
      : handoffContext ? (decision.goal.trim() || packet.goal) : packet.goal;
    const countResolution = handoffContext?.studyPlan
      ? { status: 'RESOLVED' as const, ...handoffContext.studyPlan }
      : studyPlanOverride ? { status: 'RESOLVED' as const, ...studyPlanOverride } : resolveStudyCount(packet.goal);
    if (countResolution.status !== 'RESOLVED') throw operatorError('INVALID_INPUT', 400);
    const studyGoalHash = serviceBodyHash(studyGoal);
    const childGoalHash = packet.goalHash;
    const explicitPublicRefs = (packet.selectedSources ?? [])
      .map(s => s.ref)
      .filter((ref): ref is Extract<CompanionContextRef, { kind: 'ITEM' | 'PUBLIC_ROADMAP' | 'SKILL_ROADMAP' }> =>
        ref.kind === 'ITEM' || ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP');
    const selectedV2 = await this.sourcesV2(
      actor,
      handoffContext?.title.trim() || studyGoal,
      undefined,
      explicitPublicRefs.length ? explicitPublicRefs : undefined,
      signal,
      analysis?.artifactId,
      countResolution,
    );
    const coverageNotes = [...selectedV2.coverageNotes];
    if (analysis) {
      coverageNotes.unshift(`Phiên ôn tập được chuyển giao từ phân tích: ${analysis.title}`.slice(0, 300));
    }
    const studyState: AiStudyStateV2 = {
      schemaVersion: 2,
      depth: selectedV2.depth,
      evidenceMode: selectedV2.evidenceMode,
      questionTarget: selectedV2.questionTarget,
      countSource: selectedV2.countSource,
      ...(selectedV2.limitNotice ? { limitNotice: selectedV2.limitNotice } : {}),
      currentQuestionIndex: 0,
      completedQuestionIds: [],
      currentQuestionAttemptCount: 0,
      agenda: selectedV2.agenda,
      ...(selectedV2.contextRefs.length ? { selectedSources: selectedV2.contextRefs } : {}),
      ...(selectedV2.resolvedItemIds.length ? { resolvedItemIds: selectedV2.resolvedItemIds } : {}),
      ...(coverageNotes.length ? { coverageNotes: coverageNotes.slice(0, 8) } : {}),
    };
    const questionEvidenceMode = studyState.agenda[0]?.evidenceMode ?? studyState.evidenceMode;
    let coachPacket = packet;
    if (questionEvidenceMode !== 'GENERAL' && selectedV2.contextRefs.length) {
      const hasCatalogCoverage = packet.passages.some(p =>
        p.sourceRef.sourceOwner === 'CATALOG'
        && (selectedV2.resolvedItemIds.length === 0 || selectedV2.resolvedItemIds.includes(p.sourceRef.entityId)));
      if (!hasCatalogCoverage) {
        try {
          const built = await this.runtime.buildContext(
            actor,
            { ...parent, purpose: 'STUDY' },
            studyGoal,
            selectedV2.contextRefs,
            signal,
          );
          if (built.packet.passages.length > 0) coachPacket = built.packet;
        } catch {
          // Keep original packet when additional catalog hydration fails.
        }
      }
    }
    studyState.agenda = bindBatchAgendaToPacket(studyState.agenda, coachPacket);
    const allowedRefs = coachPacket.passages
      .filter(p => (p.sourceRef.sourceOwner === 'CATALOG' || p.sourceRef.sourceOwner === 'EXTERNAL')
        && p.rights.accessScope === 'PUBLIC' && p.rights.exportScope === 'APPROVED'
        && p.rights.releaseStage === 'CONTENT')
      .map(p => p.sourceRef.refId);
    const learnerProfile = projectPacketPersonalization(packet);
    const routeSet = await this.runtime.routeConsentFor(parent, 'STUDY_TURN');
    if (learnerProfile.length && (!routeSet.approvedRoutes.length
      || !routeSet.approvedRoutes.every(route => (route.dataClasses as readonly string[]).includes('OWNER_SCOPED_READ')))) {
      throw unavailable();
    }
    const inputHash = serviceBodyHash({
      parent: parent.id,
      epoch: parent.workflowEpoch,
      goalHash: childGoalHash,
      packetHash: packet.packetHash,
      studyGoalHash,
      ...(handoffContext ? { handoffFromTaskId: handoffContext.fromTaskId } : {}),
      ...(analysis ? { artifactId: analysis.artifactId } : {}),
    });

    const admitted = await this.db.$transaction(async tx => {
      if (isBackgroundHandoff) {
        const claim = handoffContext?.handoffClaim;
        if (!claim) throw operatorError('STALE_TASK');
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR SHARE`;
        const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } });
        if (authority?.state !== 'ACTIVE' || authority.generation !== claim.writerGeneration) throw operatorError('STALE_TASK');
      }
      await operatorAdmissionLock(tx);
      await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${parent.conversationId} FOR UPDATE`;
      const conversation = await tx.learningCompanionConversation.findUnique({ where: { id: parent.conversationId } });
      if (!conversation || conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()
        || conversation.profileVersion !== parent.profileVersion || conversation.termsVersion !== parent.termsVersion) throw operatorError('CONSENT_STALE');
      let lease: CompanionLease | undefined;
      let leaseToken = 1;
      if (priorAnalysis) {
        const current = await tx.aiUnifiedArtifact.findFirst({
          where: { id: priorAnalysis.artifactId, revision: priorAnalysis.revision, resultHash: priorAnalysis.resultHash,
            conversationId: parent.conversationId, ownerId: actor.userId, kind: 'KNOWLEDGE_ANALYSIS',
            status: 'AVAILABLE', tombstonedAt: null, payloadExpiresAt: { gt: new Date() } },
          select: { id: true },
        });
        if (!current) throw operatorError('SOURCE_UNAVAILABLE', 409);
      }
      if (!isBackgroundHandoff) {
        await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE id = ${parent.turnId} FOR UPDATE`;
        const turn = await tx.learningCompanionTurn.findFirst({ where: { id: parent.turnId, ownerId: actor.userId, conversationId: parent.conversationId,
          status: 'RUNNING', writerGeneration: parent.writerGeneration, leaseUntil: { gt: new Date() } } });
        if (!turn || turn.workerSlot === null) throw operatorError('STALE_TASK');
        lease = { ownerId: actor.userId, conversationId: parent.conversationId, turnId: parent.turnId,
          leaseToken: turn.leaseToken, workerSlot: turn.workerSlot, writerGeneration: parent.writerGeneration };
        leaseToken = turn.leaseToken;
      }
      await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${parent.id} FOR UPDATE`;
      const current = await tx.aiUnifiedRun.findUnique({ where: { id: parent.id } });
      if (!current || current.status !== 'RUNNING' || current.revision !== parent.revision || current.workflowEpoch !== parent.workflowEpoch
        || current.writerGeneration !== parent.writerGeneration || current.tombstonedAt || (!isBackgroundHandoff && current.deadlineAt <= new Date())
        || current.contextHash !== packet.packetHash || current.goalHash !== packet.goalHash) throw operatorError('STALE_TASK');
      if (isBackgroundHandoff) {
        const claim = handoffContext!.handoffClaim;
        await tx.$queryRaw`SELECT id FROM ai_agent_job_outbox WHERE id = ${claim.jobId} FOR UPDATE`;
        const row = await tx.aiAgentJobOutbox.findUnique({ where: { id: claim.jobId } });
        const job = aiBackgroundJobV4Schema.safeParse(row?.job);
        const now = new Date();
        if (!row || row.schemaVersion !== 4 || row.status !== 'V4' || row.deliveryRevision !== claim.deliveryRevision
          || row.deliveryState !== 'CLAIMED' || row.claimToken !== claim.claimToken || !row.lockedUntil || row.lockedUntil <= now
          || row.boundWriterGeneration !== claim.writerGeneration || !job.success || job.data.jobId !== row.id
          || job.data.kind !== 'JOIN_CHILD' || job.data.targetId !== handoffContext!.fromTaskId
          || job.data.targetRevision !== claim.targetRevision || job.data.workflowEpoch !== claim.workflowEpoch
          || current.workflowEpoch !== claim.parentEpoch
          || job.data.writerGeneration !== current.writerGeneration || job.data.profileVersion !== current.profileVersion) {
          throw operatorError('STALE_TASK');
        }
      }
      const prior = await tx.aiChildTask.findFirst({ where: { parentRunId: parent.id, kind: 'STUDY_COACH' } });
      if (prior) {
        if (prior.inputHash !== inputHash || prior.sessionId !== current.sessionId || !prior.sessionId)
          throw operatorError('REQUEST_MISMATCH');
        if (prior.status === 'COMPLETED' && prior.joinedAt) return { alreadyJoined: prior.sessionId } as const;
        throw operatorError(prior.status === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : 'STALE_TASK');
      }
      if (current.sessionId || (!isBackgroundHandoff && current.reservedGenerates !== 0)) throw operatorError('STALE_TASK');
      const sessionRequestId = isBackgroundHandoff ? randomUUID() : parent.requestId;
      const session = await tx.aiStudySession.create({ data: {
        ownerId: actor.userId, conversationId: parent.conversationId,
        requestId: sessionRequestId, requestHash: inputHash, goal: studyGoal, goalHash: studyGoalHash,
        sourceRefs: json(selectedV2.contextRefs), sourcePacketHash: selectedV2.hash,
        sessionVersion: 2, studyState: json(studyState),
        maxResponses: selectedV2.maxResponses, maxGenerates: selectedV2.maxGenerates,
        pendingTurnId: parent.turnId, writerGeneration: parent.writerGeneration,
        profileVersion: parent.profileVersion, termsVersion: parent.termsVersion,
        policyVersion: parent.policyVersion, consentRevision: parent.consentRevision,
        payloadExpiresAt: parent.payloadExpiresAt, metadataExpiresAt: parent.metadataExpiresAt,
      } });
      await tx.aiUnifiedRun.update({ where: { id: parent.id }, data: {
        sessionId: session.id, sessionRevision: session.revision, sessionStage: session.stage, sourcePacketHash: selectedV2.hash,
      } });
      const specification = {
        purpose: 'STUDY' as const,
        taskClass: 'STUDY_TURN' as const,
        outputSchemaRef: 'ai.study.batch.v1' as const,
        messages: coachBatchMessages(
          coachPacket,
          session,
          analysis,
          learnerProfile,
        ),
        maxOutputTokens: AI_UNIFIED_LIMITS.childOutputTokens,
      };
      const logicalStepId = 'study-child';
      const intent: AiInferenceIntentV1 = {
        schemaVersion: 1, requestId: randomUUID(), runId: parent.id, logicalStepId, ownerId: actor.userId,
        conversationId: parent.conversationId, runRevision: parent.revision, workflowEpoch: parent.workflowEpoch,
        contextHash: packet.packetHash, dataClass: packet.dataClass ?? 'GENERAL',
        consent: { accepted: true, termsVersion: parent.termsVersion, profileVersion: parent.profileVersion, routeSet },
        deadlineAt: stageDeadlineAt.toISOString(), ...specification,
      };
      const allocation = await this.runtime.ledger.reserveInferenceIn(tx, intent);
      const taskId = randomUUID();
      const binding = childTaskBindingV1Schema.parse({
        schemaVersion: 1, taskId, revision: 1, parentEpoch: parent.workflowEpoch, workflowEpoch: 1,
        writerGeneration: parent.writerGeneration, goalHash: childGoalHash, contextHash: packet.packetHash,
        parentRunId: parent.id, conversationId: parent.conversationId, ownerId: actor.userId, kind: 'STUDY_COACH',
        inputHash, sourceRefIds: allowedRefs, purpose: 'STUDY',
        profileVersion: parent.profileVersion, allocationId: allocation.id,
        deadlineAt: stageDeadlineAt.toISOString(), expiresAt: session.payloadExpiresAt.toISOString(),
        session: { sessionId: session.id, revision: session.revision, stage: session.stage, sourcePacketHash: selectedV2.hash },
        goal: studyGoal,
        ...(handoffContext ? { handoffFromTaskId: handoffContext.fromTaskId } : {}),
        ...(analysis ? { sourceArtifactId: analysis.artifactId } : {}),
      });
      const child = await tx.aiChildTask.create({ data: {
        id: taskId, parentRunId: parent.id, sessionId: session.id, sessionRevision: session.revision,
        sessionStage: session.stage, ownerId: actor.userId, conversationId: parent.conversationId, kind: 'STUDY_COACH', purpose: 'STUDY',
        status: 'RUNNING', parentEpoch: parent.workflowEpoch, writerGeneration: parent.writerGeneration,
        goalHash: childGoalHash, inputHash, contextHash: packet.packetHash,
        binding: json(binding), allocationId: allocation.id, requestId: intent.requestId, requestHash: serviceBodyHash(intent),
        profileVersion: parent.profileVersion, leaseToken, leaseUntil: stageDeadlineAt, heartbeatAt: new Date(),
        deadlineAt: stageDeadlineAt, deliveryUntil: session.payloadExpiresAt,
        payloadExpiresAt: session.payloadExpiresAt, metadataExpiresAt: session.metadataExpiresAt,
      } });
      return { session, child, binding, lease, specification, logicalStepId };
    }, { timeout: 15_000 });

    const text = 'Mình đã mở phiên ôn tập với Study Coach cho mục tiêu này. Bạn có thể bắt đầu trả lời ngay.';
    if (admitted.alreadyJoined !== undefined) return { sessionId: admitted.alreadyJoined, text };
    const { session, child, binding, lease, specification, logicalStepId } = admitted;
    const fence = { taskId: child.id, revision: child.revision, workflowEpoch: child.workflowEpoch, leaseToken: child.leaseToken };
    const handoffRun = isBackgroundHandoff ? { ...parent, deadlineAt: stageDeadlineAt } : parent;
    try {
      const view = await this.runtime.invoke(actor, handoffRun, packet, logicalStepId, specification, signal, fence);
      if (view.status !== 'SETTLED') throw operatorError(view.harness?.dispatchCertainty === 'NOT_SENT' ? 'UNAVAILABLE' : 'UNKNOWN_OUTCOME');
      const batch = applyBatchQuizOutput(view.result, binding.sourceRefIds, {
        evidenceMode: studyState.evidenceMode,
        questionTarget: studyState.questionTarget,
        agenda: studyState.agenda,
      });
      const firstItem = batch.items[0];
      if (!firstItem) throw operatorError('PROVIDER_RESPONSE_INVALID');
      const question = { id: firstItem.id, prompt: firstItem.prompt, choices: firstItem.choices };
      await this.runtime.assertPacketCurrent(actor, packet, signal);
      signal.throwIfAborted();
      const updatedAgenda = batch.items.map((item, idx) => ({
        index: item.index,
        topic: item.focusConcept.slice(0, 200),
        evidenceMode: studyState.agenda[idx]?.evidenceMode ?? studyState.evidenceMode,
        ...(item.sourceRefIds?.length ? { sourceRefIds: item.sourceRefIds } : {}),
      }));
      const updatedState: AiStudyStateV2 = {
        ...studyState,
        questionTarget: batch.items.length,
        currentQuestionIndex: 1,
        currentQuestionAttemptCount: 0,
        agenda: updatedAgenda,
        quizMode: 'BATCH_MCQ_V1',
        quizItems: batch.items,
        quizAnswers: [],
      };
      await this.db.$transaction(async tx => {
        if (lease) await this.checkLease(tx, lease);
        await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${parent.id} FOR UPDATE`;
        const bound = await tx.aiUnifiedRun.findUnique({ where: { id: parent.id } });
        if (!bound || bound.status !== 'RUNNING' || bound.revision !== parent.revision || bound.workflowEpoch !== parent.workflowEpoch
          || bound.sessionId !== session.id || (isBackgroundHandoff ? stageDeadlineAt <= new Date() : bound.deadlineAt <= new Date()) || bound.tombstonedAt) throw operatorError('STALE_TASK');
        const accepted = await tx.aiStudySession.updateMany({ where: { id: session.id, status: 'ACTIVE', revision: session.revision,
          pendingTurnId: parent.turnId, payloadExpiresAt: { gt: new Date() }, tombstonedAt: null },
          data: { question: json(question), openQuestionId: question.id, studyState: json(updatedState), pendingTurnId: null, revision: { increment: 1 } } });
        if (accepted.count !== 1) throw operatorError('STALE_TASK');
        const result = { schemaVersion: 1, taskId: child.id, revision: child.revision, parentEpoch: parent.workflowEpoch,
          workflowEpoch: child.workflowEpoch, writerGeneration: parent.writerGeneration, goalHash: childGoalHash,
          contextHash: packet.packetHash, disposition: 'COMPLETE', answer: text,
          sourceRefIds: binding.sourceRefIds, limitations: [], session: binding.session };
        const joined = await tx.aiChildTask.updateMany({ where: { id: child.id, status: 'RUNNING', revision: child.revision,
          leaseToken: child.leaseToken, workflowEpoch: child.workflowEpoch, writerGeneration: parent.writerGeneration, tombstonedAt: null },
          data: { status: 'COMPLETED', result: json(result), resultRevision: child.revision, resultHash: serviceBodyHash(result),
            joinedAt: new Date(), leaseUntil: null } });
        if (joined.count !== 1) throw operatorError('STALE_TASK');
        if (isBackgroundHandoff) {
          await tx.aiUnifiedRun.update({ where: { id: parent.id }, data: { status: 'COMPLETED' } });
        }
      });
      return { text, sessionId: session.id };
    } catch (error) {
      const step = await this.db.aiRunStepReservation.findUnique({ where: { id: child.allocationId } });
      const uncertain = !step || ['UNKNOWN', 'SENT', 'RESERVED'].includes(step.status);
      await this.db.$transaction(async tx => {
        if (uncertain) await this.runtime.ledger.settleInferenceIn(tx, child.requestId, 'UNKNOWN');
        await tx.aiStudySession.updateMany({ where: { id: session.id, status: 'ACTIVE', revision: session.revision, pendingTurnId: parent.turnId },
          data: { ...noPayload, status: 'REVOKED', tombstonedAt: new Date(), revision: { increment: 1 } } });
        await tx.aiChildTask.updateMany({ where: { id: child.id, status: 'RUNNING', revision: child.revision, leaseToken: child.leaseToken },
          data: { status: uncertain ? 'UNKNOWN' : 'FAILED', leaseUntil: null } });
      });
      throw operatorError(uncertain ? 'UNKNOWN_OUTCOME' : 'UNAVAILABLE');
    }
  }

  async runTurn(lease: CompanionLease, row: LearningCompanionTurn, signal: AbortSignal, deadlineAt?: number,
    backgroundJob?: AiBackgroundJob): Promise<StudyOutcome> {
    let run = await this.db.aiUnifiedRun.findUnique({where:{turnId:lease.turnId}});
    if (!run || run.ownerId !== lease.ownerId || run.conversationId !== lease.conversationId || row.id !== lease.turnId
      || run.purpose !== 'STUDY' || run.phase !== 'STUDY_INVOKE_V1' || !run.sessionId || run.writerGeneration !== lease.writerGeneration)
      throw operatorError('STALE_TASK');
    const session = await this.findSession(this.db, lease.ownerId, lease.conversationId, run.sessionId);
    if (run.status === 'COMPLETED') return completed(session,'SENT');
    if (run.status === 'FAILED' || run.status === 'EXPIRED' || run.status === 'UNKNOWN') {
      const allocation = await this.db.aiRunStepReservation.findUnique({ where: {
        runId_logicalStepId: { runId: run.id, logicalStepId: 'study-turn' } } });
      const uncertain = run.status === 'UNKNOWN' || allocation && ['UNKNOWN', 'RESERVED', 'SENT'].includes(allocation.status);
      return { status: uncertain ? 'UNKNOWN' : 'FAILED', reason: uncertain ? 'UNKNOWN_OUTCOME' : row.reason ?? 'UNAVAILABLE',
        dispatchState: uncertain ? 'UNKNOWN' : allocation?.status === 'SETTLED' ? 'SENT' : 'NOT_SENT' };
    }
    const actor: TaskActor = { userId:lease.ownerId, userRole:'learner', traceId:lease.turnId };
    const logicalStepId = 'study-turn';
    const stepKey = { runId_logicalStepId:{runId:run.id,logicalStepId} };
    let outcome: StudyOutcome = { status:'FAILED', reason:'UNAVAILABLE', dispatchState:'NOT_SENT' };
    let deferredCapacityWait = false;
    let preDispatchFailure: string | undefined;
    let update: ReturnType<typeof applyCoachOutput> | undefined;
    let batchResult: ReturnType<typeof applyBatchQuizOutput> | undefined;
    try {
      const existing = await this.db.aiRunStepReservation.findUnique({where:stepKey});
      const capacityWaitRetry = existing?.status === 'RESERVED'
        && await this.isDurableCapacityWaitRetry(lease, row, backgroundJob, existing.providerRequestId);
      deferredCapacityWait = capacityWaitRetry;
      if (existing && (['UNKNOWN','SENT'].includes(existing.status) || existing.status === 'RESERVED' && !capacityWaitRetry)) {
        outcome = {status:'UNKNOWN', reason:'UNKNOWN_OUTCOME', dispatchState:'UNKNOWN'};
        if (existing.providerRequestId && existing.status !== 'UNKNOWN') await this.runtime.ledger.settleInference(existing.providerRequestId,'UNKNOWN');
        throw operatorError('UNKNOWN_OUTCOME');
      }
      if (existing?.status === 'NOT_SENT') throw operatorError('UNAVAILABLE');
      if (existing?.status === 'SETTLED') outcome.dispatchState = 'SENT';
      if (!['QUEUED','RUNNING'].includes(run.status) || session.revision !== run.sessionRevision || session.pendingTurnId !== row.id
        || session.status !== 'ACTIVE' || session.tombstonedAt || session.stage !== run.sessionStage || session.sourcePacketHash !== run.sourcePacketHash ||
        !session.goal || session.payloadExpiresAt <= new Date() || signal.aborted) throw operatorError('STALE_TASK');
      const deadline = Math.min(+run.deadlineAt, deadlineAt ?? Infinity, +session.payloadExpiresAt);
      if (deadline <= Date.now()) throw operatorError('EXPIRED');
      const boundedSignal = AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, deadline - Date.now()))]);
      await this.runtime.assertConversation(actor, run.conversationId);
      const command = await this.db.aiStudySessionCommand.findFirst({where:{sessionId:session.id, ownerId:actor.userId, runId:run.id, turnId:row.id}});
      const kind = command?.kind;
      const isV2 = (session as { sessionVersion?: unknown }).sessionVersion === 2;
      const v2State = isV2 ? parseStudyStateV2(session as { sessionVersion?: unknown; studyState?: unknown }) : undefined;
      if (kind !== 'START' && kind !== 'RESPOND' && kind !== 'HINT' && kind !== 'REVEAL'
        && (!isV2 || (kind !== 'NEXT' && kind !== 'FINISH'))) throw operatorError('STALE_TASK');
      if (isV2 && !v2State) throw unavailable();
      const stage = aiStudySessionStageV1Schema.parse(session.stage);
      const packetRefs = isV2 ? v2StoredRefs(session.sourceRefs) : publicItems(session.sourceRefs);
      const review = !run.contextPacket && isV2 && kind === 'START'
        && selectPersonalizationScope(session.goal).intent === 'PERSONALIZED_REVIEW'
        ? await this.runtime.personalizationFor(actor, run, session.goal, 'STUDY_TURN') : undefined;
      const packet = run.contextPacket ? aiContextPacketV1Schema.parse(run.contextPacket) :
        (await this.runtime.buildContext(actor, run, session.goal, packetRefs, boundedSignal,
          review?.scopedRead ? { dataClass: 'OWNER_SCOPED_READ',
            constraints: [...review.preferenceConstraints, ...review.memoryConstraints],
            preferenceRefs: review.preferenceRefs, personalization: review.personalizationWithMemory } : undefined)).packet;
      if (isV2 && v2State) {
        packetSourcesV2(packet, v2State);
        if (packet.goalHash !== session.goalHash) throw unavailable();
      } else {
        if (packetSources(packet).hash !== session.sourcePacketHash || packet.goalHash !== session.goalHash) throw unavailable();
      }
      const claimed = run;
      await this.db.$transaction(async tx => {
        await this.checkLease(tx,lease);
        const changed = await tx.aiUnifiedRun.updateMany({ where:{id:claimed.id, status:claimed.status, revision:claimed.revision,
          workflowEpoch:claimed.workflowEpoch, writerGeneration:lease.writerGeneration, tombstonedAt:null, deadlineAt:{gt:new Date()}},
          data:{status:'RUNNING', goalHash:packet.goalHash, contextHash:packet.packetHash, contextPacket:json(packet)} });
        if (changed.count !== 1) throw operatorError('STALE_TASK');
      });
      run = {...run,status:'RUNNING',goalHash:packet.goalHash,contextHash:packet.packetHash};
      const input = row.input && typeof row.input === 'object' && !Array.isArray(row.input) ? row.input : {};
      if (kind === 'RESPOND' && typeof input.text !== 'string') throw operatorError('INVALID_INPUT');
      const isBatchStart = isV2 && kind === 'START';
      const batchProfile = isBatchStart ? projectPacketPersonalization(packet) : undefined;
      const batchAgenda = isBatchStart && v2State ? bindBatchAgendaToPacket(v2State.agenda, packet) : undefined;
      const batchSession = batchAgenda && v2State
        ? { ...session, studyState: { ...v2State, agenda: batchAgenda } } as AiStudySession
        : session;
      const priorResponses = isV2 && stage === 'SUMMARY' ? await this.priorResponses(actor, session) : [];
      const specification = isBatchStart
        ? {
            purpose: 'STUDY' as const,
            taskClass: 'STUDY_TURN' as const,
            outputSchemaRef: 'ai.study.batch.v1' as const,
            maxOutputTokens: AI_UNIFIED_LIMITS.childOutputTokens,
            messages: coachBatchMessages(packet, batchSession, undefined, batchProfile),
          }
        : {
            purpose: 'STUDY' as const,
            taskClass: 'STUDY_TURN' as const,
            outputSchemaRef: (isV2 ? 'ai.study.turn.v2' : 'ai.study.turn.v1') as 'ai.study.turn.v1' | 'ai.study.turn.v2',
            maxOutputTokens: AI_UNIFIED_LIMITS.childOutputTokens,
            messages: coachMessages(kind as StudyInvocation, stage, packet, session, kind === 'RESPOND' ? String(input.text) : undefined, priorResponses),
          };
      const result = existing?.status === 'SETTLED' && existing.providerRequestId
        ? await this.runtime.cpm.getCapabilityRequest('ai-service', 'companion-text', existing.providerRequestId, ['ai:companion:use'])
        : await this.runtime.invoke(actor, run, packet, logicalStepId, specification, boundedSignal);
      outcome.dispatchState = result.status === 'SETTLED' ? 'SENT' : result.harness?.dispatchCertainty ?? 'UNKNOWN';
      if (result.status !== 'SETTLED') throw operatorError(outcome.dispatchState === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : 'UNAVAILABLE');
      const targetIndex = kind === 'NEXT'
        ? Math.min((v2State?.currentQuestionIndex ?? 0) + 1, v2State?.questionTarget ?? 1)
        : Math.max(1, v2State?.currentQuestionIndex ?? 1);
      const currentAgenda = v2State?.agenda.find(a => a.index === targetIndex) ?? v2State?.agenda[0];
      const questionEvidenceMode = stage === 'SUMMARY' ? v2State?.evidenceMode : (currentAgenda?.evidenceMode ?? v2State?.evidenceMode);
      const allowedRefs = isV2 && v2State && stage !== 'SUMMARY' && questionEvidenceMode === 'GENERAL'
        ? []
        : packet.passages.map(p => p.sourceRef.refId);
      if (isBatchStart && v2State) {
        batchResult = applyBatchQuizOutput(result.result, packet.passages.map(p => p.sourceRef.refId), {
          evidenceMode: v2State.evidenceMode,
          questionTarget: v2State.questionTarget,
          agenda: batchAgenda,
        });
        const firstItem = batchResult.items[0];
        if (!firstItem) throw operatorError('PROVIDER_RESPONSE_INVALID');
        update = { question: { id: firstItem.id, prompt: firstItem.prompt, choices: firstItem.choices } };
      } else {
        update = applyCoachOutput(
          kind as StudyInvocation,
          stage,
          result.result,
          allowedRefs,
          isV2 && v2State ? {
            sessionVersion: 2,
            evidenceMode: v2State.evidenceMode,
            questionEvidenceMode,
            stage,
            legacyMixedAgenda: stage !== 'SUMMARY' && currentAgenda?.evidenceMode === 'MIXED',
          } : undefined,
        );
      }
      await this.runtime.assertPacketCurrent(actor,packet,boundedSignal);
      boundedSignal.throwIfAborted();
      outcome = completed(session,'SENT');
    } catch (error) {
      if (error instanceof AiCapabilityError && error.code === 'CAPACITY_WAIT') throw error;
      update = undefined;
      batchResult = undefined;
      const step = await this.db.aiRunStepReservation.findUnique({where:stepKey});
      const dispatchState = step?.status === 'SETTLED' ? 'SENT' : step && ['UNKNOWN','RESERVED','SENT'].includes(step.status) ? 'UNKNOWN' : outcome.dispatchState;
      const failure = code(error);
      preDispatchFailure = failure;
      const reason = dispatchState === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : ['SOURCE_UNAVAILABLE','CONSENT_STALE','PROVIDER_RESPONSE_INVALID',
        'EXPIRED','STALE_TASK','QUOTA_EXCEEDED','INVALID_INPUT'].includes(failure) ? failure : 'UNAVAILABLE';
      outcome = { status:dispatchState === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED', dispatchState, reason };
    }
    const boundRun = run;
    return this.db.$transaction(async tx => {
      await this.checkLease(tx,lease);
      await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${boundRun.id} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM ai_study_sessions WHERE id = ${session.id} FOR UPDATE`;
      const now = new Date();
      const current = await this.findSession(tx,lease.ownerId,lease.conversationId,session.id);
      if (current.status !== 'ACTIVE' || current.tombstonedAt || current.revision !== boundRun.sessionRevision || current.pendingTurnId !== row.id
        || current.payloadExpiresAt <= now || boundRun.deadlineAt <= now) {
        update = undefined;
        if (outcome.status === 'COMPLETED') outcome = {status:'FAILED',reason:'STALE_TASK',dispatchState:outcome.dispatchState};
      }
      let runTerminalized = false;
      if (deferredCapacityWait && preDispatchFailure && ['QUEUED','RUNNING'].includes(boundRun.status) && backgroundJob) {
        const terminal = await this.runtime.ledger.cancelQueuedRunIn(tx, { runId: boundRun.id, turnId: row.id,
          ownerId: lease.ownerId, conversationId: lease.conversationId, terminalStatus: preDispatchFailure === 'EXPIRED' ? 'EXPIRED' : 'FAILED',
          expectedRunStatus: boundRun.status as 'QUEUED' | 'RUNNING',
          ...(boundRun.status === 'RUNNING' ? { runFence: { revision: boundRun.revision,
            workflowEpoch: boundRun.workflowEpoch, writerGeneration: lease.writerGeneration } } : {}),
          capacityWaitProof: { jobId: backgroundJob.jobId, targetRevision: backgroundJob.targetRevision,
            deliveryRevision: backgroundJob.deliveryRevision, leaseToken: lease.leaseToken, writerGeneration: lease.writerGeneration } });
        if (terminal) {
          runTerminalized = true;
          outcome = terminal.dispatchState === 'UNKNOWN'
            ? { status:'UNKNOWN', reason:'UNKNOWN_OUTCOME', dispatchState:'UNKNOWN' }
            : { status:'FAILED', reason:preDispatchFailure, dispatchState:terminal.dispatchState };
        }
      }
      if (!runTerminalized) {
        const changed = await tx.aiUnifiedRun.updateMany({where:{id:boundRun.id, status:{in:['QUEUED','RUNNING']},
          revision:boundRun.revision, workflowEpoch:boundRun.workflowEpoch, writerGeneration:lease.writerGeneration},
          data:{ status:outcome.status, revision:{increment:1} }});
        if (changed.count !== 1) throw operatorError('STALE_TASK');
      }
      const currentIsV2 = (current as { sessionVersion?: unknown }).sessionVersion === 2;
      const currentState = currentIsV2 ? parseStudyStateV2(current as { sessionVersion?: unknown; studyState?: unknown }) : undefined;
      const command = currentIsV2 && typeof tx.aiStudySessionCommand?.findFirst === 'function'
        ? await tx.aiStudySessionCommand.findFirst({ where: { sessionId: session.id, ownerId: actor.userId, runId: boundRun.id, turnId: row.id } })
        : null;
      const cmdKind = command?.kind;
      const isBatchReveal = cmdKind === 'REVEAL' && currentState?.quizMode === 'BATCH_MCQ_V1';
      let nextStateJson: Prisma.InputJsonValue | undefined;
      if (update && currentIsV2 && currentState) {
        let nextState = { ...currentState };
        if (batchResult && cmdKind === 'START') {
          nextState = {
            ...nextState,
            questionTarget: batchResult.items.length,
            currentQuestionIndex: 1,
            currentQuestionAttemptCount: 0,
            agenda: batchResult.items.map((item, idx) => ({
              index: item.index,
              topic: item.focusConcept.slice(0, 200),
              evidenceMode: nextState.agenda[idx]?.evidenceMode ?? nextState.evidenceMode,
              ...(item.sourceRefIds?.length ? { sourceRefIds: item.sourceRefIds } : {}),
            })),
            quizMode: 'BATCH_MCQ_V1',
            quizItems: batchResult.items,
            quizAnswers: [],
          };
        } else if (update.question && (cmdKind === 'START' || cmdKind === 'NEXT')) {
          nextState = {
            ...nextState,
            currentQuestionIndex: Math.min(nextState.questionTarget, nextState.currentQuestionIndex + 1),
            currentQuestionAttemptCount: 0,
          };
        }
        if (isBatchReveal && current.openQuestionId && update.explanation) {
          nextState = {
            ...nextState,
            aiDeepAnalysisByQuestionId: {
              ...(nextState.aiDeepAnalysisByQuestionId ?? {}),
              [current.openQuestionId]: update.explanation,
            },
          };
        }
        if (cmdKind === 'RESPOND') {
          const completedIds = current.openQuestionId && !nextState.completedQuestionIds.includes(current.openQuestionId)
            ? [...nextState.completedQuestionIds, current.openQuestionId]
            : nextState.completedQuestionIds;
          nextState = {
            ...nextState,
            currentQuestionAttemptCount: Math.min(2, nextState.currentQuestionAttemptCount + 1),
            completedQuestionIds: completedIds,
          };
        }
        if (current.stage === 'REVEALED' && current.openQuestionId && !nextState.completedQuestionIds.includes(current.openQuestionId)) {
          nextState = {
            ...nextState,
            completedQuestionIds: [...nextState.completedQuestionIds, current.openQuestionId],
          };
        }
        nextStateJson = json(nextState);
      }
      const closed = current.stage === 'SUMMARY' || (!currentIsV2 && current.usedGenerates + current.reservedGenerates >= current.maxGenerates);
      const stale = outcome.reason === 'SOURCE_UNAVAILABLE' || outcome.reason === 'CONSENT_STALE';
      const data: Prisma.AiStudySessionUpdateManyMutationInput = update ? {
        ...(isBatchReveal ? {} : update),
        ...(update.question ? { openQuestionId: update.question.id } : {}),
        ...(nextStateJson ? { studyState: nextStateJson } : {}),
        pendingTurnId: null,
        status: closed ? 'COMPLETED' : 'ACTIVE',
      } : stale ? { ...noPayload, status: 'REVOKED', tombstonedAt: now }
        : isBatchReveal ? { pendingTurnId: null, status: 'ACTIVE' }
        : { ...noPayload, status: 'CANCELLED', tombstonedAt: now };
      await tx.aiStudySession.updateMany({where:{id:session.id,status:'ACTIVE',revision:boundRun.sessionRevision!,pendingTurnId:row.id},
        data:{...data, revision:{increment:1}}});
      return outcome;
    });
  }

  private async isDurableCapacityWaitRetry(lease: CompanionLease, turn: LearningCompanionTurn,
    job: AiBackgroundJob | undefined, providerRequestId: string | null): Promise<boolean> {
    if (!job || job.kind !== 'RUN_COMPANION' || job.targetId !== turn.id || !providerRequestId
      || typeof this.db.aiAgentJobOutbox?.findUnique !== 'function' || typeof this.db.aiProviderRequest?.findUnique !== 'function') return false;
    const outbox = await this.db.aiAgentJobOutbox.findUnique({ where: { id: job.jobId },
      select: { id: true, schemaVersion: true, status: true, deliveryRevision: true, deliveryState: true,
        boundLeaseToken: true, boundWriterGeneration: true, lastErrorCode: true, job: true } });
    if (!outbox || !backgroundJobMatches(outbox, job) || outbox.deliveryState !== 'CLAIMED'
      || outbox.boundLeaseToken !== lease.leaseToken || outbox.boundWriterGeneration !== lease.writerGeneration
      || outbox.lastErrorCode !== 'CAPACITY_WAIT' || turn.backgroundRevision !== job.targetRevision) return false;
    const providerRequest = await this.db.aiProviderRequest.findUnique({ where: { callerService_requestId: {
      callerService: 'ai-service', requestId: providerRequestId,
    } }, select: { id: true } });
    return !providerRequest;
  }
}
