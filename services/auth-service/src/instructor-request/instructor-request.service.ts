import { fetchWithTimeout } from '../lib/http';
import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { z } from 'zod';
import { isIP } from 'node:net';
import { logger } from '@lms/logger';
import { internalHeaders } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service';
import { writeAuditLog } from '../lib/audit';
import { enqueueAuthNotificationIntent } from '../notification-outbox/notification-outbox';
import { CreatorAccessService } from '../auth/creator-access.service';

const EXTERNAL_EVIDENCE_PREFIX = 'EXTERNAL_REFERENCE:';
const SENSITIVE_REFERENCE_QUERY_KEYS = new Set([
  'token', 'access_token', 'auth_token', 'signature', 'sig', 'key-pair-id', 'policy', 'expires',
  'awsaccesskeyid', 'googleaccessid', 'sv', 'se', 'sp', 'sr', 'sip', 'spr', 'st', 'skoid',
  'sktid', 'skt', 'ske', 'sks', 'skv', 'sdd', 'saoid', 'suoid', 'scid', 'rscc', 'rscd', 'rsce', 'rscl', 'rsct',
]);

function isSafeExternalEvidenceReference(value: string): boolean {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    return url.protocol === 'https:'
      && !url.username
      && !url.password
      && !isIP(hostname.replace(/^\[|\]$/g, ''))
      && hostname !== 'localhost'
      && !hostname.endsWith('.localhost')
      && !hostname.endsWith('.local')
      && ![...url.searchParams.keys()].some((key) => {
        const normalized = key.toLowerCase();
        return SENSITIVE_REFERENCE_QUERY_KEYS.has(normalized)
          || normalized.startsWith('x-amz-')
          || normalized.startsWith('x-goog-')
          || normalized.startsWith('cloudfront-');
      });
  } catch {
    return false;
  }
}

const optionalExternalEvidenceReference = z.preprocess(
  (value) => typeof value === 'string' && !value.trim() ? undefined : value,
  z.string().trim().url().max(2_048).refine(isSafeExternalEvidenceReference, 'Liên kết tham chiếu phải dùng HTTPS, không chứa thông tin đăng nhập hoặc mã truy cập.').optional(),
);

const professionalEvidenceSchema = z.object({
  kind: z.enum(['TEACHING_SAMPLE', 'PROJECT', 'ARTICLE', 'TEACHING_ORGANIZATION', 'PROFESSIONAL_PROFILE']),
  url: z.string().trim().url().max(2_048).refine(isSafeExternalEvidenceReference, 'Liên kết minh chứng phải dùng HTTPS, không chứa thông tin đăng nhập hoặc mã truy cập.'),
  description: z.string().trim().min(3, 'Mô tả minh chứng tối thiểu 3 ký tự').max(500, 'Mô tả minh chứng tối đa 500 ký tự'),
});

function storeExternalEvidenceReference(value: string | undefined): string | null {
  return value ? `${EXTERNAL_EVIDENCE_PREFIX}${value}` : null;
}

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
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  dateOfBirth: z.string().optional(),
  address: z.string().optional(),
  currentJob: z.string().optional(),
  github: z.string().url().optional().or(z.literal('')),
  linkedin: z.string().url().optional().or(z.literal('')),
  website: z.string().url().optional().or(z.literal('')),
  youtube: z.string().url().optional().or(z.literal('')),
  cvFile: optionalExternalEvidenceReference,
  certificateFile: optionalExternalEvidenceReference,
  cvMediaId: z.string().uuid('Media ID CV không hợp lệ').optional(),
  certificateMediaId: z.string().uuid('Media ID chứng chỉ không hợp lệ').optional(),
  supportingDocumentMediaIds: z.array(z.string().uuid('Media ID tài liệu không hợp lệ'))
    .max(10, 'Tối đa 10 tệp đính kèm')
    .optional(),
  identityCard: optionalExternalEvidenceReference,
  avatar: optionalExternalEvidenceReference,
  professionalEvidence: z.array(professionalEvidenceSchema).max(10, 'Tối đa 10 minh chứng').default([]),
  targetStudents: z.string().optional(),
}).superRefine((value, context) => {
  const applicationMediaIds = [
    ...(value.supportingDocumentMediaIds ?? []),
    value.cvMediaId,
    value.certificateMediaId,
  ].filter((mediaId): mediaId is string => Boolean(mediaId));
  if (applicationMediaIds.length > 10) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['supportingDocumentMediaIds'], message: 'Tối đa 10 tệp đính kèm.' });
  }
  if (new Set(applicationMediaIds).size !== applicationMediaIds.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['supportingDocumentMediaIds'], message: 'Không gửi trùng tệp đính kèm.' });
  }
  if (value.cvFile && value.cvMediaId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['cvMediaId'], message: 'Chỉ chọn tệp CV hoặc tham chiếu cũ, không gửi cả hai.' });
  }
  if (value.certificateFile && value.certificateMediaId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['certificateMediaId'], message: 'Chỉ chọn tệp chứng chỉ hoặc tham chiếu cũ, không gửi cả hai.' });
  }
  if (value.submissionType === 'APPLICATION' && !value.professionalEvidence.some((evidence) => ['TEACHING_SAMPLE', 'PROJECT', 'ARTICLE'].includes(evidence.kind))) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['professionalEvidence'],
      message: 'Hồ sơ mới cần ít nhất một bài dạy mẫu, dự án hoặc bài viết chuyên môn.',
    });
  }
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
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
}).superRefine((value, context) => validateDateRange(value.from, value.to, context));

const analyticsQuerySchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  interval: z.enum(['hour', 'day', 'month']).optional(),
}).superRefine((value, context) => validateDateRange(value.from, value.to, context));

function validateDateRange(
  from: string | undefined,
  to: string | undefined,
  context: z.RefinementCtx,
) {
  if (Boolean(from) !== Boolean(to)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'Hãy chọn đủ thời gian bắt đầu và kết thúc.' });
    return;
  }
  if (from && to && Date.parse(from) >= Date.parse(to)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'Thời gian kết thúc phải sau thời gian bắt đầu.' });
  }
}

@Injectable()
export class InstructorRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly creatorAccess: CreatorAccessService,
  ) {}

  private async validateCreatorEvidenceFiles(mediaIds: string[], userId: string, traceId: string): Promise<void> {
    if (mediaIds.length === 0) return;
    const mediaServiceUrl = (process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '');
    const internalSecret = process.env.INTERNAL_SERVICE_SECRET || '';
    if (!internalSecret) {
      throw new HttpException({
        success: false, code: 503, message: 'Không thể xác minh tệp minh chứng lúc này. Hãy thử lại sau.', data: null, trace_id: traceId,
      } satisfies ApiResponse<null>, HttpStatus.SERVICE_UNAVAILABLE);
    }

    let response: Response;
    let payload: ApiResponse<Array<{
      id: string; type: string; status: string; uploaderId: string; courseId: string | null; lessonId: string | null; accessClass: string;
    }>> | null;
    try {
      response = await fetchWithTimeout(`${mediaServiceUrl}/internal/media/media-assets/readiness`, {
        method: 'POST',
        headers: { ...internalHeaders('auth-service', traceId, internalSecret), 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaAssetIds: [...new Set(mediaIds)] }),
        signal: AbortSignal.timeout(5_000),
      });
      payload = await response.json().catch(() => null) as typeof payload;
    } catch {
      throw new HttpException({
        success: false, code: 503, message: 'Không thể kết nối tới Media để xác minh tệp. Hãy thử lại sau.', data: null, trace_id: traceId,
      } satisfies ApiResponse<null>, HttpStatus.SERVICE_UNAVAILABLE);
    }
    if (!response.ok || !payload?.success || !Array.isArray(payload.data)) {
      throw new HttpException({
        success: false, code: 503, message: 'Media chưa xác nhận được tệp minh chứng. Hãy thử lại sau.', data: null, trace_id: traceId,
      } satisfies ApiResponse<null>, HttpStatus.SERVICE_UNAVAILABLE);
    }
    if (payload.data.some((asset) => !asset || typeof asset.id !== 'string' || typeof asset.type !== 'string'
      || typeof asset.status !== 'string' || typeof asset.uploaderId !== 'string'
      || (asset.courseId !== null && typeof asset.courseId !== 'string')
      || (asset.lessonId !== null && typeof asset.lessonId !== 'string')
      || typeof asset.accessClass !== 'string')) {
      throw new HttpException({
        success: false, code: 503, message: 'Media trả về dữ liệu tệp không hợp lệ. Hãy thử lại sau.', data: null, trace_id: traceId,
      } satisfies ApiResponse<null>, HttpStatus.SERVICE_UNAVAILABLE);
    }

    const assets = new Map(payload.data.map((asset) => [asset.id, asset]));
    const valid = mediaIds.every((mediaId) => {
      const asset = assets.get(mediaId);
      return asset?.id === mediaId
        && asset.type === 'DOCUMENT'
        && asset.status === 'UPLOADED'
        && asset.uploaderId === userId
        && asset.accessClass === 'CREATOR_APPLICATION_EVIDENCE'
        && asset.courseId === null
        && asset.lessonId === null;
    });
    if (!valid) {
      throw new HttpException({
        success: false, code: 400, message: 'Tệp minh chứng chưa tải xong hoặc không thuộc tài khoản đang gửi hồ sơ.', data: null, trace_id: traceId,
      } satisfies ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
  }

  async create(body: any, userId: string, traceId: string) {
    const parsed = createRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const v = parsed.data;

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true, status: true } });
    if (!user) throw new HttpException({ success: false, code: 401, message: 'Không tìm thấy người dùng', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.UNAUTHORIZED);
    const learnerApplicant = ['LEARNER', 'STUDENT'].includes(String(user.role).toUpperCase());
    const supportedApplicant = user.role === 'CREATOR' || learnerApplicant;
    if (!supportedApplicant || (user.status && user.status !== 'ACTIVE')) {
      const inactive = Boolean(user.status && user.status !== 'ACTIVE');
      const message = inactive
        ? 'Tài khoản hiện chưa hoạt động. Vui lòng khôi phục quyền truy cập trước khi gửi hồ sơ Creator.'
        : 'Tài khoản hiện tại chưa thể gửi hồ sơ Creator.';
      throw new HttpException({ success: false, code: inactive ? 400 : 403, message, data: null, trace_id: traceId } as ApiResponse<null>, inactive ? HttpStatus.BAD_REQUEST : HttpStatus.FORBIDDEN);
    }
    if (learnerApplicant && (v.submissionType !== 'APPLICATION' || !v.email || v.email === user.email.trim().toLowerCase())) {
      throw new HttpException({
        success: false, code: 400, message: 'Hãy gửi hồ sơ đăng ký bằng một email khác chưa được dùng cho tài khoản NexEdu.', data: null, trace_id: traceId,
      } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const applicationEmail = learnerApplicant ? v.email! : user.email.trim().toLowerCase();
    if (learnerApplicant) {
      const existingEmailAccount = await this.prisma.user.findFirst({
        where: { email: { equals: applicationEmail, mode: 'insensitive' } }, select: { id: true },
      });
      if (existingEmailAccount) {
        throw new HttpException({
          success: false, code: 409, message: 'Email này đã được sử dụng. Vui lòng dùng email khác.', data: null, trace_id: traceId,
        } as ApiResponse<null>, HttpStatus.CONFLICT);
      }
    }

    const existingPending = await this.prisma.instructorRequest.findFirst({ where: { userId, status: 'pending' } });
    if (existingPending) {
      throw new HttpException({ success: false, code: 409, message: 'Bạn đã có hồ sơ đang chờ duyệt', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    const existingApproved = await this.prisma.instructorRequest.findFirst({
      where: { userId, status: 'approved', requestType: 'APPLICATION' },
    });
    if (v.submissionType === 'EVIDENCE_UPDATE' && !existingApproved) {
      throw new HttpException({ success: false, code: 409, message: 'Chỉ Creator đã được duyệt mới có thể cập nhật bằng chứng chuyên môn', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    if (v.submissionType === 'APPLICATION' && existingApproved) {
      throw new HttpException({ success: false, code: 409, message: 'Hồ sơ Creator của tài khoản này đã được duyệt', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }

    await this.validateCreatorEvidenceFiles(
      [v.cvMediaId, v.certificateMediaId, ...(v.supportingDocumentMediaIds ?? [])].filter((mediaId): mediaId is string => Boolean(mediaId)),
      userId,
      traceId,
    );

    const cvFile = storeExternalEvidenceReference(v.cvFile);
    const certificateFile = storeExternalEvidenceReference(v.certificateFile);
    const identityCard = storeExternalEvidenceReference(v.identityCard);
    const avatar = storeExternalEvidenceReference(v.avatar);

    const request = await this.prisma.$transaction(async (tx) => {
        const created = await tx.instructorRequest.create({
          data: {
            userId, requestType: v.submissionType, fullName: v.fullName, phone: v.phone, email: applicationEmail,
            dateOfBirth: v.dateOfBirth ? new Date(v.dateOfBirth) : null,
            address: v.address || null, expertise: v.expertise,
            specialization: v.specialization || v.expertise,
            experienceYears: v.experienceYears,
            currentJob: v.currentJob || null, bio: v.bio,
            github: v.github || null, linkedin: v.linkedin || null,
            website: v.website || null, youtube: v.youtube || null,
            cvFile, certificateFile, cvMediaId: v.cvMediaId || null, certificateMediaId: v.certificateMediaId || null,
            supportingDocumentMediaIds: v.supportingDocumentMediaIds || [],
            identityCard, avatar,
            professionalEvidence: v.professionalEvidence,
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
      });

    const message = 'Hồ sơ Creator đã được gửi thành công. Tệp minh chứng (nếu có) được lưu riêng tư để Creator và Admin xem xét.';
    return { success: true, code: 201, message, data: request, trace_id: traceId } as ApiResponse<any>;
  }

  async getMyRequest(userId: string, traceId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, status: true },
    });
    if (!user) {
      throw new HttpException(
        { success: false, code: 404, message: 'Không tìm thấy tài khoản', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }
    const supportedApplicant = user.role === 'CREATOR' || ['LEARNER', 'STUDENT'].includes(String(user.role).toUpperCase());
    if (!supportedApplicant) {
      throw new HttpException(
        { success: false, code: 403, message: 'Tài khoản hiện tại chưa thể xem trạng thái hồ sơ Creator.', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.FORBIDDEN,
      );
    }

    const [request, approvedApplication, credential, approvedAccessRequest] = await Promise.all([
      this.prisma.instructorRequest.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.instructorRequest.findFirst({
        where: { userId, status: 'approved', requestType: 'APPLICATION' },
        select: { id: true },
      }),
      this.prisma.creatorCredential.findUnique({
        where: { userId },
        select: { id: true, status: true, version: true, policyVersion: true, reason: true, effectiveAt: true, appealStatus: true },
      }),
      this.prisma.creatorAccessRequest?.findUnique({
        where: { userId },
        select: { id: true, status: true },
      }) ?? null,
    ]);
    const credentialStatus = credential?.status ?? 'REVOKED';
    const eligibility = {
      eligible: user.role === 'CREATOR' && user.status === 'ACTIVE' && credentialStatus === 'ACTIVE'
        && (Boolean(approvedApplication) || approvedAccessRequest?.status === 'APPROVED'),
      role: user.role,
      accountStatus: user.status,
      credentialStatus,
      credential,
      applicationStatus: request?.status || (approvedAccessRequest?.status === 'APPROVED' ? 'approved' : 'not_submitted'),
      applicationId: request?.id || approvedAccessRequest?.id || null,
      applicationType: request?.requestType || 'APPLICATION',
    };
    return { success: true, code: 200, message: 'OK', data: { request, eligibility }, trace_id: traceId } as ApiResponse<any>;
  }

  async getStats(query: unknown = {}, traceId: string) {
    const parsed = analyticsQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Khoảng thời gian không hợp lệ.', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const { from, to, interval } = parsed.data;
    const dateWhere = from && to ? { createdAt: { gte: new Date(from), lt: new Date(to) } } : {};
    const [total, pending, approved, rejected] = await Promise.all([
      this.prisma.instructorRequest.count({ where: dateWhere }),
      this.prisma.instructorRequest.count({ where: { ...dateWhere, status: 'pending' } }),
      this.prisma.instructorRequest.count({ where: { ...dateWhere, status: 'approved' } }),
      this.prisma.instructorRequest.count({ where: { ...dateWhere, status: 'rejected' } }),
    ]);
    let series: Array<{ bucketKey: string; status: string; count: number }> = [];
    if (from && to) {
      const bucketInterval = interval || 'day';
      const bucketFormat = bucketInterval === 'hour' ? 'YYYY-MM-DD"T"HH24' : bucketInterval === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD';
      const rows = await this.prisma.$queryRaw<Array<{ bucketKey: string; status: string; count: number }>>`
        SELECT
          to_char(
            date_trunc(${bucketInterval}, "created_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh'),
            ${bucketFormat}
          ) AS "bucketKey",
          status,
          COUNT(*)::int AS count
        FROM instructor_requests
        WHERE "created_at" >= (${new Date(from)}::timestamptz AT TIME ZONE 'UTC')
          AND "created_at" < (${new Date(to)}::timestamptz AT TIME ZONE 'UTC')
          AND status IN ('pending', 'approved', 'rejected')
        GROUP BY 1, 2
        ORDER BY 1
      `;
      series = rows.map((row) => ({ ...row, status: row.status.toLowerCase(), count: Number(row.count) }));
    }
    return { success: true, code: 200, message: 'OK', data: { total, pending, approved, rejected, series }, trace_id: traceId } as ApiResponse<any>;
  }

  async list(query: any, traceId: string) {
    const parsed = listQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Query không hợp lệ', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const { status, page, limit, from, to } = parsed.data;
    const where = {
      ...(status ? { status } : {}),
      ...(from && to ? { createdAt: { gte: new Date(from), lt: new Date(to) } } : {}),
    };
    const [requests, total] = await Promise.all([
      this.prisma.instructorRequest.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.instructorRequest.count({ where }),
    ]);
    return { success: true, code: 200, message: 'Danh sách đơn đăng ký giảng viên', data: { requests, total, page, totalPages: Math.ceil(total / limit) }, trace_id: traceId } as ApiResponse<any>;
  }

  async getById(id: string, traceId: string) {
    const request = await this.prisma.instructorRequest.findUnique({ where: { id } });
    if (!request) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy đơn đăng ký', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    const applicant = await this.prisma.user.findUnique({ where: { id: request.userId }, select: { role: true, email: true } });
    return { success: true, code: 200, message: 'OK', data: { ...request, applicantRole: applicant?.role ?? null, applicantEmail: applicant?.email ?? null }, trace_id: traceId } as ApiResponse<any>;
  }

  async approve(id: string, _body: any, adminId: string, traceId: string) {
    const found = await this.prisma.instructorRequest.findUnique({ where: { id } });
    if (!found) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy đơn đăng ký', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (found.status !== 'pending') throw new HttpException({ success: false, code: 400, message: 'Đơn này đã được xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    const applicant = await this.prisma.user.findUnique({ where: { id: found.userId }, select: { role: true } });
    if (['LEARNER', 'STUDENT'].includes(String(applicant?.role || '').toUpperCase())) {
      return this.creatorAccess.approveLearnerApplication(id, adminId, traceId);
    }

    const request = await this.prisma.$transaction(async (tx) => {
        const applicant = await tx.user.findUnique({ where: { id: found.userId }, select: { role: true, status: true } });
        if (!applicant || applicant.status !== 'ACTIVE') throw new HttpException('Applicant is not active', HttpStatus.CONFLICT);
        if (applicant.role !== 'CREATOR') {
          throw new HttpException({ success: false, code: 409, message: 'Không thể duyệt hồ sơ này: tài khoản không phải Creator. Learner cần đăng ký tài khoản Creator riêng.', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
        }
        const transition = await tx.instructorRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'approved', rejectionReason: null, reviewedBy: adminId, reviewedAt: new Date() } });
        if (transition.count !== 1) throw new HttpException({ success: false, code: 409, message: 'Hồ sơ đã được Admin khác xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
        const updated = await tx.instructorRequest.findUnique({ where: { id } });
        if (!updated) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy hồ sơ Creator', data: null, trace_id: traceId }, HttpStatus.NOT_FOUND);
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
          eventId: `creator-application-approved:${updated.id}`, metadata: { requestId: updated.id, route: '/contribute/status' },
          sourceResourceType: 'CREATOR_APPLICATION', sourceResourceId: updated.id, traceId,
        });
        return updated;
      });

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
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }

    const found = await this.prisma.instructorRequest.findUnique({ where: { id } });
    if (!found) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy đơn đăng ký', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (found.status !== 'pending') throw new HttpException({ success: false, code: 400, message: 'Đơn này đã được xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);

    const request = await this.prisma.$transaction(async (tx) => {
        const transition = await tx.instructorRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'rejected', rejectionReason: parsed.data.reason, reviewedBy: adminId, reviewedAt: new Date() } });
        if (transition.count !== 1) throw new HttpException({ success: false, code: 409, message: 'Hồ sơ đã được Admin khác xử lý', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
        const updated = await tx.instructorRequest.findUnique({ where: { id } });
        if (!updated) throw new HttpException({ success: false, code: 404, message: 'Không tìm thấy hồ sơ Creator', data: null, trace_id: traceId }, HttpStatus.NOT_FOUND);
        const applicant = await tx.user.findUnique({ where: { id: found.userId }, select: { role: true } });
        const isLearnerApplicant = ['LEARNER', 'STUDENT'].includes(String(applicant?.role || '').toUpperCase());
        const isEvidenceUpdate = found.requestType === 'EVIDENCE_UPDATE';
        await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: isEvidenceUpdate ? 'CREATOR_PROFESSIONAL_EVIDENCE_UPDATE_REJECTED' : 'CREATOR_APPLICATION_REJECTED', resourceType: 'CREATOR_APPLICATION', resourceId: id, targetLabel: found.fullName, payload: { userId: found.userId, reason: parsed.data.reason }, traceId }, tx);
        await enqueueAuthNotificationIntent(tx, {
          recipientUserId: found.userId, recipientRole: applicant?.role || 'CREATOR', type: 'CREATOR_CREDENTIAL',
          title: isEvidenceUpdate ? 'Bằng chứng chuyên môn cần cập nhật' : 'Hồ sơ Creator cần cập nhật',
          body: isEvidenceUpdate ? `${parsed.data.reason} Hồ sơ chuyên môn đã được duyệt trước đó và quyền publish được giữ nguyên.` : parsed.data.reason,
          eventId: `instructor-request-rejected:${updated.id}`, metadata: { requestId: updated.id, reason: parsed.data.reason, route: isLearnerApplicant ? '/contribute' : '/contribute/status' },
          sourceResourceType: 'CREATOR_APPLICATION', sourceResourceId: updated.id, traceId,
        });
        return updated;
      });

    return { success: true, code: 200, message: 'Đã từ chối đơn đăng ký', data: request, trace_id: traceId } as ApiResponse<any>;
  }
}
