import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import { deleteAgentWorkspaceDraftInputSchema, saveAgentWorkspaceDraftInputSchema,
  type AgentWorkspaceDraftContent, type AgentWorkspaceDraftView, type DeleteAgentWorkspaceDraftInput,
  type SaveAgentWorkspaceDraftInput } from '@lms/types';
import { AgentRuntimeError } from './agent-runtime.error.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
type DraftMode = AgentWorkspaceDraftContent['mode'];
type DraftActor = { userId: string; userRole: string; traceId: string };

function invalidInput() {
  return new AgentRuntimeError('INVALID_INPUT', 400);
}

function staleDraft() {
  return new AgentRuntimeError('STALE_TASK', 409);
}

@Injectable()
export class AgentWorkspaceDraftService {
  constructor(private readonly prisma: PrismaService) {}

  async get(actor: DraftActor, mode: DraftMode): Promise<AgentWorkspaceDraftView | null> {
    this.assertActor(actor);
    const row = await this.prisma.aiWorkspaceDraft.findUnique({ where: { ownerId_mode: { ownerId: actor.userId, mode } } });
    if (!row || row.expiresAt <= new Date()) return null;
    return this.view(row);
  }

  async save(actor: DraftActor, mode: DraftMode, value: unknown): Promise<AgentWorkspaceDraftView> {
    this.assertActor(actor);
    const parsed = saveAgentWorkspaceDraftInputSchema.safeParse(value);
    if (!parsed.success || parsed.data.content.mode !== mode) throw invalidInput();
    const input = parsed.data;
    const requestHash = serviceBodyHash({ action: 'SAVE', mode, expectedDraftId: input.expectedDraftId,
      expectedRevision: input.expectedRevision, content: input.content });
    return this.locked(actor, mode, async (tx, row, now) => {
      if (row && row.expiresAt > now && row.lastRequestId === input.requestId) {
        if (row.lastRequestHash !== requestHash) throw staleDraft();
        return this.view(row);
      }
      if (row && row.expiresAt > now) {
        if (input.expectedDraftId !== row.id || input.expectedRevision !== row.revision) throw staleDraft();
        await this.assertOwnedLocators(tx, actor, input.content);
        return this.view(await tx.aiWorkspaceDraft.update({ where: { id: row.id }, data: {
          revision: { increment: 1 }, content: input.content as never, lastRequestId: input.requestId,
          lastRequestHash: requestHash, updatedAt: now, expiresAt: new Date(now.getTime() + DRAFT_TTL_MS),
        } }));
      }
      if (input.expectedDraftId !== null || input.expectedRevision !== 0) throw staleDraft();
      await this.assertOwnedLocators(tx, actor, input.content);
      const data = { id: randomUUID(), ownerId: actor.userId, mode, revision: 1, content: input.content as never,
        lastRequestId: input.requestId, lastRequestHash: requestHash, updatedAt: now, expiresAt: new Date(now.getTime() + DRAFT_TTL_MS) };
      if (row) return this.view(await tx.aiWorkspaceDraft.update({ where: { id: row.id }, data }));
      return this.view(await tx.aiWorkspaceDraft.create({ data }));
    });
  }

  async remove(actor: DraftActor, mode: DraftMode, value: unknown): Promise<AgentWorkspaceDraftView> {
    this.assertActor(actor);
    const parsed = deleteAgentWorkspaceDraftInputSchema.safeParse(value);
    if (!parsed.success) throw invalidInput();
    const input: DeleteAgentWorkspaceDraftInput = parsed.data;
    const requestHash = serviceBodyHash({ action: 'DELETE', mode, expectedDraftId: input.expectedDraftId,
      expectedRevision: input.expectedRevision });
    return this.locked(actor, mode, async (tx, row, now) => {
      if (row && row.expiresAt > now && row.lastRequestId === input.requestId) {
        if (row.lastRequestHash !== requestHash) throw staleDraft();
        return this.view(row);
      }
      if (row && row.expiresAt > now) {
        if (input.expectedDraftId !== row.id || input.expectedRevision !== row.revision) throw staleDraft();
        return this.view(await tx.aiWorkspaceDraft.update({ where: { id: row.id }, data: {
          revision: { increment: 1 }, content: null, lastRequestId: input.requestId, lastRequestHash: requestHash,
          updatedAt: now, expiresAt: new Date(now.getTime() + DRAFT_TTL_MS),
        } }));
      }
      if (input.expectedDraftId !== null || input.expectedRevision !== 0) throw staleDraft();
      const data = { id: randomUUID(), ownerId: actor.userId, mode, revision: 1, content: null,
        lastRequestId: input.requestId, lastRequestHash: requestHash, updatedAt: now, expiresAt: new Date(now.getTime() + DRAFT_TTL_MS) };
      if (row) return this.view(await tx.aiWorkspaceDraft.update({ where: { id: row.id }, data }));
      return this.view(await tx.aiWorkspaceDraft.create({ data }));
    });
  }

  private async locked<T>(actor: DraftActor, mode: DraftMode,
    operation: (tx: any, row: any, now: Date) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${actor.userId}), hashtext(${mode}))`;
      const row = await tx.aiWorkspaceDraft.findUnique({ where: { ownerId_mode: { ownerId: actor.userId, mode } } });
      return operation(tx, row, new Date());
    }, { maxWait: 5_000, timeout: 10_000 });
  }

  private async assertOwnedLocators(tx: any, actor: DraftActor, content: AgentWorkspaceDraftContent) {
    if (content.mode === 'COMPANION') {
      if (content.conversationId && !await tx.learningCompanionConversation.findFirst({
        where: { id: content.conversationId, ownerId: actor.userId }, select: { id: true },
      })) throw new AgentRuntimeError('NOT_FOUND', 404);
      if (content.pendingSubmit?.turnId && !await tx.learningCompanionTurn.findFirst({ where: {
        id: content.pendingSubmit.turnId, ownerId: actor.userId, requestId: content.pendingSubmit.requestId,
        ...(content.conversationId ? { conversationId: content.conversationId } : {}),
      }, select: { id: true } })) throw new AgentRuntimeError('NOT_FOUND', 404);
      if (content.pendingSubmit?.taskId && !await tx.learningOperatorTask.findFirst({ where: {
        id: content.pendingSubmit.taskId, ownerId: actor.userId, requestId: content.pendingSubmit.requestId,
      }, select: { id: true } })) throw new AgentRuntimeError('NOT_FOUND', 404);
      return;
    }
    const taskId = content.proposalEdit?.taskId ?? content.taskId;
    if (taskId) {
      const task = await tx.learningOperatorTask.findFirst({ where: { id: taskId, ownerId: actor.userId }, select: { taskRevision: true } });
      if (!task) throw new AgentRuntimeError('NOT_FOUND', 404);
      if (content.proposalEdit && task.taskRevision !== content.proposalEdit.taskRevision) throw staleDraft();
    }
    if (content.proposalEdit && !await tx.learningOperatorOperation.findFirst({ where: {
      id: content.proposalEdit.operationId, taskId: content.proposalEdit.taskId, ownerId: actor.userId,
      proposalRevision: content.proposalEdit.proposalRevision, status: 'DRAFT',
    }, select: { id: true } })) throw new AgentRuntimeError('NOT_FOUND', 404);
    if (content.pendingSubmit?.taskId && !await tx.learningOperatorTask.findFirst({ where: {
      id: content.pendingSubmit.taskId, ownerId: actor.userId, requestId: content.pendingSubmit.requestId,
    }, select: { id: true } })) throw new AgentRuntimeError('NOT_FOUND', 404);
  }

  private assertActor(actor: DraftActor) {
    if (!actor.userId || !['learner', 'student'].includes(actor.userRole.toLowerCase())) throw new AgentRuntimeError('OUTSIDE_SCOPE', 403);
  }

  private view(row: { id: string; mode: string; revision: number; content: unknown; expiresAt: Date }): AgentWorkspaceDraftView {
    return { id: row.id, mode: row.mode as DraftMode, revision: row.revision,
      content: row.content as AgentWorkspaceDraftContent | null, expiresAt: row.expiresAt.toISOString() };
  }
}
