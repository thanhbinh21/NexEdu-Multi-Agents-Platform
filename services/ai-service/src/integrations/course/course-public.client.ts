import { createServiceAuthHeaders, fetchBounded, selectServiceAuthKey } from '@lms/nestjs-common';
import { agentPublicRoadmapReadQueryV1Schema, agentPublicRoadmapSnapshotSchema, agentReadPageV1Schema, agentRoadmapDetailQueryV1Schema, agentRoadmapReadDetailRowV1Schema, agentRoadmapReadSummaryV1Schema, hasRoadmapSearchWholePhrase, normalizeRoadmapSearchText, resolveRoadmapSearchTargets, roadmapIdentityPhrases, type AgentPublicRoadmapReadQueryV1, type AgentPublicRoadmapSnapshot, type AgentReadPageV1, type AgentRoadmapDetailQueryV1, type AgentRoadmapReadDetailRowV1, type AgentRoadmapReadSummaryV1 } from '@lms/types';
import { AgentRuntimeError } from '../../agent-core/agent-runtime.error.js';
import { logAgentDependencyReadFailure } from '../dependency-diagnostic.js';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';

const SNAPSHOT_PATH = '/internal/roadmaps/agent-snapshot';
const SNAPSHOT_MAX_BYTES = 7_500_000;
const REQUEST_TIMEOUT_MS = 8_000;
const publicRoadmapReadCursorSchema = z.object({
  version: z.literal(1), queryHash: z.string().regex(/^[a-f0-9]{64}$/u), sourceHash: z.string().regex(/^[a-f0-9]{64}$/u),
  lastId: z.string().regex(/^[a-z0-9][a-z0-9._-]{1,119}$/u),
}).strict();
const publicRoadmapDetailCursorSchema = z.object({
  version: z.literal(1), queryHash: z.string().regex(/^[a-f0-9]{64}$/u), sourceHash: z.string().regex(/^[a-f0-9]{64}$/u),
  lastOrder: z.number().int().nonnegative(), lastPlacementId: z.string().min(1).max(160), hadMatches: z.boolean(),
}).strict();
export const agentPublicRoadmapDetailEntryV1Schema = agentRoadmapReadDetailRowV1Schema;
export type AgentPublicRoadmapDetailEntryV1 = AgentRoadmapReadDetailRowV1;
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export class CoursePublicClient {
  private readonly baseUrl = (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/u, '');

  async getAgentSnapshot(requestId: string, traceId: string, signal?: AbortSignal): Promise<AgentPublicRoadmapSnapshot> {
    const purpose = 'course-agent-snapshot';
    const key = selectServiceAuthKey(process.env.SERVICE_CLIENT_AUTH_KEYS, 'ai-service', 'course-service', 'course:agent-public:read', purpose);
    if (!key) throw new AgentRuntimeError('UNAVAILABLE', 503);
    let response: Response;
    try {
      response = await fetchBounded(`${this.baseUrl}${SNAPSHOT_PATH}`, {
        method: 'GET', headers: { ...createServiceAuthHeaders(key, { method: 'GET', path: SNAPSHOT_PATH, requestId, purpose }),
          'x-trace-id': traceId }, signal,
      }, { deadlineAt: Date.now() + REQUEST_TIMEOUT_MS, maxResponseBytes: SNAPSHOT_MAX_BYTES });
    } catch (error) {
      logAgentDependencyReadFailure({ owner: 'COURSE', operation: 'PUBLIC_SNAPSHOT', phase: 'FETCH', requestId, traceId, error });
      throw new AgentRuntimeError('SOURCE_UNAVAILABLE', 503);
    }
    let envelope: unknown;
    try { envelope = await response.json(); } catch (error) {
      logAgentDependencyReadFailure({ owner: 'COURSE', operation: 'PUBLIC_SNAPSHOT', phase: 'PARSE', requestId, traceId,
        httpStatus: response.status, error });
      throw new AgentRuntimeError('SOURCE_UNAVAILABLE', 503);
    }
    if (!response.ok || !isEnvelope(envelope, response.status)) {
      logAgentDependencyReadFailure({ owner: 'COURSE', operation: 'PUBLIC_SNAPSHOT', phase: 'RESPONSE', requestId, traceId,
        httpStatus: response.status });
      throw new AgentRuntimeError('SOURCE_UNAVAILABLE', 503);
    }
    const snapshot = agentPublicRoadmapSnapshotSchema.safeParse(envelope.data);
    if (!snapshot.success) {
      logAgentDependencyReadFailure({ owner: 'COURSE', operation: 'PUBLIC_SNAPSHOT', phase: 'SCHEMA', requestId, traceId,
        httpStatus: response.status });
      throw new AgentRuntimeError('SOURCE_UNAVAILABLE', 503);
    }
    return snapshot.data as AgentPublicRoadmapSnapshot;
  }

  async searchRoadmaps(rawQuery: AgentPublicRoadmapReadQueryV1, traceId: string, signal?: AbortSignal): Promise<AgentReadPageV1<AgentRoadmapReadSummaryV1>> {
    const query = agentPublicRoadmapReadQueryV1Schema.parse(rawQuery);
    const snapshot = await this.getAgentSnapshot(randomUUID(), traceId, signal);
    const needle = normalizeRoadmapSearchText(query.query ?? '');
    const queryHash = hash({ needle, kind: query.kind ?? null, status: query.status ?? null, limit: query.limit });
    const pageSchema = agentReadPageV1Schema(agentRoadmapReadSummaryV1Schema);
    const parsePage = (value: unknown) => pageSchema.parse(value) as AgentReadPageV1<AgentRoadmapReadSummaryV1>;
    let cursor: z.infer<typeof publicRoadmapReadCursorSchema> | undefined;
    if (query.cursor) {
      try { cursor = publicRoadmapReadCursorSchema.parse(JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'))); }
      catch { return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false }); }
      if (cursor.queryHash !== queryHash) return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false });
      if (cursor.sourceHash !== snapshot.fingerprint) return parsePage({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
    }
    const items = new Map(snapshot.dataset.items.map(item => [item.id, item]));
    const eligibleRoadmaps = snapshot.dataset.roadmaps.filter(roadmap => ['PREVIEW', 'SUPPORTED'].includes(roadmap.status)
      && (!query.kind || roadmap.kind === query.kind) && (!query.status || roadmap.status === query.status));
    const targets = resolveRoadmapSearchTargets(query.query ?? '', eligibleRoadmaps, snapshot.dataset.items);
    const collectItemMatches = (roadmap: typeof eligibleRoadmaps[number], target: string, wholeWordOnly: boolean) => {
      const matchedItems = new Map<string, AgentRoadmapReadSummaryV1['matchedItems'][number]>();
      if (!target) return matchedItems;
      for (const placement of roadmap.placements) {
        const item = items.get(placement.itemId);
        if (!item || matchedItems.has(item.id)) continue;
        const idMatches = wholeWordOnly
          ? normalizeRoadmapSearchText(item.id) === target || hasRoadmapSearchWholePhrase(item.id, target)
          : normalizeRoadmapSearchText(item.id).includes(target) || hasRoadmapSearchWholePhrase(item.id, target);
        const titleMatches = idMatches || (wholeWordOnly
          ? hasRoadmapSearchWholePhrase(item.title, target) || (item.aliases ?? []).some(alias => hasRoadmapSearchWholePhrase(alias, target))
          : normalizeRoadmapSearchText(item.title).includes(target) || hasRoadmapSearchWholePhrase(item.title, target)
            || (item.aliases ?? []).some(alias => normalizeRoadmapSearchText(alias).includes(target) || hasRoadmapSearchWholePhrase(alias, target)));
        const summaryMatches = wholeWordOnly
          ? hasRoadmapSearchWholePhrase(item.summary, target)
          : normalizeRoadmapSearchText(item.summary).includes(target) || hasRoadmapSearchWholePhrase(item.summary, target);
        if (titleMatches || summaryMatches) {
          matchedItems.set(item.id, { itemRef: { kind: 'ITEM', id: item.id }, title: item.title,
            matchBasis: titleMatches ? 'TITLE' : 'SUMMARY' });
        }
      }
      return matchedItems;
    };
    const matchesByRoadmapId = new Map<string, { roadmap: typeof eligibleRoadmaps[number];
      matchedItems: Map<string, AgentRoadmapReadSummaryV1['matchedItems'][number]>; roadmapMatches: boolean }>();
    if (targets.length <= 1) {
      const target = targets[0] ?? '';
      for (const roadmap of eligibleRoadmaps) {
        const matchedItems = collectItemMatches(roadmap, target, false);
        const roadmapMatches = !target || [roadmap.title, roadmap.description, roadmap.slug, ...roadmapIdentityPhrases(roadmap)]
          .some(value => normalizeRoadmapSearchText(value).includes(target) || hasRoadmapSearchWholePhrase(value, target));
        if (roadmapMatches || matchedItems.size > 0) {
          matchesByRoadmapId.set(roadmap.id, { roadmap, matchedItems, roadmapMatches });
        }
      }
    } else {
      for (const target of targets) {
        const identityMatched = eligibleRoadmaps.filter(roadmap =>
          roadmapIdentityPhrases(roadmap).some(phrase => phrase === target || hasRoadmapSearchWholePhrase(phrase, target)));
        const candidatesForTarget = identityMatched.length > 0 ? identityMatched : eligibleRoadmaps;
        for (const roadmap of candidatesForTarget) {
          const itemMatches = collectItemMatches(roadmap, target, true);
          const roadmapMatches = identityMatched.length > 0
            || hasRoadmapSearchWholePhrase(roadmap.description, target);
          if (!roadmapMatches && itemMatches.size === 0) continue;
          const existing = matchesByRoadmapId.get(roadmap.id);
          if (existing) {
            existing.roadmapMatches = existing.roadmapMatches || roadmapMatches;
            for (const [itemId, entry] of itemMatches) {
              if (!existing.matchedItems.has(itemId)) existing.matchedItems.set(itemId, entry);
            }
          } else {
            matchesByRoadmapId.set(roadmap.id, { roadmap, matchedItems: itemMatches, roadmapMatches });
          }
        }
      }
    }
    const matchRank = (row: { roadmap: typeof eligibleRoadmaps[number]; matchedItems: AgentRoadmapReadSummaryV1['matchedItems']; roadmapMatches: boolean }): number => {
      const phrases = roadmapIdentityPhrases(row.roadmap);
      const isExact = targets.length > 0
        ? targets.some(t => phrases.includes(t))
        : phrases.includes(needle);
      if (isExact) return 0;
      if (row.roadmapMatches) return 1;
      return 2;
    };
    const matches = [...matchesByRoadmapId.values()]
      .map(row => ({ roadmap: row.roadmap, matchedItems: [...row.matchedItems.values()], roadmapMatches: row.roadmapMatches }))
      .filter(row => row.roadmapMatches || row.matchedItems.length > 0)
      .sort((left, right) => matchRank(left) - matchRank(right) || left.roadmap.id.localeCompare(right.roadmap.id));
    const start = cursor ? matches.findIndex(row => row.roadmap.id === cursor!.lastId) + 1 : 0;
    if (cursor && start === 0) return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false });
    const selected = matches.slice(start, start + query.limit);
    const complete = start + selected.length >= matches.length;
    if (!selected.length && complete) return parsePage({ version: 1, status: 'NO_MATCH', data: [],
      provenance: { owner: 'COURSE', entityRefs: [], revisionOrFingerprint: snapshot.fingerprint, fetchedAt: new Date().toISOString(), exportDisposition: 'GENERAL' },
      omissions: [], complete: true });
    const eligibleRoadmapIds = new Set(eligibleRoadmaps.map(r => r.id));
    let omittedMatchCount = 0;
    const data = selected.map(({ roadmap, matchedItems }) => {
      omittedMatchCount = Math.min(20, omittedMatchCount + Math.max(0, matchedItems.length - 20));
      const publicLinks = (roadmap.links ?? [])
        .filter(link => eligibleRoadmapIds.has(link.targetRoadmapId))
        .slice(0, 20)
        .map(link => ({
          type: link.kind,
          targetRoadmapId: link.targetRoadmapId,
          ...(link.reason ? { label: link.reason.slice(0, 200) } : {}),
        }));
      const roadmapScope = roadmap.scope ? {
        audience: (roadmap.scope.audience ?? '').slice(0, 400),
        inScope: (roadmap.scope.inScope ?? []).slice(0, 12).map(entry => entry.slice(0, 300)),
        outOfScope: (roadmap.scope.outOfScope ?? []).slice(0, 12).map(entry => entry.slice(0, 300)),
        entryAssumptions: (roadmap.scope.entryAssumptions ?? []).slice(0, 10).map(entry => entry.slice(0, 300)),
        outcomes: (roadmap.scope.outcomes ?? []).slice(0, 20).map(outcome => outcome.description.slice(0, 300)),
      } : undefined;
      return { id: roadmap.id, type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: roadmap.kind,
        title: roadmap.title, status: roadmap.status as 'PREVIEW' | 'SUPPORTED', revisionOrFingerprint: snapshot.fingerprint,
        matchedItems: matchedItems.slice(0, 20),
        ...(roadmapScope ? { roadmapScope } : {}),
        ...(publicLinks.length ? { links: publicLinks } : {}) };
    });
    const lastId = selected[selected.length - 1]!.roadmap.id;
    const nextCursor = !complete ? Buffer.from(JSON.stringify({ version: 1, queryHash, sourceHash: snapshot.fingerprint, lastId }), 'utf8').toString('base64url') : undefined;
    const entityRefs = selected.map(({ roadmap }) => ({ kind: roadmap.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' as const : 'PUBLIC_ROADMAP' as const, id: roadmap.id }));
    return parsePage({ version: 1, status: 'OK', data,
      provenance: { owner: 'COURSE', entityRefs, revisionOrFingerprint: snapshot.fingerprint, fetchedAt: new Date().toISOString(), exportDisposition: 'GENERAL' },
      omissions: omittedMatchCount ? [{ reason: 'SCAN_LIMIT', count: omittedMatchCount }] : [], ...(nextCursor ? { nextCursor } : {}), complete });
  }

  async readRoadmapDetail(roadmapId: string, rawQuery: AgentRoadmapDetailQueryV1, traceId: string, signal?: AbortSignal): Promise<AgentReadPageV1<AgentPublicRoadmapDetailEntryV1>> {
    const query = agentRoadmapDetailQueryV1Schema.parse(rawQuery);
    const snapshot = await this.getAgentSnapshot(randomUUID(), traceId, signal);
    const pageSchema = agentReadPageV1Schema(agentPublicRoadmapDetailEntryV1Schema);
    const parsePage = (value: unknown) => pageSchema.parse(value) as AgentReadPageV1<AgentPublicRoadmapDetailEntryV1>;
    const roadmap = snapshot.dataset.roadmaps.find(row => row.id === roadmapId && ['PREVIEW', 'SUPPORTED'].includes(row.status));
    if (!roadmap) return parsePage({ version: 1, status: 'NO_MATCH', data: [],
      provenance: { owner: 'COURSE', entityRefs: [], revisionOrFingerprint: snapshot.fingerprint, fetchedAt: new Date().toISOString(), exportDisposition: 'GENERAL' },
      omissions: [], complete: true });
    const queryHash = hash({ roadmapId, limit: query.limit });
    let cursor: z.infer<typeof publicRoadmapDetailCursorSchema> | undefined;
    if (query.cursor) {
      try { cursor = publicRoadmapDetailCursorSchema.parse(JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'))); }
      catch { return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false }); }
      if (cursor.queryHash !== queryHash) return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false });
      if (cursor.sourceHash !== snapshot.fingerprint) return parsePage({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
    }
    const items = new Map(snapshot.dataset.items.map(item => [item.id, item]));
    const groups = new Map(roadmap.groups.map(group => [group.id, group]));
    const placements = roadmap.placements.flatMap(placement => {
      const item = items.get(placement.itemId);
      const group = groups.get(placement.groupId);
      return item && group ? [{ placement, item, group }] : [];
    }).sort((left, right) => left.placement.order - right.placement.order || left.placement.id.localeCompare(right.placement.id));
    if (cursor && !placements.some(({ placement }) => placement.id === cursor!.lastPlacementId && placement.order === cursor!.lastOrder)) {
      return parsePage({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false });
    }
    const placementIds = new Set(placements.map(({ placement }) => placement.id));
    const afterCursor = placements.filter(({ placement }) => !cursor || placement.order > cursor.lastOrder
      || placement.order === cursor.lastOrder && placement.id > cursor.lastPlacementId);
    const selected = afterCursor.slice(0, query.limit);
    const data = selected.map(({ placement, item, group }) => ({
      placementId: placement.id, group: { id: group.id, title: group.title, order: group.order, ...(group.parentId ? { parentId: group.parentId } : {}) },
      itemRef: { kind: 'ITEM' as const, id: item.id }, itemTitle: item.title, itemSummary: item.summary,
      order: placement.order, importance: placement.importance, ...(placement.branchId ? { branchId: placement.branchId } : {}),
      ...(placement.choiceMembership ? { choiceMembership: placement.choiceMembership } : {}),
      relations: roadmap.relations.filter(relation => relation.toPlacementId === placement.id && placementIds.has(relation.fromPlacementId))
        .map(({ id, type, fromPlacementId, toPlacementId }) => ({ id, type, fromPlacementId, toPlacementId })),
      ...(item.content?.examples?.length ? {
        itemExamples: item.content.examples.slice(0, 5).map(example => ({
          title: example.title.slice(0, 200),
          ...(example.language?.trim() ? { language: example.language.trim().slice(0, 40) } : {}),
          ...(example.explanation?.trim() ? { explanation: example.explanation.trim().slice(0, 600) } : {}),
        })),
      } : {}),
    }));
    const unresolvedRelations = roadmap.relations.filter(relation => !placementIds.has(relation.fromPlacementId)
      || !placementIds.has(relation.toPlacementId)).length;
    const complete = afterCursor.length <= query.limit;
    const last = selected[selected.length - 1]?.placement;
    const hadMatches = Boolean(cursor?.hadMatches || placements.length);
    const entityRef = { kind: roadmap.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' as const : 'PUBLIC_ROADMAP' as const, id: roadmap.id };
    const provenance = { owner: 'COURSE' as const, entityRefs: [entityRef], revisionOrFingerprint: snapshot.fingerprint,
      fetchedAt: new Date().toISOString(), exportDisposition: 'GENERAL' as const };
    if (!data.length && complete && !hadMatches) return parsePage({ version: 1, status: 'NO_MATCH', data: [], provenance, omissions: [], complete: true });
    const nextCursor = !complete && last ? Buffer.from(JSON.stringify({ version: 1, queryHash, sourceHash: snapshot.fingerprint,
      lastOrder: last.order, lastPlacementId: last.id, hadMatches }), 'utf8').toString('base64url') : undefined;
    return parsePage({ version: 1, status: 'OK', data, provenance,
      omissions: unresolvedRelations ? [{ reason: 'UNRESOLVED_RELATION', count: Math.min(20, unresolvedRelations) }] : [],
      ...(nextCursor ? { nextCursor } : {}), complete });
  }
}

function isEnvelope(value: unknown, status: number): value is { success: true; code: number; data: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (value as Record<string, unknown>).success === true && (value as Record<string, unknown>).code === status
    && Object.prototype.hasOwnProperty.call(value, 'data');
}
