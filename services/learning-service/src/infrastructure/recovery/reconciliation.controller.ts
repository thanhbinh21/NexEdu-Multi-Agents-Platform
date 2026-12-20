import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from '../../common/http.js';
import { PrismaService } from '../../prisma/prisma.service.js';

type EnrollmentSnapshot = {
  id: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  orderId: string;
  enrolledAt: string;
  revokedAt: string | null;
};

type CreatorPathOrderSnapshot = {
  orderId: string;
  userId: string;
  pathId: string;
  pathRevision: number;
  pathFingerprint: string;
  manifest: unknown;
  entitlementSources: Array<{
    sourceLineId: string;
    courseVersionId: string | null;
    revokedAt: string | null;
    hasPriorActiveSource?: boolean;
    enrollment: {
      userId: string;
      courseId: string;
      courseVersionId: string | null;
      revokedAt: string | null;
    };
  }>;
};

@Controller('internal/reconciliation')
@UseGuards(InternalGuard)
export class ReconciliationController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('order-effects')
  @InternalScopes('learning:reconciliation:read')
  async getOrderEffects(@Req() request: Request) {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const { orderId, eventId } = request.query;
    const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    if (typeof orderId !== 'string' || typeof eventId !== 'string' || !uuid.test(orderId) || !uuid.test(eventId)) {
      return { success: false, code: 400, message: 'Invalid order or event ID', data: null, trace_id: traceId };
    }

    // Primary orderId alone cannot see a secondary or subsequently revoked grant.
    const [primary, sources, manifest, dlq] = await Promise.all([
      this.prisma.enrollment.findUnique({ where: { orderId }, select: { revokedAt: true } }),
      this.prisma.enrollmentEntitlementSource.findMany({
        where: { sourceType: { in: ['LEGACY_ORDER', 'PATH_ORDER'] }, sourceId: orderId },
        select: { revokedAt: true, enrollment: { select: { revokedAt: true } } },
      }),
      this.prisma.creatorPathEnrollmentManifest.findUnique({ where: { requestKey: orderId }, select: { id: true } }),
      this.prisma.failedEvent.findFirst({ where: { eventId, consumerId: 'learning-service.enrollment-creator' }, select: { id: true } }),
    ]);
    const revoked = primary?.revokedAt || sources.some(source => source.revokedAt || source.enrollment.revokedAt);
    const state = revoked ? 'REVOKED' : primary || sources.length || manifest ? 'RECORDED' : dlq ? 'DLQ' : 'MISSING';
    return { success: true, code: 200, message: 'Order effect evidence', data: { orderId, eventId, state }, trace_id: traceId };
  }

  @Get('enrollments')
  @InternalScopes('learning:reconciliation:read')
  async getEnrollmentSnapshot(@Req() request: Request): Promise<ApiResponse<{ items: EnrollmentSnapshot[] } | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const orderIds = parseOrderIds(request.query.orderIds);
    if (orderIds.length === 0) {
      return { success: false, code: 400, message: 'orderIds is required', data: null, trace_id: traceId };
    }

    const rows = await this.prisma.enrollment.findMany({
      where: { orderId: { in: orderIds } },
      select: {
        id: true,
        userId: true,
        courseId: true,
        courseVersionId: true,
        orderId: true,
        enrolledAt: true,
        revokedAt: true,
      },
      orderBy: { enrolledAt: 'asc' },
    });

    return {
      success: true,
      code: 200,
      message: 'Learning enrollment reconciliation snapshot',
      data: {
        items: rows.map((row) => ({
          ...row,
          orderId: row.orderId ?? '',
          enrolledAt: row.enrolledAt.toISOString(),
          revokedAt: row.revokedAt?.toISOString() ?? null,
        })),
      },
      trace_id: traceId,
    };
  }

  @Get('creator-path-orders')
  @InternalScopes('learning:reconciliation:read')
  async getCreatorPathOrderSnapshot(@Req() request: Request): Promise<ApiResponse<{ items: CreatorPathOrderSnapshot[] } | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const orderIds = parseOrderIds(request.query.orderIds);
    if (orderIds.length === 0) {
      return { success: false, code: 400, message: 'orderIds is required', data: null, trace_id: traceId };
    }

    const [manifests, sources] = await Promise.all([
      this.prisma.creatorPathEnrollmentManifest.findMany({
        where: { sourceOrderId: { in: orderIds } },
        select: { sourceOrderId: true, userId: true, pathId: true, pathRevision: true, pathFingerprint: true, manifest: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.enrollmentEntitlementSource.findMany({
        where: { sourceType: 'PATH_ORDER', sourceId: { in: orderIds } },
        select: {
          enrollmentId: true,
          sourceId: true,
          sourceLineId: true,
          courseVersionId: true,
          revokedAt: true,
          enrollment: { select: { id: true, orderId: true, userId: true, courseId: true, courseVersionId: true, revokedAt: true } },
        },
      }),
    ]);
    const enrollmentIds = [...new Set(sources.map((s) => s.enrollmentId || s.enrollment?.id).filter((id): id is string => Boolean(id)))];
    const otherActiveSources = enrollmentIds.length > 0
      ? await this.prisma.enrollmentEntitlementSource.findMany({
          where: { enrollmentId: { in: enrollmentIds }, revokedAt: null },
          select: { enrollmentId: true, sourceType: true, sourceId: true },
        })
      : [];
    const activeSourcesByEnrollment = new Map<string, Array<{ sourceType: string; sourceId: string }>>();
    for (const active of otherActiveSources) {
      const list = activeSourcesByEnrollment.get(active.enrollmentId) ?? [];
      list.push(active);
      activeSourcesByEnrollment.set(active.enrollmentId, list);
    }
    const sourcesByOrder = new Map<string, typeof sources>();
    for (const source of sources) {
      const bucket = sourcesByOrder.get(source.sourceId) ?? [];
      bucket.push(source);
      sourcesByOrder.set(source.sourceId, bucket);
    }

    return {
      success: true,
      code: 200,
      message: 'Creator Path order reconciliation snapshot',
      data: {
        items: manifests.flatMap((row) => row.sourceOrderId ? [{
          orderId: row.sourceOrderId,
          userId: row.userId,
          pathId: row.pathId,
          pathRevision: row.pathRevision,
          pathFingerprint: row.pathFingerprint,
          manifest: row.manifest,
          entitlementSources: (sourcesByOrder.get(row.sourceOrderId) ?? []).map((source) => {
            const enrollmentId = source.enrollmentId || source.enrollment?.id;
            const hasOtherSourceRow = enrollmentId
              ? (activeSourcesByEnrollment.get(enrollmentId) ?? []).some(
                  (other) => !(other.sourceType === 'PATH_ORDER' && other.sourceId === row.sourceOrderId),
                )
              : false;
            const hasPriorActiveSource = Boolean(source.enrollment.orderId) || hasOtherSourceRow;
            return {
              sourceLineId: source.sourceLineId,
              courseVersionId: source.courseVersionId,
              revokedAt: source.revokedAt?.toISOString() ?? null,
              hasPriorActiveSource,
              enrollment: {
                userId: source.enrollment.userId,
                courseId: source.enrollment.courseId,
                courseVersionId: source.enrollment.courseVersionId,
                revokedAt: source.enrollment.revokedAt?.toISOString() ?? null,
              },
            };
          }),
        }] : []),
      },
      trace_id: traceId,
    };
  }
}

function parseOrderIds(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(',') : String(value || '');
  return [...new Set(raw.split(',').map((item) => item.trim()).filter(Boolean))].slice(0, 500);
}
