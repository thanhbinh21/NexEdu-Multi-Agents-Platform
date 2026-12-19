import { createHash, randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  AI_PROFILE_V2_KEYS,
  aiAnalysisOptionLabelsV1Schema,
  aiAnalysisRecommendationV1Schema,
  aiCriterionArtifactViewV1Schema,
  aiUnifiedHistoryPageV1Schema, aiUnifiedListQueryV1Schema, aiUnifiedTaskPageV1Schema, aiUnifiedArtifactViewV1Schema,
  aiUnifiedDeleteV1Schema, aiLearnerPreferenceConfirmV1Schema, aiLearnerPreferenceForgetV1Schema, aiLearnerPreferenceViewV1Schema,
  aiProfileBatchSaveV2Schema, aiProfileViewV2Schema,
  AI_UNIFIED_LIMITS, type AiDisplaySourceV1, type AiProfileFieldKeyV2, type AiProfileFieldViewV2,
  type AiUnifiedHistoryRefV1, type AiUnifiedTaskRefV1,
  type RoadmapDataset,
} from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import { activeLearnerMemoryWhere } from './conversation-memory.js';
import { memorySourceSelect, projectStudyMemoryObservations } from './study-memory.js';
import { operatorAdmissionLock, operatorError, type TaskActor } from '../learning-operator/operator-task.service.js';
import { mapDisplayLimitations } from '../learning-research/knowledge-analyst.js';
import { APPROVED_PUBLISHERS } from '../learning-research/publisher-manifest.js';
import { getPublicRoadmapCatalog } from './course-roadmap.source.js';
import type { UnifiedCompanionService } from './unified-companion.service.js';
import type { ChildTaskService } from '../agent-core/child-task.service.js';

type Query = { cursor?: string; limit?: number; conversationId?: string; kind?: string; status?: string; includeActivity?: boolean };
type Position = { ownerHash: string; scopeHash: string; time: string; id: string; kind: string };
const safeStatus = (value: string): AiUnifiedHistoryRefV1['status'] => {
  if (['ACTIVE', 'QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN', 'STALE', 'EXPIRED', 'AVAILABLE', 'REVOKED', 'DELETED'].includes(value)) return value as AiUnifiedHistoryRefV1['status'];
  return ['PARTIAL', 'JOINED'].includes(value) ? 'COMPLETED'
    : ['PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING', 'CLAIMED', 'APPLY_QUEUED'].includes(value) ? 'RUNNING' : 'ACTIVE';
};
const safeTaskStatus = (value: string): AiUnifiedTaskRefV1['status'] => {
  if (['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN', 'STALE', 'EXPIRED'].includes(value)) {
    return value as AiUnifiedTaskRefV1['status'];
  }
  if (['ACTIVE', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING', 'CLAIMED', 'APPLY_QUEUED', 'WAITING_INPUT', 'DRAFT'].includes(value)) {
    return 'RUNNING';
  }
  if (value === 'WAITING_CONFIRMATION') return 'QUEUED';
  if (value === 'REVOKED') return 'STALE';
  return 'UNKNOWN';
};

const GREETING_ONLY_RE = /^(?:xin\s+chào|chào(?:\s+(?:bạn|ai|trợ\s+lý))?|hello|hi|hey|cảm\s+ơn(?:\s+bạn)?|thanks?|thank\s+you|tạm\s+biệt|bye|good\s+(?:morning|afternoon|evening))[\s!.,?]*$/iu;

function cleanText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/^\/create-roadmap\s*/iu, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function deriveConversationTitle(row: { workingState?: unknown; turns?: Array<{ input?: unknown }>; payloadExpiresAt?: Date; tombstonedAt?: Date | null }, now: Date): string {
  if (row.tombstonedAt || (row.payloadExpiresAt && row.payloadExpiresAt <= now)) return 'Hội thoại đã hết hạn';
  const working = row.workingState as { roadmapWorkflow?: { activeGoal?: unknown }; currentGoal?: unknown } | null | undefined;
  const workflowGoal = cleanText(working?.roadmapWorkflow?.activeGoal);
  if (workflowGoal && !GREETING_ONLY_RE.test(workflowGoal)) return truncateText(`Lộ trình · ${workflowGoal}`, 120);
  const meaningfulTurn = (row.turns ?? [])
    .map(t => cleanText((t.input as { text?: unknown; goal?: unknown } | null)?.text ?? (t.input as { goal?: unknown } | null)?.goal))
    .find(txt => txt.length > 0 && !GREETING_ONLY_RE.test(txt));
  if (meaningfulTurn) return truncateText(meaningfulTurn, 120);
  const currentGoal = cleanText(working?.currentGoal);
  if (currentGoal && !GREETING_ONLY_RE.test(currentGoal)) return truncateText(currentGoal, 120);
  return 'Hội thoại mới';
}

function isTransientAvailabilityError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: unknown; status?: unknown; statusCode?: unknown; name?: unknown; message?: unknown };
  if (e.code === 'UNAVAILABLE' || e.status === 503 || e.statusCode === 503) return true;
  if (e.name === 'AbortError' || e.name === 'TimeoutError') return true;
  const msg = typeof e.message === 'string' ? e.message : '';
  return /\b(?:timeout|timed out|ECONNREFUSED|ECONNRESET|ENOTFOUND|network|503|service unavailable)\b/iu.test(msg);
}

export function formatCatalogDisplaySources(
  sourceRefs: unknown,
  dataset?: Pick<RoadmapDataset, 'roadmaps' | 'items'>,
): { sources: AiDisplaySourceV1[]; unavailable: boolean } {
  if (!Array.isArray(sourceRefs)) return { sources: [], unavailable: false };
  const itemById = new Map((dataset?.items ?? []).map(item => [item.id, item]));
  const roadmapById = new Map((dataset?.roadmaps ?? []).map(r => [r.id, r]));
  const publisherByKey = new Map(APPROVED_PUBLISHERS.map(p => [p.publisherKey, p]));
  const out: AiDisplaySourceV1[] = [];
  const groupedByIdentity = new Map<string, { index: number; sections: string[]; aliasRefIds: string[] }>();
  let unavailable = false;
  const pushOrGroup = (identityKey: string, entry: AiDisplaySourceV1) => {
    const existing = groupedByIdentity.get(identityKey);
    if (!existing) {
      groupedByIdentity.set(identityKey, {
        index: out.length,
        sections: [entry.sectionLabel],
        aliasRefIds: [entry.refId],
      });
      out.push(entry);
      return;
    }
    if (!existing.aliasRefIds.includes(entry.refId)) {
      existing.aliasRefIds.push(entry.refId);
    }
    if (entry.sectionLabel && !existing.sections.includes(entry.sectionLabel)) {
      existing.sections.push(entry.sectionLabel);
    }
    const target = out[existing.index]!;
    out[existing.index] = {
      ...target,
      sectionLabel: truncateText(existing.sections.join(', '), 200),
      ...(existing.aliasRefIds.length > 1 ? { aliasRefIds: [...existing.aliasRefIds].slice(0, 24) } : {}),
    };
  };
  for (const raw of sourceRefs) {
    if (!raw || typeof raw !== 'object') continue;
    const ref = raw as {
      refId?: unknown; sourceOwner?: unknown; entityId?: unknown; sectionLocator?: unknown;
      normalizedUrl?: unknown; publisherKey?: unknown; contentFingerprint?: unknown;
      courseVersionId?: unknown; lessonVersionId?: unknown;
    };
    if (typeof ref.refId !== 'string' || !ref.refId) continue;
    const fingerprint = typeof ref.contentFingerprint === 'string' ? ref.contentFingerprint : '';
    if (ref.sourceOwner === 'EXTERNAL') {
      const url = typeof ref.normalizedUrl === 'string' ? ref.normalizedUrl : undefined;
      const pubKey = typeof ref.publisherKey === 'string' ? ref.publisherKey : '';
      const publisher = publisherByKey.get(pubKey);
      const pubLabel = publisher ? [publisher.label, publisher.attribution].filter(Boolean).join(' · ') : (pubKey || 'Tài liệu tham khảo');
      const identityKey = `EXTERNAL:${url ?? (typeof ref.entityId === 'string' ? ref.entityId : ref.refId)}:${fingerprint}`;
      pushOrGroup(identityKey, {
        refId: ref.refId,
        label: truncateText(pubLabel, 200),
        sectionLabel: truncateText(publisher?.licenseUrl ?? url ?? (typeof ref.sectionLocator === 'string' ? ref.sectionLocator : 'Tài liệu ngoài'), 200),
        ...(url ? { href: url.slice(0, 1_000) } : {}),
        kind: 'EXTERNAL_DOC',
      });
      continue;
    }
    const entityId = typeof ref.entityId === 'string' ? ref.entityId : '';
    const versionScope = `${typeof ref.courseVersionId === 'string' ? ref.courseVersionId : ''}:${typeof ref.lessonVersionId === 'string' ? ref.lessonVersionId : ''}`;
    const roadmap = roadmapById.get(entityId);
    if (roadmap) {
      const identityKey = `ROADMAP:${entityId}:${fingerprint}:${versionScope}`;
      pushOrGroup(identityKey, {
        refId: ref.refId,
        label: truncateText(roadmap.title, 200),
        sectionLabel: 'Tổng quan lộ trình',
        href: `/roadmaps/${encodeURIComponent(roadmap.slug)}`,
        kind: roadmap.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP',
      });
      continue;
    }
    const item = itemById.get(entityId);
    const sourceRoadmap = item && dataset?.roadmaps
      .filter((candidate) => ['SUPPORTED', 'PREVIEW'].includes(candidate.status)
        && candidate.placements.some((placement) => placement.itemId === entityId))
      .sort((a, b) => Number(b.status === 'SUPPORTED') - Number(a.status === 'SUPPORTED')
        || a.slug.localeCompare(b.slug))[0];
    const locator = typeof ref.sectionLocator === 'string' ? ref.sectionLocator : '';
    const knownSectionLabel = locator.startsWith('coreIdea:')
      ? 'Ý tưởng cốt lõi'
      : locator === 'item.scope'
        ? 'Phạm vi'
        : locator === 'item.summary'
          ? 'Tóm tắt mục học'
          : locator.startsWith('example:')
            ? 'Ví dụ'
            : ['public_roadmap.summary', 'public_roadmap.relations', 'public_roadmap.overview'].includes(locator)
              ? 'Tổng quan lộ trình'
              : ['skill_roadmap.summary', 'skill_roadmap.relations', 'skill_roadmap.overview'].includes(locator)
                ? 'Tổng quan lộ trình kỹ năng'
                : undefined;
    if (!item || !knownSectionLabel) unavailable = true;
    const identityKey = item
      ? `ITEM:${entityId}:${fingerprint}:${versionScope}`
      : `UNRESOLVED:${ref.refId}`;
    pushOrGroup(identityKey, {
      refId: ref.refId,
      label: truncateText(item?.title ?? 'Nguồn học NexEdu', 200),
      sectionLabel: knownSectionLabel ?? 'Nguồn chưa xác minh',
      ...(sourceRoadmap ? { href: `/roadmaps/${encodeURIComponent(sourceRoadmap.slug)}/items/${encodeURIComponent(entityId)}` } : {}),
      kind: item ? 'CATALOG_ITEM' : 'OTHER',
    });
  }
  return { sources: out.slice(0, 24), unavailable };
}

export class UnifiedWorkspaceService {
  constructor(private readonly runtime: UnifiedCompanionService, private readonly children?: ChildTaskService) {}

  async history(actor: TaskActor, raw: Query) {
    await this.runtime.options.assertActive(actor);
    const query = aiUnifiedListQueryV1Schema.parse({ schemaVersion: 1, ...raw });
    const limit = query.limit ?? 25;
    const now = new Date();
    const ownerHash = serviceBodyHash(actor.userId);
    const scopeHash = serviceBodyHash({ conversationId: query.conversationId, kind: query.kind, status: query.status, includeActivity: query.includeActivity });
    let position: Position | undefined;
    if (query.cursor) {
      try {
        position = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'));
        if (!position || position.ownerHash !== ownerHash || position.scopeHash !== scopeHash || !Number.isFinite(Date.parse(position.time))
          || !/^[a-f0-9-]{36}$/u.test(position.id)) throw Error();
      } catch { throw operatorError('INVALID_INPUT', 400); }
    }
    const where = { ownerId: actor.userId, ...(position ? { OR: [{ acceptedAt: { lt: new Date(position.time) } },
      { acceptedAt: new Date(position.time), id: { lte: position.id } }] } : {}) };
    const options = { where, orderBy: [{ acceptedAt: 'desc' as const }, { id: 'desc' as const }], take: limit + 1 };
    const db = this.runtime.prisma;
    const unifiedOptions = { where: { ownerId: actor.userId,
      ...(query.conversationId ? { conversationId: query.conversationId } : {}), ...(query.status ? { status: query.status } : {}),
      metadataExpiresAt: { gt: now }, ...(position ? { OR: [{ createdAt: { lt: new Date(position.time) } },
        { createdAt: new Date(position.time), id: { lte: position.id } }] } : {}) },
      orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }], take: limit + 1 };
    const [conversations, research, operators, sessionsRaw, artifactsRaw, childrenRaw, deletedConversations] = await Promise.all([
      !query.kind || query.kind === 'CONVERSATION' ? db.learningCompanionConversation.findMany({ ...options,
        ...(query.kind === 'CONVERSATION' ? { orderBy: [{ updatedAt: 'desc' as const }, { id: 'desc' as const }] } : {}),
        where: { ...where, ...(query.conversationId ? { id: query.conversationId } : {}),
          ...(query.kind === 'CONVERSATION' && position ? { OR: [{ updatedAt: { lt: new Date(position.time) } },
            { updatedAt: new Date(position.time), id: { lte: position.id } }] } : {}),
          status: query.status ? query.status : { not: 'DELETED' }, metadataExpiresAt: { gt: now } },
        select: {
          id: true, revision: true, status: true, acceptedAt: true, updatedAt: true, payloadExpiresAt: true, workingState: true,
          turns: { where: { status: { in: ['COMPLETED', 'RUNNING', 'QUEUED'] }, payloadExpiresAt: { gt: now } },
            orderBy: { sequence: 'asc' }, take: 5, select: { input: true } },
        } }) : [],
      query.kind === 'LEGACY_RESEARCH' ? db.researchTask.findMany({ ...options,
        where: { ...where, ...(query.conversationId ? { conversationId: query.conversationId } : {}),
          ...(query.status ? { status: query.status } : {}), metadataExpiresAt: { gt: now } },
        select: { id: true, conversationId: true, revision: true, status: true, acceptedAt: true } }) : [],
      !query.kind || query.kind === 'LEGACY_OPERATOR' ? db.learningOperatorTask.findMany({ ...options,
        where: { ...where, ...(query.status ? { status: query.status } : {}), metadataExpiresAt: { gt: now } },
        select: { id: true, taskRevision: true, status: true, acceptedAt: true, updatedAt: true, payload: true, expiresAt: true } }) : [],
      !query.kind || query.kind === 'STUDY_SESSION' ? db.aiStudySession.findMany({ ...unifiedOptions,
        select: { id: true, conversationId: true, revision: true, status: true, goal: true, createdAt: true, updatedAt: true, payloadExpiresAt: true, tombstonedAt: true } }) : [],
      !query.kind || query.kind === 'ARTIFACT' ? db.aiUnifiedArtifact.findMany({ ...unifiedOptions,
        where: { ...unifiedOptions.where, status: query.status ? query.status : { not: 'DELETED' } },
        select: { id: true, conversationId: true, childTaskId: true, revision: true, status: true, kind: true, payload: true, createdAt: true, payloadExpiresAt: true, tombstonedAt: true } }) : [],
      !query.kind || query.kind === 'CHILD_TASK' ? db.aiChildTask.findMany({ ...unifiedOptions,
        select: { id: true, conversationId: true, revision: true, status: true, kind: true, createdAt: true, updatedAt: true, payloadExpiresAt: true, tombstonedAt: true } }) : [],
      typeof db.learningCompanionConversation?.findMany === 'function'
        ? db.learningCompanionConversation.findMany({
            where: { ownerId: actor.userId, status: 'DELETED' },
            select: { id: true, status: true },
          })
        : Promise.resolve([]),
    ]);
    const deletedConvIds = new Set(
      (deletedConversations as Array<{ id: string; status?: string }>)
        .filter((c) => c.status === 'DELETED')
        .map((c) => c.id),
    );
    const sessions = (sessionsRaw as Array<any>).filter(row => !deletedConvIds.has(row.conversationId));
    const artifacts = (artifactsRaw as Array<any>).filter(row => !deletedConvIds.has(row.conversationId));
    const children = (childrenRaw as Array<any>).filter(row => !deletedConvIds.has(row.conversationId));
    const convTitleById = new Map<string, string>();
    const activityByConversation = new Map<string, { schemaVersion: 1; state: 'IDLE' | 'QUEUED' | 'RUNNING' | 'UNKNOWN'; activeCount: number; observedAt: string }>();
    if (query.kind === 'CONVERSATION' && query.includeActivity) {
      const conversationIds = conversations.map((row: any) => row.id).filter((id: string) => !deletedConvIds.has(id));
      for (const id of conversationIds) activityByConversation.set(id, {
        schemaVersion: 1, state: 'IDLE', activeCount: 0, observedAt: now.toISOString(),
      });
      if (conversationIds.length) {
        const activityWhere = { ownerId: actor.userId, conversationId: { in: conversationIds }, status: { in: ['QUEUED', 'RUNNING'] } };
        const [turnsRaw, activityChildrenRaw, pendingSessionsRaw] = await Promise.all([
          db.learningCompanionTurn.findMany({
            where: { ...activityWhere, metadataExpiresAt: { gt: now } },
            select: { id: true, conversationId: true, status: true, leaseUntil: true, payloadExpiresAt: true },
          }),
          db.aiChildTask.findMany({
            where: { ...activityWhere, metadataExpiresAt: { gt: now }, tombstonedAt: null },
            select: { id: true, conversationId: true, status: true, leaseUntil: true, deadlineAt: true, payloadExpiresAt: true },
          }),
          db.aiStudySession.findMany({
            where: { ownerId: actor.userId, conversationId: { in: conversationIds }, status: 'ACTIVE', pendingTurnId: { not: null },
              metadataExpiresAt: { gt: now }, tombstonedAt: null },
            select: { conversationId: true, pendingTurnId: true },
          }),
        ]);
        const activity = new Map<string, { ids: Set<string>; running: boolean; queued: boolean; unknown: boolean }>();
        const addActivity = (conversationId: string, id: string, status: 'QUEUED' | 'RUNNING' | null, unknown = false) => {
          const summary = activity.get(conversationId) ?? { ids: new Set<string>(), running: false, queued: false, unknown: false };
          summary.ids.add(id);
          summary.running ||= status === 'RUNNING';
          summary.queued ||= status === 'QUEUED';
          summary.unknown ||= unknown || status === null;
          activity.set(conversationId, summary);
        };
        const activeTurns = new Map<string, { conversationId: string; status: 'QUEUED' | 'RUNNING' }>();
        for (const row of turnsRaw as Array<any>) {
          const status = row.status as 'QUEUED' | 'RUNNING';
          const stale = row.payloadExpiresAt <= now || Boolean(status === 'RUNNING' && row.leaseUntil && row.leaseUntil <= now);
          activeTurns.set(row.id, { conversationId: row.conversationId, status });
          addActivity(row.conversationId, `turn:${row.id}`, stale ? null : status, stale);
        }
        for (const row of pendingSessionsRaw as Array<any>) {
          if (!activeTurns.has(row.pendingTurnId)) addActivity(row.conversationId, `turn:${row.pendingTurnId}`, null);
        }
        for (const row of activityChildrenRaw as Array<any>) {
          const status = row.status as 'QUEUED' | 'RUNNING';
          const stale = row.payloadExpiresAt <= now || row.deadlineAt <= now
            || Boolean(status === 'RUNNING' && row.leaseUntil && row.leaseUntil <= now);
          addActivity(row.conversationId, `child:${row.id}`, stale ? null : status, stale);
        }
        for (const [conversationId, summary] of activity) {
          activityByConversation.set(conversationId, {
            schemaVersion: 1,
            state: summary.running ? 'RUNNING' : summary.queued ? 'QUEUED' : summary.unknown ? 'UNKNOWN' : 'IDLE',
            activeCount: summary.ids.size,
            observedAt: now.toISOString(),
          });
        }
      }
    }
    const conversationItems: AiUnifiedHistoryRefV1[] = conversations.map((row: any) => {
      const title = deriveConversationTitle(row, now);
      convTitleById.set(row.id, title);
      const createdAt = row.acceptedAt.toISOString();
      const updatedAt = (row.updatedAt ?? row.acceptedAt).toISOString();
      return {
        schemaVersion: 1 as const,
        id: row.id,
        conversationId: row.id,
        revision: row.revision,
        kind: 'CONVERSATION' as const,
        status: safeStatus(row.status),
        createdAt,
        updatedAt,
        activityAt: updatedAt,
        title,
        conversationTitle: title,
        allowedActions: ['OPEN'],
        openTarget: { kind: 'CONVERSATION', conversationId: row.id },
        ...(activityByConversation.has(row.id) ? { activity: activityByConversation.get(row.id) } : {}),
      };
    });
    const items: AiUnifiedHistoryRefV1[] = [
      ...conversationItems,
      ...research.map((row: any) => ({
        schemaVersion: 1 as const,
        id: row.id,
        ...(row.conversationId ? { conversationId: row.conversationId } : {}),
        revision: row.revision,
        kind: 'LEGACY_RESEARCH' as const,
        status: safeStatus(row.status),
        createdAt: row.acceptedAt.toISOString(),
        activityAt: row.acceptedAt.toISOString(),
        title: 'Báo cáo nghiên cứu cũ',
        allowedActions: ['OPEN'] as Array<'OPEN'>,
        openTarget: { kind: 'LEGACY_RESEARCH_ARCHIVE' as const, taskId: row.id },
      })),
      ...(!query.conversationId ? operators.map((row: any) => {
        const expired = Boolean(row.expiresAt && row.expiresAt <= now);
        const goal = !expired ? cleanText((row.payload as { goal?: unknown } | null)?.goal) : '';
        const title = goal ? truncateText(`Lộ trình · ${goal}`, 120) : (expired ? 'Yêu cầu lộ trình đã hết hạn' : 'Yêu cầu lộ trình');
        const createdAt = row.acceptedAt.toISOString();
        const updatedAt = (row.updatedAt ?? row.acceptedAt).toISOString();
        const originConvId = (row.payload as { origin?: { conversationId?: unknown } } | null)?.origin?.conversationId;
        const openTarget = typeof originConvId === 'string' && /^[a-f0-9-]{36}$/u.test(originConvId)
          ? { kind: 'WORKFLOW' as const, conversationId: originConvId, taskId: row.id }
          : { kind: 'LEGACY_OPERATOR_ARCHIVE' as const, taskId: row.id };
        return {
          schemaVersion: 1 as const,
          id: row.id,
          revision: row.taskRevision,
          kind: 'LEGACY_OPERATOR' as const,
          status: safeStatus(row.status),
          createdAt,
          updatedAt,
          activityAt: updatedAt,
          title,
          ...(goal ? { goalSummary: truncateText(goal, 240) } : {}),
          workflowTaskId: row.id,
          allowedActions: ['OPEN'] as Array<'OPEN'>,
          openTarget,
        };
      }) : []),
      ...sessions.map((row: any) => {
        const terminalEnded = ['CANCELLED', 'REVOKED'].includes(row.status);
        const expired = row.status !== 'COMPLETED' && !terminalEnded && (row.status === 'EXPIRED' || Boolean(row.payloadExpiresAt && row.payloadExpiresAt <= now));
        const goal = !expired ? cleanText(row.goal) : '';
        const title = goal ? truncateText(`Ôn tập · ${goal}`, 120) : (expired ? 'Phiên ôn tập đã hết hạn' : 'Phiên ôn tập');
        const createdAt = row.createdAt.toISOString();
        const updatedAt = (row.updatedAt ?? row.createdAt).toISOString();
        return {
          schemaVersion: 1 as const,
          id: row.id,
          conversationId: row.conversationId,
          revision: row.revision,
          kind: 'STUDY_SESSION' as const,
          status: safeStatus(row.status),
          createdAt,
          updatedAt,
          activityAt: updatedAt,
          title,
          ...(goal ? { goalSummary: truncateText(goal, 240) } : {}),
          ...(convTitleById.get(row.conversationId) ? { conversationTitle: convTitleById.get(row.conversationId) } : {}),
          sessionId: row.id,
          allowedActions: ['OPEN'] as Array<'OPEN'>,
          openTarget: { kind: 'SESSION' as const, conversationId: row.conversationId, sessionId: row.id },
        };
      }),
      ...artifacts.map((row: any) => {
        const expired = Boolean(row.tombstonedAt) || (row.payloadExpiresAt && row.payloadExpiresAt <= now) || row.status !== 'AVAILABLE';
        const payload = !expired ? (row.payload as { title?: unknown; summary?: unknown } | null) : null;
        const rawTitle = cleanText(payload?.title);
        const rawSummary = cleanText(payload?.summary);
        const title = rawTitle ? truncateText(`Phân tích · ${rawTitle}`, 120) : (expired ? 'Kết quả không còn khả dụng' : 'Kết quả phân tích');
        const createdAt = row.createdAt.toISOString();
        return {
          schemaVersion: 1 as const,
          id: row.id,
          conversationId: row.conversationId,
          revision: row.revision,
          kind: 'ARTIFACT' as const,
          status: safeStatus(row.status),
          createdAt,
          updatedAt: createdAt,
          activityAt: createdAt,
          title,
          ...(rawSummary ? { goalSummary: truncateText(rawSummary, 240) } : {}),
          ...(convTitleById.get(row.conversationId) ? { conversationTitle: convTitleById.get(row.conversationId) } : {}),
          artifactId: row.id,
          allowedActions: (expired ? ['OPEN'] : ['OPEN', 'DELETE']) as Array<'OPEN' | 'DELETE'>,
          openTarget: { kind: 'ARTIFACT' as const, conversationId: row.conversationId, artifactId: row.id },
        };
      }),
      ...children
        .filter((row: any) => {
          if (query.kind === 'CHILD_TASK') return true;
          if (row.kind === 'STUDY_COACH' && sessions.some((s: any) => s.conversationId === row.conversationId)) {
            return false;
          }
          if (row.kind === 'KNOWLEDGE_ANALYST' && row.status === 'COMPLETED' && artifacts.some((a: any) => a.childTaskId === row.id)) {
            return false;
          }
          return true;
        })
        .map((row: any) => {
        const expired = Boolean(row.tombstonedAt) || (row.payloadExpiresAt && row.payloadExpiresAt <= now);
        const createdAt = row.createdAt.toISOString();
        const updatedAt = (row.updatedAt ?? row.createdAt).toISOString();
        return {
          schemaVersion: 1 as const,
          id: row.id,
          conversationId: row.conversationId,
          revision: row.revision,
          kind: 'CHILD_TASK' as const,
          status: safeStatus(row.status),
          createdAt,
          updatedAt,
          activityAt: updatedAt,
          title: expired ? 'Tác vụ đã hết hạn' : (row.kind === 'STUDY_COACH' ? 'Ôn tập · Trợ lý học tập' : 'Phân tích kiến thức'),
          ...(convTitleById.get(row.conversationId) ? { conversationTitle: convTitleById.get(row.conversationId) } : {}),
          allowedActions: ['OPEN'] as Array<'OPEN'>,
          openTarget: { kind: 'JOB' as const, conversationId: row.conversationId, jobId: row.id },
        };
      }),
    ];
    const key = (row: AiUnifiedHistoryRefV1) => `${row.activityAt ?? row.createdAt}:${row.id}:${row.kind}`;
    const sorted = items.filter(row => !position || key(row) < `${position.time}:${position.id}:${position.kind}`)
      .sort((a, b) => key(b).localeCompare(key(a)));
    const page = sorted.slice(0, limit);
    const last = page.at(-1);
    return aiUnifiedHistoryPageV1Schema.parse({ schemaVersion: 1, items: page,
      nextCursor: sorted.length > limit && last
        ? Buffer.from(JSON.stringify({ ownerHash, scopeHash, time: last.activityAt ?? last.createdAt, id: last.id, kind: last.kind })).toString('base64url')
        : null });
  }

  async tasks(actor: TaskActor, raw: Query) {
    await this.runtime.options.assertActive(actor);
    const query = aiUnifiedListQueryV1Schema.parse({ schemaVersion: 1, ...raw });
    const limit = query.limit ?? 25;
    const now = new Date();
    const scope = serviceBodyHash({ owner: actor.userId, conversation: query.conversationId, status: query.status });
    let after: { id: string; time: string } | undefined;
    if (query.cursor) {
      try {
        const decoded = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'));
        if (decoded.scope !== scope || !/^[a-f0-9-]{36}$/u.test(decoded.id) || !Number.isFinite(Date.parse(decoded.time))) throw Error();
        after = decoded;
      } catch { throw operatorError('INVALID_INPUT', 400); }
    }
    const db = this.runtime.prisma;
    const childWhere = { ownerId: actor.userId,
      ...(query.conversationId ? { conversationId: query.conversationId } : {}),
      ...(query.status ? { status: query.status } : {}),
      metadataExpiresAt: { gt: now } };
    const deletedConvs = typeof db.learningCompanionConversation?.findMany === 'function'
      ? await db.learningCompanionConversation.findMany({
          where: { ownerId: actor.userId, status: 'DELETED' },
          select: { id: true, status: true },
        })
      : [];
    const deletedConvIds = new Set(
      (deletedConvs as Array<{ id: string; status?: string }>)
        .filter((c) => c.status === 'DELETED')
        .map((c) => c.id),
    );
    const [childRowsRaw, sessionRowsRaw, operatorRows] = await Promise.all([
      db.aiChildTask.findMany({
        where: {
          ...childWhere,
          ...(after ? { OR: [{ createdAt: { lt: new Date(after.time) } }, { createdAt: new Date(after.time), id: { lt: after.id } }] } : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        include: {
          artifacts: { where: { status: 'AVAILABLE', tombstonedAt: null, payloadExpiresAt: { gt: now } }, select: { id: true, payload: true }, take: 1 },
        },
      }),
      typeof db.aiStudySession?.findMany === 'function'
        ? db.aiStudySession.findMany({
            where: { ownerId: actor.userId, ...(query.conversationId ? { conversationId: query.conversationId } : {}), metadataExpiresAt: { gt: now } },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: limit + 1,
            select: { id: true, conversationId: true, revision: true, status: true, goal: true, createdAt: true, updatedAt: true, payloadExpiresAt: true, tombstonedAt: true },
          })
        : Promise.resolve([]),
      typeof db.learningOperatorTask?.findMany === 'function'
        ? db.learningOperatorTask.findMany({
            where: { ownerId: actor.userId, metadataExpiresAt: { gt: now } },
            orderBy: [{ acceptedAt: 'desc' }, { id: 'desc' }],
            take: limit + 1,
            select: { id: true, taskRevision: true, status: true, payload: true, acceptedAt: true, updatedAt: true, expiresAt: true },
          })
        : Promise.resolve([]),
    ]);
    const childRows = (childRowsRaw as Array<any>).filter(row => !deletedConvIds.has(row.conversationId));
    const sessionRows = (sessionRowsRaw as Array<any>).filter(row => !deletedConvIds.has(row.conversationId));

    const studySessionConvIds = new Set(sessionRows.map((s: any) => s.conversationId));
    const projected: AiUnifiedTaskRefV1[] = [];

    for (const row of childRows as Array<any>) {
      if (row.kind === 'STUDY_COACH' && studySessionConvIds.has(row.conversationId)) {
        // Dedupe Coach child task into the live StudySession entry for that conversation.
        continue;
      }
      const explicitEnded = ['CANCELLED', 'REVOKED', 'FAILED'].includes(row.status);
      const expired = !explicitEnded && (row.status === 'EXPIRED' || Boolean(row.payloadExpiresAt && row.payloadExpiresAt <= now));
      const mappedStatus = safeTaskStatus(expired ? 'EXPIRED' : row.status);
      const artifact = mappedStatus === 'COMPLETED' && row.joinedAt && Array.isArray(row.artifacts) && row.artifacts.length && !expired
        ? row.artifacts[0] : undefined;
      const artifactPayload = artifact?.payload as { title?: unknown; summary?: unknown } | null | undefined;
      const bindingGoal = typeof (row.binding as { goal?: unknown } | null)?.goal === 'string'
        ? cleanText(String((row.binding as { goal?: unknown }).goal))
        : '';
      const title = !expired && typeof artifactPayload?.title === 'string' && artifactPayload.title.trim()
        ? truncateText(`Phân tích · ${artifactPayload.title.trim()}`, 120)
        : (expired ? 'Tác vụ đã hết hạn' : (row.kind === 'STUDY_COACH' ? 'Ôn tập · Trợ lý học tập' : 'Phân tích kiến thức'));
      const activityAt = (row.updatedAt ?? row.createdAt).toISOString();
      const allowedActions: Array<'OPEN' | 'CANCEL' | 'VIEW_RESULT'> = ['OPEN'];
      if ((mappedStatus === 'QUEUED' || mappedStatus === 'RUNNING') && !expired) allowedActions.push('CANCEL');
      if (artifact) allowedActions.push('VIEW_RESULT');
      const goalSummary = !expired && typeof artifactPayload?.summary === 'string' && artifactPayload.summary.trim()
        ? truncateText(artifactPayload.summary.trim(), 240)
        : (!expired && bindingGoal ? truncateText(bindingGoal, 240) : undefined);
      projected.push({
        schemaVersion: 1,
        id: row.id,
        conversationId: row.conversationId,
        revision: row.revision,
        createdAt: row.createdAt.toISOString(),
        updatedAt: activityAt,
        activityAt,
        kind: row.kind,
        status: mappedStatus,
        title,
        ...(goalSummary ? { goalSummary } : {}),
        allowedActions,
        openTarget: { kind: 'JOB', conversationId: row.conversationId, jobId: row.id },
        ...(artifact ? { artifactId: artifact.id } : {}),
      });
    }

    for (const s of sessionRows as Array<any>) {
      const explicitEnded = ['CANCELLED', 'REVOKED'].includes(s.status);
      const expired = s.status !== 'COMPLETED' && !explicitEnded && (s.status === 'EXPIRED' || Boolean(s.payloadExpiresAt && s.payloadExpiresAt <= now));
      const mappedStatus = safeTaskStatus(expired ? 'EXPIRED' : s.status);
      if (query.status && mappedStatus !== query.status && s.status !== query.status) continue;
      const goal = !expired ? cleanText(s.goal) : '';
      const activityAt = (s.updatedAt ?? s.createdAt).toISOString();
      const allowedActions: Array<'OPEN' | 'CANCEL'> = ['OPEN'];
      if (mappedStatus === 'RUNNING' && !expired) allowedActions.push('CANCEL');
      projected.push({
        schemaVersion: 1,
        id: s.id,
        conversationId: s.conversationId,
        revision: s.revision,
        createdAt: s.createdAt.toISOString(),
        updatedAt: activityAt,
        activityAt,
        kind: 'STUDY_SESSION',
        status: mappedStatus,
        title: goal ? truncateText(`Ôn tập · ${goal}`, 120) : (expired ? 'Phiên ôn tập đã hết hạn' : 'Phiên ôn tập'),
        ...(goal ? { goalSummary: truncateText(goal, 240) } : {}),
        sessionId: s.id,
        allowedActions,
        openTarget: { kind: 'SESSION', conversationId: s.conversationId, sessionId: s.id },
      });
    }

    for (const op of operatorRows as Array<any>) {
      const originConvId = (op.payload as { origin?: { conversationId?: unknown } } | null)?.origin?.conversationId;
      if (typeof originConvId !== 'string' || !/^[a-f0-9-]{36}$/u.test(originConvId)) continue;
      if (query.conversationId && originConvId !== query.conversationId) continue;
      const expired = Boolean(op.expiresAt && op.expiresAt <= now);
      const mappedStatus = safeTaskStatus(expired ? 'EXPIRED' : op.status);
      if (query.status && mappedStatus !== query.status && op.status !== query.status) continue;
      const goal = !expired ? cleanText((op.payload as { goal?: unknown } | null)?.goal) : '';
      const activityAt = (op.updatedAt ?? op.acceptedAt).toISOString();
      projected.push({
        schemaVersion: 1,
        id: op.id,
        conversationId: originConvId,
        revision: op.taskRevision,
        createdAt: op.acceptedAt.toISOString(),
        updatedAt: activityAt,
        activityAt,
        kind: 'ROADMAP_WORKFLOW',
        status: mappedStatus,
        title: goal ? truncateText(`Lộ trình · ${goal}`, 120) : (expired ? 'Yêu cầu lộ trình đã hết hạn' : 'Yêu cầu lộ trình'),
        ...(goal ? { goalSummary: truncateText(goal, 240) } : {}),
        workflowTaskId: op.id,
        allowedActions: ['OPEN'],
        openTarget: { kind: 'WORKFLOW', conversationId: originConvId, taskId: op.id },
      });
    }

    const sortKey = (item: AiUnifiedTaskRefV1) => `${item.activityAt ?? item.createdAt}:${item.id}`;
    const filtered = projected
      .filter(item => !after || sortKey(item) < `${after.time}:${after.id}`)
      .sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
    const page = filtered.slice(0, limit);
    const last = page.at(-1);
    return aiUnifiedTaskPageV1Schema.parse({
      schemaVersion: 1,
      items: page,
      nextCursor: filtered.length > limit && last
        ? Buffer.from(JSON.stringify({ scope, time: last.activityAt ?? last.createdAt, id: last.id })).toString('base64url')
        : null,
    });
  }

  async artifact(actor: TaskActor, conversationId: string, id: string) {
    await this.runtime.options.assertActive(actor);
    const artifact = await this.runtime.prisma.aiUnifiedArtifact.findFirst({ where: { id, conversationId, ownerId: actor.userId } });
    if (!artifact) throw operatorError('NOT_FOUND', 404);
    let status: 'AVAILABLE' | 'STALE' | 'REVOKED' | 'EXPIRED' | 'DELETED' | 'UNAVAILABLE' =
      artifact.tombstonedAt ? 'DELETED' : artifact.payloadExpiresAt <= new Date() ? 'EXPIRED' : (artifact.status as 'AVAILABLE');
    if (status === 'AVAILABLE') {
      let validationStage = 'CONVERSATION';
      try {
        await this.runtime.assertConversation(actor, conversationId);
        validationStage = 'PARENT';
        const run = await this.runtime.prisma.aiUnifiedRun.findUnique({ where: { id: artifact.parentRunId } });
        if (!run || run.ownerId !== actor.userId || run.conversationId !== conversationId) throw operatorError('NOT_FOUND', 404);
        validationStage = 'PACKET';
        await this.runtime.assertPacketCurrent(actor, run.contextPacket, AbortSignal.timeout(8_000));
        if (artifact.kind === 'KNOWLEDGE_ANALYSIS') {
          validationStage = 'CHILD';
          if (!this.children) throw operatorError('UNAVAILABLE', 503);
          await this.children.assertArtifactCurrent(actor, artifact);
        }
      } catch (err) {
        console.warn('[UnifiedWorkspace] Artifact source revalidation withheld the result', { stage: validationStage });
        status = isTransientAvailabilityError(err) ? 'UNAVAILABLE' : 'REVOKED';
      }
    }
    const payload = artifact.payload as {
      title: string;
      summary: string;
      body: string;
      limitations: string[];
      criterionVerification?: unknown;
      recommendation?: unknown;
      optionLabels?: unknown;
    } | null;
    let displaySources: AiDisplaySourceV1[] | undefined;
    if (status === 'AVAILABLE' && Array.isArray(artifact.sourceRefs) && artifact.sourceRefs.length) {
      const hasCatalogRefs = artifact.sourceRefs.some((source: unknown) => !!source && typeof source === 'object'
        && (source as { sourceOwner?: unknown }).sourceOwner !== 'EXTERNAL');
      if (hasCatalogRefs) {
        try {
          const catalog = await getPublicRoadmapCatalog(AbortSignal.timeout(3_000));
          const projection = formatCatalogDisplaySources(artifact.sourceRefs, catalog.dataset);
          displaySources = projection.sources;
          if (projection.unavailable) status = 'UNAVAILABLE';
        } catch {
          status = 'UNAVAILABLE';
        }
      } else {
        displaySources = formatCatalogDisplaySources(artifact.sourceRefs).sources;
      }
    }
    const displayLimitations = status === 'AVAILABLE' && payload?.limitations
      ? mapDisplayLimitations(payload.limitations)
      : undefined;
    const parsedCriterionVerification = status === 'AVAILABLE' && payload?.criterionVerification
      ? aiCriterionArtifactViewV1Schema.safeParse(payload.criterionVerification)
      : undefined;
    const parsedRecommendation = status === 'AVAILABLE' && payload?.recommendation
      ? aiAnalysisRecommendationV1Schema.safeParse(payload.recommendation)
      : undefined;
    const parsedOptionLabels = status === 'AVAILABLE' && payload?.optionLabels
      ? aiAnalysisOptionLabelsV1Schema.safeParse(payload.optionLabels)
      : undefined;
    return aiUnifiedArtifactViewV1Schema.parse({
      schemaVersion: 1,
      id,
      conversationId,
      revision: artifact.revision,
      kind: artifact.kind,
      status,
      createdAt: artifact.createdAt.toISOString(),
      expiresAt: artifact.payloadExpiresAt.toISOString(),
      ...(status === 'AVAILABLE' && payload ? {
        resultHash: artifact.resultHash,
        title: payload.title,
        summary: payload.summary,
        body: payload.body,
        limitations: payload.limitations,
        sources: artifact.sourceRefs,
        ...(displaySources?.length ? { displaySources } : {}),
        ...(displayLimitations?.length ? { displayLimitations } : {}),
        ...(parsedCriterionVerification?.success ? { criterionVerification: parsedCriterionVerification.data } : {}),
        ...(parsedRecommendation?.success ? { recommendation: parsedRecommendation.data } : {}),
        ...(parsedOptionLabels?.success ? { optionLabels: parsedOptionLabels.data } : {}),
      } : {}),
    });
  }

  async deleteArtifact(actor: TaskActor, conversationId: string, id: string, raw: unknown) {
    const request = aiUnifiedDeleteV1Schema.parse(raw);
    await this.runtime.options.assertActive(actor);
    const requestHash = serviceBodyHash({ owner: actor.userId, conversationId, id, request });
    await this.runtime.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM ai_unified_artifacts WHERE id = ${id} FOR UPDATE`;
      const artifact = await tx.aiUnifiedArtifact.findFirst({ where: { id, conversationId, ownerId: actor.userId } });
      if (!artifact) throw operatorError('NOT_FOUND', 404);
      if (artifact.deleteRequestId === request.requestId) {
        if (artifact.deleteRequestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return;
      }
      if (artifact.revision !== request.expectedRevision || artifact.tombstonedAt) throw operatorError('STALE_TASK');
      await tx.aiUnifiedArtifact.update({ where: { id }, data: { status: 'DELETED', tombstonedAt: new Date(), payload: Prisma.DbNull,
        sourceRefs: Prisma.DbNull, deleteRequestId: request.requestId, deleteRequestHash: requestHash, revision: { increment: 1 } } });
    });
    return this.artifact(actor, conversationId, id);
  }

  async memories(actor: TaskActor) {
    const { profileVersion, termsVersion } = await this.runtime.consentProfile(actor);
    const now = new Date();
    const rows = await this.runtime.prisma.aiLearnerMemory.findMany({
      where: { ...activeLearnerMemoryWhere(actor.userId, now), kind: 'FORMATIVE_PROGRESS',
        sourceSession: { is: { profileVersion, termsVersion } } },
      include: { sourceSession: { select: memorySourceSelect } },
      orderBy: { observedAt: 'desc' }, take: 50,
    });
    const conversations = await this.runtime.prisma.learningCompanionConversation.findMany({
      where: { id: { in: rows.map(row => row.conversationId) }, ownerId: actor.userId, status: 'ACTIVE',
        profileVersion, termsVersion, payloadExpiresAt: { gt: now } }, select: { id: true },
    });
    const active = new Set(conversations.map(row => row.id));
    return { items: rows.flatMap(row => {
      if (!row.sourceSession || !active.has(row.conversationId)) return [];
      const item = projectStudyMemoryObservations(row.sourceSession, now)
        .find(entry => entry.topicKey === row.topicKey && entry.sourceHash === row.sourceHash);
      return item ? [{ id: row.id, revision: row.revision, topic: item.topic,
        observation: item.observation, observedAt: item.observedAt.toISOString() }] : [];
    }) };
  }

  async forgetMemory(actor: TaskActor, id: string, revision: number) {
    await this.runtime.consentProfile(actor);
    const memory = this.runtime.prisma.aiLearnerMemory;
    const key = { ownerId: actor.userId, id, kind: 'FORMATIVE_PROGRESS' };
    const result = await memory.updateMany({
      where: { ...key, revision, tombstonedAt: null },
      data: { tombstonedAt: new Date(), topic: '', observation: null, revision: { increment: 1 } },
    });
    if (!result.count && !await memory.findFirst({
      where: { ...key, revision: revision + 1, tombstonedAt: { not: null } }, select: { id: true },
    })) throw operatorError('STALE_TASK', 409);
    return { id, revision: revision + 1 };
  }

  async preferences(actor: TaskActor, schemaVersion: 1 | 2 = 1) {
    await this.runtime.consentProfile(actor);
    if (schemaVersion === 2) {
      const now = new Date();
      const rows = await this.runtime.prisma.aiLearnerPreference.findMany({
        where: { ownerId: actor.userId },
        orderBy: { confirmedAt: 'desc' },
      });
      const byKind = new Map(rows.map(row => [row.kind, row]));
      const styleRow = byKind.get('STYLE');
      const activeStyle = styleRow && !styleRow.tombstonedAt && styleRow.expiresAt > now ? styleRow : undefined;

      const fields: AiProfileFieldViewV2[] = AI_PROFILE_V2_KEYS.map((key) => {
        const row = byKind.get(key);
        if (row) {
          if (row.tombstonedAt) {
            return { key, id: row.id, revision: row.revision, state: 'FORGOTTEN', origin: 'UNSET' };
          }
          if (row.expiresAt <= now) {
            return { key, id: row.id, revision: row.revision, state: 'EXPIRED', origin: 'UNSET' };
          }
          return {
            key,
            id: row.id,
            revision: row.revision,
            value: row.value,
            state: 'ACTIVE',
            origin: 'LEARNER_CONFIRMED',
            confirmedAt: row.confirmedAt.toISOString(),
            expiresAt: row.expiresAt.toISOString(),
          };
        }
        if (activeStyle && key === 'RESPONSE_DETAIL' && activeStyle.value === 'BRIEF') {
          return {
            key,
            revision: 0,
            value: 'BRIEF',
            state: 'ACTIVE',
            origin: 'LEGACY_STYLE',
            confirmedAt: activeStyle.confirmedAt.toISOString(),
            expiresAt: activeStyle.expiresAt.toISOString(),
            legacyDependency: { id: activeStyle.id, revision: activeStyle.revision },
          };
        }
        if (activeStyle && key === 'EXPLANATION_STYLE' && (activeStyle.value === 'STEP_BY_STEP' || activeStyle.value === 'PRACTICE_FIRST')) {
          return {
            key,
            revision: 0,
            value: activeStyle.value,
            state: 'ACTIVE',
            origin: 'LEGACY_STYLE',
            confirmedAt: activeStyle.confirmedAt.toISOString(),
            expiresAt: activeStyle.expiresAt.toISOString(),
            legacyDependency: { id: activeStyle.id, revision: activeStyle.revision },
          };
        }
        const defaultValue = key === 'RESPONSE_DETAIL' ? 'BALANCED'
          : key === 'EXPLANATION_STYLE' ? 'CONCEPT_FIRST'
            : key === 'STUDY_DEPTH' ? 'STANDARD'
              : undefined;
        return {
          key,
          revision: 0,
          ...(defaultValue !== undefined ? { value: defaultValue, origin: 'DEFAULT' as const } : { origin: 'UNSET' as const }),
          state: 'NEVER_SET',
        };
      });
      const goalField = fields.find(f => f.key === 'GOAL');
      const setupComplete = Boolean(goalField && goalField.state === 'ACTIVE' && goalField.origin === 'LEARNER_CONFIRMED');
      return aiProfileViewV2Schema.parse({ schemaVersion: 2, setupComplete, fields });
    }
    const rows = await this.runtime.prisma.aiLearnerPreference.findMany({
      where: { ownerId: actor.userId, kind: { in: ['GOAL', 'AVAILABILITY', 'STYLE'] }, tombstonedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { confirmedAt: 'desc' },
    });
    return { schemaVersion: 1, items: rows.map(row => aiLearnerPreferenceViewV1Schema.parse({ schemaVersion: 1, id: row.id,
      revision: row.revision, preference: { kind: row.kind, value: row.value }, origin: 'LEARNER_CONFIRMED',
      confirmedAt: row.confirmedAt.toISOString(), expiresAt: row.expiresAt.toISOString() })) };
  }

  async confirmPreference(actor: TaskActor, raw: unknown) {
    if (raw && typeof raw === 'object' && (raw as { schemaVersion?: unknown }).schemaVersion === 2) {
      return this.saveProfileV2(actor, raw);
    }
    const request = aiLearnerPreferenceConfirmV1Schema.parse(raw);
    await this.runtime.consentProfile(actor);
    const requestHash = serviceBodyHash({ owner: actor.userId, request });
    await this.runtime.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const prior = await tx.aiLearnerPreferenceCommand.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } } });
      if (prior) { if (prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH'); return; }
      if (request.preference.kind === 'STYLE') {
        const v2Mapped = await tx.aiLearnerPreference.findFirst({
          where: { ownerId: actor.userId, kind: { in: ['RESPONSE_DETAIL', 'EXPLANATION_STYLE'] } },
        });
        if (v2Mapped) throw operatorError('CONFLICT', 409);
      }
      const now = new Date();
      const existing = await tx.aiLearnerPreference.findFirst({ where: { ownerId: actor.userId, kind: request.preference.kind } });
      const active = existing && !existing.tombstonedAt && existing.expiresAt > now;
      if ((active ? existing.revision : 0) !== request.expectedRevision) throw operatorError('STALE_TASK');
      const data = { value: request.preference.value, requestId: request.requestId, requestHash, consentVersion: 'unified-preferences-v1',
        tombstonedAt: null, confirmedAt: now, expiresAt: new Date(now.getTime() + duration(AI_UNIFIED_LIMITS.preferenceRetentionDays)) };
      const row = existing ? await tx.aiLearnerPreference.update({ where: { id: existing.id }, data: { ...data, revision: { increment: 1 } } })
        : await tx.aiLearnerPreference.create({ data: { id: randomUUID(), ownerId: actor.userId, kind: request.preference.kind, ...data } });
      await tx.aiLearnerPreferenceCommand.create({ data: { id: randomUUID(), ownerId: actor.userId, preferenceId: row.id,
        requestId: request.requestId, requestHash, kind: 'CONFIRM', expectedRevision: request.expectedRevision, resultRevision: row.revision } });
    });
    return this.preferences(actor, 1);
  }

  async saveProfileV2(actor: TaskActor, raw: unknown) {
    const request = aiProfileBatchSaveV2Schema.parse(raw);
    await this.runtime.consentProfile(actor);
    const rootRequestHash = serviceBodyHash({
      actorId: actor.userId,
      endpoint: 'POST:/internal/learning-companion/preferences',
      schemaVersion: 2,
      body: request,
    });
    const sortedUpdates = [...request.updates].sort((a, b) => a.key.localeCompare(b.key));
    await this.runtime.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      await tx.$queryRaw`SELECT id FROM ai_learner_preferences WHERE owner_id = ${actor.userId} FOR UPDATE`;
      const priorRoot = await tx.aiLearnerPreferenceCommand.findUnique({
        where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
      });
      if (priorRoot) {
        if (priorRoot.requestHash !== rootRequestHash) throw operatorError('REQUEST_MISMATCH', 409);
        return;
      }
      const now = new Date();
      const rows = await tx.aiLearnerPreference.findMany({ where: { ownerId: actor.userId } });
      const byKind = new Map(rows.map(row => [row.kind, row]));
      const styleRow = byKind.get('STYLE');
      const activeStyle = styleRow && !styleRow.tombstonedAt && styleRow.expiresAt > now ? styleRow : undefined;

      const existingGoalRow = byKind.get('GOAL');
      const hasAnyGoalHistory = Boolean(existingGoalRow);
      const hasActiveGoal = Boolean(existingGoalRow && !existingGoalRow.tombstonedAt && existingGoalRow.expiresAt > now);
      const setsAnyField = sortedUpdates.some(u => u.operation === 'SET');
      const setsGoal = sortedUpdates.some(u => u.key === 'GOAL' && u.operation === 'SET');
      if (!hasAnyGoalHistory && !hasActiveGoal && setsAnyField && !setsGoal) {
        throw operatorError('INVALID_INPUT', 400);
      }

      let tombstoneStyleForKey: AiProfileFieldKeyV2 | undefined;
      for (const update of sortedUpdates) {
        const existing = byKind.get(update.key);
        const currentRevision = existing ? existing.revision : 0;
        if (update.expectedRevision !== currentRevision) {
          throw operatorError('STALE_TASK', 409);
        }
        const styleMappedToKey = activeStyle && (
          (update.key === 'RESPONSE_DETAIL' && activeStyle.value === 'BRIEF')
          || (update.key === 'EXPLANATION_STYLE' && (activeStyle.value === 'STEP_BY_STEP' || activeStyle.value === 'PRACTICE_FIRST'))
        );
        if (update.operation === 'FORGET' && !existing && !styleMappedToKey) {
          throw operatorError('INVALID_INPUT', 400);
        }
        if ((!existing && styleMappedToKey) || update.expectedLegacyStyleRevision !== undefined) {
          if (!activeStyle || update.expectedLegacyStyleRevision !== activeStyle.revision) {
            throw operatorError('STALE_TASK', 409);
          }
          if (!tombstoneStyleForKey) tombstoneStyleForKey = update.key;
        }
      }

      const memberCommands = sortedUpdates.map((update, index) => ({
        update,
        commandRequestId: index === 0 ? request.requestId : deriveBatchMemberUuid(request.requestId, update.key),
        commandRequestHash: index === 0
          ? rootRequestHash
          : serviceBodyHash({ rootRequestHash, key: update.key, operation: update.operation, expectedLegacyStyleRevision: update.expectedLegacyStyleRevision ?? null }),
      }));
      const styleMember = tombstoneStyleForKey && styleRow
        ? {
          commandRequestId: deriveBatchMemberUuid(request.requestId, `LEGACY_STYLE:${tombstoneStyleForKey}`),
          commandRequestHash: serviceBodyHash({ rootRequestHash, legacyKind: 'STYLE', expectedLegacyStyleRevision: styleRow.revision, key: tombstoneStyleForKey }),
        }
        : undefined;

      const allMemberRequestIds = [
        ...memberCommands.map(m => m.commandRequestId),
        ...(styleMember ? [styleMember.commandRequestId] : []),
      ];
      if (new Set(allMemberRequestIds).size !== allMemberRequestIds.length) {
        throw operatorError('REQUEST_MISMATCH', 409);
      }
      const colliding = await tx.aiLearnerPreferenceCommand.findFirst({
        where: { ownerId: actor.userId, requestId: { in: allMemberRequestIds } },
      });
      if (colliding) {
        throw operatorError('REQUEST_MISMATCH', 409);
      }

      for (const member of memberCommands) {
        const { update, commandRequestId, commandRequestHash } = member;
        const existing = byKind.get(update.key);
        if (update.operation === 'SET') {
          const isSameActiveValue = existing && !existing.tombstonedAt && existing.expiresAt > now
            && serviceBodyHash(existing.value) === serviceBodyHash(update.value);
          const confirmedAt = isSameActiveValue ? existing.confirmedAt : now;
          const expiresAt = isSameActiveValue ? existing.expiresAt : new Date(now.getTime() + duration(AI_UNIFIED_LIMITS.preferenceRetentionDays));
          const data = {
            value: update.value as Prisma.InputJsonValue,
            requestId: commandRequestId,
            requestHash: commandRequestHash,
            consentVersion: 'unified-preferences-v2',
            tombstonedAt: null,
            confirmedAt,
            expiresAt,
          };
          const row = existing
            ? await tx.aiLearnerPreference.update({ where: { id: existing.id }, data: { ...data, revision: { increment: 1 } } })
            : await tx.aiLearnerPreference.create({ data: { id: randomUUID(), ownerId: actor.userId, kind: update.key, ...data } });
          await tx.aiLearnerPreferenceCommand.create({
            data: {
              id: randomUUID(),
              ownerId: actor.userId,
              preferenceId: row.id,
              requestId: commandRequestId,
              requestHash: commandRequestHash,
              kind: 'CONFIRM',
              expectedRevision: update.expectedRevision,
              resultRevision: row.revision,
            },
          });
        } else {
          // FORGET
          if (existing) {
            const row = await tx.aiLearnerPreference.update({
              where: { id: existing.id },
              data: { tombstonedAt: now, value: Prisma.DbNull, revision: { increment: 1 } },
            });
            await tx.aiLearnerPreferenceCommand.create({
              data: {
                id: randomUUID(),
                ownerId: actor.userId,
                preferenceId: row.id,
                requestId: commandRequestId,
                requestHash: commandRequestHash,
                kind: 'FORGET',
                expectedRevision: update.expectedRevision,
                resultRevision: row.revision,
              },
            });
          } else {
            // Forgotten directly from legacy STYLE fallback: create tombstoned V2 marker row to block fallback resurrection
            const row = await tx.aiLearnerPreference.create({
              data: {
                id: randomUUID(),
                ownerId: actor.userId,
                kind: update.key,
                value: Prisma.DbNull,
                requestId: commandRequestId,
                requestHash: commandRequestHash,
                consentVersion: 'unified-preferences-v2',
                tombstonedAt: now,
                confirmedAt: now,
                expiresAt: now,
              },
            });
            await tx.aiLearnerPreferenceCommand.create({
              data: {
                id: randomUUID(),
                ownerId: actor.userId,
                preferenceId: row.id,
                requestId: commandRequestId,
                requestHash: commandRequestHash,
                kind: 'FORGET',
                expectedRevision: 0,
                resultRevision: row.revision,
              },
            });
          }
        }
      }

      if (styleMember && styleRow) {
        const updatedStyle = await tx.aiLearnerPreference.update({
          where: { id: styleRow.id },
          data: { tombstonedAt: now, value: Prisma.DbNull, revision: { increment: 1 } },
        });
        await tx.aiLearnerPreferenceCommand.create({
          data: {
            id: randomUUID(),
            ownerId: actor.userId,
            preferenceId: styleRow.id,
            requestId: styleMember.commandRequestId,
            requestHash: styleMember.commandRequestHash,
            kind: 'FORGET',
            expectedRevision: styleRow.revision,
            resultRevision: updatedStyle.revision,
          },
        });
      }
    });
    return this.preferences(actor, 2);
  }

  async forgetPreference(actor: TaskActor, id: string, raw: unknown) {
    const request = aiLearnerPreferenceForgetV1Schema.parse(raw);
    await this.runtime.options.assertActive(actor);
    const requestHash = serviceBodyHash({ owner: actor.userId, id, request });
    await this.runtime.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const prior = await tx.aiLearnerPreferenceCommand.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } } });
      if (prior) { if (prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH'); return; }
      const row = await tx.aiLearnerPreference.findFirst({ where: { id, ownerId: actor.userId } });
      if (!row) throw operatorError('NOT_FOUND', 404);
      if (row.revision !== request.expectedRevision || row.tombstonedAt) throw operatorError('STALE_TASK');
      await tx.aiLearnerPreference.update({ where: { id }, data: { tombstonedAt: new Date(), value: Prisma.DbNull, revision: { increment: 1 } } });
      await tx.aiLearnerPreferenceCommand.create({ data: { id: randomUUID(), ownerId: actor.userId, preferenceId: id,
        requestId: request.requestId, requestHash, kind: 'FORGET', expectedRevision: request.expectedRevision, resultRevision: row.revision + 1 } });
    });
    return { schemaVersion: 1, deleted: true };
  }
}

function duration(days: number) { return days * 86_400_000; }

function deriveBatchMemberUuid(rootRequestId: string, key: string): string {
  const bytes = createHash('sha256').update(`${rootRequestId}:${key}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
