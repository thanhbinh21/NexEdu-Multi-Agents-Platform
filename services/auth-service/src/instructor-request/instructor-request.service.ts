import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { z } from 'zod';
import axios from 'axios';
import { logger } from '@lms/logger';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service';
import { writeAuditLog } from '../lib/audit';

const createRequestSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự'),
  phone: z.string().trim().min(9, 'Số điện thoại không hợp lệ'),
  expertise: z.string().trim().min(2, 'Chuyên môn là bắt buộc'),
  specialization: z.string().trim().optional(),
  experienceYears: z.coerce.number().int().min(0, 'Số năm kinh nghiệm không hợp lệ'),
  bio: z.string().trim().min(10, 'Giới thiệu tối thiểu 10 ký tự'),
  courseTitle: z.string().trim().min(2, 'Tên khóa học dự kiến là bắt buộc'),
  courseCategory: z.string().trim().min(2, 'Danh mục khóa học là bắt buộc'),
  courseDescription: z.string().trim().min(10, 'Mô tả khóa học tối thiểu 10 ký tự'),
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

function getNotificationServiceUrl(): string {
  return (process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/, '');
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

async function createInternalNotification(input: {
  userId: string; title: string; body: string; eventId: string;
  metadata?: Record<string, unknown>; traceId: string;
}): Promise<void> {
  try {
    await axios.post(
      `${getNotificationServiceUrl()}/internal/notifications`,
      { userId: input.userId, type: 'SYSTEM', title: input.title, body: input.body, eventId: input.eventId, metadata: input.metadata || {} },
      {
        timeout: 5000,
        headers: {
          'Content-Type': 'application/json',
          'x-internal-call': 'auth-service',
          'x-internal-secret': process.env.INTERNAL_SERVICE_SECRET || '',
          'x-trace-id': input.traceId,
        },
      },
    );
  } catch { /* side effect — don't break main flow */ }
}

@Injectable()
export class InstructorRequestService {
  constructor(private readonly prisma: PrismaService) {}

  private async notifyAdmins(requestId: string, fullName: string, traceId: string) {
    const admins = await this.prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true }, take: 100 });
    await Promise.all(admins.map((admin) =>
      createInternalNotification({
        userId: admin.id,
        title: 'Có hồ sơ giảng viên mới',
        body: `${fullName} vừa gửi hồ sơ đăng ký giảng viên cần xem xét.`,
        eventId: `instructor-request-created:${requestId}:${admin.id}`,
        metadata: { requestId, route: `/admin/instructor-requests/${requestId}` },
        traceId,
      }),
    ));
  }

  async create(body: any, userId: string, traceId: string) {
    const parsed = createRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.errors[0]?.message || 'Dữ liệu không hợp lệ', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true } });
    if (!user) throw new HttpException({ success: false, code: 401, message: 'Không tìm thấy người dùng', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.UNAUTHORIZED);
    if (String(user.role) !== 'CREATOR' && String(user.role) !== 'INSTRUCTOR') {
      throw new HttpException({ success: false, code: 400, message: 'Hãy đăng ký tài khoản Creator riêng trước khi gửi hồ sơ.', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }

    const existingPending = await this.prisma.instructorRequest.findFirst({ where: { userId, status: 'pending' } });
    if (existingPending) {
      throw new HttpException({ success: false, code: 409, message: 'Bạn đã có hồ sơ đang chờ duyệt', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    const existingApproved = await this.prisma.instructorRequest.findFirst({ where: { userId, status: 'approved' } });
    if (existingApproved) {
      throw new HttpException({ success: false, code: 409, message: 'Hồ sơ Creator của tài khoản này đã được duyệt', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }

    const v = parsed.data;
    const [cvFile, certificateFile, identityCard, avatar] = await Promise.all([
      uploadMediaIfProvided(v.cvFile), uploadMediaIfProvided(v.certificateFile),
      uploadMediaIfProvided(v.identityCard), uploadMediaIfProvided(v.avatar),
    ]);

    const request = await this.prisma.instructorRequest.create({
      data: {
        userId, fullName: v.fullName, phone: v.phone, email: user.email,
        dateOfBirth: v.dateOfBirth ? new Date(v.dateOfBirth) : null,
        address: v.address || null, expertise: v.expertise,
        specialization: v.specialization || v.expertise,
        experienceYears: v.experienceYears,
        currentJob: v.currentJob || null, bio: v.bio,
        github: v.github || null, linkedin: v.linkedin || null,
        website: v.website || null, youtube: v.youtube || null,
        cvFile, certificateFile, identityCard, avatar,
        courseTitle: v.courseTitle, courseCategory: v.courseCategory,
        courseDescription: v.courseDescription,
        targetStudents: v.targetStudents || null,
        status: 'pending', rejectionReason: null,
      },
    });

    await writeAuditLog({ actorId: userId, actorRole: 'CREATOR', action: 'CREATOR_APPLICATION_SUBMITTED', resourceType: 'CREATOR_APPLICATION', resourceId: request.id, targetLabel: request.fullName, payload: { expertise: request.expertise, courseTitle: request.courseTitle }, traceId }, this.prisma);
    await this.notifyAdmins(request.id, request.fullName, traceId);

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

    // Approval changes publishing eligibility only. It never changes account type.
    const request = await this.prisma.instructorRequest.update({
      where: { id }, data: { status: 'approved', rejectionReason: null, reviewedBy: adminId, reviewedAt: new Date() },
    });

    await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'CREATOR_APPLICATION_APPROVED', resourceType: 'CREATOR_APPLICATION', resourceId: id, targetLabel: found.fullName, payload: { userId: found.userId }, traceId }, this.prisma);
    await createInternalNotification({
      userId: found.userId,
      title: 'Hồ sơ Creator đã được duyệt',
      body: 'Bạn có thể vào Creator Studio để tạo và publish nội dung của mình.',
      eventId: `creator-application-approved:${request.id}`,
      metadata: { requestId: request.id, route: '/studio' },
      traceId,
    });

    return { success: true, code: 200, message: 'Hồ sơ Creator đã được duyệt. Tài khoản có thể publish nội dung.', data: request, trace_id: traceId } as ApiResponse<any>;
  }

  async reject(id: string, body: any, adminId: string, traceId: string) {
    const parsed = rejectRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.errors[0]?.message || 'Dữ liệu không hợp lệ', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }

    const found = await this.prisma.instructorRequest.findUnique({ where: { id } });
    if (!found) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy đơn đăng ký', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (found.status !== 'pending') throw new HttpException({ success: false, code: 400, message: 'Đơn này đã được xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);

    const request = await this.prisma.instructorRequest.update({
      where: { id }, data: { status: 'rejected', rejectionReason: parsed.data.reason, reviewedBy: adminId, reviewedAt: new Date() },
    });

    await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'CREATOR_APPLICATION_REJECTED', resourceType: 'CREATOR_APPLICATION', resourceId: id, targetLabel: found.fullName, payload: { userId: found.userId, reason: parsed.data.reason }, traceId }, this.prisma);
    await createInternalNotification({
      userId: found.userId,
      title: 'Hồ sơ Creator cần cập nhật',
      body: parsed.data.reason,
      eventId: `instructor-request-rejected:${request.id}`,
      metadata: { requestId: request.id, reason: parsed.data.reason, route: '/creator/apply' },
      traceId,
    });

    return { success: true, code: 200, message: 'Đã từ chối đơn đăng ký', data: request, trace_id: traceId } as ApiResponse<any>;
  }
}
