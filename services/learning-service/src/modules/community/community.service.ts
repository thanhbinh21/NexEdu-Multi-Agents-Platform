import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { GOVERNANCE_POLICY_VERSION, hashEvidence } from '@lms/nestjs-common';
import { getUsersBatch, type UserSummary } from '../../infrastructure/clients/auth-client.js';
import { getCourseById, getTechnologyOpportunityById } from '../../infrastructure/clients/course-client.js';
import {
  normalizeCommunityTags,
  normalizeCommunityText,
  parseCommunityListQuery,
  type CommunityListQuery,
  type CommunityPostType,
} from './community.policy.js';

export type CommunityActor = { userId: string; role: string };

type CommunityInput = {
  title?: unknown;
  content?: unknown;
  kind?: unknown;
  topicKey?: unknown;
  tags?: unknown;
  contextType?: unknown;
  contextId?: unknown;
};

type ReplyInput = { content?: unknown };

function publicAuthor(userId: string, users: Record<string, UserSummary>) {
  const user = users[userId];
  return {
    id: userId,
    name: user?.name || 'NexEdu member',
    avatar: user?.avatar ?? null,
    role: user?.role || 'LEARNER',
    profilePath: `/users/${encodeURIComponent(userId)}`,
  };
}

function asPublicTags(value: unknown): string[] {
  return normalizeCommunityTags(value);
}

@Injectable()
export class CommunityService {
  constructor(private readonly prisma: PrismaService) {}

  async list(rawQuery: unknown) {
    const query = parseCommunityListQuery(rawQuery);
    if (!query) return null;

    const where: any = {
      visibility: 'PUBLIC',
      isHidden: false,
      deletedAt: null,
      ...(query.type ? { kind: query.type } : {}),
      ...(query.topic ? { topicKey: query.topic } : {}),
      ...(query.contextType ? { contextType: query.contextType } : {}),
      ...(query.contextId ? { contextId: query.contextId } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { content: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    if (query.sort === 'unanswered') {
      where.kind = 'QUESTION';
      where.answers = { none: { isHidden: false, deletedAt: null } };
    }

    const orderBy = query.sort === 'latest' ? { createdAt: 'desc' as const } : { updatedAt: 'desc' as const };
    const [total, rows] = await Promise.all([
      this.prisma.question.count({ where }),
      this.prisma.question.findMany({
        where,
        include: { answers: { where: { isHidden: false, deletedAt: null }, orderBy: { createdAt: 'asc' } } },
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      items: await this.enrich(rows),
      pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
      query,
    };
  }

  async topics() {
    const rows = await this.prisma.question.findMany({
      where: { visibility: 'PUBLIC', isHidden: false, deletedAt: null },
      select: { topicKey: true, tags: true },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    const topics = new Set<string>();
    const tags = new Set<string>();
    for (const row of rows) {
      if (row.topicKey) topics.add(row.topicKey);
      for (const tag of asPublicTags(row.tags)) tags.add(tag);
    }
    return { topics: [...topics].sort(), tags: [...tags].sort() };
  }

  async get(threadId: string) {
    const row = await this.prisma.question.findFirst({
      where: { id: threadId, visibility: 'PUBLIC', isHidden: false, deletedAt: null },
      include: { answers: { where: { isHidden: false, deletedAt: null }, orderBy: { createdAt: 'asc' } } },
    });
    if (!row) return null;
    const [item] = await this.enrich([row]);
    return item;
  }

  async publicUser(userId: string) {
    const rows = await this.prisma.question.findMany({
      where: { userId, visibility: 'PUBLIC', isHidden: false, deletedAt: null },
      include: { answers: { where: { isHidden: false, deletedAt: null }, orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    // A profile exists publicly only after its owner has made a visible public
    // contribution, either an authored thread or a reply to one.
    const hasVisibleReply = rows.length === 0 && await this.prisma.answer.count({
      where: { userId, isHidden: false, deletedAt: null, question: { visibility: 'PUBLIC', isHidden: false, deletedAt: null } },
    });
    if (rows.length === 0 && !hasVisibleReply) return null;
    const users = await getUsersBatch([userId]);
    if (!users[userId]) return null;
    return {
      profile: { id: userId, name: users[userId].name, role: users[userId].role, avatar: users[userId].avatar ?? null, profilePath: `/users/${encodeURIComponent(userId)}` },
      threads: await this.enrich(rows),
    };
  }

  async create(input: CommunityInput, actor: CommunityActor) {
    const normalized = this.normalizeThreadInput(input);
    if (!normalized) return { error: 'VALIDATION' as const };
    if (normalized.contextType === 'COURSE') {
      const course = await getCourseById(normalized.contextId || '');
      if (!course || course.status !== 'PUBLISHED') return { error: 'CONTEXT_NOT_FOUND' as const };
    }
    if (normalized.contextType === 'NEWS') {
      const news = await getTechnologyOpportunityById(normalized.contextId || '');
      if (!news || news.status !== 'PUBLISHED' || news.availableForNewContext === false) return { error: 'CONTEXT_NOT_FOUND' as const };
    }

    const row = await this.prisma.question.create({
      data: {
        courseId: normalized.contextType === 'COURSE' ? normalized.contextId : null,
        enrollmentId: null,
        userId: actor.userId,
        title: normalized.title,
        content: normalized.content,
        kind: normalized.kind,
        visibility: 'PUBLIC',
        topicKey: normalized.topicKey,
        tags: normalized.tags,
        contextType: normalized.contextType,
        contextId: normalized.contextId,
      },
      include: { answers: true },
    });
    const [item] = await this.enrich([row]);
    return { item };
  }

  async update(threadId: string, input: CommunityInput, actor: CommunityActor) {
    const current = await this.prisma.question.findFirst({
      where: { id: threadId, visibility: 'PUBLIC', isHidden: false, deletedAt: null },
      select: { id: true, userId: true, kind: true, topicKey: true, tags: true, title: true, content: true, lockedAt: true },
    });
    if (!current) return { error: 'NOT_FOUND' as const };
    if (current.lockedAt) return { error: 'LOCKED' as const };
    if (current.userId !== actor.userId && actor.role !== 'ADMIN') return { error: 'FORBIDDEN' as const };
    const normalized = this.normalizeThreadInput(input, true);
    if (!normalized) return { error: 'VALIDATION' as const };
    const updated = await this.prisma.question.updateMany({
      where: { id: threadId, visibility: 'PUBLIC', isHidden: false, deletedAt: null, lockedAt: null },
      data: {
        title: normalized.title,
        content: normalized.content,
        ...(normalized.topicKey !== undefined ? { topicKey: normalized.topicKey } : {}),
        ...(normalized.tags !== undefined ? { tags: normalized.tags } : {}),
      },
    });
    if (updated.count !== 1) {
      const error = await this.threadMutationError(this.prisma, threadId);
      return { error: error ?? 'NOT_FOUND' as const };
    }
    const row = await this.prisma.question.findFirst({
      where: { id: threadId, visibility: 'PUBLIC', isHidden: false, deletedAt: null },
      include: { answers: { where: { isHidden: false, deletedAt: null }, orderBy: { createdAt: 'asc' } } },
    });
    if (!row) return { error: 'NOT_FOUND' as const };
    const [item] = await this.enrich([row]);
    return { item };
  }

  async remove(threadId: string, actor: CommunityActor) {
    const current = await this.prisma.question.findFirst({
      where: { id: threadId, visibility: 'PUBLIC', isHidden: false, deletedAt: null },
      select: { id: true, userId: true, lockedAt: true },
    });
    if (!current) return { error: 'NOT_FOUND' as const };
    if (current.lockedAt) return { error: 'LOCKED' as const };
    if (current.userId !== actor.userId && actor.role !== 'ADMIN') return { error: 'FORBIDDEN' as const };
    const removed = await this.prisma.question.updateMany({
      where: { id: threadId, visibility: 'PUBLIC', isHidden: false, deletedAt: null, lockedAt: null },
      data: {
        deletedAt: new Date(),
        deletedReason: actor.role === 'ADMIN' ? 'Removed by moderation' : 'Removed by author',
        lockedAt: new Date(),
        lockedReason: 'Thread removed',
      },
    });
    if (removed.count !== 1) {
      const error = await this.threadMutationError(this.prisma, threadId);
      return { error: error ?? 'NOT_FOUND' as const };
    }
    return { removed: true };
  }

  async reply(threadId: string, input: ReplyInput, actor: CommunityActor) {
    const content = normalizeCommunityText(input.content, 5000);
    if (!content) return { error: 'VALIDATION' as const };
    const thread = await this.prisma.question.findFirst({
      where: { id: threadId, visibility: 'PUBLIC', isHidden: false, deletedAt: null },
      select: { id: true, lockedAt: true },
    });
    if (!thread) return { error: 'NOT_FOUND' as const };
    if (thread.lockedAt) return { error: 'LOCKED' as const };
    const answer = await this.prisma.$transaction(async (tx) => {
      const gate = await this.acquireUnlockedThread(tx, threadId);
      if (gate) return { error: gate };
      const created = await tx.answer.create({
        data: { questionId: threadId, enrollmentId: null, userId: actor.userId, userRole: actor.role || 'LEARNER', content, isInstructor: actor.role === 'CREATOR' || actor.role === 'ADMIN' },
      });
      await tx.question.update({ where: { id: threadId }, data: { isAnswered: true, updatedAt: new Date() } });
      return { item: created };
    });
    if ('error' in answer) return { error: answer.error };
    const users = await getUsersBatch([actor.userId]);
    return { item: this.presentReply(answer.item, users) };
  }

  async updateReply(threadId: string, replyId: string, input: ReplyInput, actor: CommunityActor) {
    const content = normalizeCommunityText(input.content, 5000);
    if (!content) return { error: 'VALIDATION' as const };
    const current = await this.prisma.answer.findFirst({ where: { id: replyId, questionId: threadId, isHidden: false, deletedAt: null, question: { visibility: 'PUBLIC', isHidden: false, deletedAt: null } } });
    if (!current) return { error: 'NOT_FOUND' as const };
    if (current.userId !== actor.userId && actor.role !== 'ADMIN') return { error: 'FORBIDDEN' as const };
    const answer = await this.prisma.$transaction(async (tx) => {
      const gate = await this.acquireUnlockedThread(tx, threadId);
      if (gate) return { error: gate };
      const updated = await tx.answer.updateMany({
        where: { id: replyId, questionId: threadId, isHidden: false, deletedAt: null },
        data: { content, updatedAt: new Date() },
      });
      if (updated.count !== 1) return { error: 'NOT_FOUND' as const };
      const item = await tx.answer.findUnique({ where: { id: replyId } });
      return item ? { item } : { error: 'NOT_FOUND' as const };
    });
    if ('error' in answer) return { error: answer.error };
    const users = await getUsersBatch([answer.item.userId]);
    return { item: this.presentReply(answer.item, users) };
  }

  async removeReply(threadId: string, replyId: string, actor: CommunityActor) {
    const current = await this.prisma.answer.findFirst({ where: { id: replyId, questionId: threadId, isHidden: false, deletedAt: null, question: { visibility: 'PUBLIC', isHidden: false, deletedAt: null } }, select: { id: true, userId: true } });
    if (!current) return { error: 'NOT_FOUND' as const };
    if (current.userId !== actor.userId && actor.role !== 'ADMIN') return { error: 'FORBIDDEN' as const };
    const removed = await this.prisma.$transaction(async (tx) => {
      const gate = await this.acquireUnlockedThread(tx, threadId);
      if (gate) return { error: gate };
      const result = await tx.answer.updateMany({
        where: { id: replyId, questionId: threadId, isHidden: false, deletedAt: null },
        data: { deletedAt: new Date(), deletedReason: actor.role === 'ADMIN' ? 'Removed by moderation' : 'Removed by author' },
      });
      return result.count === 1 ? { removed: true as const } : { error: 'NOT_FOUND' as const };
    });
    if ('error' in removed) return { error: removed.error };
    return { removed: true };
  }

  async report(threadId: string, replyId: string | undefined, reasonInput: unknown, actor: CommunityActor) {
    const reason = normalizeCommunityText(reasonInput, 1000);
    if (!reason) return { error: 'VALIDATION' as const };
    const thread = await this.prisma.question.findFirst({ where: { id: threadId, visibility: 'PUBLIC', isHidden: false }, select: { id: true } });
    if (!thread) return { error: 'NOT_FOUND' as const };
    if (replyId) {
      const reply = await this.prisma.answer.findFirst({ where: { id: replyId, questionId: threadId, isHidden: false }, select: { id: true } });
      if (!reply) return { error: 'NOT_FOUND' as const };
    }
    const report = await this.prisma.communityReport.create({ data: { questionId: threadId, answerId: replyId || null, reporterId: actor.userId, reason } });
    return { item: { id: report.id, status: report.status } };
  }

  async listReports(statusInput: unknown) {
    const status = normalizeCommunityText(statusInput, 20)?.toUpperCase() || 'OPEN';
    if (!['OPEN', 'RESOLVED', 'DISMISSED'].includes(status)) return { error: 'VALIDATION' as const };
    const rows = await this.prisma.communityReport.findMany({
      where: { status },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, questionId: true, answerId: true, reporterId: true, reason: true, status: true, resolvedById: true, resolvedAt: true, createdAt: true, question: { select: { title: true } } },
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        questionId: row.questionId,
        answerId: row.answerId,
        reporterId: row.reporterId,
        reason: row.reason,
        status: row.status,
        resolvedById: row.resolvedById,
        resolvedAt: row.resolvedAt,
        createdAt: row.createdAt,
        threadTitle: row.question.title,
      })),
    };
  }

  async resolveReport(reportId: string, statusInput: unknown, reasonInput: unknown, actor: CommunityActor, commandIdInput?: unknown) {
    const status = normalizeCommunityText(statusInput, 20)?.toUpperCase();
    const reason = normalizeCommunityText(reasonInput, 1000);
    if (!status || !['RESOLVED', 'DISMISSED'].includes(status) || !reason) return { error: 'VALIDATION' as const };
    const current = await this.prisma.communityReport.findUnique({ where: { id: reportId }, select: { id: true, questionId: true } });
    if (!current) return { error: 'NOT_FOUND' as const };
    const commandId = typeof commandIdInput === 'string' && commandIdInput.trim()
      ? commandIdInput.trim()
      : `community-report:${reportId}:${status}`;
    const duplicate = await this.prisma.communityModerationAction.findUnique({ where: { commandId } });
    if (duplicate) return { item: { id: reportId, status, resolvedAt: duplicate.createdAt } };
    const resolvedAt = new Date();
    const report = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.communityReport.update({ where: { id: reportId }, data: { status, resolvedById: actor.userId, resolvedAt } });
      await tx.communityModerationAction.create({ data: { questionId: current.questionId, commandId, actorId: actor.userId, action: `REPORT_${status}`, reason, policyVersion: GOVERNANCE_POLICY_VERSION, evidenceHash: hashEvidence({ reportId, status, reason }) } });
      return updated;
    });
    return { item: { id: report.id, status: report.status, resolvedAt: report.resolvedAt } };
  }

  async moderate(threadId: string, actionInput: unknown, reasonInput: unknown, actor: CommunityActor, commandIdInput?: unknown) {
    const action = normalizeCommunityText(actionInput, 40)?.toUpperCase();
    const reason = normalizeCommunityText(reasonInput, 1000);
    if (!action || !['HIDE', 'RESTORE', 'LOCK', 'UNLOCK'].includes(action) || !reason) return { error: 'VALIDATION' as const };
    const thread = await this.prisma.question.findUnique({ where: { id: threadId }, select: { id: true } });
    if (!thread) return { error: 'NOT_FOUND' as const };
    const commandId = typeof commandIdInput === 'string' && commandIdInput.trim()
      ? commandIdInput.trim()
      : `community-moderation:${threadId}:${action}`;
    const duplicate = await this.prisma.communityModerationAction.findUnique({ where: { commandId } });
    if (duplicate) return { item: { threadId, action, reason, commandId } };
    const data = action === 'HIDE'
      ? { isHidden: true, hiddenReason: reason }
      : action === 'RESTORE'
        ? { isHidden: false, hiddenReason: null }
        : action === 'LOCK'
          ? { lockedAt: new Date(), lockedReason: reason }
          : { lockedAt: null, lockedReason: null };
    await this.prisma.$transaction([
      this.prisma.question.update({ where: { id: threadId }, data }),
      this.prisma.communityModerationAction.create({ data: { questionId: threadId, commandId, actorId: actor.userId, action, reason, policyVersion: GOVERNANCE_POLICY_VERSION, evidenceHash: hashEvidence({ threadId, action, reason }) } }),
    ]);
    return { item: { threadId, action, reason, commandId } };
  }

  private normalizeThreadInput(input: CommunityInput, partial = false) {
    const title = normalizeCommunityText(input.title, 200);
    const content = normalizeCommunityText(input.content, 5000);
    const kind = typeof input.kind === 'string' && ['QUESTION', 'DISCUSSION'].includes(input.kind.toUpperCase()) ? input.kind.toUpperCase() as CommunityPostType : 'DISCUSSION';
    const topicKey = input.topicKey === undefined && partial ? undefined : normalizeCommunityText(input.topicKey, 80);
    const tags = input.tags === undefined && partial ? undefined : normalizeCommunityTags(input.tags);
    const contextType = input.contextType === undefined && partial ? undefined : (input.contextType === 'COURSE' || input.contextType === 'NEWS' ? input.contextType : null);
    const contextId = input.contextId === undefined && partial ? undefined : normalizeCommunityText(input.contextId, 160);
    if (!title || !content || (contextType && !contextId)) return null;
    return { title, content, kind, topicKey, tags, contextType, contextId };
  }

  private async enrich(rows: any[]) {
    const userIds = [...new Set(rows.flatMap((row) => [row.userId, ...(row.answers || []).map((answer: { userId: string }) => answer.userId)]).filter(Boolean))];
    const users = await getUsersBatch(userIds);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      content: row.content,
      kind: row.kind,
      topicKey: row.topicKey,
      tags: asPublicTags(row.tags),
      courseId: row.courseId,
      contextType: row.contextType,
      contextId: row.contextId,
      isLocked: Boolean(row.lockedAt),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      replyCount: (row.answers || []).filter((answer: any) => !answer.deletedAt).length,
      author: publicAuthor(row.userId, users),
      replies: (row.answers || []).map((answer: any) => this.presentReply(answer, users)),
    }));
  }

  private async acquireUnlockedThread(tx: any, threadId: string): Promise<'LOCKED' | 'NOT_FOUND' | null> {
    // Updating the parent first both serializes this child mutation with LOCK
    // moderation and makes PostgreSQL recheck the unlocked predicate after a
    // concurrent transaction releases its row lock.
    const acquired = await tx.question.updateMany({
      where: { id: threadId, visibility: 'PUBLIC', isHidden: false, deletedAt: null, lockedAt: null },
      data: { updatedAt: new Date() },
    });
    if (acquired.count === 1) return null;
    return (await this.threadMutationError(tx, threadId)) ?? 'NOT_FOUND';
  }

  private async threadMutationError(db: any, threadId: string): Promise<'LOCKED' | 'NOT_FOUND' | null> {
    const current = await db.question.findUnique({
      where: { id: threadId },
      select: { visibility: true, isHidden: true, deletedAt: true, lockedAt: true },
    });
    if (!current || current.visibility !== 'PUBLIC' || current.isHidden || current.deletedAt) return 'NOT_FOUND';
    return current.lockedAt ? 'LOCKED' : null;
  }

  private presentReply(answer: any, users: Record<string, UserSummary>) {
    return {
      id: answer.id,
      content: answer.deletedAt ? 'Phản hồi này đã được xóa.' : answer.content,
      author: publicAuthor(answer.userId, users),
      createdAt: answer.createdAt,
      updatedAt: answer.updatedAt,
      deleted: Boolean(answer.deletedAt),
    };
  }
}
