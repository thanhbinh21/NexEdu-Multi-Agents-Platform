import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { z } from 'zod';
import axios from 'axios';
import { logger } from '@lms/logger';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service';
import { writeAuditLog } from '../lib/audit';
import { enqueueAuthNotificationIntent } from '../notification-outbox/notification-outbox';

const createRequestSchema = z.object({
  submissionType: z.enum(['APPLICATION', 'EVIDENCE_UPDATE']).default('APPLICATION'),
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự'),
  phone: z.string().trim().min(9, 'Số điện thoại không hợp lệ'),
  expertise: z.string().trim().min(2, 'Chuyên môn là bắt buộc'),
  specialization: z.string().trim().optional(),
  experienceYears: z.coerce.number().int().min(0, 'Số năm kinh nghiệm không hợp lệ'),
  bio: z.string().trim().min(10, 'Giới thiệu tối thiểu 10 ký tự'),
  courseTitle: z.string().trim().min(2, 'Tên khóa học dự kiến là bắt buộc').optional(),
  courseCategory: z.string().trim().min(2, 'Danh mục khóa học là bắt buộc').optional(),
  courseDescription: z.string().trim().min(10, 'Mô tả khóa học tối thiểu 10 ký tự').optional(),
  email: z.string().email().optional(),
  dateOfBirth: z.string().optional(),
  address: z.string().optional(),
  currentJob: z.string().optional(),
  github: z.string().url().optional().or(z.literal('')),
  linkedin: z.string().url().optional().or(z.literal('')),
  website: z.string().url().optional().or(z.literal('')),
  youtube: z.string().url().optional().or(z.literal('')),
  cvFile: z.string().optional(),
  certificateFile: z.string().optional(),
  identityCard: z.string().optional(),
  avatar: z.string().optional(),
  targetStudents: z.string().optional(),
}).superRefine((value, context) => {
  const hasCourseProposal = Boolean(value.courseTitle || value.courseCategory || value.courseDescription);
  if (!hasCourseProposal) return;
  if (!value.courseTitle) context.addIssue({ code: z.ZodIssueCode.custom, path: ['courseTitle'], message: 'Hãy điền đủ thông tin Course proposal hoặc để trống cả ba trường.' });
  if (!value.courseCategory) context.addIssue({ code: z.ZodIssueCode.custom, path: ['courseCategory'], message: 'Hãy điền đủ thông tin Course proposal hoặc để trống cả ba trường.' });
  if (!value.courseDescription) context.addIssue({ code: z.ZodIssueCode.custom, path: ['courseDescription'], message: 'Hãy điền đủ thông tin Course proposal hoặc để trống cả ba trường.' });
});

const rejectRequestSchema = z.object({
  reason: z.string().trim().min(10, 'Lý do từ chối tối thiểu 10 ký tự'),
});

const listQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

function getMediaServiceUrl(): string {
  return (process.env.MEDIA_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '');
}

async function uploadMediaIfProvided(fieldValue: string | undefined): Promise<string | null> {
  if (!fieldValue) return null;
  const base = getMediaServiceUrl();
  if (!base) return fieldValue;
  try {
    const response = await axios.post<{ success?: boolean; data?: { url?: string } }>(
      `${base}/api/upload/external`, { sourceUrl: fieldValue }, { timeout: 10_000 },
    );
    if (response.data?.success) return response.data?.data?.url || fieldValue;
  } catch { /* fallback */ }
  return fieldValue;
}

@Injectable()
export class InstructorRequestService {
  constructor(private readonly prisma: PrismaService) {}

  async create(body: any, userId: string, traceId: string) {
    const parsed = createRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.errors[0]?.message || 'Dữ liệu không hợp lệ', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true, status: true } });
    if (!user) throw new HttpException({ success: false, code: 401, message: 'Không tìm thấy người dùng', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.UNAUTHORIZED);
    if (!['CREATOR', 'INSTRUCTOR', 'LEARNER', 'STUDENT'].includes(String(user.role)) || (user.status && user.status !== 'ACTIVE')) {
      const inactive = Boolean(user.status && user.status !== 'ACTIVE');
      const message = inactive
        ? 'Tài khoản hiện chưa hoạt động. Vui lòng khôi phục quyền truy cập trước khi gửi hồ sơ Creator.'
        : 'Tài khoản này chưa có quyền gửi hồ sơ Creator.';
      throw new HttpException({ success: false, code: 400, message, data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }

    const existingPending = await this.prisma.instructorRequest.findFirst({ where: { userId, status: 'pending' } });
    if (existingPending) {
      throw new HttpException({ success: false, code: 409, message: 'Bạn đã có hồ sơ đang chờ duyệt', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    const v = parsed.data;
    const existingApproved = await this.prisma.instructorRequest.findFirst({
      where: { userId, status: 'approved', requestType: 'APPLICATION' },
    });
    if (v.submissionType === 'EVIDENCE_UPDATE' && !existingApproved) {
      throw new HttpException({ success: false, code: 409, message: 'Chỉ Creator đã được duyệt mới có thể cập nhật bằng chứng chuyên môn', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    if (v.submissionType === 'APPLICATION' && existingApproved) {
      throw new HttpException({ success: false, code: 409, message: 'Hồ sơ Creator của tài khoản này đã được duyệt', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }

    const [cvFile, certificateFile, identityCard, avatar] = await Promise.all([
      uploadMediaIfProvided(v.cvFile), uploadMediaIfProvided(v.certificateFile),
      uploadMediaIfProvided(v.identityCard), uploadMediaIfProvided(v.avatar),
    ]);

    const request = await (typeof (this.prisma as any).$transaction === 'function'
      ? this.prisma.$transaction(async (tx) => {
        const created = await tx.instructorRequest.create({
          data: {
            userId, requestType: v.submissionType, fullName: v.fullName, phone: v.phone, email: user.email,
            dateOfBirth: v.dateOfBirth ? new Date(v.dateOfBirth) : null,
            address: v.address || null, expertise: v.expertise,
            specialization: v.specialization || v.expertise,
            experienceYears: v.experienceYears,
            currentJob: v.currentJob || null, bio: v.bio,
            github: v.github || null, linkedin: v.linkedin || null,
            website: v.website || null, youtube: v.youtube || null,
            cvFile, certificateFile, identityCard, avatar,
            courseTitle: v.courseTitle || null, courseCategory: v.courseCategory || null,
            courseDescription: v.courseDescription || null,
            targetStudents: v.targetStudents || null,
            status: 'pending', rejectionReason: null,
          },
        });
        await writeAuditLog({
          actorId: userId,
          actorRole: String(user.role),
          action: v.submissionType === 'EVIDENCE_UPDATE' ? 'CREATOR_PROFESSIONAL_EVIDENCE_UPDATE_SUBMITTED' : 'CREATOR_APPLICATION_SUBMITTED',
          resourceType: 'CREATOR_APPLICATION',
          resourceId: created.id,
          targetLabel: created.fullName,
          payload: { submissionType: v.submissionType, expertise: created.expertise, courseTitle: created.courseTitle },
          traceId,
        }, tx);
        const admins = await tx.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true }, take: 100 });
        await Promise.all(admins.map((admin) => enqueueAuthNotificationIntent(tx, {
          recipientUserId: admin.id,
          recipientRole: 'ADMIN',
          type: 'CREATOR_APPLICATION',
          title: v.submissionType === 'EVIDENCE_UPDATE' ? 'Có cập nhật bằng chứng Creator cần xem xét' : 'Có hồ sơ Creator mới',
          body: v.submissionType === 'EVIDENCE_UPDATE'
            ? `${created.fullName} vừa gửi cập nhật hồ sơ chuyên môn cần xem xét.`
            : `${created.fullName} vừa gửi hồ sơ Creator cần xem xét.`,
          eventId: `instructor-request-created:${created.id}:${admin.id}`,
          metadata: { requestId: created.id, submissionType: v.submissionType, route: `/admin/instructor-requests/${created.id}` },
          sourceResourceType: 'CREATOR_APPLICATION',
          sourceResourceId: created.id,
          traceId,
        })));
        return created;
      })
      : (async () => {
        const created = await this.prisma.instructorRequest.create({
          data: {
            userId, requestType: v.submissionType, fullName: v.fullName, phone: v.phone, email: user.email,
            dateOfBirth: v.dateOfBirth ? new Date(v.dateOfBirth) : null,
            address: v.address || null, expertise: v.expertise,
            specialization: v.specialization || v.expertise,
            experienceYears: v.experienceYears,
            currentJob: v.currentJob || null, bio: v.bio,
            github: v.github || null, linkedin: v.linkedin || null,
            website: v.website || null, youtube: v.youtube || null,
            cvFile, certificateFile, identityCard, avatar,
            courseTitle: v.courseTitle || null, courseCategory: v.courseCategory || null,
            courseDescription: v.courseDescription || null,
            targetStudents: v.targetStudents || null,
            status: 'pending', rejectionReason: null,
          },
        });
        await writeAuditLog({ actorId: userId, actorRole: String(user.role), action: v.submissionType === 'EVIDENCE_UPDATE' ? 'CREATOR_PROFESSIONAL_EVIDENCE_UPDATE_SUBMITTED' : 'CREATOR_APPLICATION_SUBMITTED', resourceType: 'CREATOR_APPLICATION', resourceId: created.id, targetLabel: created.fullName, payload: { submissionType: v.submissionType, expertise: created.expertise, courseTitle: created.courseTitle }, traceId }, this.prisma);
        return created;
      })());

    return { success: true, code: 201, message: 'Hồ sơ Creator đã được gửi thành công', data: request, trace_id: traceId } as ApiResponse<any>;
  }

  async getMyRequest(userId: string, traceId: string) {
    const request = await this.prisma.instructorRequest.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
    return { success: true, code: 200, message: 'OK', data: { request }, trace_id: traceId } as ApiResponse<any>;
  }

  async getStats(traceId: string) {
    const [total, pending, approved, rejected] = await Promise.all([
      this.prisma.instructorRequest.count(),
      this.prisma.instructorRequest.count({ where: { status: 'pending' } }),
      this.prisma.instructorRequest.count({ where: { status: 'approved' } }),
      this.prisma.instructorRequest.count({ where: { status: 'rejected' } }),
    ]);
    return { success: true, code: 200, message: 'OK', data: { total, pending, approved, rejected }, trace_id: traceId } as ApiResponse<any>;
  }

  async list(query: any, traceId: string) {
    const parsed = listQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Query không hợp lệ', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const { status, page, limit } = parsed.data;
    const where = status ? { status } : {};
    const [requests, total] = await Promise.all([
      this.prisma.instructorRequest.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.instructorRequest.count({ where }),
    ]);
    return { success: true, code: 200, message: 'Danh sách đơn đăng ký giảng viên', data: { requests, total, page, totalPages: Math.ceil(total / limit) }, trace_id: traceId } as ApiResponse<any>;
  }

  async getById(id: string, traceId: string) {
    const request = await this.prisma.instructorRequest.findUnique({ where: { id } });
    if (!request) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy đơn đăng ký', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    return { success: true, code: 200, message: 'OK', data: request, trace_id: traceId } as ApiResponse<any>;
  }

  async approve(id: string, _body: any, adminId: string, traceId: string) {
    const found = await this.prisma.instructorRequest.findUnique({ where: { id } });
    if (!found) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy đơn đăng ký', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (found.status !== 'pending') throw new HttpException({ success: false, code: 400, message: 'Đơn này đã được xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);

    // Same identity acquires contribution capability; Learning history remains owned by userId.
    const request = await (typeof (this.prisma as any).$transaction === 'function'
      ? this.prisma.$transaction(async (tx) => {
        const transition = await tx.instructorRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'approved', rejectionReason: null, reviewedBy: adminId, reviewedAt: new Date() } });
        if (transition.count !== 1) throw new HttpException({ success: false, code: 409, message: 'Hồ sơ đã được Admin khác xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
        const updated = await tx.instructorRequest.findUnique({ where: { id } });
        if (!updated) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy hồ sơ Creator', data: null, trace_id: traceId }, HttpStatus.NOT_FOUND);
        const applicant = await tx.user.findUnique({ where: { id: found.userId }, select: { role: true, status: true } });
        if (!applicant || applicant.status !== 'ACTIVE') throw new HttpException('Applicant is not active', HttpStatus.CONFLICT);
        if (updated.requestType === 'APPLICATION' && ['LEARNER', 'STUDENT'].includes(String(applicant.role))) await tx.user.update({ where: { id: found.userId }, data: { role: 'CREATOR' as any } });
        const isEvidenceUpdate = updated.requestType === 'EVIDENCE_UPDATE';
        if (updated.requestType === 'APPLICATION') {
          // An approved application grants the Creator credential in the same
          // owner transaction. Preserve a pre-existing suspension or revocation.
          await tx.creatorCredential.upsert({
            where: { userId: found.userId },
            create: { userId: found.userId, status: 'ACTIVE', reason: 'Approved Creator application', reviewedBy: adminId },
            update: {},
          });
        }
        await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'CREATOR_APPLICATION_APPROVED', resourceType: 'CREATOR_APPLICATION', resourceId: id, targetLabel: found.fullName, payload: { userId: found.userId }, traceId }, tx);
        await enqueueAuthNotificationIntent(tx, {
          recipientUserId: found.userId, recipientRole: 'CREATOR', type: 'CREATOR_CREDENTIAL',
          title: isEvidenceUpdate ? 'Cập nhật hồ sơ Creator đã được xử lý' : 'Hồ sơ Creator đã được duyệt',
          body: isEvidenceUpdate ? 'Admin đã xử lý yêu cầu cập nhật hồ sơ. Quyền publish hiện tại của bạn không đổi; thao tác này không phải chứng nhận chuyên môn độc lập.' : 'Bạn có thể vào Creator Studio để đóng góp nội dung và publish. Việc duyệt hồ sơ không xác nhận mọi nội dung bạn gửi.',
          eventId: `creator-application-approved:${updated.id}`, metadata: { requestId: updated.id, route: '/studio' },
          sourceResourceType: 'CREATOR_APPLICATION', sourceResourceId: updated.id, traceId,
        });
        return updated;
      })
      : (async () => {
        const transition = await this.prisma.instructorRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'approved', rejectionReason: null, reviewedBy: adminId, reviewedAt: new Date() } });
        if (transition.count !== 1) throw new HttpException({ success: false, code: 409, message: 'Hồ sơ đã được Admin khác xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
        const updated = await this.prisma.instructorRequest.findUnique({ where: { id } });
        if (!updated) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy hồ sơ Creator', data: null, trace_id: traceId }, HttpStatus.NOT_FOUND);
        await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'CREATOR_APPLICATION_APPROVED', resourceType: 'CREATOR_APPLICATION', resourceId: id, targetLabel: found.fullName, payload: { userId: found.userId }, traceId }, this.prisma);
        return updated;
      })());

    const isEvidenceUpdate = request.requestType === 'EVIDENCE_UPDATE';
    return {
      success: true,
      code: 200,
      message: isEvidenceUpdate ? 'Yêu cầu cập nhật hồ sơ Creator đã được xử lý; quyền publish hiện tại không đổi.' : 'Hồ sơ Creator đã được duyệt. Tài khoản có thể publish nội dung; việc duyệt không xác nhận mọi nội dung Creator gửi.',
      data: request,
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async reject(id: string, body: any, adminId: string, traceId: string) {
    const parsed = rejectRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.errors[0]?.message || 'Dữ liệu không hợp lệ', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }

    const found = await this.prisma.instructorRequest.findUnique({ where: { id } });
    if (!found) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy đơn đăng ký', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (found.status !== 'pending') throw new HttpException({ success: false, code: 400, message: 'Đơn này đã được xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);

    const request = await (typeof (this.prisma as any).$transaction === 'function'
      ? this.prisma.$transaction(async (tx) => {
        const transition = await tx.instructorRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'rejected', rejectionReason: parsed.data.reason, reviewedBy: adminId, reviewedAt: new Date() } });
        if (transition.count !== 1) throw new HttpException({ success: false, code: 409, message: 'Hồ sơ đã được Admin khác xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
        const updated = await tx.instructorRequest.findUnique({ where: { id } });
        if (!updated) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy hồ sơ Creator', data: null, trace_id: traceId }, HttpStatus.NOT_FOUND);
        const isEvidenceUpdate = found.requestType === 'EVIDENCE_UPDATE';
        await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: isEvidenceUpdate ? 'CREATOR_PROFESSIONAL_EVIDENCE_UPDATE_REJECTED' : 'CREATOR_APPLICATION_REJECTED', resourceType: 'CREATOR_APPLICATION', resourceId: id, targetLabel: found.fullName, payload: { userId: found.userId, reason: parsed.data.reason }, traceId }, tx);
        await enqueueAuthNotificationIntent(tx, {
          recipientUserId: found.userId, recipientRole: 'CREATOR', type: 'CREATOR_CREDENTIAL',
          title: isEvidenceUpdate ? 'Bằng chứng chuyên môn cần cập nhật' : 'Hồ sơ Creator cần cập nhật',
          body: isEvidenceUpdate ? `${parsed.data.reason} Hồ sơ chuyên môn đã được duyệt trước đó và quyền publish được giữ nguyên.` : parsed.data.reason,
          eventId: `instructor-request-rejected:${updated.id}`, metadata: { requestId: updated.id, reason: parsed.data.reason, route: '/creator/apply' },
          sourceResourceType: 'CREATOR_APPLICATION', sourceResourceId: updated.id, traceId,
        });
        return updated;
      })
      : (async () => {
        const transition = await this.prisma.instructorRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'rejected', rejectionReason: parsed.data.reason, reviewedBy: adminId, reviewedAt: new Date() } });
        if (transition.count !== 1) throw new HttpException({ success: false, code: 409, message: 'Hồ sơ đã được Admin khác xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
        const updated = await this.prisma.instructorRequest.findUnique({ where: { id } });
        if (!updated) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy hồ sơ Creator', data: null, trace_id: traceId }, HttpStatus.NOT_FOUND);
        const isEvidenceUpdate = found.requestType === 'EVIDENCE_UPDATE';
        await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: isEvidenceUpdate ? 'CREATOR_PROFESSIONAL_EVIDENCE_UPDATE_REJECTED' : 'CREATOR_APPLICATION_REJECTED', resourceType: 'CREATOR_APPLICATION', resourceId: id, targetLabel: found.fullName, payload: { userId: found.userId, reason: parsed.data.reason }, traceId }, this.prisma);
        return updated;
      })());

    return { success: true, code: 200, message: 'Đã từ chối đơn đăng ký', data: request, trace_id: traceId } as ApiResponse<any>;
  }
}
