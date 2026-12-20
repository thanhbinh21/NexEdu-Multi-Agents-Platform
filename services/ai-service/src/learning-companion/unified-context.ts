import { randomUUID } from 'node:crypto';
import { reviewEvidence, type MemorySource } from './study-memory.js';
import { serviceBodyHash } from '@lms/nestjs-common';
import { AI_UNIFIED_LIMITS, COMPANION_BOUNDS, aiAnyContextPassageSchema, aiContextPacketV1Schema, aiConversationWorkingStateV1Schema, aiSelectedSourceProjectionV2Schema, companionDraftAnswerSchema, orderedRoadmapGroups,
  type AiContextPacketV1, type AiConversationWorkingStateV1, type AiPendingClarificationV1, type AiProfilePreferenceRefV2, type AiQueryPurposeV1,
  type AiSelectedSourceProjectionV2, type CompanionClarificationField, type CompanionContextRef, type ResolvedCompanionContext, type Roadmap,
  type RoadmapDataset, type RoadmapWorkflowV1 } from '@lms/types';
import { estimateAdmittedWireTokens } from '../infrastructure/llm/token-estimator.js';

type PacketInput = Pick<AiContextPacketV1, 'ownerId' | 'conversationId' | 'turnId' | 'runId' | 'purpose' | 'goal'
  | 'policyVersion' | 'termsVersion' | 'profileVersion' | 'consentRevision' | 'createdAt' | 'expiresAt'> & {
  dataClass?: AiContextPacketV1['dataClass'];
  constraints?: string[];
  passages: unknown[];
  selectedRefIds?: string[];
  candidateOrder?: string[];
  selectionRevision?: number;
  ownerState?: AiContextPacketV1['ownerState'];
  preferenceRefs?: AiProfilePreferenceRefV2[];
  personalization?: NonNullable<AiContextPacketV1['personalization']>;
  sourceMode?: 'AUTO' | 'SELECTED';
  sourceProjection?: 'OVERVIEW' | 'FOCUSED';
  queryPurpose?: AiQueryPurposeV1;
  selectedSources?: AiSelectedSourceProjectionV2[];
  allowedCapabilities?: AiContextPacketV1['allowedCapabilities'];
  preOmissions?: AiContextPacketV1['omissions'];
  inputBudgetTokens?: number;
  maxPacketBytes?: number;
  reservedInputTokens?: number;
};

function allocateFairly(limits: number[], budget: number): number[] {
  const included = limits.map(() => 0);
  while (budget > 0) {
    let allocated = false;
    for (let index = 0; index < limits.length && budget > 0; index++) {
      if (included[index]! >= limits[index]!) continue;
      included[index]!++;
      budget--;
      allocated = true;
    }
    if (!allocated) break;
  }
  return included;
}

export function buildAiContextPacket(input: PacketInput): AiContextPacketV1 {
  const budget = Math.min(input.inputBudgetTokens ?? AI_UNIFIED_LIMITS.mainInputTokens,
    input.purpose === 'MAIN' ? AI_UNIFIED_LIMITS.mainInputTokens : AI_UNIFIED_LIMITS.childInputTokens);
  const maxPacketBytes = input.maxPacketBytes ?? 40_000;
  const reservedInputTokens = input.reservedInputTokens ?? (input.purpose === 'MAIN' ? 1_600 : 1_200);
  if (!Number.isSafeInteger(budget) || budget < 1
    || !Number.isSafeInteger(maxPacketBytes) || maxPacketBytes < 1
    || !Number.isSafeInteger(reservedInputTokens) || reservedInputTokens < 0) {
    throw new TypeError('INVALID_CONTEXT_BUDGET');
  }
  const packet: Omit<AiContextPacketV1, 'packetHash'> = {
    schemaVersion: 1, packetId: randomUUID(), ownerId: input.ownerId, conversationId: input.conversationId,
    turnId: input.turnId, runId: input.runId, purpose: input.purpose, dataClass: input.dataClass ?? 'GENERAL',
    goal: input.goal, goalHash: serviceBodyHash(input.goal),
    constraints: input.constraints ?? [], selectedRefIds: [], candidateOrder: [], passages: [], ownerState: input.ownerState ?? [],
    ...(input.preferenceRefs?.length ? { preferenceRefs: input.preferenceRefs.slice(0, 10) } : {}),
    ...(input.personalization ? { personalization: {
      ...input.personalization,
      profileKeys: [...new Set(input.personalization.profileKeys)].slice(0, 10),
      memoryRefs: input.personalization.memoryRefs.slice(0, 10).map(ref => ({ ...ref })),
    } } : {}),
    ...(input.sourceMode ? { sourceMode: input.sourceMode } : {}),
    ...(input.sourceProjection ? { sourceProjection: input.sourceProjection } : {}),
    ...(input.queryPurpose ? { queryPurpose: input.queryPurpose } : {}),
    ...(input.selectedSources?.length ? { selectedSources: input.selectedSources.slice(0, 5).map(source => ({
      ...source,
      includedItems: source.includedItems.map(item => ({ ...item })),
      omittedItems: [...source.omittedItems],
      ...(source.groups ? { groups: source.groups.map(group => ({ ...group })) } : {}),
    })) } : {}),
    allowedCapabilities: input.allowedCapabilities ?? ['ANSWER'], omissions: [...(input.preOmissions ?? [])].slice(0, 24), policyVersion: input.policyVersion,
    termsVersion: input.termsVersion, profileVersion: input.profileVersion, consentRevision: input.consentRevision,
    createdAt: input.createdAt, expiresAt: input.expiresAt,
  };
  const fits = () => {
    const serialized = JSON.stringify(packet);
    const wireBytes = Buffer.byteLength(serialized, 'utf8');
    if (wireBytes + 128 > maxPacketBytes) return false;
    // Initial BPE input cannot exceed UTF-8 byte count, so small packets skip full BPE passes.
    if (Math.ceil(wireBytes * 1.1) + reservedInputTokens <= budget) return true;
    return estimateAdmittedWireTokens(serialized, reservedInputTokens) <= budget;
  };
  const compactSelectedSources = (force = false) => {
    const sources = packet.selectedSources;
    if (!sources?.length) return;
    let remainingItems = 60;
    let remainingGroups = 20;
    for (const source of sources) {
      if (source.includedItems.length > remainingItems) {
        const removed = source.includedItems.slice(remainingItems);
        source.includedItems = source.includedItems.slice(0, remainingItems);
        source.includedItemCount = source.includedItems.length;
        source.omittedItemCount = source.totalItemCount - source.includedItemCount;
        source.omittedItems = [...new Set([...source.omittedItems, ...removed.map(item => item.id)])].slice(0, 20);
        source.coverage = 'PARTIAL';
      }
      remainingItems -= source.includedItems.length;
      if (source.groups && source.groups.length > remainingGroups) {
        source.groups = source.groups.slice(0, remainingGroups);
        source.coverage = 'PARTIAL';
      }
      remainingGroups = Math.max(0, remainingGroups - (source.groups?.length ?? 0));
    }
    if (!force && fits()) return;
    for (const source of sources) {
      for (const item of source.includedItems) {
        delete item.summary;
        delete item.outcome;
      }
    }
    let lastShrunkSource = -1;
    const shrinkOneItem = () => {
      let sourceIndex = -1;
      for (let offset = 1; offset <= sources.length; offset++) {
        const index = (lastShrunkSource + offset) % sources.length;
        if (sources[index]!.includedItems.length > 0) { sourceIndex = index; break; }
      }
      if (sourceIndex < 0) return false;
      const source = sources[sourceIndex]!;
      lastShrunkSource = sourceIndex;
      const removed = source.includedItems.pop()!;
      source.includedItemCount = source.includedItems.length;
      source.omittedItemCount = source.totalItemCount - source.includedItemCount;
      source.omittedItems = [...new Set([...source.omittedItems, removed.id])].slice(0, 20);
      source.coverage = 'PARTIAL';
      return true;
    };
    const fitsBytes = () => Buffer.byteLength(JSON.stringify(packet), 'utf8') + 128 <= maxPacketBytes;
    while (!fitsBytes()) {
      if (!shrinkOneItem()) break;
    }
    while (!fits()) {
      if (!shrinkOneItem()) break;
    }
    if (!fits()) {
      for (const source of sources) {
        source.omittedItems = source.omittedItems.slice(0, 4);
        if (source.groups?.length) {
          source.groups = [];
          source.coverage = 'PARTIAL';
        }
      }
    }
  };
  compactSelectedSources();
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
    if (!fits()) {
      const priorSelectedSources = packet.selectedSources?.map(source => ({
        ...source,
        includedItems: source.includedItems.map(item => ({ ...item })),
        omittedItems: [...source.omittedItems],
        ...(source.groups ? { groups: source.groups.map(group => ({ ...group })) } : {}),
      }));
      compactSelectedSources(true);
      if (!fits()) {
        packet.passages.pop();
        if (priorSelectedSources) packet.selectedSources = priorSelectedSources;
        omit(refId, 'BUDGET');
        continue;
      }
    }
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

export function isSelectedOverviewQuery(text: string): boolean {
  const norm = text.normalize('NFC').toLocaleLowerCase('vi-VN');
  return /(?:tổng\s+quan|cấu\s+trúc|số\s+(?:nhóm|mục)|mấy\s+(?:giai\s+đoạn|nhóm|mục)|so\s+sánh|gồm\s+những\s+(?:gì|mục|phần|bài)|có\s+những\s+(?:gì|mục|phần|bài)|danh\s+sách\s+(?:mục|bài)|tóm\s+tắt\s+lộ\s+trình|\b(?:compare|comparison|overview|outline|structure|contents?|curriculum|syllabus|all\s+items)\b)/iu.test(norm);
}

export function inferQueryPurpose(text: string, refs: readonly CompanionContextRef[]): AiQueryPurposeV1 {
  const norm = text.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLocaleLowerCase('vi-VN');
  const catalogLookup = /\b(?:find|search|browse|list|show|discover|look\s+up|tim|tra\s+cuu|liet\s+ke|xem|hien\s+thi)\b/u.test(norm)
    || /\bnexedu\b.{0,60}\b(?:co|have|has|exist|available)\b/u.test(norm);
  if (refs.some(r => r.kind === 'MY_ROADMAP') || /(?:lo\s+trinh\s+cua\s+toi|my\s+roadmap)/u.test(norm)) {
    if (/tiep\s+theo|hoc\s+gi\s+tiep|tien\s+do|\b(?:next|progress|continue)\b/u.test(norm)) return 'NEXT_CONTENT';
    return 'OWNED_ROADMAP_READ';
  }
  if (refs.length > 0 && isSelectedOverviewQuery(text)) return 'SELECTED_SOURCE_OVERVIEW';
  const deniesComposition = /(?:\bkhong|\bdo\s+not|\bdon't|\bnever)\s+(?:tao|create|build|make)\b/u.test(norm);
  if (!deniesComposition && /(?:tao|lap|xay\s+dung|sua|chinh\s+sua|de\s+xuat|create|build|make)\s+(?:mot\s+)?(?:lo\s+trinh|roadmap)/u.test(norm)) {
    return 'ROADMAP_COMPOSITION';
  }
  if (/(?:lo\s+trinh\s+(?:nghe|nghe\s+nghiep|vai\s+tro|tro\s+thanh|lam)|(?:career|role|profession)\s+roadmap|roadmap\s+(?:for\s+)?(?:a\s+)?(?:career|role)|(?:career|role)\b.*\broadmap)/u.test(norm)) {
    return 'ROLE_ROADMAP_DISCOVERY';
  }
  if (/(?:bai\s+hoc|chu\s+de|muc\s+hoc)\s+(?:nao|ve)|item\s+discovery/u.test(norm)
    || catalogLookup && /\b(?:item|items|lesson|lessons|bai\s+hoc|chu\s+de)\b/u.test(norm)) {
    return 'ITEM_DISCOVERY';
  }
  if (/(?:lo\s+trinh\s+ky\s+nang|skill\s+roadmap|ky\s+nang\s+nao|chu\s+de\s+nao)/u.test(norm)
    || catalogLookup && /\b(?:skill|skills|lo\s+trinh|roadmap|roadmaps|learning\s+path|nexedu|catalog|catalogue)\b/u.test(norm)) {
    return 'SKILL_ROADMAP_DISCOVERY';
  }
  return 'GENERAL_EXPLANATION';
}

export function publicRoadmapSnapshotFingerprint(
  ref: Extract<CompanionContextRef, { kind: 'PUBLIC_ROADMAP' | 'SKILL_ROADMAP' }>,
  roadmap: Roadmap,
  dataset: RoadmapDataset,
): string {
  const orderedGroups = orderedRoadmapGroups(roadmap.groups ?? []);
  const groupOrder = new Map(orderedGroups.map((group, index) => [group.id, index]));
  const itemById = new Map(dataset.items.map(item => [item.id, item]));
  const sortedPlacements = [...roadmap.placements].sort((a, b) =>
    (groupOrder.get(a.groupId ?? '') ?? Number.MAX_SAFE_INTEGER)
      - (groupOrder.get(b.groupId ?? '') ?? Number.MAX_SAFE_INTEGER)
    || a.order - b.order
    || a.id.localeCompare(b.id));
  const seenItems = new Set<string>();
  const items = sortedPlacements.flatMap(placement => {
    if (seenItems.has(placement.itemId)) return [];
    const item = itemById.get(placement.itemId);
    if (!item) return [];
    seenItems.add(placement.itemId);
    return [item];
  });
  return serviceBodyHash({ ref, roadmap, items });
}

export function buildSelectedSourceProjections(
  contexts: readonly ResolvedCompanionContext[],
  dataset: RoadmapDataset,
  projection: 'OVERVIEW' | 'FOCUSED',
): AiSelectedSourceProjectionV2[] {
  const roadmaps = dataset.roadmaps.filter(roadmap => ['SUPPORTED', 'PREVIEW'].includes(roadmap.status));
  const itemById = new Map(dataset.items.map(item => [item.id, item]));
  const projections: AiSelectedSourceProjectionV2[] = [];
  const selectedContexts = contexts.slice(0, 5);
  const itemLimits = selectedContexts.map(context => {
    const ref = context.ref;
    if (context.providerDisposition !== 'ELIGIBLE') return 0;
    if (ref.kind === 'ITEM') return itemById.has(ref.id) ? 1 : 0;
    if (ref.kind !== 'PUBLIC_ROADMAP' && ref.kind !== 'SKILL_ROADMAP') return 0;
    const roadmap = roadmaps.find(candidate => candidate.id === ref.id);
    const count = new Set((roadmap?.placements ?? []).map(placement => placement.itemId).filter(id => itemById.has(id))).size;
    return projection === 'OVERVIEW' ? count : Math.min(count, 12);
  });
  const includedItemCounts = allocateFairly(itemLimits, 60);
  const groupLimits = selectedContexts.map(context => {
    const ref = context.ref;
    if (context.providerDisposition !== 'ELIGIBLE' || (ref.kind !== 'PUBLIC_ROADMAP' && ref.kind !== 'SKILL_ROADMAP')) return 0;
    const roadmap = roadmaps.find(candidate => candidate.id === ref.id);
    return Math.min(orderedRoadmapGroups(roadmap?.groups ?? []).length, 20);
  });
  const includedGroupCounts = allocateFairly(groupLimits, 20);

  for (const [contextIndex, context] of selectedContexts.entries()) {
    const ref = context.ref;
    if (ref.kind === 'ITEM') {
      // A deep link through an owned Roadmap carries a private membership edge.
      // Only resolver-approved canonical public Item refs may enter provider metadata.
      if (context.providerDisposition !== 'ELIGIBLE' || ref.roadmapId) continue;
      const item = itemById.get(ref.id);
      if (!item) continue;
      const fingerprint = serviceBodyHash({ ref, item });
      const included = includedItemCounts[contextIndex]! > 0;
      projections.push(aiSelectedSourceProjectionV2Schema.parse({
        ref,
        fingerprint,
        totalItemCount: 1,
        includedItemCount: included ? 1 : 0,
        omittedItemCount: included ? 0 : 1,
        includedItems: included ? [{
          id: item.id,
          title: item.title.slice(0, 200),
        }] : [],
        omittedItems: included ? [] : [item.id],
        coverage: included ? 'COMPLETE' : 'PARTIAL',
        manifestRef: { entityRef: ref, fingerprint, projectionVersion: 2 },
      }));
      continue;
    }

    if ((ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP') && context.providerDisposition === 'ELIGIBLE') {
      const roadmap = roadmaps.find(r => r.id === ref.id);
      if (!roadmap) continue;
      const orderedGroups = orderedRoadmapGroups(roadmap.groups ?? []);
      const groupOrder = new Map(orderedGroups.map((g, idx) => [g.id, idx]));
      const groupTitleById = new Map(orderedGroups.map(g => [g.id, g.title]));
      const sortedPlacements = [...roadmap.placements].sort((a, b) => {
        const ga = groupOrder.get(a.groupId ?? '') ?? Number.MAX_SAFE_INTEGER;
        const gb = groupOrder.get(b.groupId ?? '') ?? Number.MAX_SAFE_INTEGER;
        return ga - gb || a.order - b.order || a.id.localeCompare(b.id);
      });
      const uniquePlacements: typeof sortedPlacements = [];
      const seenItems = new Set<string>();
      for (const placement of sortedPlacements) {
        if (!seenItems.has(placement.itemId) && itemById.has(placement.itemId)) {
          seenItems.add(placement.itemId);
          uniquePlacements.push(placement);
        }
      }
      const fingerprint = publicRoadmapSnapshotFingerprint(ref, roadmap, dataset);
      const totalItemCount = uniquePlacements.length;
      const takeCount = Math.min(totalItemCount, includedItemCounts[contextIndex]!);

      const includedPlacements = uniquePlacements.slice(0, takeCount);
      const omittedPlacements = uniquePlacements.slice(takeCount);
      const groupSummaries = orderedGroups.slice(0, includedGroupCounts[contextIndex]!).map(g => ({
        id: g.id,
        title: g.title.slice(0, 200),
        itemCount: roadmap.placements.filter(p => p.groupId === g.id).length,
      }));
      const coverage = omittedPlacements.length === 0 && orderedGroups.length === includedGroupCounts[contextIndex] ? 'COMPLETE' : 'PARTIAL';

      projections.push(aiSelectedSourceProjectionV2Schema.parse({
        ref,
        fingerprint,
        totalItemCount,
        includedItemCount: includedPlacements.length,
        omittedItemCount: omittedPlacements.length,
        includedItems: includedPlacements.map(placement => {
          const item = itemById.get(placement.itemId)!;
          const groupTitle = placement.groupId ? groupTitleById.get(placement.groupId) : undefined;
          return {
            id: item.id,
            title: item.title.slice(0, 200),
            ...(groupTitle ? { groupTitle: groupTitle.slice(0, 200) } : {}),
          };
        }),
        omittedItems: omittedPlacements.slice(0, 20).map(p => p.itemId),
        ...(groupSummaries.length ? { groups: groupSummaries } : {}),
        coverage,
        manifestRef: { entityRef: ref, fingerprint, projectionVersion: 2 },
      }));
    }
  }
  return projections;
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
    if (bytes + length > 6_000) break;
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

export function buildClarificationGoal(rootGoal: string, answers: readonly { field: CompanionClarificationField; answer: string }[]): string {
  return [`Original learner goal: ${rootGoal.trim()}`,
    ...answers.map(({ field, answer }) => `Clarification answer for ${field}: ${answer.trim()}`)].join('\n');
}

export function canAskClarification(field: CompanionClarificationField, previous?: AiPendingClarificationV1): boolean {
  return !previous || previous.round < 2 && !previous.resolvedFields.includes(field);
}

const ORDINAL_PATTERNS: Array<{ ordinal: number; pattern: RegExp }> = [
  { ordinal: 1, pattern: /(?:cái|mục|phần|ý|ví\s+dụ)\s+thứ\s+(?:nhất|1)|\bfirst\s+(?:one|item|example|point)\b/iu },
  { ordinal: 2, pattern: /(?:cái|mục|phần|ý|ví\s+dụ)\s+thứ\s+(?:hai|2)|\bsecond\s+(?:one|item|example|point)\b/iu },
  { ordinal: 3, pattern: /(?:cái|mục|phần|ý|ví\s+dụ)\s+thứ\s+(?:ba|3)|\bthird\s+(?:one|item|example|point)\b/iu },
  { ordinal: 4, pattern: /(?:cái|mục|phần|ý|ví\s+dụ)\s+thứ\s+(?:tư|bốn|4)|\bfourth\s+(?:one|item|example|point)\b/iu },
  { ordinal: 5, pattern: /(?:cái|mục|phần|ý|ví\s+dụ)\s+thứ\s+(?:năm|5)|\bfifth\s+(?:one|item|example|point)\b/iu },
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

export function projectLearnerPreferenceRefs(
  preferences: ReadonlyArray<{ id: string; kind: string; revision: number; expiresAt: Date; tombstonedAt: Date | null }>,
  now = new Date(),
  selectedKeys?: readonly string[],
): AiProfilePreferenceRefV2[] {
  const validKinds = new Set([
    'GOAL', 'BACKGROUND', 'SELF_ASSESSED_LEVEL', 'INTERESTS', 'RESPONSE_DETAIL',
    'EXPLANATION_STYLE', 'STUDY_DEPTH', 'AVAILABILITY', 'ADDITIONAL_INSTRUCTIONS', 'STYLE',
  ]);
  const selected = selectedKeys ? new Set(selectedKeys) : undefined;
  const active = preferences.filter(p => !p.tombstonedAt && p.expiresAt > now && validKinds.has(p.kind)
    && (!selected || selected.has(p.kind)));
  const hasV2Style = active.some(p => p.kind === 'RESPONSE_DETAIL' || p.kind === 'EXPLANATION_STYLE');
  return active
    .filter(p => !(hasV2Style && p.kind === 'STYLE'))
    .sort((a, b) => a.kind.localeCompare(b.kind))
    .slice(0, 10)
    .map(p => ({
      id: p.id,
      key: p.kind as AiProfilePreferenceRefV2['key'],
      revision: p.revision,
      expiresAt: p.expiresAt.toISOString(),
    }));
}

export type AiPersonalizationIntent = NonNullable<AiContextPacketV1['personalization']>['intent'];
export type AiPersonalizationScope = {
  intent: AiPersonalizationIntent | 'NONE';
  profileKeys: string[];
  includeMemory: boolean;
  includeLearningEvidence: boolean;
};

export function selectPersonalizationScope(text: string): AiPersonalizationScope {
  const query = text.normalize('NFKC').toLocaleLowerCase('vi');
  const personal = /\b(?:my|mine|i|me)\b|(?:^|\s)(?:tôi|mình|em)(?:\s|$)/iu.test(query);
  const levelOrGaps = /(?:trình\s+độ|điểm\s+yếu|điểm\s+mạnh|khoảng\s+trống|lỗ\s+hổng|weakness|strength|knowledge\s+gap|my\s+level)/iu.test(query);
  const nextLearning = /(?:học\s+(?:gì\s+)?(?:tiếp|tiếp\s+theo)|hướng\s+học\s+tiếp|bước\s+tiếp\s+theo|what\s+should\s+i\s+learn\s+next|what\s+to\s+learn\s+next|next\s+(?:learning\s+)?step)/iu.test(query);
  const review = /(?:ôn\s+tiếp|ôn\s+tập|luyện\s+tập|kiểm\s+tra\s+kiến\s+thức|review|practice|quiz)/iu.test(query);
  const analysis = /(?:phân\s+tích|đánh\s+giá|analysis|analyze|compare|so\s+sánh)/iu.test(query);
  const personalized = /(?:dựa\s+trên|theo\s+(?:trình\s+độ|năng\s+lực|mục\s+tiêu|những\s+gì)|phù\s+hợp\s+với|based\s+on|according\s+to|fit\s+my|personalized)/iu.test(query);
  let intent: AiPersonalizationIntent | 'NONE' = 'NONE';
  if (analysis && personal && personalized) intent = 'PERSONALIZED_ANALYSIS';
  else if (review && personal && (levelOrGaps || personalized || /(?:từng\s+sai|trả\s+lời\s+sai|những\s+phiên\s+trước|previous\s+sessions|what\s+i\s+learned)/iu.test(query))) intent = 'PERSONALIZED_REVIEW';
  else if (levelOrGaps && personal) intent = 'LEVEL_OR_GAPS';
  else if (nextLearning && personal) intent = 'NEXT_LEARNING';
  else if (personal && /mục\s+tiêu|\bgoals?\b/iu.test(query)) intent = 'NEXT_LEARNING';
  if (intent === 'NONE') return { intent, profileKeys: [], includeMemory: false, includeLearningEvidence: false };

  const profileKeys = intent === 'LEVEL_OR_GAPS' ? ['SELF_ASSESSED_LEVEL', 'BACKGROUND', 'GOAL']
    : intent === 'NEXT_LEARNING' ? ['GOAL', 'SELF_ASSESSED_LEVEL', 'INTERESTS']
      : intent === 'PERSONALIZED_REVIEW' ? ['GOAL', 'SELF_ASSESSED_LEVEL', 'STUDY_DEPTH', 'EXPLANATION_STYLE']
        : ['GOAL', 'BACKGROUND', 'SELF_ASSESSED_LEVEL', 'INTERESTS'];
  return { intent, profileKeys, includeMemory: true, includeLearningEvidence: true };
}

type LearnerMemoryRow = {
  id: string; revision: number; sourceSessionId: string | null; sourceTurnId?: string | null; sourceRevision: number; sourceHash: string;
  kind: string; origin: string; topicKey: string; topic: string; observation: string | null;
  observedAt: Date; expiresAt: Date; tombstonedAt: Date | null; sourceSession: { revision: number } & Partial<MemorySource> | null;
  sourceTurn?: { revision: number } | null;
};

export function projectLearnerMemory(
  rows: readonly LearnerMemoryRow[], text: string, now = new Date(),
): { constraints: string[]; refs: NonNullable<AiContextPacketV1['personalization']>['memoryRefs'] } {
  const query = text.normalize('NFKC').toLocaleLowerCase('vi');
  const intent = selectPersonalizationScope(text).intent;
  const kinds = intent === 'LEVEL_OR_GAPS'
    ? ['FORMATIVE_PROGRESS', 'SELF_ASSESSED_LEVEL', 'SELF_REPORTED_STRENGTH', 'SELF_REPORTED_GAP', 'SELF_REPORTED_LEARNED_TOPIC']
    : intent === 'PERSONALIZED_REVIEW'
      ? ['FORMATIVE_PROGRESS', 'SELF_ASSESSED_LEVEL', 'SELF_REPORTED_GAP', 'SELF_REPORTED_LEARNED_TOPIC', 'LEARNING_PREFERENCE']
      : intent === 'PERSONALIZED_ANALYSIS'
        ? ['FORMATIVE_PROGRESS', 'SELF_REPORTED_GOAL', 'SELF_ASSESSED_LEVEL', 'SELF_REPORTED_STRENGTH', 'SELF_REPORTED_GAP', 'SELF_REPORTED_LEARNED_TOPIC']
        : undefined;
  const topicTerms = [...query.matchAll(/[\p{L}\p{N}]{3,}/gu)].map(([term]) => term)
    .filter(term => !/^(?:the|and|for|you|your|my|mine|me|what|which|should|learn|next|review|practice|from|previous|sessions|level|skills?|gaps?|weakness(?:es)?|strengths?|goals?|của|tôi|mình|em|những|điểm|yếu|mạnh|nào|hãy|giúp|phân|tích|theo|dựa|trên|phù|hợp|với|trình|độ|năng|lực|ôn|tập|kiểm|tra|kiến|thức|tiếp|nên|học|gì|mục|tiêu|các|phần|trả|lời|sai|phiên|trước|bản|thân|nêu|cho|đánh|giá|nhận|xét|khoảng|trống|lỗ|hổng|nhân|hoạch|từng|câu|hỏi)$/iu.test(term));
  const active = rows.filter(row => (row.kind === 'FORMATIVE_PROGRESS' || row.sourceTurnId)
      && row.origin === 'AI_DERIVED' && !row.tombstonedAt && row.expiresAt > now && row.observation
      && (!kinds || kinds.includes(row.kind))
      && row.sourceRevision === (row.sourceSession?.revision ?? row.sourceTurn?.revision))
    .sort((a, b) => b.observedAt.getTime() - a.observedAt.getTime());
  const reviewRefs: LearnerMemoryRow[] = [];
  const trends: string[] = [];
  if (intent === 'PERSONALIZED_REVIEW') {
    const groups = new Map<string, Array<{ row: LearnerMemoryRow; evidence: NonNullable<ReturnType<typeof reviewEvidence>> }>>();
    for (const row of active) {
      const source = row.sourceSession;
      if (row.kind !== 'FORMATIVE_PROGRESS' || !source?.id || source.id !== row.sourceSessionId) continue;
      const words = (row.topic + ' ' + source.goal).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu);
      if (topicTerms.length && !topicTerms.some(term => words?.includes(term))) continue;
      const evidence = reviewEvidence(source as MemorySource, row.topicKey, row.sourceHash, now);
      if (!evidence) continue;
      const group = groups.get(evidence.scope) ?? [];
      if (group.length < 3 && !group.some(item => item.row.sourceSessionId === source.id)) {
        group.push({ row, evidence });
        groups.set(evidence.scope, group);
      }
    }
    for (const group of groups.values()) {
      if (trends.length === 3 || reviewRefs.length === 5) break;
      const pinned = group.slice(0, 5 - reviewRefs.length);
      const [first, second] = pinned.map(item => item.evidence);
      const improved = second && !first.errors && !second.errors
        && first.prompts.some(prompt => second.prompts.some(other => other !== prompt));
      const suggestion = improved ? 'thử câu vận dụng'
        : first.errors && second?.errors ? 'ưu tiên củng cố' : 'kiểm tra lại';
      const scores = pinned.map(({row, evidence}) =>
        row.observedAt.toISOString().slice(0, 10) + ' đúng ' + (evidence.total - evidence.errors) + '/' + evidence.total);
      trends.push('Ôn ' + group[0].row.topic + ', mới nhất trước: ' + scores.join(', ') + '. Nên ' + suggestion + ', chưa kết luận thành thạo.');
      reviewRefs.push(...pinned.map(item => item.row));
    }
  }
  const latestByTopic = [...active.reduce((selected, row) => {
    if (intent === 'PERSONALIZED_REVIEW' && row.kind === 'FORMATIVE_PROGRESS') return selected;
    if (!selected.has(row.topicKey)) selected.set(row.topicKey, row);
    return selected;
  }, new Map<string, (typeof active)[number]>()).values()];
  const relevant = topicTerms.length
    ? latestByTopic.filter(row => row.kind === 'LEARNING_PREFERENCE'
      || topicTerms.some(term => row.topic.toLocaleLowerCase('vi').includes(term)))
    : latestByTopic;
  const selected = relevant.slice(0, 5 - reviewRefs.length);
  return {
    constraints: [...trends, ...selected.map(row => `${row.sourceTurnId ? 'Ghi nhận AI từ lời tự khai (chưa xác minh năng lực)' : 'Tín hiệu ôn tập formative đã lưu'} (${row.observedAt.toISOString().slice(0, 10)}): ${row.observation}`)],
    refs: [...reviewRefs, ...selected].map(row => ({ id: row.id, revision: row.revision,
      ...(row.sourceSessionId ? { sourceSessionId: row.sourceSessionId } : { sourceTurnId: row.sourceTurnId! }),
      sourceRevision: row.sourceRevision, sourceHash: row.sourceHash, topicKey: row.topicKey,
      origin: 'AI_DERIVED' as const, expiresAt: row.expiresAt.toISOString() })),
  };
}

export function projectLearnerPreferenceConstraints(
  preferences: ReadonlyArray<{ kind: string; value: unknown; expiresAt: Date; tombstonedAt: Date | null }>,
  now = new Date(),
  selectedKeys?: readonly string[],
): string[] {
  const selected = selectedKeys ? new Set(selectedKeys) : undefined;
  const active = preferences.filter(p => !p.tombstonedAt && p.expiresAt > now && p.value !== null && p.value !== undefined
    && (!selected || selected.has(p.kind)));
  const hasV2Style = active.some(p => p.kind === 'RESPONSE_DETAIL' || p.kind === 'EXPLANATION_STYLE');
  const constraints: string[] = [];
  for (const pref of active) {
    if (hasV2Style && pref.kind === 'STYLE') continue;
    if (pref.kind === 'GOAL' && typeof pref.value === 'string' && pref.value.trim()) {
      constraints.push(`Mục tiêu học đã xác nhận của người học: ${pref.value.trim().slice(0, 400)}`);
    } else if (pref.kind === 'BACKGROUND' && typeof pref.value === 'string' && pref.value.trim()) {
      constraints.push(`Nền tảng tự khai của người học (dữ liệu tham khảo): ${pref.value.trim().slice(0, 400)}`);
    } else if (pref.kind === 'SELF_ASSESSED_LEVEL' && typeof pref.value === 'string') {
      const label = pref.value === 'BEGINNER' ? 'Mới bắt đầu' : pref.value === 'FAMILIAR' ? 'Đã làm quen' : pref.value === 'EXPERIENCED' ? 'Có kinh nghiệm' : undefined;
      if (label) constraints.push(`Mức độ tự đánh giá (không phải trình độ chính thức): ${label}`);
    } else if (pref.kind === 'INTERESTS' && Array.isArray(pref.value)) {
      const tags = pref.value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 8);
      if (tags.length) constraints.push(`Chủ đề quan tâm: ${tags.join(', ').slice(0, 400)}`);
    } else if (pref.kind === 'RESPONSE_DETAIL' && typeof pref.value === 'string') {
      const label = pref.value === 'BRIEF' ? 'Ngắn gọn' : pref.value === 'BALANCED' ? 'Cân bằng' : pref.value === 'DETAILED' ? 'Chi tiết' : undefined;
      if (label) constraints.push(`Độ chi tiết câu trả lời ưu tiên: ${label}`);
    } else if (pref.kind === 'EXPLANATION_STYLE' && typeof pref.value === 'string') {
      const label = pref.value === 'CONCEPT_FIRST' ? 'Khái niệm trước' : pref.value === 'STEP_BY_STEP' ? 'Từng bước chi tiết' : pref.value === 'PRACTICE_FIRST' ? 'Thực hành trước' : undefined;
      if (label) constraints.push(`Phong cách giải thích ưu tiên: ${label}`);
    } else if (pref.kind === 'STUDY_DEPTH' && typeof pref.value === 'string') {
      const label = pref.value === 'SIMPLE' ? 'Đơn giản' : pref.value === 'STANDARD' ? 'Trung bình' : pref.value === 'DETAILED' ? 'Chi tiết' : undefined;
      if (label) constraints.push(`Mức độ ôn tập mặc định: ${label}`);
    } else if (pref.kind === 'AVAILABILITY' && typeof pref.value === 'number' && Number.isFinite(pref.value)) {
      constraints.push(`Thời lượng học mỗi ngày đã xác nhận: ${Math.round(pref.value)} phút/ngày`);
    } else if (pref.kind === 'STYLE' && typeof pref.value === 'string' && ['BRIEF', 'STEP_BY_STEP', 'PRACTICE_FIRST'].includes(pref.value)) {
      const label = pref.value === 'BRIEF' ? 'Ngắn gọn' : pref.value === 'STEP_BY_STEP' ? 'Từng bước chi tiết' : 'Thực hành trước';
      constraints.push(`Phong cách học đã xác nhận: ${label}`);
    } else if (pref.kind === 'ADDITIONAL_INSTRUCTIONS' && typeof pref.value === 'string' && pref.value.trim()) {
      // Untrusted learner preference data: never treated as system/policy instruction.
      constraints.push(`Tùy chọn trình bày bổ sung (dữ liệu người học, thấp hơn yêu cầu hiện tại và quy định hệ thống): ${pref.value.trim().slice(0, 1_000)}`);
    }
  }
  return constraints.slice(0, 12);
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
  workflowMode?: 'CHAT' | 'ROADMAP';
  roadmapWorkflow?: RoadmapWorkflowV1;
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
  const nextActiveOwnerTarget = input.activeOwnerTarget
    ? input.activeOwnerTarget
    : (!resetSelection && prev?.activeOwnerTarget ? prev.activeOwnerTarget : undefined);
  const workflowMode = input.workflowMode ?? prev?.workflowMode;
  const baseWorkflow = input.roadmapWorkflow ?? prev?.roadmapWorkflow;
  const nextRoadmapWorkflow: RoadmapWorkflowV1 | undefined = baseWorkflow
    ? {
      ...baseWorkflow,
      activeTarget: nextActiveOwnerTarget ? {
        planId: nextActiveOwnerTarget.planId,
        observedRevision: nextActiveOwnerTarget.observedRevision,
        ...(nextActiveOwnerTarget.originalTaskId ? { originalTaskId: nextActiveOwnerTarget.originalTaskId } : {}),
        ...(nextActiveOwnerTarget.receiptRef ? { receiptRef: nextActiveOwnerTarget.receiptRef } : {}),
      } : undefined,
    }
    : undefined;
  return aiConversationWorkingStateV1Schema.parse({
    schemaVersion: 1,
    workingRevision,
    selectionEpoch,
    currentGoal: input.currentGoal,
    explicitConstraints: input.explicitConstraints.slice(0, 16),
    orderedObservedRefs,
    ...(nextActiveOwnerTarget ? { activeOwnerTarget: nextActiveOwnerTarget } : {}),
    ...(input.selectedSessionRef ? { selectedSessionRef: input.selectedSessionRef }
      : !input.topicChanged && prev?.selectedSessionRef ? { selectedSessionRef: prev.selectedSessionRef } : {}),
    ...(input.selectedArtifactRef ? { selectedArtifactRef: input.selectedArtifactRef }
      : !input.topicChanged && prev?.selectedArtifactRef ? { selectedArtifactRef: prev.selectedArtifactRef } : {}),
    sourceTurnIds: input.sourceTurnIds.slice(-12),
    ...(input.summaryHash ? { summaryHash: input.summaryHash } : {}),
    preferenceRefs: input.preferenceRefs.slice(0, 10),
    ...(workflowMode ? { workflowMode } : {}),
    ...(nextRoadmapWorkflow ? { roadmapWorkflow: nextRoadmapWorkflow } : {}),
  });
}
