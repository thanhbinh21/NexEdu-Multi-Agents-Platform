import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import { AI_UNIFIED_LIMITS, COMPANION_BOUNDS, aiAnyContextPassageSchema, aiContextPacketV1Schema, aiConversationWorkingStateV1Schema, companionDraftAnswerSchema,
  type AiContextPacketV1, type AiConversationWorkingStateV1, type CompanionContextRef, type ResolvedCompanionContext, type RoadmapDataset } from '@lms/types';

type PacketInput = Pick<AiContextPacketV1, 'ownerId' | 'conversationId' | 'turnId' | 'runId' | 'purpose' | 'goal'
  | 'policyVersion' | 'termsVersion' | 'profileVersion' | 'consentRevision' | 'createdAt' | 'expiresAt'> & {
  dataClass?: AiContextPacketV1['dataClass'];
  constraints?: string[];
  passages: unknown[];
  selectedRefIds?: string[];
  candidateOrder?: string[];
  selectionRevision?: number;
  ownerState?: AiContextPacketV1['ownerState'];
  allowedCapabilities?: AiContextPacketV1['allowedCapabilities'];
  preOmissions?: AiContextPacketV1['omissions'];
  inputBudgetTokens?: number;
};

export function buildAiContextPacket(input: PacketInput): AiContextPacketV1 {
  const budget = Math.min(input.inputBudgetTokens ?? AI_UNIFIED_LIMITS.mainInputTokens,
    input.purpose === 'MAIN' ? AI_UNIFIED_LIMITS.mainInputTokens : AI_UNIFIED_LIMITS.childInputTokens);
  if (!Number.isSafeInteger(budget) || budget < 1) throw new TypeError('INVALID_CONTEXT_BUDGET');
  const packet: Omit<AiContextPacketV1, 'packetHash'> = {
    schemaVersion: 1, packetId: randomUUID(), ownerId: input.ownerId, conversationId: input.conversationId,
    turnId: input.turnId, runId: input.runId, purpose: input.purpose, dataClass: input.dataClass ?? 'GENERAL',
    goal: input.goal, goalHash: serviceBodyHash(input.goal),
    constraints: input.constraints ?? [], selectedRefIds: [], candidateOrder: [], passages: [], ownerState: input.ownerState ?? [],
    allowedCapabilities: input.allowedCapabilities ?? ['ANSWER'], omissions: [...(input.preOmissions ?? [])].slice(0, 24), policyVersion: input.policyVersion,
    termsVersion: input.termsVersion, profileVersion: input.profileVersion, consentRevision: input.consentRevision,
    createdAt: input.createdAt, expiresAt: input.expiresAt,
  };
  // UTF-8 bytes are a conservative token bound; CPM checks the actual serialized wire packet as well.
  const fits = () => Buffer.byteLength(JSON.stringify(packet), 'utf8') + 128 <= budget;
  if (!fits()) throw new TypeError('MANDATORY_CONTEXT_EXCEEDS_BUDGET');
  const omit = (refId: string | undefined, reason: AiContextPacketV1['omissions'][number]['reason']) => {
    if (packet.omissions.length < 24) packet.omissions.push({ ...(refId ? { refId } : {}), reason });
  };
  for (const raw of input.passages) {
    const value = raw as Partial<{ sourceRef: { refId: string }; rights: { exportScope: string; expiresAt: string }; text: string }> | null;
    const refId = typeof value?.sourceRef?.refId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/u.test(value.sourceRef.refId)
      ? value.sourceRef.refId : undefined;
    if (value?.rights?.exportScope !== 'APPROVED') { omit(refId, 'RIGHTS_REQUIRED'); continue; }
    if (!Number.isFinite(Date.parse(value.rights.expiresAt)) || Date.parse(value.rights.expiresAt) <= Date.parse(input.createdAt)) {
      omit(refId, 'STALE'); continue;
    }
    if (typeof value.text === 'string' && value.text.length > 8_000) { omit(refId, 'BUDGET'); continue; }
    const parsed = aiAnyContextPassageSchema.safeParse(raw);
    if (!parsed.success) { omit(refId, 'NOT_RELEASED'); continue; }
    if (packet.passages.some(passage => passage.sourceRef.refId === parsed.data.sourceRef.refId)) continue;
    if (packet.passages.length >= 24) { omit(refId, 'BUDGET'); continue; }
    packet.passages.push(parsed.data);
    if (!fits()) { packet.passages.pop(); omit(refId, 'BUDGET'); continue; }
    if (Date.parse(parsed.data.rights.expiresAt) < Date.parse(packet.expiresAt)) packet.expiresAt = parsed.data.rights.expiresAt;
  }
  const syncSelection = () => {
    const included = new Set(packet.passages.map(passage => passage.sourceRef.refId));
    packet.selectedRefIds = (input.selectedRefIds ?? []).filter(refId => included.has(refId));
    packet.candidateOrder = (input.candidateOrder ?? []).filter(refId => included.has(refId));
    if (input.selectionRevision !== undefined || packet.selectedRefIds.length) {
      packet.selectionRevision = input.selectionRevision ?? 1;
      packet.selectionHash = serviceBodyHash({ revision: packet.selectionRevision, refs: packet.selectedRefIds });
    } else {
      delete packet.selectionRevision;
      delete packet.selectionHash;
    }
  };
  syncSelection();
  while (!fits() && packet.passages.length > 0) {
    const dropped = packet.passages.pop()!;
    omit(dropped.sourceRef.refId, 'BUDGET');
    syncSelection();
  }
  if (!fits()) throw new TypeError('MANDATORY_CONTEXT_EXCEEDS_BUDGET');
  return aiContextPacketV1Schema.parse({ ...packet, packetHash: serviceBodyHash(packet) });
}

export function projectSelectedPublicItemIds(contexts: readonly ResolvedCompanionContext[], dataset: RoadmapDataset): string[] {
  const roadmaps = dataset.roadmaps.filter(roadmap => ['SUPPORTED', 'PREVIEW'].includes(roadmap.status));
  const visibleIds = new Set(roadmaps.flatMap(roadmap => roadmap.placements.map(placement => placement.itemId)));
  const eligible = contexts.filter(context => context.providerDisposition === 'ELIGIBLE');
  // Catalog visibility authorizes the Item ID; the linked owned-roadmap edge stays local.
  const selected = contexts.flatMap(context => context.ref.kind === 'ITEM' && visibleIds.has(context.ref.id) ? [context.ref.id] : []);
  const seen = new Set(selected);
  for (const context of eligible) {
    const ref = context.ref;
    if (ref.kind !== 'PUBLIC_ROADMAP' && ref.kind !== 'SKILL_ROADMAP') continue;
    const roadmap = roadmaps.find(candidate => candidate.id === ref.id);
    for (const placement of roadmap?.placements ?? []) {
      if (!seen.has(placement.itemId)) {
        seen.add(placement.itemId);
        selected.push(placement.itemId);
      }
      if (seen.size >= COMPANION_BOUNDS.contextRefs) break;
    }
    if (seen.size >= COMPANION_BOUNDS.contextRefs) break;
  }
  return selected.slice(0, COMPANION_BOUNDS.contextRefs);
}

export type UnifiedWorkingTurn = {
  ownerId: string; conversationId: string; turnId: string; role: 'user' | 'assistant'; text: string; sourceRefIds?: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function projectPersistedWorkingTurns(turns: readonly { id: string; ownerId: string; conversationId: string;
  input: unknown; result: unknown }[], ownerId: string, conversationId: string): UnifiedWorkingTurn[] {
  const projected: UnifiedWorkingTurn[] = [];
  for (const turn of turns) {
    if (turn.ownerId !== ownerId || turn.conversationId !== conversationId) continue;
    const input = isRecord(turn.input) ? turn.input : undefined;
    if (typeof input?.text === 'string') projected.push({ ownerId, conversationId, turnId: turn.id, role: 'user', text: input.text });
    const result = isRecord(turn.result) ? turn.result : undefined;
    const hasLocalOnlyContext = Array.isArray(result?.contextSummary)
      && result.contextSummary.some(context => isRecord(context) && context.providerDisposition === 'LOCAL_ONLY');
    if (!result || hasLocalOnlyContext || result.answerPurpose === 'PERSONAL_ROADMAP_READ') continue;
    const answer = companionDraftAnswerSchema.safeParse(result.answer);
    if (!answer.success) continue;
    const text = answer.data.blocks.map(block => block.text).join('\n');
    const sourceRefIds = [...new Set(answer.data.blocks.flatMap(block => block.citationRefs))];
    projected.push({ ownerId, conversationId, turnId: turn.id, role: 'assistant', text, ...(sourceRefIds.length ? { sourceRefIds } : {}) });
  }
  return projected;
}

export function isExplicitTopicChange(text: string): boolean {
  const normalized = text.normalize('NFC');
  const switchPattern = /(?:đổi\s+(?:sang\s+)?chủ\s+đề|chuyển\s+(?:sang\s+)?chủ\s+đề|chủ\s+đề\s+khác|\b(?:new|different)\s+topic\b|\b(?:switch|change)\s+(?:to\s+)?(?:a\s+)?(?:new\s+|different\s+)?topic\b)/giu;
  const negationPattern = /(?:\b(?:do not|don't|never|not|no need to)\s+|(?:đừng|không|chưa|chớ)\s+)$/iu;
  for (const match of normalized.matchAll(switchPattern)) {
    if (!negationPattern.test(normalized.slice(Math.max(0, match.index - 32), match.index))) return true;
  }
  return false;
}

export function compactWorkingState(input: {
  ownerId: string; conversationId: string; turns: UnifiedWorkingTurn[]; currentGoal: string; topicChanged?: boolean;
}) {
  const relevant = input.topicChanged ? [] : input.turns.filter(turn => turn.ownerId === input.ownerId
    && turn.conversationId === input.conversationId && ['user', 'assistant'].includes(turn.role)).slice(-6);
  const entries: Array<Pick<UnifiedWorkingTurn, 'turnId' | 'role' | 'text' | 'sourceRefIds'>> = [];
  let bytes = 0;
  for (const turn of [...relevant].reverse()) {
    const length = Buffer.byteLength(turn.text, 'utf8');
    if (bytes + length > 6_000) continue;
    entries.unshift({ turnId: turn.turnId, role: turn.role, text: turn.text, ...(turn.sourceRefIds ? { sourceRefIds: turn.sourceRefIds } : {}) });
    bytes += length;
  }
  const state = { currentGoal: input.currentGoal, sourceTurnIds: entries.map(turn => turn.turnId), entries };
  return { ...state, summaryHash: serviceBodyHash(state) };
}

export function parseWorkingState(raw: unknown): AiConversationWorkingStateV1 | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const parsed = aiConversationWorkingStateV1Schema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

const ORDINAL_PATTERNS: Array<{ ordinal: number; pattern: RegExp }> = [
  { ordinal: 1, pattern: /(?:cái|mục|phần|ví\s+dụ)\s+thứ\s+(?:nhất|1)|\bfirst\s+(?:one|item|example)\b/iu },
  { ordinal: 2, pattern: /(?:cái|mục|phần|ví\s+dụ)\s+thứ\s+(?:hai|2)|\bsecond\s+(?:one|item|example)\b/iu },
  { ordinal: 3, pattern: /(?:cái|mục|phần|ví\s+dụ)\s+thứ\s+(?:ba|3)|\bthird\s+(?:one|item|example)\b/iu },
  { ordinal: 4, pattern: /(?:cái|mục|phần|ví\s+dụ)\s+thứ\s+(?:tư|bốn|4)|\bfourth\s+(?:one|item|example)\b/iu },
  { ordinal: 5, pattern: /(?:cái|mục|phần|ví\s+dụ)\s+thứ\s+(?:năm|5)|\bfifth\s+(?:one|item|example)\b/iu },
];

export type OrdinalResolution =
  | { kind: 'CONTEXT_REF'; ref: CompanionContextRef }
  | { kind: 'ACTIVE_TARGET'; target: NonNullable<AiConversationWorkingStateV1['activeOwnerTarget']> }
  | { kind: 'AMBIGUOUS' };

export function resolveOrdinalReference(text: string, state: AiConversationWorkingStateV1 | undefined): OrdinalResolution | null {
  const refersCreatedRoadmap = /(?:lộ\s+trình|roadmap)\s+(?:vừa\s+tạo|vừa\s+lưu|mới\s+tạo|này|trên)|(?:sửa\s+tiếp)\s+(?:lộ\s+trình|nó|roadmap)/iu.test(text);
  if (refersCreatedRoadmap) {
    if (state?.activeOwnerTarget) return { kind: 'ACTIVE_TARGET', target: state.activeOwnerTarget };
    return { kind: 'AMBIGUOUS' };
  }
  for (const { ordinal, pattern } of ORDINAL_PATTERNS) {
    if (!pattern.test(text)) continue;
    const match = state?.orderedObservedRefs.find(entry => entry.ordinal === ordinal && entry.selectionEpoch === state.selectionEpoch);
    return match ? { kind: 'CONTEXT_REF', ref: match.ref } : { kind: 'AMBIGUOUS' };
  }
  return null;
}

export function projectLearnerPreferenceConstraints(
  preferences: ReadonlyArray<{ kind: string; value: unknown; expiresAt: Date; tombstonedAt: Date | null }>,
  now = new Date(),
): string[] {
  const constraints: string[] = [];
  for (const pref of preferences) {
    if (pref.tombstonedAt || pref.expiresAt <= now || pref.value === null || pref.value === undefined) continue;
    if (pref.kind === 'GOAL' && typeof pref.value === 'string' && pref.value.trim()) {
      constraints.push(`Mục tiêu học đã xác nhận của người học: ${pref.value.trim().slice(0, 400)}`);
    } else if (pref.kind === 'AVAILABILITY' && typeof pref.value === 'number' && Number.isFinite(pref.value)) {
      constraints.push(`Thời lượng học mỗi ngày đã xác nhận: ${Math.round(pref.value)} phút/ngày`);
    } else if (pref.kind === 'STYLE' && typeof pref.value === 'string' && ['BRIEF', 'STEP_BY_STEP', 'PRACTICE_FIRST'].includes(pref.value)) {
      const label = pref.value === 'BRIEF' ? 'Ngắn gọn' : pref.value === 'STEP_BY_STEP' ? 'Từng bước chi tiết' : 'Thực hành trước';
      constraints.push(`Phong cách học đã xác nhận: ${label}`);
    }
  }
  return constraints.slice(0, 8);
}

export function buildNextWorkingState(input: {
  previous?: AiConversationWorkingStateV1;
  topicChanged: boolean;
  selectionChanged: boolean;
  currentGoal: string;
  explicitConstraints: string[];
  observedRefs: Array<{ ref: CompanionContextRef; title?: string }>;
  activeOwnerTarget?: AiConversationWorkingStateV1['activeOwnerTarget'];
  selectedSessionRef?: AiConversationWorkingStateV1['selectedSessionRef'];
  selectedArtifactRef?: AiConversationWorkingStateV1['selectedArtifactRef'];
  sourceTurnIds: string[];
  summaryHash?: string;
  preferenceRefs: AiConversationWorkingStateV1['preferenceRefs'];
}): AiConversationWorkingStateV1 {
  const prev = input.previous;
  const workingRevision = (prev?.workingRevision ?? 0) + 1;
  const resetSelection = input.topicChanged || input.selectionChanged;
  const selectionEpoch = resetSelection ? (prev?.selectionEpoch ?? 0) + 1 : (prev?.selectionEpoch ?? 1);
  const orderedObservedRefs = input.observedRefs.length
    ? input.observedRefs.slice(0, 24).map((item, idx) => ({
      ordinal: idx + 1,
      ref: item.ref,
      ...(item.title ? { title: item.title.slice(0, 200) } : {}),
      selectionEpoch,
    }))
    : (resetSelection ? [] : (prev?.orderedObservedRefs ?? []));
  return aiConversationWorkingStateV1Schema.parse({
    schemaVersion: 1,
    workingRevision,
    selectionEpoch,
    currentGoal: input.currentGoal,
    explicitConstraints: input.explicitConstraints.slice(0, 16),
    orderedObservedRefs,
    ...(input.activeOwnerTarget ? { activeOwnerTarget: input.activeOwnerTarget }
      : !input.topicChanged && prev?.activeOwnerTarget ? { activeOwnerTarget: prev.activeOwnerTarget } : {}),
    ...(input.selectedSessionRef ? { selectedSessionRef: input.selectedSessionRef }
      : !input.topicChanged && prev?.selectedSessionRef ? { selectedSessionRef: prev.selectedSessionRef } : {}),
    ...(input.selectedArtifactRef ? { selectedArtifactRef: input.selectedArtifactRef }
      : !input.topicChanged && prev?.selectedArtifactRef ? { selectedArtifactRef: prev.selectedArtifactRef } : {}),
    sourceTurnIds: input.sourceTurnIds.slice(-12),
    ...(input.summaryHash ? { summaryHash: input.summaryHash } : {}),
    preferenceRefs: input.preferenceRefs.slice(0, 8),
  });
}
