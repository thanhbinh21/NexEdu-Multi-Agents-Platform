import { createHash, randomUUID } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import { AI_POLICY } from '../ai/ai-policy.js';
import type { TaskActor } from '../learning-operator/operator-task.service.js';
import {
  companionContextRefSchema,
  companionContextResolutionSchema,
  COMPANION_BOUNDS,
} from '@lms/types';
import type {
  CompanionContextRef,
  CompanionContextResolution,
  CompanionContextSnapshot,
  CompanionKnowledgePassage,
  CompanionRelatedResourceCard,
  PersonalRoadmapView,
  ResolvedCompanionContext,
  Roadmap,
  RoadmapCatalogSnapshot,
  RoadmapItem,
  RoadmapItemView,
} from '@lms/types';
import type { LearnerLessonContext } from '../../learning/lesson-context-access.js';
import type { PersonalRoadmapService } from '../../roadmap-knowledge/roadmap/personal-roadmap.service.js';
import { getPublicRoadmapCatalog, getPublicRoadmapItem } from '../../roadmap-knowledge/roadmap/course-roadmap-client.js';

type Roadmaps = Pick<PersonalRoadmapService, 'get'>;
type LessonRef = Extract<CompanionContextRef, { kind: 'LESSON' }>;
type SourceSummary = ResolvedCompanionContext['sourceSummary'];

export type CompanionContextLineage = {
  ref: CompanionContextRef;
  contentHash: string;
  roadmapRevision?: number;
  policyVersion: string;
};

export type CompanionContextProjection = {
  passages: CompanionKnowledgePassage[];
  lineage: CompanionContextLineage[];
  relatedResources: CompanionRelatedResourceCard[];
};

export type CompanionContextDependencies = {
  roadmaps: Roadmaps;
  catalog: (signal?: AbortSignal) => Promise<RoadmapCatalogSnapshot>;
  publicItem: (id: string, signal?: AbortSignal) => Promise<RoadmapItemView | null>;
  resolveLesson?: (actor: TaskActor, ref: LessonRef, signal: AbortSignal) => Promise<LearnerLessonContext | null>;
};

export class CompanionContextError extends Error {
  constructor(readonly code: 'INVALID_INPUT' | 'CONTEXT_STALE' | 'PROVIDER_POLICY_REQUIRED' | 'CONTEXT_UNAVAILABLE', readonly status: number) {
    super(code);
    this.name = 'CompanionContextError';
  }
}

const PUBLIC_STATUSES = new Set(['PREVIEW', 'SUPPORTED']);
const LOCAL_OMISSIONS = ['notes', 'URLs', 'progress', 'private placements'];

function hash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function waitForAbort<T>(operation: () => Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason ?? new Error('Aborted'));
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason ?? new Error('Aborted'));
    signal.addEventListener('abort', abort, { once: true });
    // shortcut: PersonalRoadmapService.get has no AbortSignal overload; cancellation stops waiting, not its DB read.
    Promise.resolve().then(() => signal.aborted ? Promise.reject(signal.reason ?? new Error('Aborted')) : operation()).then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeScope(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 500) : 'Published NexEdu metadata';
}

function source(id: string, kind: SourceSummary[number]['kind'], locator: string): SourceSummary {
  return [{ id, kind, locator }];
}

function localOnly(ref: CompanionContextRef, title: string, scope: string, contentHash: string,
  sourceSummary: SourceSummary, omittedFields: string[] = []): ResolvedCompanionContext {
  return { ref, title, scope, freshness: { contentHash }, readable: true, providerDisposition: 'LOCAL_ONLY',
    omittedFields, sourceSummary };
}

function eligibleContext(ref: CompanionContextRef, title: string, scope: string, contentHash: string,
  sourceSummary: SourceSummary, omittedFields: string[] = []): ResolvedCompanionContext {
  return { ref, title, scope, freshness: { contentHash }, readable: true, providerDisposition: 'ELIGIBLE',
    omittedFields, sourceSummary };
}

function publicItemIsCurrent(value: unknown, id: string): value is RoadmapItemView {
  return isRecord(value) && isRecord(value.item) && value.item.id === id && typeof value.item.title === 'string'
    && !!value.item.title.trim() && typeof value.item.summary === 'string' && isRecord(value.item.content)
    && Array.isArray(value.item.content.sourceIds) && Array.isArray(value.sources) && Array.isArray(value.resources)
    && Array.isArray(value.resourceMappings);
}

function formatPublicRoadmapPassage(roadmap: Roadmap, items: RoadmapItem[]): string {
  const parts: string[] = [];
  parts.push(`Lộ trình: ${roadmap.title}.`);
  if (roadmap.description) parts.push(`Mô tả: ${roadmap.description}.`);
  if (roadmap.scope?.outcomes?.length) {
    parts.push(`Mục tiêu học tập: ${roadmap.scope.outcomes.map((o) => o.description).join('; ')}.`);
  }

  const itemsById = new Map(items.map((i) => [i.id, i]));
  const orderedGroups = Array.isArray(roadmap.groups) ? [...roadmap.groups].sort((a, b) => a.order - b.order) : [];

  if (orderedGroups.length > 0 && Array.isArray(roadmap.placements)) {
    parts.push('Cấu trúc và thứ tự học các môn (nodes):');
    for (const group of orderedGroups) {
      const placements = roadmap.placements
        .filter((p) => p.groupId === group.id)
        .sort((a, b) => a.order - b.order);
      if (placements.length === 0) continue;
      const itemList = placements.map((p) => {
        const item = itemsById.get(p.itemId);
        const title = item?.title ?? p.itemId;
        const summary = item?.summary ? ` (${item.summary})` : '';
        return `${title}${summary}`;
      }).join(' -> ');
      parts.push(`- Giai đoạn "${group.title}": ${itemList}`);
    }
  }

  const prereqs = Array.isArray(roadmap.relations) ? roadmap.relations.filter((r) => r.type === 'PREREQUISITE') : [];
  if (prereqs.length > 0 && Array.isArray(roadmap.placements)) {
    parts.push('Quan hệ tiên quyết giữa các node:');
    const placementsById = new Map(roadmap.placements.map((p) => [p.id, p]));
    for (const rel of prereqs) {
      const fromP = placementsById.get(rel.fromPlacementId);
      const toP = placementsById.get(rel.toPlacementId);
      if (fromP && toP) {
        const fromTitle = itemsById.get(fromP.itemId)?.title ?? fromP.itemId;
        const toTitle = itemsById.get(toP.itemId)?.title ?? toP.itemId;
        parts.push(`- ${fromTitle} là môn tiên quyết cần học trước ${toTitle}.`);
      }
    }
  }

  return parts.join('\n').slice(0, COMPANION_BOUNDS.textChars);
}

function formatPersonalRoadmapPassage(view: PersonalRoadmapView, items: RoadmapItem[]): { text: string; sourceIds: string[] } {
  const parts: string[] = [];
  parts.push(`Lộ trình cá nhân (My Roadmap): ${view.title}. Trạng thái: ${view.status}. Phiên bản: ${view.revision}.`);
  const itemsById = new Map(items.map((i) => [i.id, i]));
  const doc = view.document;
  const publicItemIds = [...new Set(doc.placements.flatMap((placement) => placement.ref.kind === 'CANONICAL' && itemsById.has(placement.ref.itemId)
    ? [placement.ref.itemId] : []))].slice(0, 20);
  const includedItemIds = new Set(publicItemIds);
  const publicPlacements = doc.placements.filter((placement) => placement.ref.kind === 'CANONICAL' && includedItemIds.has(placement.ref.itemId));
  const placementsById = new Map(publicPlacements.map((placement) => [placement.id, placement]));
  if (doc && Array.isArray(doc.groups) && Array.isArray(doc.placements)) {
    const includedGroupIds = new Set(publicPlacements.map((placement) => placement.groupId));
    const orderedGroups = [...doc.groups].filter((group) => includedGroupIds.has(group.id)).sort((a, b) => a.order - b.order);
    if (orderedGroups.length) parts.push('Các giai đoạn và môn học:');
    for (const group of orderedGroups) {
      const placements = publicPlacements
        .filter((p) => p.groupId === group.id)
        .sort((a, b) => a.order - b.order);
      if (placements.length === 0) continue;
      const itemList = placements.flatMap((p) => p.ref.kind === 'CANONICAL' ? [itemsById.get(p.ref.itemId)?.title ?? ''] : []).filter(Boolean).join(' -> ');
      parts.push(`- Giai đoạn "${group.title}": ${itemList}`);
    }

    if (Array.isArray(doc.relations)) {
      const prereqs = doc.relations.filter((r) => r.type === 'PREREQUISITE'
        && placementsById.has(r.fromPlacementId) && placementsById.has(r.toPlacementId));
      if (prereqs.length > 0) {
        parts.push('Quan hệ tiên quyết:');
        for (const rel of prereqs) {
          const fromP = placementsById.get(rel.fromPlacementId);
          const toP = placementsById.get(rel.toPlacementId);
          if (fromP?.ref.kind !== 'CANONICAL' || toP?.ref.kind !== 'CANONICAL') continue;
          const fromTitle = itemsById.get(fromP.ref.itemId)?.title;
          const toTitle = itemsById.get(toP.ref.itemId)?.title;
          if (fromTitle && toTitle) parts.push(`- ${fromTitle} là môn tiên quyết cần học trước ${toTitle}.`);
        }
      }
    }
  }

  return { text: parts.join('\n').slice(0, COMPANION_BOUNDS.textChars), sourceIds: publicItemIds };
}

export class CompanionContextResolver {
  constructor(private readonly dependencies: CompanionContextDependencies) {}

  async resolveCompanionContexts(actor: TaskActor, rawRefs: CompanionContextRef[], signal: AbortSignal): Promise<CompanionContextResolution> {
    if (!['learner', 'student'].includes(actor.userRole.toLowerCase())) throw new CompanionContextError('CONTEXT_UNAVAILABLE', 404);
    if (!Array.isArray(rawRefs) || rawRefs.length < 1 || rawRefs.length > 3) throw new CompanionContextError('INVALID_INPUT', 400);
    const refs = rawRefs.map((ref) => companionContextRefSchema.safeParse(ref));
    if (refs.some((result) => !result.success)) throw new CompanionContextError('INVALID_INPUT', 400);
    const normalized = refs.map((result) => result.data as CompanionContextRef);
    if (new Set(normalized.map((ref) => JSON.stringify(ref))).size !== normalized.length) throw new CompanionContextError('INVALID_INPUT', 400);

    const contexts: ResolvedCompanionContext[] = [];
    const rejected: CompanionContextResolution['rejected'] = [];
    for (const [index, ref] of normalized.entries()) {
      if (signal.aborted) throw signal.reason ?? new Error('Aborted');
      try {
        const context = await this.resolveOne(actor, ref, signal);
        if (context) contexts.push(context);
        else rejected.push({ index, reason: 'NOT_FOUND_OR_UNAVAILABLE' });
      } catch (error) {
        if (signal.aborted) throw error;
        rejected.push({ index, reason: error instanceof ServiceUnavailableException ? 'SOURCE_UNAVAILABLE' : 'NOT_FOUND_OR_UNAVAILABLE' });
      }
    }
    return companionContextResolutionSchema.parse({ contexts, rejected });
  }

  async buildCompanionContextProjection(actor: TaskActor, refs: CompanionContextRef[], expected: CompanionContextSnapshot[], signal: AbortSignal): Promise<CompanionContextProjection> {
    const resolved = await this.resolveCompanionContexts(actor, refs, signal);
    if (resolved.rejected.length || resolved.contexts.length !== refs.length) throw new CompanionContextError('CONTEXT_UNAVAILABLE', 409);
    if (expected.length !== refs.length || resolved.contexts.some((context, index) => {
      const snapshot = expected[index];
      return !snapshot || JSON.stringify(snapshot.ref) !== JSON.stringify(refs[index])
        || snapshot.contentHash !== context.freshness.contentHash
        || snapshot.roadmapRevision !== context.freshness.roadmapRevision;
    })) throw new CompanionContextError('CONTEXT_STALE', 409);
    if (resolved.contexts.some((context) => context.providerDisposition !== 'ELIGIBLE')) throw new CompanionContextError('PROVIDER_POLICY_REQUIRED', 403);
    const passages: CompanionKnowledgePassage[] = [];
    const snapshot = await waitForAbort(() => this.dependencies.catalog(signal), signal).catch(() => null);
    const catalogItems = snapshot?.dataset?.items ?? [];

    for (const ctx of resolved.contexts) {
      if (ctx.ref.kind === 'ITEM') {
        const itemId = ctx.ref.id;
        const view = await waitForAbort(() => this.dependencies.publicItem(itemId, signal), signal);
        if (view && publicItemIsCurrent(view, itemId)) {
          passages.push({
            refId: randomUUID(),
            target: { kind: 'ITEM', itemId },
            locator: 'item.summary',
            text: `${view.item.title}. ${view.item.summary || ''}`,
            contentHash: ctx.freshness.contentHash,
            retrievedAt: new Date().toISOString(),
            sourceIds: view.item.content.sourceIds.length ? view.item.content.sourceIds : [itemId],
            access: 'PUBLIC',
            providerUseEligible: true,
          });
        }
      } else if (ctx.ref.kind === 'PUBLIC_ROADMAP' || ctx.ref.kind === 'SKILL_ROADMAP') {
        const refId = 'id' in ctx.ref ? ctx.ref.id : undefined;
        const roadmap = refId ? snapshot?.dataset?.roadmaps?.find((r) => r.id === refId) : undefined;
        const text = roadmap ? formatPublicRoadmapPassage(roadmap, catalogItems) : `${ctx.title}. ${ctx.scope}`;
        passages.push({
          refId: randomUUID(),
          target: { kind: 'ITEM', itemId: (refId ?? 'roadmap').slice(0, 119) },
          locator: `${ctx.ref.kind.toLowerCase()}.summary`,
          text,
          contentHash: ctx.freshness.contentHash,
          retrievedAt: new Date().toISOString(),
          sourceIds: [(refId ?? 'roadmap').slice(0, 119)],
          access: 'PUBLIC',
          providerUseEligible: true,
        });
      } else if (ctx.ref.kind === 'MY_ROADMAP') {
        const refId = 'id' in ctx.ref ? ctx.ref.id : undefined;
        const view = refId ? await waitForAbort(() => this.dependencies.roadmaps.get(actor.userId, refId), signal).catch(() => null) : null;
        const projection = isRecord(view) ? formatPersonalRoadmapPassage(view as unknown as PersonalRoadmapView, catalogItems) : { text: '', sourceIds: [] };
        if (!projection.sourceIds.length) continue;
        passages.push({
          refId: randomUUID(),
          target: { kind: 'ITEM', itemId: projection.sourceIds[0]! },
          locator: 'my_roadmap.summary',
          text: projection.text,
          contentHash: ctx.freshness.contentHash,
          retrievedAt: new Date().toISOString(),
          sourceIds: projection.sourceIds,
          access: 'PUBLIC',
          providerUseEligible: true,
        });
      } else {
        const contextId = `${ctx.ref.courseId}:${ctx.ref.lessonId}`;
        passages.push({
          refId: randomUUID(),
          target: { kind: 'ITEM', itemId: contextId.slice(0, 119) },
          locator: `${ctx.ref.kind.toLowerCase()}.summary`,
          text: `${ctx.title}. ${ctx.scope}`,
          contentHash: ctx.freshness.contentHash,
          retrievedAt: new Date().toISOString(),
          sourceIds: [contextId.slice(0, 119)],
          access: 'PUBLIC',
          providerUseEligible: true,
        });
      }
    }
    const lineage: CompanionContextLineage[] = resolved.contexts.map((ctx) => ({
      ref: ctx.ref,
      contentHash: ctx.freshness.contentHash,
      roadmapRevision: ctx.freshness.roadmapRevision,
      policyVersion: AI_POLICY.companion.policyVersion,
    }));
    return { passages: passages.slice(0, COMPANION_BOUNDS.passages), lineage, relatedResources: [] };
  }

  async revalidateCompanionLineage(actor: TaskActor, lineage: CompanionContextLineage[], signal: AbortSignal): Promise<boolean> {
    if (!lineage.length || lineage.length > COMPANION_BOUNDS.supportingCards
      || lineage.some((entry) => entry.policyVersion !== AI_POLICY.companion.policyVersion)) return false;
    const resolved = await this.resolveCompanionContexts(actor, lineage.map((entry) => entry.ref), signal);
    if (resolved.rejected.length || resolved.contexts.length !== lineage.length) return false;
    return lineage.every((entry, index) => {
      const current = resolved.contexts[index];
      return current?.providerDisposition === 'ELIGIBLE' && current.freshness.contentHash === entry.contentHash
        && current.freshness.roadmapRevision === entry.roadmapRevision;
    });
  }

  private async resolveOne(actor: TaskActor, ref: CompanionContextRef, signal: AbortSignal): Promise<ResolvedCompanionContext | null> {
    if (ref.kind === 'MY_ROADMAP') return this.resolveRoadmap(actor, ref, signal);
    if (ref.kind === 'LESSON') return this.resolveLesson(actor, ref, signal);
    const snapshot = await waitForAbort(() => this.dependencies.catalog(signal), signal);
    if (ref.kind === 'PUBLIC_ROADMAP') {
      const roadmap = snapshot.dataset.roadmaps.find((candidate) => candidate.kind === 'ROLE_BASED'
        && candidate.id === ref.id && PUBLIC_STATUSES.has(candidate.status));
      if (!roadmap) return null;
      const visible = { id: roadmap.id, slug: roadmap.slug, title: roadmap.title, description: roadmap.description, scope: roadmap.scope };
      return eligibleContext(ref, roadmap.title, safeScope(roadmap.description), hash(visible),
        source(roadmap.id, 'ROADMAP', 'published Role roadmap metadata'), ['private placements', 'external URLs']);
    }
    if (ref.kind === 'SKILL_ROADMAP') {
      const roadmap = snapshot.dataset.roadmaps.find((candidate) => candidate.kind === 'SKILL_BASED'
        && candidate.id === ref.id && PUBLIC_STATUSES.has(candidate.status));
      if (!roadmap) return null;
      const visible = { id: roadmap.id, title: roadmap.title, description: roadmap.description, scope: roadmap.scope };
      return eligibleContext(ref, roadmap.title, safeScope(roadmap.description), hash(visible),
        source(roadmap.id, 'SKILL', 'published Skill roadmap metadata'), ['private placements', 'external URLs']);
    }
    const item = snapshot.dataset.items.find((candidate) => candidate.id === ref.id);
    const published = snapshot.dataset.roadmaps.some((roadmap) => PUBLIC_STATUSES.has(roadmap.status)
      && roadmap.placements.some((placement) => placement.itemId === ref.id));
    if (!item || !published) return null;
    const view = await waitForAbort(() => this.dependencies.publicItem(ref.id, signal), signal);
    if (!publicItemIsCurrent(view, ref.id)) return null;
    const itemHash = hash({ item: view.item, published: true });
    return eligibleContext(ref, view.item.title, safeScope(view.item.summary), itemHash,
      source(ref.id, 'ITEM', 'published Item metadata'), ['private placements', 'external URLs']);
  }

  private async resolveRoadmap(actor: TaskActor, ref: Extract<CompanionContextRef, { kind: 'MY_ROADMAP' }>, signal: AbortSignal) {
    const view = await waitForAbort(() => this.dependencies.roadmaps.get(actor.userId, ref.id), signal);
    if (!isRecord(view) || view.id !== ref.id || view.status !== 'ACTIVE' || !isRecord(view.document)
      || !Array.isArray(view.document.placements)) return null;
    const canonicalItemIds = view.document.placements.flatMap((placement: unknown) => isRecord(placement) && isRecord(placement.ref)
      && placement.ref.kind === 'CANONICAL' && typeof placement.ref.itemId === 'string' ? [placement.ref.itemId] : []);
    const visible = { id: view.id, revision: view.revision, canonicalItemIds };
    const result = eligibleContext(ref, String(view.title), `Personal roadmap with ${canonicalItemIds.length} canonical placements; private content is omitted.`,
      hash(visible), source(ref.id, 'ROADMAP', 'owner roadmap structure'), LOCAL_OMISSIONS);
    result.freshness.roadmapRevision = Number(view.revision);
    return result;
  }

  private async resolveLesson(actor: TaskActor, ref: LessonRef, signal: AbortSignal): Promise<ResolvedCompanionContext | null> {
    if (!this.dependencies.resolveLesson) return null;
    const lesson = await waitForAbort(() => this.dependencies.resolveLesson!(actor, ref, signal), signal);
    if (!lesson) return null;
    const visible = { courseId: lesson.courseId, courseVersionId: lesson.courseVersionId, lessonVersionId: lesson.lessonVersionId,
      stableLessonKey: lesson.stableLessonKey, title: lesson.title, kind: lesson.kind, contentHash: lesson.contentHash };
    const disposition = lesson.providerUse?.eligible ? eligibleContext : localOnly;
    const result = disposition(ref, lesson.title, `${lesson.kind} lesson in the learner's pinned course version.`, hash(visible),
      source(lesson.lessonVersionId, 'LESSON', 'pinned lesson metadata'), ['enrollment details', 'lesson content', 'transcript']);
    return result;
  }
}
