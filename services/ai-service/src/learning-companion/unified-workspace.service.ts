import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  aiUnifiedHistoryPageV1Schema, aiUnifiedListQueryV1Schema, aiUnifiedTaskPageV1Schema, aiUnifiedArtifactViewV1Schema,
  aiUnifiedDeleteV1Schema, aiLearnerPreferenceConfirmV1Schema, aiLearnerPreferenceForgetV1Schema, aiLearnerPreferenceViewV1Schema,
  AI_UNIFIED_LIMITS, type AiUnifiedHistoryRefV1,
} from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import { operatorAdmissionLock, operatorError, type TaskActor } from '../learning-operator/operator-task.service.js';
import type { UnifiedCompanionService } from './unified-companion.service.js';
import type { ChildTaskService } from '../agent-core/child-task.service.js';

type Query = { cursor?: string; limit?: number; conversationId?: string; kind?: string; status?: string };
type Position = { ownerHash: string; scopeHash: string; time: string; id: string; kind: string };
const safeStatus = (value: string): AiUnifiedHistoryRefV1['status'] => {
  if (['ACTIVE', 'QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN', 'STALE', 'EXPIRED', 'AVAILABLE', 'REVOKED', 'DELETED'].includes(value)) return value as AiUnifiedHistoryRefV1['status'];
  return ['PARTIAL', 'JOINED'].includes(value) ? 'COMPLETED'
    : ['PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING', 'CLAIMED', 'APPLY_QUEUED'].includes(value) ? 'RUNNING' : 'ACTIVE';
};

export class UnifiedWorkspaceService {
  constructor(private readonly runtime: UnifiedCompanionService, private readonly children?: ChildTaskService) {}

  async history(actor: TaskActor, raw: Query) {
    await this.runtime.options.assertActive(actor);
    const query = aiUnifiedListQueryV1Schema.parse({ schemaVersion: 1, ...raw });
    const limit = query.limit ?? 25;
    const ownerHash = serviceBodyHash(actor.userId);
    const scopeHash = serviceBodyHash({ conversationId: query.conversationId, kind: query.kind, status: query.status });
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
      metadataExpiresAt: { gt: new Date() }, ...(position ? { OR: [{ createdAt: { lt: new Date(position.time) } },
        { createdAt: new Date(position.time), id: { lte: position.id } }] } : {}) },
      orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }], take: limit + 1,
      select: { id: true, conversationId: true, revision: true, status: true, createdAt: true } };
    const [conversations, research, operators, sessions, artifacts, children] = await Promise.all([
      !query.kind || query.kind === 'CONVERSATION' ? db.learningCompanionConversation.findMany({ ...options,
        where: { ...where, ...(query.conversationId ? { id: query.conversationId } : {}),
          ...(query.status ? { status: query.status } : {}), metadataExpiresAt: { gt: new Date() } },
        select: { id: true, revision: true, status: true, acceptedAt: true } }) : [],
      !query.kind || query.kind === 'LEGACY_RESEARCH' ? db.researchTask.findMany({ ...options,
        where: { ...where, ...(query.conversationId ? { conversationId: query.conversationId } : {}),
          ...(query.status ? { status: query.status } : {}), metadataExpiresAt: { gt: new Date() } },
        select: { id: true, conversationId: true, revision: true, status: true, acceptedAt: true } }) : [],
      !query.kind || query.kind === 'LEGACY_OPERATOR' ? db.learningOperatorTask.findMany({ ...options,
        where: { ...where, ...(query.status ? { status: query.status } : {}), metadataExpiresAt: { gt: new Date() } },
        select: { id: true, taskRevision: true, status: true, acceptedAt: true } }) : [],
      !query.kind || query.kind === 'STUDY_SESSION' ? db.aiStudySession.findMany(unifiedOptions) : [],
      !query.kind || query.kind === 'ARTIFACT' ? db.aiUnifiedArtifact.findMany(unifiedOptions) : [],
      !query.kind || query.kind === 'CHILD_TASK' ? db.aiChildTask.findMany(unifiedOptions) : [],
    ]);
    const items: AiUnifiedHistoryRefV1[] = [
      ...conversations.map(row => ({ schemaVersion: 1 as const, id: row.id, conversationId: row.id, revision: row.revision,
        kind: 'CONVERSATION' as const, status: safeStatus(row.status), createdAt: row.acceptedAt.toISOString() })),
      ...research.map(row => ({ schemaVersion: 1 as const, id: row.id, ...(row.conversationId ? { conversationId: row.conversationId } : {}),
        revision: row.revision, kind: 'LEGACY_RESEARCH' as const, status: safeStatus(row.status), createdAt: row.acceptedAt.toISOString() })),
      ...(!query.conversationId ? operators.map(row => ({ schemaVersion: 1 as const, id: row.id, revision: row.taskRevision,
        kind: 'LEGACY_OPERATOR' as const, status: safeStatus(row.status), createdAt: row.acceptedAt.toISOString() })) : []),
      ...sessions.map(row => ({ schemaVersion: 1 as const, id: row.id, conversationId: row.conversationId, revision: row.revision,
        kind: 'STUDY_SESSION' as const, status: safeStatus(row.status), createdAt: row.createdAt.toISOString() })),
      ...artifacts.map(row => ({ schemaVersion: 1 as const, id: row.id, conversationId: row.conversationId, revision: row.revision,
        kind: 'ARTIFACT' as const, status: safeStatus(row.status), createdAt: row.createdAt.toISOString() })),
      ...children.map(row => ({ schemaVersion: 1 as const, id: row.id, conversationId: row.conversationId, revision: row.revision,
        kind: 'CHILD_TASK' as const, status: safeStatus(row.status), createdAt: row.createdAt.toISOString() })),
    ];
    const key = (row: { createdAt: string; id: string; kind: string }) => `${row.createdAt}:${row.id}:${row.kind}`;
    const sorted = items.filter(row => !position || key(row) < `${position.time}:${position.id}:${position.kind}`)
      .sort((a, b) => key(b).localeCompare(key(a)));
    const page = sorted.slice(0, limit);
    const last = page.at(-1);
    return aiUnifiedHistoryPageV1Schema.parse({ schemaVersion: 1, items: page,
      nextCursor: sorted.length > limit && last ? Buffer.from(JSON.stringify({ ownerHash, scopeHash, time: last.createdAt, id: last.id, kind: last.kind })).toString('base64url') : null });
  }

  async tasks(actor: TaskActor, raw: Query) {
    await this.runtime.options.assertActive(actor);
    const query = aiUnifiedListQueryV1Schema.parse({ schemaVersion: 1, ...raw });
    const limit = query.limit ?? 25;
    const scope = serviceBodyHash({ owner: actor.userId, conversation: query.conversationId, status: query.status });
    let after: { id: string; time: string } | undefined;
    if (query.cursor) {
      try {
        const decoded = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'));
        if (decoded.scope !== scope || !/^[a-f0-9-]{36}$/u.test(decoded.id) || !Number.isFinite(Date.parse(decoded.time))) throw Error();
        after = decoded;
      } catch { throw operatorError('INVALID_INPUT', 400); }
    }
    const rows = await this.runtime.prisma.aiChildTask.findMany({ where: { ownerId: actor.userId,
      ...(query.conversationId ? { conversationId: query.conversationId } : {}), ...(query.status ? { status: query.status } : {}),
      metadataExpiresAt: { gt: new Date() }, ...(after ? { OR: [{ createdAt: { lt: new Date(after.time) } },
        { createdAt: new Date(after.time), id: { lt: after.id } }] } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1 });
    const last = rows.slice(0, limit).at(-1);
    return aiUnifiedTaskPageV1Schema.parse({ schemaVersion: 1, items: rows.slice(0, limit).map(row => ({ schemaVersion: 1,
      id: row.id, conversationId: row.conversationId, revision: row.revision, createdAt: row.createdAt.toISOString(), kind: row.kind, status: row.status })),
      nextCursor: rows.length > limit && last ? Buffer.from(JSON.stringify({ scope, time: last.createdAt.toISOString(), id: last.id })).toString('base64url') : null });
  }

  async artifact(actor: TaskActor, conversationId: string, id: string) {
    await this.runtime.options.assertActive(actor);
    const artifact = await this.runtime.prisma.aiUnifiedArtifact.findFirst({ where: { id, conversationId, ownerId: actor.userId } });
    if (!artifact) throw operatorError('NOT_FOUND', 404);
    let status = artifact.tombstonedAt ? 'DELETED' : artifact.payloadExpiresAt <= new Date() ? 'EXPIRED' : artifact.status;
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
      } catch { console.warn('[UnifiedWorkspace] Artifact source revalidation withheld the result', { stage: validationStage }); status = 'REVOKED'; }
    }
    const payload = artifact.payload as { title: string; summary: string; body: string; limitations: string[] } | null;
    return aiUnifiedArtifactViewV1Schema.parse({ schemaVersion: 1, id, conversationId, revision: artifact.revision, kind: artifact.kind,
      status, createdAt: artifact.createdAt.toISOString(), expiresAt: artifact.payloadExpiresAt.toISOString(),
      ...(status === 'AVAILABLE' && payload ? { resultHash: artifact.resultHash, ...payload, sources: artifact.sourceRefs } : {}) });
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

  async preferences(actor: TaskActor) {
    await this.runtime.consentProfile(actor);
    const rows = await this.runtime.prisma.aiLearnerPreference.findMany({ where: { ownerId: actor.userId,
      tombstonedAt: null, expiresAt: { gt: new Date() } }, orderBy: { confirmedAt: 'desc' } });
    return { schemaVersion: 1, items: rows.map(row => aiLearnerPreferenceViewV1Schema.parse({ schemaVersion: 1, id: row.id,
      revision: row.revision, preference: { kind: row.kind, value: row.value }, origin: 'LEARNER_CONFIRMED',
      confirmedAt: row.confirmedAt.toISOString(), expiresAt: row.expiresAt.toISOString() })) };
  }

  async confirmPreference(actor: TaskActor, raw: unknown) {
    const request = aiLearnerPreferenceConfirmV1Schema.parse(raw);
    await this.runtime.consentProfile(actor);
    const requestHash = serviceBodyHash({ owner: actor.userId, request });
    await this.runtime.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const prior = await tx.aiLearnerPreferenceCommand.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } } });
      if (prior) { if (prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH'); return; }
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
    return this.preferences(actor);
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
