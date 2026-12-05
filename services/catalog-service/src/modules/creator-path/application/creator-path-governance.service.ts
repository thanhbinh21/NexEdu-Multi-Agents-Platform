import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type {
  CreatorLearningPathAdminDetailDto,
  CreatorLearningPathAdminListDto,
  CreatorLearningPathAdminListItemDto,
  CreatorLearningPathAdminModerationInput,
  CreatorLearningPathModerationHistoryDto,
  CreatorLearningPathPublicationDto,
  CreatorLearningPathSubmissionHistoryDto,
  CreatorPathFeedbackAdminListDto,
  CreatorPathFeedbackReplyInput,
  CreatorPathFeedbackResolveInput,
  CreatorPathFeedbackThreadCreateInput,
  CreatorPathFeedbackThreadDto,
  CreatorPathFeedbackStatus,
} from '@lms/types';
import { parseCreatorLearningPathDocument } from '@lms/types';
import { Prisma } from '../../../generated/prisma/index.js';
import type { Prisma as PrismaTypes } from '../../../generated/prisma/index.js';
import { checkCreatorMutationEligibility, fetchInternalUsersBatch, resolveCreatorAvatar } from '../../../infrastructure/clients/auth-client.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { enqueueCourseNotificationIntent } from '../../../infrastructure/messaging/notification-outbox/notification-outbox.js';

type Actor = { id: string; role: string; traceId: string };
type FeedbackQuery = { page?: number; limit?: number; status?: CreatorPathFeedbackStatus; search?: string };
type AdminPathQuery = {
  page?: number;
  limit?: number;
  status?: string;
  moderationStatus?: 'VISIBLE' | 'HIDDEN';
  feedbackStatus?: CreatorPathFeedbackStatus;
  search?: string;
  publishedFrom?: Date;
  publishedToExclusive?: Date;
};

const OPEN_FEEDBACK_STATUSES: CreatorPathFeedbackStatus[] = ['WAITING_CREATOR', 'WAITING_ADMIN'];
const FEEDBACK_INCLUDE = {
  path: { select: { id: true, slug: true } },
  publication: { select: { snapshot: true } },
  messages: { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }] },
};
const COMMAND_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_PATTERN = /[\u0000-\u001f\u007f]/u;

function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
}

function hash(value: unknown): string {
  return createHash('sha256').update(canonical(value)).digest('hex');
}

function assertRole(actor: Actor, role: 'ADMIN' | 'CREATOR'): void {
  if (actor.role.toUpperCase() !== role) throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này.');
}

function assertCommandId(commandId: string): void {
  if (!COMMAND_ID_PATTERN.test(commandId)) throw new BadRequestException('Mã thao tác không hợp lệ. Hãy thử lại.');
}

function normalizeText(value: unknown, min: number, max: number, label: string, allowMultiline = false): string {
  if (typeof value !== 'string') throw new BadRequestException(`${label} không hợp lệ.`);
  const normalized = value.trim();
  const forbiddenControls = allowMultiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u : CONTROL_PATTERN;
  if (normalized.length < min || normalized.length > max || forbiddenControls.test(normalized)) {
    throw new BadRequestException(`${label} cần có từ ${min} đến ${max} ký tự.`);
  }
  return normalized;
}

function toModerationHistory(row: Record<string, unknown>): CreatorLearningPathModerationHistoryDto {
  return {
    id: String(row.id),
    pathId: String(row.pathId),
    action: row.action as CreatorLearningPathModerationHistoryDto['action'],
    fromStatus: row.fromStatus as CreatorLearningPathModerationHistoryDto['fromStatus'],
    toStatus: row.toStatus as CreatorLearningPathModerationHistoryDto['toStatus'],
    moderationVersion: Number(row.moderationVersion),
    reason: String(row.reason),
    actorId: String(row.actorId),
    createdAt: (row.createdAt as Date).toISOString(),
    commandId: String(row.commandId),
  };
}

function toPublication(row: Record<string, unknown>): CreatorLearningPathPublicationDto {
  return {
    id: String(row.id), revision: Number(row.revision), draftRevision: Number(row.draftRevision),
    fingerprint: String(row.fingerprint), snapshot: row.snapshot as CreatorLearningPathPublicationDto['snapshot'],
    publishedBy: String(row.publishedBy), publishedAt: (row.publishedAt as Date).toISOString(),
  };
}

function toSubmissionHistory(row: Record<string, unknown>): CreatorLearningPathSubmissionHistoryDto {
  return {
    id: String(row.id), pathId: String(row.pathId), submittedBy: String(row.submittedBy),
    draftRevision: Number(row.draftRevision), fingerprint: String(row.fingerprint),
    snapshot: row.snapshot as CreatorLearningPathSubmissionHistoryDto['snapshot'],
    revision: Number(row.revision), status: String(row.status), reason: (row.reason as string | null) ?? null,
    reviewedBy: (row.reviewedBy as string | null) ?? null,
    reviewedAt: row.reviewedAt ? (row.reviewedAt as Date).toISOString() : null,
    createdAt: (row.createdAt as Date).toISOString(),
  };
}

function toFeedbackThread(row: Record<string, any>): CreatorPathFeedbackThreadDto {
  let pathTitle = 'Lộ trình Creator';
  try { pathTitle = parseCreatorLearningPathDocument(row.publication?.snapshot).title; } catch { /* Historical invalid snapshots remain visible to Admin with a safe fallback title. */ }
  const messages = Array.isArray(row.messages) ? row.messages : [];
  return {
    id: String(row.id),
    pathId: String(row.pathId),
    pathSlug: String(row.path?.slug ?? ''),
    pathTitle,
    creatorId: String(row.creatorId),
    subject: String(row.subject),
    status: row.status as CreatorPathFeedbackThreadDto['status'],
    publicRevision: Number(row.publicRevision),
    publicFingerprint: String(row.publicFingerprint),
    reportState: messages.some((message: Record<string, unknown>) => message.authorRole === 'CREATOR' && message.reportUpdated === true) ? 'UPDATED' : 'OPEN',
    createdBy: String(row.createdBy),
    createdAt: (row.createdAt as Date).toISOString(),
    updatedAt: (row.updatedAt as Date).toISOString(),
    messages: messages.map((message: Record<string, unknown>) => ({
      id: String(message.id), authorId: String(message.authorId),
      authorRole: message.authorRole as 'CREATOR' | 'ADMIN', message: String(message.message),
      reportUpdated: message.reportUpdated === true,
      updatedPublicRevision: typeof message.updatedPublicRevision === 'number' ? message.updatedPublicRevision : null,
      createdAt: (message.createdAt as Date).toISOString(),
    })),
  };
}

function pageValues(query: { page?: number; limit?: number }) {
  const page = Number.isSafeInteger(query.page) ? Math.max(1, query.page ?? 1) : 1;
  const limit = Number.isSafeInteger(query.limit) ? Math.min(100, Math.max(1, query.limit ?? 20)) : 20;
  return { page, limit, skip: (page - 1) * limit };
}

@Injectable()
export class CreatorPathGovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertCreatorEligible(actor: Actor): Promise<void> {
    assertRole(actor, 'CREATOR');
    const decision = await checkCreatorMutationEligibility(actor.id, actor.role, actor.traceId);
    if (decision.allowed) return;
    if (decision.statusCode === 503) throw new ServiceUnavailableException('Không thể xác minh quyền Creator lúc này. Hãy thử lại sau.');
    throw new ForbiddenException('Tài khoản Creator chưa đủ điều kiện thực hiện thao tác này.');
  }

  private async readReceipt(client: PrismaTypes.TransactionClient | PrismaService, actorId: string, commandId: string, operation: string, subjectId: string, requestHash: string) {
    const receipt = await client.creatorLearningPathCommand.findUnique({ where: { actorId_commandId: { actorId, commandId } } });
    if (!receipt) return null;
    if (receipt.operation !== operation || receipt.subjectId !== subjectId || receipt.requestHash !== requestHash) {
      throw new ConflictException('Mã thao tác này đã được dùng cho một yêu cầu khác. Hãy tải lại và thử lại.');
    }
    return receipt.result as Record<string, unknown>;
  }

  async moderatePath(actor: Actor, pathId: string, input: CreatorLearningPathAdminModerationInput): Promise<Record<string, unknown>> {
    assertRole(actor, 'ADMIN');
    assertCommandId(input.commandId);
    if (!Number.isSafeInteger(input.expectedModerationVersion) || input.expectedModerationVersion < 0) {
      throw new BadRequestException('Phiên bản kiểm duyệt không hợp lệ. Hãy tải lại lộ trình.');
    }
    if (input.action !== 'HIDE' && input.action !== 'UNHIDE') throw new BadRequestException('Thao tác kiểm duyệt không hợp lệ.');
    const reason = normalizeText(input.reason, 5, 1_000, 'Lý do kiểm duyệt');
    const payload = { pathId, expectedModerationVersion: input.expectedModerationVersion, action: input.action, reason };
    const requestHash = hash(payload);
    const operation = `MODERATE_PATH_${input.action}`;
    const receipt = await this.readReceipt(this.prisma, actor.id, input.commandId, operation, pathId, requestHash);
    if (receipt) return { ...(receipt.path as object), replayed: true };

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_learning_paths WHERE id = ${pathId} FOR UPDATE`;
      const raced = await this.readReceipt(tx, actor.id, input.commandId, operation, pathId, requestHash);
      if (raced) return { ...(raced.path as object), replayed: true };
      const path = await tx.creatorLearningPath.findUnique({ where: { id: pathId } });
      if (!path || path.publishedAt === null) throw new NotFoundException('Lộ trình đã xuất bản không còn tồn tại.');
      if (path.moderationVersion !== input.expectedModerationVersion) {
        throw new ConflictException('Trạng thái kiểm duyệt đã thay đổi. Hãy tải lại trước khi tiếp tục.');
      }
      const nextStatus = input.action === 'HIDE' ? 'HIDDEN' : 'VISIBLE';
      let updated = path;
      if (path.moderationStatus !== nextStatus) {
        updated = await tx.creatorLearningPath.update({
          where: { id: pathId },
          data: {
            moderationStatus: nextStatus,
            moderationVersion: { increment: 1 },
            moderationReason: input.action === 'HIDE' ? reason : null,
            moderatedBy: actor.id,
            moderatedAt: new Date(),
          },
        });
        await tx.creatorLearningPathModerationAction.create({ data: {
          pathId, commandId: input.commandId, action: input.action,
          fromStatus: path.moderationStatus, toStatus: nextStatus,
          moderationVersion: updated.moderationVersion, actorId: actor.id, reason, traceId: actor.traceId,
        } });
        await enqueueCourseNotificationIntent(tx, {
          eventId: `creator-path-moderation:${pathId}:${input.commandId}`,
          type: 'MODERATION_DECISION',
          title: input.action === 'HIDE' ? 'Lộ trình Creator đã được ẩn' : 'Lộ trình Creator đã được gỡ ẩn',
          body: input.action === 'HIDE'
            ? 'Admin đã ẩn lộ trình. Mở Creator Studio để xem lý do và gửi phản hồi.'
            : 'Admin đã gỡ ẩn lộ trình Creator.',
          recipientUserId: path.creatorId, recipientRole: 'CREATOR',
          metadata: { route: `/creator/studio/learning-paths/${pathId}`, pathId },
          sourceResourceType: 'CREATOR_LEARNING_PATH', sourceResourceId: pathId, traceId: actor.traceId,
        });
      }
      const result = {
        path: {
          id: updated.id, slug: updated.slug, status: updated.status,
          moderationStatus: updated.moderationStatus, moderationVersion: updated.moderationVersion,
          moderationReason: updated.moderationReason, moderatedBy: updated.moderatedBy,
          moderatedAt: updated.moderatedAt?.toISOString() ?? null,
          publicRevision: updated.publicRevision, archivedAt: updated.archivedAt?.toISOString() ?? null,
        },
      };
      await tx.creatorLearningPathCommand.create({ data: {
        actorId: actor.id, commandId: input.commandId, operation, subjectId: pathId, pathId,
        requestHash, result: result as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
      } });
      return { ...result.path, replayed: false };
    });
  }

  async getModerationHistory(actor: Actor, pathId: string): Promise<CreatorLearningPathModerationHistoryDto[]> {
    assertRole(actor, 'ADMIN');
    const path = await this.prisma.creatorLearningPath.findFirst({ where: { id: pathId, publishedAt: { not: null } }, select: { id: true } });
    if (!path) throw new NotFoundException('Lộ trình đã xuất bản không còn tồn tại.');
    const rows = await this.prisma.creatorLearningPathModerationAction.findMany({ where: { pathId }, orderBy: { createdAt: 'desc' }, take: 100 });
    return rows.map((row) => toModerationHistory(row as unknown as Record<string, unknown>));
  }

  async listAdminPaths(actor: Actor, query: AdminPathQuery, traceId: string): Promise<CreatorLearningPathAdminListDto> {
    assertRole(actor, 'ADMIN');
    const paging = pageValues(query);
    const where: PrismaTypes.CreatorLearningPathWhereInput = { publishedAt: { not: null } };
    if (query.status) where.status = query.status;
    if (query.moderationStatus) where.moderationStatus = query.moderationStatus;
    if (query.feedbackStatus) where.feedbackThreads = { some: { status: query.feedbackStatus } };
    if (query.publishedFrom || query.publishedToExclusive) {
      where.publishedAt = { not: null, ...(query.publishedFrom ? { gte: query.publishedFrom } : {}), ...(query.publishedToExclusive ? { lt: query.publishedToExclusive } : {}) };
    }
    const search = query.search?.trim().slice(0, 160);
    if (search) {
      where.OR = [
        { id: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
        { creatorId: { contains: search, mode: 'insensitive' } },
        { publicSnapshot: { path: ['title'], string_contains: search, mode: 'insensitive' } },
      ];
    }
    const [rows, total, publishedCount, hiddenCount, openFeedbackCount] = await Promise.all([
      this.prisma.creatorLearningPath.findMany({
        where, skip: paging.skip, take: paging.limit,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        include: { feedbackThreads: { where: { status: { in: OPEN_FEEDBACK_STATUSES } }, select: { id: true } } },
      }),
      this.prisma.creatorLearningPath.count({ where }),
      this.prisma.creatorLearningPath.count({ where: { publishedAt: { not: null }, archivedAt: null, moderationStatus: 'VISIBLE' } }),
      this.prisma.creatorLearningPath.count({ where: { publishedAt: { not: null }, moderationStatus: 'HIDDEN' } }),
      this.prisma.creatorPathFeedbackThread.count({ where: { status: { in: OPEN_FEEDBACK_STATUSES }, path: { is: { publishedAt: { not: null } } } } }),
    ]);
    const items = await this.toAdminListItems(rows, traceId);
    return {
      items,
      pagination: { page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit) },
      summary: { publishedCount, hiddenCount, openFeedbackCount },
    };
  }

  async getAdminPathDetail(actor: Actor, pathId: string, traceId: string): Promise<CreatorLearningPathAdminDetailDto> {
    assertRole(actor, 'ADMIN');
    const path = await this.prisma.creatorLearningPath.findFirst({
      where: { id: pathId, publishedAt: { not: null } },
      include: {
        publications: { orderBy: { revision: 'desc' } },
        moderationActions: { orderBy: { createdAt: 'desc' }, take: 100 },
        submissions: { orderBy: { createdAt: 'desc' }, take: 100 },
        feedbackThreads: { orderBy: { updatedAt: 'desc' }, include: FEEDBACK_INCLUDE },
      },
    });
    if (!path) throw new NotFoundException('Lộ trình đã xuất bản không còn tồn tại.');
    const [item] = await this.toAdminListItems([{ ...path, feedbackThreads: path.feedbackThreads.filter((thread) => OPEN_FEEDBACK_STATUSES.includes(thread.status as CreatorPathFeedbackStatus)) }], traceId);
    const feedbackThreads = path.feedbackThreads.map((thread) => toFeedbackThread(thread as unknown as Record<string, any>));
    return {
      path: { ...item, publicSnapshot: path.publicSnapshot as CreatorLearningPathAdminDetailDto['path']['publicSnapshot'] },
      publicationHistory: path.publications.map((publication) => toPublication(publication as unknown as Record<string, unknown>)),
      moderationHistory: path.moderationActions.map((action) => toModerationHistory(action as unknown as Record<string, unknown>)),
      submissionHistory: path.submissions.map((submission) => toSubmissionHistory(submission as unknown as Record<string, unknown>)),
      feedbackThreads,
    };
  }

  private async toAdminListItems(rows: Array<Record<string, any>>, traceId: string): Promise<CreatorLearningPathAdminListItemDto[]> {
    if (rows.length === 0) return [];
    const creatorIds = [...new Set(rows.map((row) => String(row.creatorId)))];
    const users = await fetchInternalUsersBatch(creatorIds, traceId);
    const parsed = rows.map((row) => {
      try { return { row, document: parseCreatorLearningPathDocument(row.publicSnapshot) }; }
      catch { return { row, document: null }; }
    });
    const contentIds = [...new Set(parsed.flatMap(({ document }) => document?.stages.flatMap((stage) => stage.entries.flatMap((entry) => entry.kind === 'CONTENT' ? [entry.contentId] : [])) ?? []))];
    const courses = contentIds.length ? await this.prisma.course.findMany({
      where: { id: { in: contentIds }, instructorId: { in: creatorIds }, creatorResourceKind: 'CONTENT' },
      select: { id: true, instructorId: true, price: true, status: true, discoveryStatus: true, servingStatus: true, saleStatus: true },
    }) : [];
    const coursesById = new Map(courses.map((course) => [course.id, course]));
    return parsed.map(({ row, document }) => {
      const entries = document?.stages.flatMap((stage) => stage.entries) ?? [];
      const contentEntries = entries.filter((entry) => entry.kind === 'CONTENT');
      const uniqueContentIds = [...new Set(contentEntries.flatMap((entry) => entry.kind === 'CONTENT' ? [entry.contentId] : []))];
      const creator = users[String(row.creatorId)];
      const validPrices = uniqueContentIds.map((contentId) => {
        const course = coursesById.get(contentId);
        if (!course || course.instructorId !== row.creatorId || course.status !== 'PUBLISHED' || course.discoveryStatus !== 'VISIBLE'
          || course.servingStatus !== 'AVAILABLE' || (Number(course.price) > 0 && course.saleStatus !== 'OPEN')) return null;
        const price = Number(course.price);
        return Number.isSafeInteger(price) && price >= 0 ? price : null;
      });
      const allPriced = uniqueContentIds.length > 0 && validPrices.every((price) => price !== null);
      const moderationStatus = (row.moderationStatus ?? 'VISIBLE') as 'VISIBLE' | 'HIDDEN';
      const feedbackThreads = Array.isArray(row.feedbackThreads) ? row.feedbackThreads : [];
      return {
        id: String(row.id), slug: String(row.slug), title: document?.title ?? 'Lộ trình Creator',
        creatorId: String(row.creatorId), creatorName: creator?.name ?? null,
        creatorAvatar: resolveCreatorAvatar(creator, null),
        contentCount: uniqueContentIds.length, learningMode: document?.learningMode ?? 'FREE',
        priceVnd: document?.pricingModel === 'PATH_FIXED' ? document.priceVnd ?? null
          : allPriced ? validPrices.reduce<number>((total, price) => total + (price ?? 0), 0) : null,
        status: row.status as CreatorLearningPathAdminListItemDto['status'],
        publicRevision: typeof row.publicRevision === 'number' ? row.publicRevision : null,
        publicFingerprint: row.publicFingerprint ?? null,
        publishedAt: row.publishedAt?.toISOString() ?? null,
        archivedAt: row.archivedAt?.toISOString() ?? null,
        moderationStatus,
        moderationVersion: Number(row.moderationVersion ?? 0),
        moderationReason: row.moderationReason ?? null,
        moderatedBy: row.moderatedBy ?? null,
        moderatedAt: row.moderatedAt?.toISOString() ?? null,
        adminHiddenAt: moderationStatus === 'HIDDEN' ? row.moderatedAt?.toISOString() ?? null : null,
        openFeedbackCount: feedbackThreads.length,
      };
    });
  }

  async createFeedbackThread(actor: Actor, pathId: string, input: CreatorPathFeedbackThreadCreateInput): Promise<CreatorPathFeedbackThreadDto> {
    assertRole(actor, 'ADMIN');
    assertCommandId(input.commandId);
    if (!Number.isSafeInteger(input.expectedPublicRevision) || input.expectedPublicRevision < 0) throw new BadRequestException('Phiên bản công khai không hợp lệ.');
    const subject = normalizeText(input.subject, 3, 120, 'Tiêu đề góp ý');
    const message = normalizeText(input.message, 1, 4_000, 'Nội dung góp ý', true);
    const payload = { pathId, expectedPublicRevision: input.expectedPublicRevision, subject, message };
    const requestHash = hash(payload);
    const receipt = await this.readReceipt(this.prisma, actor.id, input.commandId, 'CREATE_PATH_FEEDBACK', pathId, requestHash);
    if (receipt) return { ...(receipt.thread as CreatorPathFeedbackThreadDto) };

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_learning_paths WHERE id = ${pathId} FOR UPDATE`;
      const raced = await this.readReceipt(tx, actor.id, input.commandId, 'CREATE_PATH_FEEDBACK', pathId, requestHash);
      if (raced) return { ...(raced.thread as CreatorPathFeedbackThreadDto) };
      const path = await tx.creatorLearningPath.findUnique({ where: { id: pathId } });
      if (!path || path.publishedAt === null) throw new NotFoundException('Lộ trình đã xuất bản không còn tồn tại.');
      const publication = await tx.creatorLearningPathPublication.findUnique({
        where: { pathId_revision: { pathId, revision: input.expectedPublicRevision } },
      });
      if (!publication) throw new ConflictException('Phiên bản công khai đã thay đổi. Hãy tải lại lộ trình.');
      const thread = await tx.creatorPathFeedbackThread.create({ data: {
        pathId, publicationId: publication.id, creatorId: path.creatorId,
        publicRevision: publication.revision, publicFingerprint: publication.fingerprint,
        subject, status: 'WAITING_CREATOR', createdBy: actor.id,
      } });
      await tx.creatorPathFeedbackMessage.create({ data: {
        threadId: thread.id, authorId: actor.id, authorRole: 'ADMIN', message,
        reportUpdated: false, updatedPublicRevision: null, commandId: input.commandId,
      } });
      const resultThread = await tx.creatorPathFeedbackThread.findUnique({ where: { id: thread.id }, include: FEEDBACK_INCLUDE });
      if (!resultThread) throw new ConflictException('Không thể tải lại trao đổi vừa tạo. Hãy thử lại.');
      const result = toFeedbackThread(resultThread as unknown as Record<string, any>);
      await enqueueCourseNotificationIntent(tx, {
        eventId: `creator-path-feedback:${thread.id}:created`,
        type: 'MODERATION_DECISION', title: 'Góp ý lộ trình Creator',
        body: 'Admin đã gửi góp ý riêng cho lộ trình Creator của bạn.',
        recipientUserId: path.creatorId, recipientRole: 'CREATOR',
        metadata: { route: `/creator/studio/learning-paths/${pathId}`, pathId, threadId: thread.id },
        sourceResourceType: 'CREATOR_PATH_FEEDBACK_THREAD', sourceResourceId: thread.id, traceId: actor.traceId,
      });
      await tx.creatorLearningPathCommand.create({ data: {
        actorId: actor.id, commandId: input.commandId, operation: 'CREATE_PATH_FEEDBACK', subjectId: pathId, pathId,
        requestHash, result: { thread: result } as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
      } });
      return result;
    });
  }

  async listCreatorFeedbackThreads(actor: Actor, pathId: string): Promise<CreatorPathFeedbackThreadDto[]> {
    await this.assertCreatorEligible(actor);
    const owned = await this.prisma.creatorLearningPath.findFirst({ where: { id: pathId, creatorId: actor.id, status: { not: 'DELETED' } }, select: { id: true } });
    if (!owned) throw new NotFoundException('Lộ trình Creator không tồn tại.');
    const threads = await this.prisma.creatorPathFeedbackThread.findMany({
      where: { pathId, creatorId: actor.id }, orderBy: { updatedAt: 'desc' }, include: FEEDBACK_INCLUDE,
    });
    return threads.map((thread) => toFeedbackThread(thread as unknown as Record<string, any>));
  }

  async replyToFeedbackThread(actor: Actor, pathId: string, threadId: string, input: CreatorPathFeedbackReplyInput): Promise<CreatorPathFeedbackThreadDto> {
    await this.assertCreatorEligible(actor);
    return this.appendFeedbackMessage(actor, pathId, threadId, input, 'CREATOR');
  }

  async replyToAdminFeedbackThread(actor: Actor, threadId: string, input: CreatorPathFeedbackReplyInput): Promise<CreatorPathFeedbackThreadDto> {
    assertRole(actor, 'ADMIN');
    return this.appendFeedbackMessage(actor, undefined, threadId, input, 'ADMIN');
  }

  private async appendFeedbackMessage(
    actor: Actor,
    pathId: string | undefined,
    threadId: string,
    input: CreatorPathFeedbackReplyInput,
    role: 'CREATOR' | 'ADMIN',
  ): Promise<CreatorPathFeedbackThreadDto> {
    assertCommandId(input.commandId);
    const message = normalizeText(input.message, 1, 4_000, 'Nội dung trả lời', true);
    const reportUpdated = role === 'CREATOR' && input.reportUpdated === true;
    if (input.reportUpdated !== undefined && typeof input.reportUpdated !== 'boolean') throw new BadRequestException('Trạng thái cập nhật báo cáo không hợp lệ.');
    if (role === 'ADMIN' && input.reportUpdated === true) throw new BadRequestException('Chỉ Creator mới có thể đánh dấu báo cáo đã cập nhật.');
    if (reportUpdated && (!Number.isSafeInteger(input.updatedPublicRevision) || (input.updatedPublicRevision ?? -1) < 0)) {
      throw new BadRequestException('Chọn phiên bản đã cập nhật trước khi gửi báo cáo.');
    }
    if (!reportUpdated && input.updatedPublicRevision !== undefined) {
      throw new BadRequestException('Phiên bản cập nhật chỉ được gửi cùng báo cáo của Creator.');
    }
    const payload = { pathId: pathId ?? null, threadId, message, reportUpdated, updatedPublicRevision: reportUpdated ? input.updatedPublicRevision : null };
    const requestHash = hash(payload);
    const operation = role === 'CREATOR' ? 'REPLY_PATH_FEEDBACK_CREATOR' : 'REPLY_PATH_FEEDBACK_ADMIN';
    const receipt = await this.readReceipt(this.prisma, actor.id, input.commandId, operation, threadId, requestHash);
    if (receipt) return { ...(receipt.thread as CreatorPathFeedbackThreadDto) };

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_path_feedback_threads WHERE id = ${threadId} FOR UPDATE`;
      const raced = await this.readReceipt(tx, actor.id, input.commandId, operation, threadId, requestHash);
      if (raced) return { ...(raced.thread as CreatorPathFeedbackThreadDto) };
      const thread = await tx.creatorPathFeedbackThread.findFirst({
        where: { id: threadId, ...(pathId ? { pathId, creatorId: actor.id } : {}) }, include: FEEDBACK_INCLUDE,
      });
      if (!thread) throw new NotFoundException('Trao đổi riêng không tồn tại.');
      if (thread.status === 'RESOLVED') throw new ConflictException('Trao đổi đã được xử lý và không thể gửi thêm phản hồi.');
      if (role === 'CREATOR' && thread.creatorId !== actor.id) throw new NotFoundException('Trao đổi riêng không tồn tại.');
      if (reportUpdated) {
        const revision = await tx.creatorLearningPathPublication.findUnique({
          where: { pathId_revision: { pathId: thread.pathId, revision: input.updatedPublicRevision! } },
          select: { revision: true },
        });
        if (!revision || revision.revision < thread.publicRevision) throw new ConflictException('Không tìm thấy phiên bản đã cập nhật của lộ trình.');
      }
      const nextStatus = role === 'CREATOR' ? 'WAITING_ADMIN' : 'WAITING_CREATOR';
      await tx.creatorPathFeedbackMessage.create({ data: {
        threadId, authorId: actor.id, authorRole: role, message, reportUpdated,
        updatedPublicRevision: reportUpdated ? input.updatedPublicRevision : null, commandId: input.commandId,
      } });
      await tx.creatorPathFeedbackThread.update({ where: { id: threadId }, data: { status: nextStatus } });
      const updated = await tx.creatorPathFeedbackThread.findUnique({ where: { id: threadId }, include: FEEDBACK_INCLUDE });
      if (!updated) throw new ConflictException('Không thể tải lại trao đổi. Hãy thử lại.');
      const result = toFeedbackThread(updated as unknown as Record<string, any>);
      await enqueueCourseNotificationIntent(tx, {
        eventId: `creator-path-feedback:${threadId}:${input.commandId}`,
        type: role === 'CREATOR' ? 'SUPPORT_CASE_UPDATED' : 'MODERATION_DECISION',
        title: 'Cập nhật góp ý lộ trình Creator',
        body: role === 'CREATOR' ? 'Creator đã phản hồi về lộ trình. Admin có thể xem lại trao đổi riêng.' : 'Admin đã trả lời trao đổi riêng về lộ trình Creator của bạn.',
        ...(role === 'ADMIN' ? { recipientUserId: thread.creatorId, recipientRole: 'CREATOR' as const } : {}),
        metadata: {
          route: role === 'CREATOR'
            ? `/admin/courses/creator-paths/${thread.pathId}?tab=feedback&threadId=${threadId}`
            : `/creator/studio/learning-paths/${thread.pathId}`,
          pathId: thread.pathId, threadId,
        },
        sourceResourceType: 'CREATOR_PATH_FEEDBACK_THREAD', sourceResourceId: threadId, traceId: actor.traceId,
      });
      await tx.creatorLearningPathCommand.create({ data: {
        actorId: actor.id, commandId: input.commandId, operation, subjectId: threadId, pathId: thread.pathId,
        requestHash, result: { thread: result } as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
      } });
      return result;
    });
  }

  async resolveFeedbackThread(actor: Actor, threadId: string, input: CreatorPathFeedbackResolveInput): Promise<CreatorPathFeedbackThreadDto> {
    assertRole(actor, 'ADMIN');
    assertCommandId(input.commandId);
    if (input.status !== 'RESOLVED') throw new BadRequestException('Trạng thái trao đổi không hợp lệ.');
    const requestHash = hash({ threadId, status: input.status });
    const receipt = await this.readReceipt(this.prisma, actor.id, input.commandId, 'RESOLVE_PATH_FEEDBACK', threadId, requestHash);
    if (receipt) return { ...(receipt.thread as CreatorPathFeedbackThreadDto) };
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creator_path_feedback_threads WHERE id = ${threadId} FOR UPDATE`;
      const raced = await this.readReceipt(tx, actor.id, input.commandId, 'RESOLVE_PATH_FEEDBACK', threadId, requestHash);
      if (raced) return { ...(raced.thread as CreatorPathFeedbackThreadDto) };
      const thread = await tx.creatorPathFeedbackThread.findUnique({ where: { id: threadId }, include: FEEDBACK_INCLUDE });
      if (!thread) throw new NotFoundException('Trao đổi riêng không tồn tại.');
      if (thread.status !== 'RESOLVED') await tx.creatorPathFeedbackThread.update({ where: { id: threadId }, data: { status: 'RESOLVED' } });
      const updated = await tx.creatorPathFeedbackThread.findUnique({ where: { id: threadId }, include: FEEDBACK_INCLUDE });
      if (!updated) throw new ConflictException('Không thể tải lại trao đổi. Hãy thử lại.');
      const result = toFeedbackThread(updated as unknown as Record<string, any>);
      await enqueueCourseNotificationIntent(tx, {
        eventId: `creator-path-feedback:${threadId}:${input.commandId}`,
        type: 'MODERATION_DECISION', title: 'Trao đổi lộ trình Creator đã xử lý',
        body: 'Admin đã hoàn tất trao đổi riêng về lộ trình Creator của bạn.',
        recipientUserId: thread.creatorId, recipientRole: 'CREATOR',
        metadata: { route: `/creator/studio/learning-paths/${thread.pathId}`, pathId: thread.pathId, threadId },
        sourceResourceType: 'CREATOR_PATH_FEEDBACK_THREAD', sourceResourceId: threadId, traceId: actor.traceId,
      });
      await tx.creatorLearningPathCommand.create({ data: {
        actorId: actor.id, commandId: input.commandId, operation: 'RESOLVE_PATH_FEEDBACK', subjectId: threadId, pathId: thread.pathId,
        requestHash, result: { thread: result } as unknown as Prisma.InputJsonValue, traceId: actor.traceId,
      } });
      return result;
    });
  }

  async listAdminFeedbackThreads(actor: Actor, query: FeedbackQuery): Promise<CreatorPathFeedbackAdminListDto> {
    assertRole(actor, 'ADMIN');
    const paging = pageValues(query);
    const where: PrismaTypes.CreatorPathFeedbackThreadWhereInput = {};
    if (query.status) where.status = query.status;
    const search = query.search?.trim().slice(0, 160);
    if (search) {
      where.OR = [
        { subject: { contains: search, mode: 'insensitive' } },
        { creatorId: { contains: search, mode: 'insensitive' } },
        { path: { is: { slug: { contains: search, mode: 'insensitive' } } } },
        { publication: { is: { snapshot: { path: ['title'], string_contains: search, mode: 'insensitive' } } } },
      ];
    }
    const [rows, total] = await Promise.all([
      this.prisma.creatorPathFeedbackThread.findMany({ where, skip: paging.skip, take: paging.limit, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], include: FEEDBACK_INCLUDE }),
      this.prisma.creatorPathFeedbackThread.count({ where }),
    ]);
    return {
      items: rows.map((row) => toFeedbackThread(row as unknown as Record<string, any>)),
      pagination: { page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit) },
    };
  }

  async getAdminFeedbackThread(actor: Actor, threadId: string): Promise<CreatorPathFeedbackThreadDto> {
    assertRole(actor, 'ADMIN');
    const thread = await this.prisma.creatorPathFeedbackThread.findUnique({ where: { id: threadId }, include: FEEDBACK_INCLUDE });
    if (!thread) throw new NotFoundException('Trao đổi riêng không tồn tại.');
    return toFeedbackThread(thread as unknown as Record<string, any>);
  }

  async getCreatorFeedbackThread(actor: Actor, pathId: string, threadId: string): Promise<CreatorPathFeedbackThreadDto> {
    await this.assertCreatorEligible(actor);
    const thread = await this.prisma.creatorPathFeedbackThread.findFirst({
      where: { id: threadId, pathId, creatorId: actor.id }, include: FEEDBACK_INCLUDE,
    });
    if (!thread) throw new NotFoundException('Trao đổi riêng không tồn tại.');
    return toFeedbackThread(thread as unknown as Record<string, any>);
  }
}
