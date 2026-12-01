import crypto from 'node:crypto';
import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { logger } from '@lms/logger';
import { notificationAudienceSchema, type ApiResponse } from '@lms/types';
import { Prisma } from '../generated/prisma';
import { PrismaService } from '../prisma/prisma.service';
import { writeAuditLog } from '../lib/audit';
import { isAdminEmailAllowed } from '../auth/admin-email-allowlist';

const PUBLIC_CREATOR_LIMIT = 500;
// Preserve these acceptance identities and references, but keep them out of guest-facing Creator discovery.
const NON_PUBLIC_TECHNICAL_CREATOR_IDS = [
  '9edd9ba1-ed80-4457-98e7-51cad06eaf2f', // Plan 2 Creator
  '3753beef-308f-4c58-9761-9006a6ffd3d0', // Plan 2 Course Author
  '0fe5d5d1-1925-4000-875f-423648cd87f5', // M3 Journey Acceptance
  '25354009-e755-4027-9040-d1a8cacb8e33', // M3 Matrix Learner
] as const;

@Injectable()
export class InternalService {
  constructor(private readonly prisma: PrismaService) {}

  async getUser(id: string, traceId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true, username: true, avatar: true, role: true, status: true, emailVerifiedAt: true },
    });
    if (!user) {
      throw new HttpException(
        { success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }
    if (user.role === 'ADMIN' && (user.status !== 'ACTIVE' || !isAdminEmailAllowed(user.email))) {
      throw new HttpException(
        { success: false, code: 403, message: 'Admin account is not authorized', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.FORBIDDEN,
      );
    }
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: { ...user, role: user.role === 'STUDENT' ? 'LEARNER' : user.role },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async getAccountStatus(id: string, traceId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, role: true, status: true },
    });
    if (!user) {
      throw new HttpException(
        { success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }
    if (user.role === 'ADMIN' && (user.status !== 'ACTIVE' || !isAdminEmailAllowed(user.email))) {
      throw new HttpException(
        { success: false, code: 403, message: 'Admin account is not authorized', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.FORBIDDEN,
      );
    }
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: { id: user.id, role: user.role === 'STUDENT' ? 'LEARNER' : user.role, status: user.status },
      trace_id: traceId,
    } as ApiResponse<{ id: string; role: string; status: string }>;
  }

  async getNotificationAudience(audience: unknown, traceId: string) {
    const parsed = notificationAudienceSchema.safeParse(audience);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: 'Notification audience is invalid', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const roles = parsed.data === 'ALL_USERS'
      ? ['LEARNER', 'STUDENT', 'CREATOR']
      : parsed.data === 'LEARNERS'
        ? ['LEARNER', 'STUDENT']
        : ['CREATOR'];
    const users = await this.prisma.user.findMany({
      where: { status: 'ACTIVE', role: { in: roles as any } },
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    const userIds = users.map((user) => user.id);
    const snapshotHash = crypto.createHash('sha256').update(`${parsed.data}:${userIds.join(',')}`).digest('hex');
    return { success: true, code: 200, message: 'Notification audience resolved', data: { userIds, snapshotHash }, trace_id: traceId } as ApiResponse<{ userIds: string[]; snapshotHash: string }>;
  }

  async listSystemConfigs(traceId: string) {
    const items = await this.prisma.systemConfig.findMany({
      orderBy: { updatedAt: 'desc' },
      select: { key: true, value: true, updatedAt: true, updatedBy: true },
    });
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: items.map((item) => ({
        key: item.key,
        value: item.value,
        updatedAt: item.updatedAt.toISOString(),
        updatedBy: item.updatedBy,
      })),
      trace_id: traceId,
    };
  }

  async getSystemConfig(key: string, traceId: string) {
    const cleanKey = String(key || '').trim();
    if (!cleanKey) {
      return { success: true, code: 200, message: 'OK', data: { found: false, value: null, updatedAt: null, updatedBy: null }, trace_id: traceId };
    }
    const item = await this.prisma.systemConfig.findUnique({
      where: { key: cleanKey },
      select: { key: true, value: true, updatedAt: true, updatedBy: true },
    });
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: item
        ? { found: true, value: item.value, updatedAt: item.updatedAt.toISOString(), updatedBy: item.updatedBy }
        : { found: false, value: null, updatedAt: null, updatedBy: null },
      trace_id: traceId,
    };
  }

  async getSupportTicketStatus(id: string, traceId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
      select: { id: true, status: true, caseVersion: true, closedAt: true },
    });
    if (!ticket) {
      throw new HttpException(
        { success: false, code: 404, message: 'Support ticket not found', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: {
        id: ticket.id,
        status: ticket.status,
        caseVersion: ticket.caseVersion,
        closedAt: ticket.closedAt?.toISOString() ?? null,
      },
      trace_id: traceId,
    };
  }

  async getCreatorEligibility(id: string, traceId: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true, role: true, status: true } });
    if (!user) {
      throw new HttpException(
        { success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }
    const [application, approvedApplication, approvedAccessRequest] = await Promise.all([
      this.prisma.instructorRequest.findFirst({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        select: { status: true, id: true, requestType: true },
      }),
      this.prisma.instructorRequest.findFirst({
        where: { userId: id, status: 'approved', requestType: 'APPLICATION' },
        select: { id: true },
      }),
      this.prisma.creatorAccessRequest?.findUnique({
        where: { userId: id },
        select: { id: true, status: true },
      }) ?? null,
    ]);
    const credential = this.prisma.creatorCredential
      ? await this.prisma.creatorCredential.findUnique({
        where: { userId: id },
        select: { id: true, status: true, version: true, policyVersion: true, reason: true, effectiveAt: true, reviewedBy: true, appealStatus: true },
      })
      : null;
    const creatorRole = user.role === 'CREATOR';
    const credentialStatus = credential?.status ?? 'REVOKED';
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: {
        eligible: creatorRole && user.status === 'ACTIVE' && credentialStatus === 'ACTIVE'
          && (application?.status === 'approved' || Boolean(approvedApplication) || approvedAccessRequest?.status === 'APPROVED'),
        role: user.role,
        accountStatus: user.status,
        credentialStatus,
        credential,
        applicationStatus: application?.status || (approvedAccessRequest?.status === 'APPROVED' ? 'approved' : 'not_submitted'),
        applicationId: application?.id || approvedAccessRequest?.id || null,
        applicationType: application?.requestType || 'APPLICATION',
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async getPublicCreators(traceId: string) {
    const rows = await this.prisma.$queryRaw<Array<{ id: string; candidateCount: bigint }>>(Prisma.sql`
      SELECT u.id, COUNT(*) OVER() AS "candidateCount"
      FROM "users" AS u
      INNER JOIN "creator_credentials" AS credential
        ON credential."user_id" = u.id
        AND credential.status = 'ACTIVE'
      WHERE u.role = 'CREATOR'
        AND u.status = 'ACTIVE'
        AND u.id NOT IN (${Prisma.join(NON_PUBLIC_TECHNICAL_CREATOR_IDS)})
        AND (
          EXISTS (
            SELECT 1
            FROM "instructor_requests" AS application
            WHERE application."user_id" = u.id
              AND application.status = 'approved'
              AND application.request_type = 'APPLICATION'
          )
          OR EXISTS (
            SELECT 1
            FROM "creator_access_requests" AS access_request
            WHERE access_request."user_id" = u.id
              AND access_request.status = 'APPROVED'
          )
        )
      ORDER BY u.id ASC
      LIMIT ${PUBLIC_CREATOR_LIMIT}
    `);
    const candidateCount = rows.length === 0 ? 0 : Number(rows[0]!.candidateCount);
    const creators = rows.map(({ id }) => ({ id }));

    return {
      success: true,
      code: 200,
      message: 'Public Creator projection fetched',
      data: {
        creators,
        candidateCount,
        truncated: candidateCount > PUBLIC_CREATOR_LIMIT,
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async getCreatorCredentialHistory(id: string, traceId: string) {
    const credential = await this.prisma.creatorCredential.findUnique({
      where: { userId: id },
      include: { decisions: { orderBy: { createdAt: 'desc' }, take: 100 } },
    });
    if (!credential) {
      throw new HttpException(
        { success: false, code: 404, message: 'Creator credential not found', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }
    return { success: true, code: 200, message: 'Creator credential history fetched', data: credential, trace_id: traceId } as ApiResponse<any>;
  }

  async getUsersBatch(body: any, traceId: string) {
    const { userIds } = body as { userIds?: string[] };
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      throw new HttpException(
        { success: false, code: 400, message: 'userIds array is required', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const limitedIds = userIds.slice(0, 100);
    const users = await this.prisma.user.findMany({
      where: { id: { in: limitedIds } },
      select: { id: true, name: true, email: true, username: true, avatar: true, avatarCustomized: true, role: true },
    });

    const usersMap: Record<string, { name: string; email: string; username: string | null; avatar: string | null; avatarCustomized: boolean; role: string }> = {};
    for (const user of users) {
      usersMap[user.id] = { name: user.name, email: user.email, username: user.username, avatar: user.avatar, avatarCustomized: user.avatarCustomized, role: user.role };
    }

    return { success: true, code: 200, message: 'OK', data: { users: usersMap }, trace_id: traceId } as ApiResponse<any>;
  }

  async getInstructors(traceId: string) {
    const instructors = await this.prisma.user.findMany({
      where: { role: 'CREATOR' },
      select: { id: true, name: true, email: true, username: true, role: true },
      orderBy: { name: 'asc' },
    });
    const applications = instructors.length > 0
      ? await this.prisma.instructorRequest.findMany({
          where: { userId: { in: instructors.map((user) => user.id) }, status: 'approved' },
          orderBy: { reviewedAt: 'desc' },
          select: {
            id: true,
            userId: true,
            expertise: true,
            specialization: true,
            experienceYears: true,
            currentJob: true,
            bio: true,
            github: true,
            linkedin: true,
            website: true,
            youtube: true,
            reviewedAt: true,
          },
        })
      : [];
    const applicationByUser = new Map<string, (typeof applications)[number]>();
    for (const application of applications) {
      if (!applicationByUser.has(application.userId)) applicationByUser.set(application.userId, application);
    }
    const users = instructors.map((user) => {
      const application = applicationByUser.get(user.id);
      return {
        ...user,
        creatorCredibility: application
          ? {
              // Hồ sơ đã được xem xét khi duyệt quyền publish — không đồng nghĩa
              // từng professional fact đã được verify độc lập.
              status: 'REVIEWED',
              applicationId: application.id,
              // Các field dưới đây là tự khai báo (SELF_REPORTED):
              // không có cơ chế verify từng fact, chỉ được xem xét ở mức hồ sơ.
              expertise: application.expertise,
              specialization: application.specialization,
              experienceYears: application.experienceYears,
              currentJob: application.currentJob,
              bio: application.bio,
              proofOfWork: [
                // evidenceType: PROOF_LINK — liên kết tự cung cấp, không verify ownership/fact
                application.github ? { label: 'GitHub', url: application.github, evidenceType: 'PROOF_LINK' } : null,
                application.linkedin ? { label: 'LinkedIn', url: application.linkedin, evidenceType: 'PROOF_LINK' } : null,
                application.website ? { label: 'Website', url: application.website, evidenceType: 'PROOF_LINK' } : null,
                application.youtube ? { label: 'Kênh demo', url: application.youtube, evidenceType: 'PROOF_LINK' } : null,
              ].filter(Boolean),
              // selfReportedFields: các field có giá trị nhưng chỉ dựa trên khai báo của Creator
              selfReportedFields: ['expertise', 'specialization', 'experienceYears', 'currentJob', 'bio'],
              reviewedAt: application.reviewedAt,
            }
          : null,
      };
    });
    return { success: true, code: 200, message: 'OK', data: { users }, trace_id: traceId } as ApiResponse<any>;
  }

  async getAdmins(traceId: string) {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN', status: 'ACTIVE' },
      select: { id: true, name: true, email: true, username: true, role: true },
      orderBy: { name: 'asc' },
      take: 100,
    });
    const eligibleAdmins = admins.filter((admin) => isAdminEmailAllowed(admin.email));
    return { success: true, code: 200, message: 'OK', data: { users: eligibleAdmins }, trace_id: traceId } as ApiResponse<any>;
  }

  async createAuditLog(body: any, traceId: string) {
    try {
      await writeAuditLog({ ...body, traceId }, this.prisma);
      return { success: true, code: 201, message: 'Audit log created', data: null, trace_id: traceId } as ApiResponse<null>;
    } catch (error) {
      logger.error({ error, traceId }, 'createAuditLog internal error');
      throw new HttpException(
        { success: false, code: 500, message: 'Failed to create audit log', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
