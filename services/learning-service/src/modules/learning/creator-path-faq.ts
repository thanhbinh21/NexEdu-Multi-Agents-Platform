import { z } from 'zod';
import { logger } from '@lms/logger';
import { type Request, createResponseAdapter } from '../../common/http.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { CourseFaq, Prisma } from '../../generated/prisma/index.js';
import { getCreatorPathOwnerMetadata, getCreatorPathPurchaseManifest } from '../../infrastructure/clients/course-client.js';
import { checkCreatorMutationEligibility } from '../../infrastructure/clients/auth-client.js';

const sourceFields = {
  sourceQuestionId: z.string().uuid().nullable().optional(),
  sourceAnswerId: z.string().uuid().nullable().optional(),
};
const textFields = { question: z.string().trim().min(5).max(2000), answer: z.string().trim().min(5).max(10000), targetContentId: z.string().uuid().nullable().optional(), ...sourceFields };
const createSchema = z.object({ ...textFields, commandId: z.string().uuid(), creatorPathRevision: z.number().int().positive() });
const updateSchema = z.object({ ...textFields, expectedRevision: z.number().int().nonnegative(), displayOrder: z.number().int().min(0).max(100000), isPublished: z.boolean() });
const reportSchema = z.object({ reason: z.string().trim().min(3).max(2000), idempotencyKey: z.string().uuid() });
class FaqError extends Error { constructor(readonly status: number, message: string) { super(message); } }
const deny = () => new FaqError(403, 'Bạn không có quyền thao tác FAQ của lộ trình này.');
type Operation = 'list' | 'create' | 'update' | 'report';
type Db = PrismaService | Prisma.TransactionClient;

function dto(faq: CourseFaq, editor: boolean, sourceAvailable = true) {
  return {
    id: faq.id, creatorPathId: faq.creatorPathId, creatorPathRevision: faq.creatorPathRevision,
    targetContentId: faq.targetContentId,
    question: faq.question, answer: faq.answer, revision: faq.revision, displayOrder: faq.displayOrder,
    isPublished: faq.isPublished, isHidden: Boolean(faq.hiddenAt), updatedAt: faq.updatedAt,
    ...(editor ? { sourceQuestionId: faq.sourceQuestionId, sourceAnswerId: faq.sourceAnswerId, sourceAvailable } : {}),
  };
}

async function validSource(db: Db, pathId: string, revision: number, questionId: string | null, answerId: string | null) {
  if (!questionId && !answerId) return true;
  if (!questionId || !answerId) return false;
  return Boolean(await db.answer.findFirst({ where: {
    id: answerId, questionId, isOfficialAnswer: true, isHidden: false, deletedAt: null,
    question: { creatorPathId: pathId, creatorPathRevision: revision, visibility: 'COURSE', isHidden: false, deletedAt: null },
  }, select: { id: true } }));
}

async function learnerRevision(db: PrismaService, userId: string, pathId: string, revision?: number, contentId?: string | null) {
  const registration = await db.creatorPathEnrollmentManifest.findFirst({
    where: { userId, pathId, ...(revision ? { pathRevision: revision } : {}) }, orderBy: { createdAt: 'desc' },
  });
  if (!registration) throw deny();
  const manifest = registration.manifest as { entries?: Array<{ contentId?: string; learnedCourseVersionId?: string }> } | null;
  const entries = Array.isArray(manifest?.entries) ? manifest.entries : [];
  const pinned = entries.filter((entry) => typeof entry.contentId === 'string' && typeof entry.learnedCourseVersionId === 'string' && (!contentId || entry.contentId === contentId));
  if (!pinned.length || !await db.enrollment.findFirst({ where: {
    userId, revokedAt: null,
    OR: pinned.map((entry) => ({ courseId: entry.contentId!, courseVersionId: entry.learnedCourseVersionId! })),
  }, select: { id: true } })) throw deny();
  return registration.pathRevision;
}

export async function runCreatorPathFaq(req: Request, db: PrismaService, operation: Operation) {
  const res = createResponseAdapter(req);
  const traceId = String(req.headers['x-trace-id'] || '');
  const reply = (code: number, data: unknown, message: string) => res.status(code).json({ success: code < 400, code, message, data, trace_id: traceId });
  try {
    const { pathId, faqId } = req.params;
    if (!z.string().uuid().safeParse(pathId).success || (faqId && !z.string().uuid().safeParse(faqId).success)) throw new FaqError(400, 'Lộ trình hoặc FAQ chưa hợp lệ.');
    const userId = req.user?.userId || '';
    const role = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
    let editor = role === 'ADMIN';
    if (role === 'CREATOR') editor = Boolean(await getCreatorPathOwnerMetadata(pathId, userId, role, { throwOnUnavailable: true }));
    if ((operation === 'create' || operation === 'update') && !editor) throw deny();
    if ((operation === 'create' || operation === 'update') && role !== 'ADMIN') {
      const eligibility = await checkCreatorMutationEligibility(userId, role, traceId);
      if (!eligibility.allowed) throw new FaqError(eligibility.statusCode, 'Bạn chưa thể biên tập FAQ. Hãy kiểm tra quyền Creator và thử lại.');
    }

    if (operation === 'list') {
      const parsed = z.coerce.number().int().positive().safeParse(req.query.creatorPathRevision);
      if (req.query.creatorPathRevision !== undefined && !parsed.success) throw new FaqError(400, 'Phiên bản lộ trình chưa hợp lệ.');
      const requested = parsed.success ? parsed.data : undefined;
      const contentResult = z.string().uuid().optional().safeParse(req.query.contentId);
      if (!contentResult.success) throw new FaqError(400, 'Content chưa hợp lệ.');
      const contentId = contentResult.data;
      if (!editor) await learnerRevision(db, userId, pathId, requested, contentId);
      const faqs = await db.courseFaq.findMany({
        where: { creatorPathId: pathId, ...(editor && requested ? { creatorPathRevision: requested } : {}),
          ...(!editor ? { isPublished: true, hiddenAt: null } : {}),
          ...(contentId ? { OR: [{ targetContentId: null }, { targetContentId: contentId }] } : !editor ? { targetContentId: null } : {}),
        },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      });
      const sourced = faqs.filter((faq) => faq.sourceQuestionId && faq.sourceAnswerId);
      const answers = sourced.length ? await db.answer.findMany({ where: {
        id: { in: sourced.map((faq) => faq.sourceAnswerId!) }, isOfficialAnswer: true, isHidden: false, deletedAt: null,
        question: { creatorPathId: pathId, visibility: 'COURSE', isHidden: false, deletedAt: null },
      }, select: { id: true, questionId: true, question: { select: { creatorPathRevision: true } } } }) : [];
      const sourceByAnswer = new Map(answers.map((answer) => [answer.id, answer]));
      return reply(200, faqs.flatMap((faq) => {
        const source = faq.sourceAnswerId ? sourceByAnswer.get(faq.sourceAnswerId) : undefined;
        const available = !faq.sourceQuestionId && !faq.sourceAnswerId || Boolean(source && source.questionId === faq.sourceQuestionId && source.question.creatorPathRevision === faq.creatorPathRevision);
        return editor || available ? [dto(faq, editor, available)] : [];
      }), 'Đã tải FAQ của lộ trình.');
    }

    if (operation === 'create') {
      const parsed = createSchema.safeParse(req.body);
      if (!parsed.success) throw new FaqError(400, 'Nội dung FAQ chưa hợp lệ. Hãy kiểm tra và thử lại.');
      const input = parsed.data;
      const sourceQuestionId = input.sourceQuestionId ?? null;
      const sourceAnswerId = input.sourceAnswerId ?? null;
      const targetContentId = input.targetContentId ?? null;
      const manifest = await getCreatorPathPurchaseManifest(pathId, { throwOnUnavailable: true });
      if (!manifest || (manifest.pathRevision !== input.creatorPathRevision && !sourceQuestionId) || (role !== 'ADMIN' && manifest.creatorId !== userId)) throw new FaqError(409, 'Phiên bản lộ trình đã thay đổi hoặc chưa xuất bản. Hãy tải lại.');
      if (targetContentId && !manifest.contents.some((content) => content.contentId === targetContentId)) throw new FaqError(400, 'Content không thuộc lộ trình đã xuất bản. Hãy chọn lại.');
      const same = (faq: CourseFaq) => faq.creatorPathId === pathId && faq.creatorPathRevision === input.creatorPathRevision && faq.createdById === userId
        && faq.question === input.question && faq.answer === input.answer && (faq.targetContentId ?? null) === targetContentId && faq.sourceQuestionId === sourceQuestionId && faq.sourceAnswerId === sourceAnswerId;
      const existing = await db.courseFaq.findUnique({ where: { clientRequestId: input.commandId } });
      if (existing) {
        if (!same(existing)) throw new FaqError(409, 'Yêu cầu lưu đã được dùng cho FAQ khác.');
        return reply(200, dto(existing, true), 'Bản nháp FAQ đã được lưu.');
      }
      const created = await db.$transaction(async (tx) => {
        if (sourceQuestionId) await tx.$queryRaw`SELECT id FROM questions WHERE id = ${sourceQuestionId} FOR UPDATE`;
        if (!await validSource(tx, pathId, input.creatorPathRevision, sourceQuestionId, sourceAnswerId)) throw new FaqError(409, 'Nguồn hỏi đáp không còn hợp lệ trong lộ trình này.');
        if (sourceQuestionId && await tx.courseFaq.findFirst({ where: { creatorPathId: pathId, creatorPathRevision: input.creatorPathRevision, sourceQuestionId } })) throw new FaqError(409, 'Câu hỏi này đã có FAQ. Hãy mở bản hiện có để biên tập.');
        return tx.courseFaq.create({ data: {
          creatorPathId: pathId, creatorPathRevision: input.creatorPathRevision, courseId: null, courseVersionId: null,
          targetContentId,
          question: input.question, answer: input.answer, sourceQuestionId, sourceAnswerId,
          clientRequestId: input.commandId, createdById: userId, updatedById: userId,
        } });
      }).catch(async (error: unknown) => {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
          const replay = await db.courseFaq.findUnique({ where: { clientRequestId: input.commandId } });
          if (replay && same(replay)) return replay;
          throw new FaqError(409, 'Yêu cầu lưu đã thay đổi. Hãy tải lại FAQ trước khi thử lại.');
        }
        throw error;
      });
      return reply(201, dto(created, true), 'Đã lưu bản nháp FAQ.');
    }

    const faq = await db.courseFaq.findUnique({ where: { id: faqId } });
    if (!faq || faq.creatorPathId !== pathId || !faq.creatorPathRevision) throw new FaqError(404, 'Không tìm thấy FAQ trong lộ trình này.');
    if (operation === 'update') {
      const parsed = updateSchema.safeParse(req.body);
      if (!parsed.success) throw new FaqError(400, 'Nội dung FAQ chưa hợp lệ. Hãy kiểm tra và thử lại.');
      if (faq.hiddenAt && role !== 'ADMIN') throw new FaqError(403, 'FAQ đang được Admin ẩn để xem xét.');
      const input = parsed.data;
      const targetContentId = input.targetContentId === undefined ? faq.targetContentId ?? null : input.targetContentId;
      if (targetContentId && targetContentId !== faq.targetContentId) {
        const manifest = await getCreatorPathPurchaseManifest(pathId, { throwOnUnavailable: true });
        if (!manifest || !manifest.contents.some((content) => content.contentId === targetContentId)) throw new FaqError(400, 'Content không thuộc lộ trình đã xuất bản. Hãy chọn lại.');
      }
      const sourceQuestionId = input.sourceQuestionId === undefined ? faq.sourceQuestionId : input.sourceQuestionId;
      const sourceAnswerId = input.sourceAnswerId === undefined ? faq.sourceAnswerId : input.sourceAnswerId;
      const changed = await db.$transaction(async (tx) => {
        if (sourceQuestionId) await tx.$queryRaw`SELECT id FROM questions WHERE id = ${sourceQuestionId} FOR UPDATE`;
        if (!await validSource(tx, pathId, faq.creatorPathRevision!, sourceQuestionId, sourceAnswerId)) throw new FaqError(409, 'Nguồn hỏi đáp không còn hợp lệ trong lộ trình này.');
        const result = await tx.courseFaq.updateMany({ where: { id: faq.id, creatorPathId: pathId, revision: input.expectedRevision }, data: {
          question: input.question, answer: input.answer, targetContentId, sourceQuestionId, sourceAnswerId, displayOrder: input.displayOrder, isPublished: input.isPublished,
          ...(input.isPublished ? { publishedAt: new Date(), publishedById: userId } : {}),
          ...(role === 'ADMIN' ? { hiddenAt: null, hiddenById: null, hiddenReason: null } : {}), updatedById: userId, revision: { increment: 1 },
        } });
        if (!result.count) throw new FaqError(409, 'FAQ đã thay đổi. Bản đang soạn vẫn được giữ; hãy tải bản máy chủ để đối chiếu.');
        return tx.courseFaq.findUniqueOrThrow({ where: { id: faq.id } });
      });
      return reply(200, dto(changed, true), 'Đã lưu FAQ của lộ trình.');
    }

    const parsed = reportSchema.safeParse(req.body);
    if (!parsed.success) throw new FaqError(400, 'Lý do báo cáo chưa hợp lệ.');
    await learnerRevision(db, userId, pathId, undefined, faq.targetContentId);
    if (!faq.isPublished || faq.hiddenAt || !await validSource(db, pathId, faq.creatorPathRevision, faq.sourceQuestionId, faq.sourceAnswerId)) throw new FaqError(404, 'FAQ không còn hiển thị.');
    const report = await db.courseFaqReport.upsert({
      where: { faqId_reporterId: { faqId: faq.id, reporterId: userId } }, update: {},
      create: { faqId: faq.id, reporterId: userId, reason: parsed.data.reason, idempotencyKey: parsed.data.idempotencyKey },
    });
    return reply(200, { id: report.id, status: report.status }, 'Đã gửi báo cáo FAQ.');
  } catch (error) {
    if (error instanceof FaqError) return reply(error.status, null, error.message);
    logger.warn({ event: 'learning.creator_path_faq.failed', operation, traceId }, 'Creator Path FAQ request failed');
    return reply(503, null, 'Chưa xử lý được FAQ. Hãy thử lại sau.');
  }
}
