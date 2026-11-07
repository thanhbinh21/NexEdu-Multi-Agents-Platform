import { Injectable } from '@nestjs/common';
import { hashEvidence, internalHeaders } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { fetchWithTimeout } from '../lib/http.js';
import { calculateRevenueSplit } from '../lib/revenue-share.js';
import { createInstructorEarningForCompletedOrder } from '../lib/earnings-service.js';
import { writeAuditLog } from '../lib/audit.js';

const LEARNING_SERVICE_URL = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');
const COURSE_SERVICE_URL = (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');
type OwnerSnapshotResponse<T> = {
  success?: boolean;
  data?: { items?: T[] };
  message?: string;
};

type LearningEnrollment = {
  id: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  orderId: string;
  enrolledAt: string;
  revokedAt: string | null;
};

type CourseEnrollmentSignal = {
  id: string;
  orderId: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  createdAt: string;
};

type CreatorPathEntitlementSnapshot = {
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
    enrollment: { userId: string; courseId: string; courseVersionId: string | null; revokedAt: string | null };
  }>;
};

type CreatorPathPaymentOrder = {
  id: string;
  userId: string;
  creatorPathId: string | null;
  instructorId: string;
  productTitle: string | null;
  purchaseManifest: unknown;
  amount: { toString(): string };
  currency: string;
  status: 'COMPLETED' | 'REFUNDED';
  paidAt: Date | null;
  providerTransactionId: string | null;
  lines: Array<{
    lineId: string;
    contentId: string;
    courseVersionId: string;
    accessAtQuote: string;
  }>;
};

type Candidate = {
  invariantKey: string;
  invariantType: string;
  ownerService: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  classification: string;
  documented: boolean;
  snapshot: Record<string, unknown>;
};

export class ReconciliationCommandError extends Error {
  constructor(public readonly statusCode: number, message: string) {
    super(message);
    this.name = 'ReconciliationCommandError';
  }
}

@Injectable()
export class ReconciliationService {
  constructor(private readonly prisma: PrismaService) {}

  async list(status?: string, limit = 100) {
    return this.prisma.reconciliationFinding.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ status: 'asc' }, { severity: 'asc' }, { lastSeenAt: 'desc' }],
      take: Math.min(Math.max(limit, 1), 500),
    });
  }

  async scan(traceId: string, limit = 1000) {
    const effectiveLimit = Math.min(Math.max(limit, 1), 5_000);
    const orders = await this.prisma.order.findMany({
      where: { productType: { in: ['COURSE', 'CREATOR_PATH'] }, status: { in: ['COMPLETED', 'REFUNDED'] } },
      orderBy: { createdAt: 'asc' },
      take: effectiveLimit + 1,
      select: {
        id: true,
        userId: true,
        productType: true,
        courseId: true,
        courseVersionId: true,
        creatorPathId: true,
        productTitle: true,
        purchaseManifest: true,
        lines: { select: { lineId: true, contentId: true, courseVersionId: true, accessAtQuote: true } },
        instructorId: true,
        amount: true,
        revenueSharePct: true,
        platformFeePct: true,
        currency: true,
        status: true,
        paidAt: true,
        providerTransactionId: true,
      },
    });
    const truncated = orders.length > effectiveLimit;
    const scannedOrders = orders.slice(0, effectiveLimit);
    const courseOrders = scannedOrders.filter((order) => order.productType === 'COURSE');
    const creatorPathOrders = scannedOrders.filter((order) => order.productType === 'CREATOR_PATH') as CreatorPathPaymentOrder[];

    const learningEnrollments = await this.fetchSnapshots<LearningEnrollment>(
      `${LEARNING_SERVICE_URL}/internal/reconciliation/enrollments`,
      courseOrders.map((order) => order.id),
      traceId,
    );
    const courseSignals = await this.fetchSnapshots<CourseEnrollmentSignal>(
      `${COURSE_SERVICE_URL}/internal/reconciliation/enrollment-signals`,
      learningEnrollments.map((enrollment) => enrollment.orderId),
      traceId,
    );
    const creatorPathSnapshots = await this.fetchSnapshots<CreatorPathEntitlementSnapshot>(
      `${LEARNING_SERVICE_URL}/internal/reconciliation/creator-path-orders`,
      creatorPathOrders.map((order) => order.id),
      traceId,
    );

    const completedOrders = scannedOrders.filter((order) => order.status === 'COMPLETED');
    const earnings = completedOrders.length > 0 ? await this.prisma.instructorEarning.findMany({
      where: { orderId: { in: completedOrders.map((order) => order.id) } },
      select: {
        orderId: true,
        instructorId: true,
        courseId: true,
        creatorPathId: true,
        grossAmount: true,
        platformFee: true,
        netAmount: true,
        revenueSharePct: true,
        platformFeePct: true,
        status: true,
      },
    }) : [];

    const enrollmentByOrderId = new Map(learningEnrollments.map((row) => [row.orderId, row]));
    const signalByOrderId = new Map(courseSignals.map((row) => [row.orderId, row]));
    const earningByOrderId = new Map(earnings.map((row) => [row.orderId, row]));
    const candidates = new Map<string, Candidate>();

    for (const order of completedOrders) {
      const invariantKey = `payment-order:${order.id}:creator-earning`;
      const payment = {
        id: order.id,
        userId: order.userId,
        productType: order.productType,
        courseId: order.courseId,
        courseVersionId: order.courseVersionId,
        creatorPathId: order.creatorPathId,
        instructorId: order.instructorId,
        amount: order.amount.toString(),
        currency: order.currency,
        status: order.status,
        paidAt: order.paidAt?.toISOString() ?? null,
        providerTransactionId: order.providerTransactionId,
        revenueSharePct: order.revenueSharePct.toNumber(),
        platformFeePct: order.platformFeePct.toNumber(),
      };
      const split = calculateRevenueSplit(order.amount, order.revenueSharePct.toNumber());
      const earning = earningByOrderId.get(order.id) ?? null;
      const expected = {
        instructorId: order.instructorId,
        courseId: order.productType === 'COURSE' ? order.courseId : null,
        creatorPathId: order.productType === 'CREATOR_PATH' ? order.creatorPathId : null,
        grossAmount: split.gross,
        platformFee: split.platformFee,
        netAmount: split.netAmount,
        revenueSharePct: split.revenueSharePct,
        platformFeePct: order.platformFeePct.toNumber(),
      };
      const paymentEvidenceHash = hashEvidence({ payment, authoritative: true });

      if (!earning) {
        addCandidate(candidates, {
          invariantKey,
          invariantType: 'CREATOR_EARNING',
          ownerService: 'payment-service',
          severity: 'HIGH',
          classification: 'MISSING_CREATOR_EARNING',
          documented: false,
          snapshot: { payment, earning: null, expected, paymentEvidenceHash },
        });
        continue;
      }

      const actual = {
        instructorId: earning.instructorId,
        courseId: earning.courseId,
        creatorPathId: earning.creatorPathId,
        grossAmount: earning.grossAmount.toNumber(),
        platformFee: earning.platformFee.toNumber(),
        netAmount: earning.netAmount.toNumber(),
        revenueSharePct: earning.revenueSharePct.toNumber(),
        platformFeePct: earning.platformFeePct.toNumber(),
        status: earning.status,
      };
      const mismatch = actual.instructorId !== expected.instructorId
        || actual.courseId !== expected.courseId
        || actual.creatorPathId !== expected.creatorPathId
        || !sameMoney(actual.grossAmount, expected.grossAmount)
        || !sameMoney(actual.platformFee, expected.platformFee)
        || !sameMoney(actual.netAmount, expected.netAmount)
        || !sameRatio(actual.revenueSharePct, expected.revenueSharePct)
        || !sameRatio(actual.platformFeePct, expected.platformFeePct)
        || actual.status === 'REFUNDED';
      if (mismatch) {
        addCandidate(candidates, {
          invariantKey,
          invariantType: 'CREATOR_EARNING',
          ownerService: 'payment-service',
          severity: 'HIGH',
          classification: 'CREATOR_EARNING_MISMATCH',
          documented: false,
          snapshot: { payment, earning: actual, expected, paymentEvidenceHash },
        });
      }
    }

    for (const order of courseOrders) {
      const courseId = order.courseId;
      if (!courseId) continue;
      const payment = serializePaymentOrder({ ...order, courseId });
      const enrollment = enrollmentByOrderId.get(order.id);
      const paymentEvidenceHash = hashEvidence({
        orderId: order.id,
        userId: order.userId,
        courseId: order.courseId,
        courseVersionId: order.courseVersionId,
        amount: order.amount.toString(),
        currency: order.currency,
        status: order.status,
        paidAt: order.paidAt?.toISOString() || null,
        providerTransactionId: order.providerTransactionId,
        authoritative: true,
      });

      if (!enrollment) {
        const expectedTestFixture = order.userId.startsWith('p2-') || courseId.startsWith('b200');
        const expectedRefund = order.status === 'REFUNDED';
        addCandidate(candidates, {
          invariantKey: `payment-order:${order.id}:enrollment`,
          invariantType: 'ORDER_ENROLLMENT',
          ownerService: 'learning-service',
          severity: expectedRefund || expectedTestFixture ? 'LOW' : 'HIGH',
          classification: expectedTestFixture
            ? 'EXPECTED_TEST_FIXTURE_NO_ENTITLEMENT'
            : expectedRefund
              ? 'EXPECTED_REFUNDED_NO_ENTITLEMENT'
              : 'MISSING_ENROLLMENT',
          documented: expectedRefund || expectedTestFixture,
          snapshot: { payment, enrollment: null, paymentEvidenceHash },
        });
        continue;
      }

      if (enrollment.userId !== order.userId || enrollment.courseId !== order.courseId || enrollment.courseVersionId !== order.courseVersionId) {
        addCandidate(candidates, {
          invariantKey: `payment-order:${order.id}:enrollment`,
          invariantType: 'ORDER_ENROLLMENT',
          ownerService: 'learning-service',
          severity: 'HIGH',
          classification: 'ENROLLMENT_PAYMENT_MISMATCH',
          documented: false,
          snapshot: { payment, enrollment, paymentEvidenceHash },
        });
      } else if (order.status === 'REFUNDED' && !enrollment.revokedAt) {
        addCandidate(candidates, {
          invariantKey: `payment-order:${order.id}:refund-entitlement`,
          invariantType: 'ORDER_ENROLLMENT',
          ownerService: 'learning-service',
          severity: 'HIGH',
          classification: 'REFUNDED_WITH_ACTIVE_ENTITLEMENT',
          documented: false,
          snapshot: { payment, enrollment, paymentEvidenceHash },
        });
      }

      const signal = signalByOrderId.get(order.id);
      if (!signal) {
        addCandidate(candidates, {
          invariantKey: `learning-enrollment:${enrollment.id}:course-signal`,
          invariantType: 'ENROLLMENT_SIGNAL',
          ownerService: 'course-service',
          severity: 'MEDIUM',
          classification: 'MISSING_ENROLLMENT_SIGNAL',
          documented: false,
          snapshot: { payment, enrollment, signal: null, paymentEvidenceHash },
        });
      } else if (signal.userId !== enrollment.userId || signal.courseId !== enrollment.courseId || signal.courseVersionId !== enrollment.courseVersionId) {
        addCandidate(candidates, {
          invariantKey: `learning-enrollment:${enrollment.id}:course-signal`,
          invariantType: 'ENROLLMENT_SIGNAL',
          ownerService: 'course-service',
          severity: 'HIGH',
          classification: 'ENROLLMENT_SIGNAL_MISMATCH',
          documented: false,
          snapshot: { payment, enrollment, signal, paymentEvidenceHash },
        });
      }
    }

    const creatorPathSnapshotByOrderId = new Map(creatorPathSnapshots.map((row) => [row.orderId, row]));
    for (const order of creatorPathOrders) {
      const findingKey = `payment-path-order:${order.id}:entitlement`;
      const payment = {
        id: order.id,
        userId: order.userId,
        creatorPathId: order.creatorPathId,
        instructorId: order.instructorId,
        productTitle: order.productTitle,
        purchaseManifest: order.purchaseManifest,
        amount: order.amount.toString(),
        currency: order.currency,
        status: order.status,
        paidAt: order.paidAt?.toISOString() ?? null,
        providerTransactionId: order.providerTransactionId,
        lines: order.lines,
      };
      const learning = creatorPathSnapshotByOrderId.get(order.id) ?? null;
      const evidenceHash = hashEvidence({ payment, learning, authoritative: true });
      let classification: string | null = null;
      if (order.status === 'COMPLETED') {
        if (!learning) {
          classification = 'MISSING_PATH_MANIFEST';
        } else if (!matchesCreatorPathManifest(order, learning)) {
          classification = 'PATH_MANIFEST_MISMATCH';
        } else if (hasMissingActivePathEntitlements(order, learning)) {
          classification = 'MISSING_PATH_ENTITLEMENT';
        }
      } else if (learning?.entitlementSources.some((source) => !source.revokedAt)) {
        classification = 'REFUNDED_PATH_WITH_ACTIVE_ENTITLEMENT';
      }
      if (classification) {
        addCandidate(candidates, {
          invariantKey: findingKey,
          invariantType: 'PATH_ENTITLEMENT',
          ownerService: 'learning-service',
          severity: 'HIGH',
          classification,
          documented: false,
          snapshot: { payment, learning, paymentEvidenceHash: evidenceHash },
        });
      }
    }

    const resolvedFindingKeys = new Map<string, Set<string>>([
      ['CREATOR_EARNING', new Set<string>()],
      ['ORDER_ENROLLMENT', new Set<string>()],
      ['ENROLLMENT_SIGNAL', new Set<string>()],
      ['PATH_ENTITLEMENT', new Set<string>()],
    ]);
    for (const order of completedOrders) {
      const key = `payment-order:${order.id}:creator-earning`;
      if (!candidates.has(key)) resolvedFindingKeys.get('CREATOR_EARNING')!.add(key);
    }
    for (const order of courseOrders) {
      const enrollment = enrollmentByOrderId.get(order.id);
      const orderFindingKey = `payment-order:${order.id}:enrollment`;
      if (!candidates.has(orderFindingKey)) resolvedFindingKeys.get('ORDER_ENROLLMENT')!.add(orderFindingKey);

      const enrollmentMatches = Boolean(enrollment
        && enrollment.userId === order.userId
        && enrollment.courseId === order.courseId
        && enrollment.courseVersionId === order.courseVersionId);
      const refundFindingKey = `payment-order:${order.id}:refund-entitlement`;
      if (enrollmentMatches && !candidates.has(refundFindingKey)) resolvedFindingKeys.get('ORDER_ENROLLMENT')!.add(refundFindingKey);

      if (enrollmentMatches) {
        const signalFindingKey = `learning-enrollment:${enrollment!.id}:course-signal`;
        if (!candidates.has(signalFindingKey)) resolvedFindingKeys.get('ENROLLMENT_SIGNAL')!.add(signalFindingKey);
      }
    }
    for (const order of creatorPathOrders) {
      const key = `payment-path-order:${order.id}:entitlement`;
      if (!candidates.has(key)) resolvedFindingKeys.get('PATH_ENTITLEMENT')!.add(key);
    }

    const now = new Date();
    const persisted = [];
    for (const candidate of candidates.values()) {
      const evidenceHash = hashEvidence(candidate.snapshot);
      const existing = await this.prisma.reconciliationFinding.findUnique({ where: { invariantKey: candidate.invariantKey } });
      const documentedResolution = candidate.classification === 'EXPECTED_TEST_FIXTURE_NO_ENTITLEMENT'
        ? 'Plan 2 earnings fixture intentionally has no learner entitlement'
        : 'Refunded order has no entitlement by policy';
      const priorResolution = existing?.classification === candidate.classification ? existing.resolution : null;
      const status = candidate.documented
        ? (existing?.status === 'RESOLVED' ? 'RESOLVED' : 'DOCUMENTED')
        : 'OPEN';
      const row = await this.prisma.reconciliationFinding.upsert({
        where: { invariantKey: candidate.invariantKey },
        create: {
          invariantKey: candidate.invariantKey,
          invariantType: candidate.invariantType,
          ownerService: candidate.ownerService,
          severity: candidate.severity,
          classification: candidate.classification,
          status,
          evidenceHash,
          snapshot: candidate.snapshot as Prisma.InputJsonValue,
          lastSeenAt: now,
          resolvedAt: status === 'DOCUMENTED' ? existing?.resolvedAt ?? now : null,
          resolvedBy: status === 'DOCUMENTED' ? existing?.resolvedBy ?? 'system:reconciliation' : null,
          resolution: status === 'DOCUMENTED' ? priorResolution ?? documentedResolution : null,
        },
        update: {
          invariantType: candidate.invariantType,
          ownerService: candidate.ownerService,
          severity: candidate.severity,
          classification: candidate.classification,
          status: candidate.documented && existing?.status === 'RESOLVED' ? 'RESOLVED' : status,
          evidenceHash,
          snapshot: candidate.snapshot as Prisma.InputJsonValue,
          lastSeenAt: now,
          ...(status === 'OPEN'
            ? { resolvedAt: null, resolvedBy: null, resolution: null }
            : candidate.documented
              ? { resolvedAt: existing?.resolvedAt ?? now, resolvedBy: existing?.resolvedBy ?? 'system:reconciliation', resolution: priorResolution ?? documentedResolution }
              : {}),
        },
      });
      persisted.push(row);
    }

    const resolvedFindingTypes = [...resolvedFindingKeys.entries()]
      .filter(([, keys]) => keys.size > 0)
      .map(([invariantType, keys]) => ({ invariantType, invariantKey: { in: [...keys] } }));
    const stale = resolvedFindingTypes.length > 0 ? await this.prisma.reconciliationFinding.findMany({
      where: {
        OR: resolvedFindingTypes,
        status: { in: ['OPEN', 'DOCUMENTED'] },
      },
      select: { id: true },
    }) : [];
    if (stale.length > 0) {
      await this.prisma.reconciliationFinding.updateMany({
        where: { id: { in: stale.map((row) => row.id) } },
        data: {
          status: 'CLEARED',
          resolvedAt: now,
          resolvedBy: 'system:reconciliation',
          resolution: 'Post-condition verified by current owner snapshots',
          lastSeenAt: now,
        },
      });
    }

    const summary = {
      checkedOrders: scannedOrders.length,
      effectiveLimit,
      truncated,
      checkedEnrollments: learningEnrollments.length,
      checkedSignals: courseSignals.length,
      checkedCreatorPathOrders: creatorPathOrders.length,
      checkedCreatorEarnings: completedOrders.length,
      activeFindings: persisted.filter((row) => row.status === 'OPEN').length,
      documentedExpected: persisted.filter((row) => row.status === 'DOCUMENTED' || row.status === 'RESOLVED').length,
      clearedFindings: stale.length,
      checkedAt: now.toISOString(),
    };
    logger.info({ event: 'reconciliation.scan.completed', traceId, summary }, 'Payment reconciliation scan completed');
    return { summary, findings: persisted };
  }

  async resolveFinding(input: { id: string; action: 'DOCUMENT_EXPECTED' | 'REPAIR_OWNER'; reason: string; actorId: string; traceId: string }) {
    const finding = await this.prisma.reconciliationFinding.findUnique({ where: { id: input.id } });
    if (!finding) throw new ReconciliationCommandError(404, 'Không tìm thấy mục đối soát.');
    if (input.reason.trim().length < 5) throw new ReconciliationCommandError(400, 'Vui lòng nhập lý do xử lý.');

    if (input.action === 'DOCUMENT_EXPECTED') {
      if (!finding.classification.startsWith('EXPECTED_')) {
        throw new ReconciliationCommandError(409, 'Chỉ ghi nhận các sai lệch đã được xác nhận theo chính sách.');
      }
      const updated = await this.prisma.reconciliationFinding.update({
        where: { id: finding.id },
        data: {
          status: 'DOCUMENTED',
          resolvedAt: new Date(),
          resolvedBy: input.actorId,
          resolution: input.reason.trim(),
        },
      });
      return { finding: updated, verification: { verified: true, status: 'DOCUMENTED' } };
    }

    const snapshot = asRecord(finding.snapshot);
    if (finding.classification === 'MISSING_ENROLLMENT') {
      await this.repairLearningEnrollment(snapshot, finding, input);
    } else if (finding.classification === 'MISSING_ENROLLMENT_SIGNAL') {
      await this.repairCourseSignal(snapshot, finding, input);
    } else if (finding.classification === 'MISSING_CREATOR_EARNING') {
      await this.repairMissingCreatorEarning(snapshot, input);
    } else {
      throw new ReconciliationCommandError(409, 'Sai lệch này cần được kiểm tra thủ công; chưa thể khôi phục an toàn.');
    }

    await this.scan(input.traceId);
    const verified = await this.prisma.reconciliationFinding.findUnique({ where: { id: finding.id } });
    const verifiedState = verified?.status === 'CLEARED' || verified?.status === 'RESOLVED' || verified?.status === 'DOCUMENTED';
    return {
      finding: verified,
      verification: {
        verified: verifiedState,
        status: verified?.status || 'CLEARED',
        message: verifiedState ? 'Đã xác nhận trạng thái sau xử lý.' : 'Đã gửi yêu cầu xử lý; dữ liệu liên quan vẫn đang chờ cập nhật.',
      },
    };
  }

  private async repairMissingCreatorEarning(
    snapshot: Record<string, unknown>,
    input: { reason: string; actorId: string; traceId: string },
  ): Promise<void> {
    const payment = asRecord(snapshot.payment);
    const orderId = stringValue(payment.id);
    const priorEarning = asRecord(snapshot.earning);
    if (!orderId || payment.status !== 'COMPLETED' || Object.keys(priorEarning).length > 0) {
      throw new ReconciliationCommandError(409, 'Đơn hàng không còn đủ điều kiện để khôi phục doanh thu.');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "orders" WHERE id = ${orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order || order.status !== 'COMPLETED') {
        throw new ReconciliationCommandError(409, 'Đơn hàng không còn đủ điều kiện để khôi phục doanh thu.');
      }
      const existing = await tx.instructorEarning.findUnique({ where: { orderId } });
      if (existing) return null;
      return createInstructorEarningForCompletedOrder(tx, order, new Date(), input.traceId);
    });

    if (created) {
      await writeAuditLog({
        actorId: input.actorId,
        actorRole: 'ADMIN',
        action: 'CREATOR_EARNING_RECONCILED',
        resourceType: 'INSTRUCTOR_EARNING',
        resourceId: created.id,
        targetLabel: orderId,
        payload: { orderId, reason: input.reason.trim() },
        traceId: input.traceId,
      });
    }
  }

  private async repairLearningEnrollment(snapshot: Record<string, unknown>, finding: { id: string; evidenceHash: string }, input: { reason: string; actorId: string; traceId: string }): Promise<void> {
    const payment = asRecord(snapshot.payment);
    const enrollment = asRecord(snapshot.enrollment);
    const userId = stringValue(payment.userId);
    const courseId = stringValue(payment.courseId);
    const orderId = stringValue(payment.id);
    const courseVersionId = stringValue(payment.courseVersionId);
    if (!userId || !courseId || !orderId || !courseVersionId || Object.keys(enrollment).length > 0 || payment.status !== 'COMPLETED') {
      throw new ReconciliationCommandError(409, 'Payment owner precondition for enrollment repair failed');
    }

    const response = await fetchWithTimeout(`${LEARNING_SERVICE_URL}/internal/support/reconcile-enrollment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...internalHeaders('payment-service', input.traceId) },
      body: JSON.stringify({
        userId,
        courseId,
        orderId,
        courseVersionId,
        actorId: input.actorId,
        reason: input.reason,
        idempotencyKey: `reconciliation:${finding.id}:${finding.evidenceHash}`,
        expectedPaymentEvidenceHash: stringValue(snapshot.paymentEvidenceHash),
      }),
    });
    await assertOwnerCommand(response, 'Learning enrollment repair');
  }

  private async repairCourseSignal(snapshot: Record<string, unknown>, finding: { id: string; evidenceHash: string }, input: { reason: string; actorId: string; traceId: string }): Promise<void> {
    const payment = asRecord(snapshot.payment);
    const enrollment = asRecord(snapshot.enrollment);
    const orderId = stringValue(enrollment.orderId) || stringValue(payment.id);
    const userId = stringValue(enrollment.userId);
    const courseId = stringValue(enrollment.courseId);
    const courseVersionId = stringValue(enrollment.courseVersionId);
    if (!orderId || !userId || !courseId || !courseVersionId || Object.keys(asRecord(snapshot.signal)).length > 0) {
      throw new ReconciliationCommandError(409, 'Learning owner precondition for signal repair failed');
    }

    const response = await fetchWithTimeout(`${COURSE_SERVICE_URL}/internal/reconciliation/enrollment-signal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...internalHeaders('payment-service', input.traceId) },
      body: JSON.stringify({
        orderId,
        userId,
        courseId,
        courseVersionId,
        actorId: input.actorId,
        reason: input.reason,
        idempotencyKey: `reconciliation:${finding.id}:${finding.evidenceHash}`,
        evidenceHash: finding.evidenceHash,
      }),
    });
    await assertOwnerCommand(response, 'Course enrollment signal repair');
  }

  private async fetchSnapshots<T>(baseUrl: string, orderIds: string[], traceId: string): Promise<T[]> {
    const ids = [...new Set(orderIds.filter(Boolean))];
    if (ids.length === 0) return [];
    const result: T[] = [];
    for (let index = 0; index < ids.length; index += 100) {
      const chunk = ids.slice(index, index + 100);
      const url = `${baseUrl}?orderIds=${encodeURIComponent(chunk.join(','))}`;
      const response = await fetchWithTimeout(url, { headers: { ...internalHeaders('payment-service', traceId) } });
      if (!response.ok) throw new ReconciliationCommandError(503, 'Không thể tải dữ liệu đối soát từ bộ phận sở hữu.');
      const payload = await response.json() as OwnerSnapshotResponse<T>;
      if (!payload.success || !Array.isArray(payload.data?.items)) {
        throw new ReconciliationCommandError(503, 'Không thể tải dữ liệu đối soát từ bộ phận sở hữu.');
      }
      result.push(...payload.data.items);
    }
    return result;
  }
}

function addCandidate(map: Map<string, Candidate>, candidate: Candidate): void {
  map.set(candidate.invariantKey, candidate);
}

function sameMoney(left: number, right: number): boolean {
  return Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) < 0.005;
}

function sameRatio(left: number, right: number): boolean {
  return Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) < 0.00005;
}

function serializePaymentOrder(order: {
  id: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  instructorId: string;
  amount: { toString(): string };
  currency: string;
  status: string;
  paidAt: Date | null;
  providerTransactionId: string | null;
}) {
  return {
    id: order.id,
    userId: order.userId,
    courseId: order.courseId,
    courseVersionId: order.courseVersionId,
    instructorId: order.instructorId,
    amount: order.amount.toString(),
    currency: order.currency,
    status: order.status,
    paidAt: order.paidAt?.toISOString() || null,
    providerTransactionId: order.providerTransactionId,
  };
}

function matchesCreatorPathManifest(order: CreatorPathPaymentOrder, learning: CreatorPathEntitlementSnapshot): boolean {
  const quote = asRecord(order.purchaseManifest);
  const manifest = asRecord(learning.manifest);
  const entries = Array.isArray(manifest.entries) ? manifest.entries.map(asRecord) : [];
  if (!order.creatorPathId || learning.userId !== order.userId || learning.pathId !== order.creatorPathId
    || learning.pathRevision !== quote.pathRevision || learning.pathFingerprint !== quote.pathFingerprint
    || manifest.pathId !== order.creatorPathId || manifest.pathRevision !== quote.pathRevision
    || manifest.pathFingerprint !== quote.pathFingerprint || manifest.sourceOrderId !== order.id
    || entries.length !== order.lines.length) return false;

  const expectedSourceLineIds = new Set<string>();
  for (const line of order.lines) {
    const entry = entries.find((candidate) => candidate.contentId === line.contentId
      && candidate.requestedCourseVersionId === line.courseVersionId);
    if (!entry) return false;
    const source = asRecord(entry.source);
    if (line.accessAtQuote === 'ALREADY_OWNED') {
      if (entry.accessAtPurchase !== 'ALREADY_OWNED' || source.kind === 'PATH_ORDER') return false;
      continue;
    }
    if (line.accessAtQuote !== 'NEW' || entry.accessAtPurchase !== 'GRANTED'
      || source.kind !== 'PATH_ORDER' || source.id !== order.id || typeof source.lineId !== 'string') return false;
    expectedSourceLineIds.add(source.lineId);
  }
  return expectedSourceLineIds.size === order.lines.filter((line) => line.accessAtQuote === 'NEW').length
    && learning.entitlementSources.every((source) => expectedSourceLineIds.has(source.sourceLineId));
}

function hasMissingActivePathEntitlements(order: CreatorPathPaymentOrder, learning: CreatorPathEntitlementSnapshot): boolean {
  for (const line of order.lines.filter((candidate) => candidate.accessAtQuote === 'NEW')) {
    const source = learning.entitlementSources.find((candidate) => candidate.sourceLineId === line.lineId);
    if (!source || source.revokedAt || source.enrollment.revokedAt
      || source.courseVersionId !== line.courseVersionId
      || source.enrollment.userId !== order.userId || source.enrollment.courseId !== line.contentId
      || source.enrollment.courseVersionId !== line.courseVersionId) return true;
  }
  return false;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

async function assertOwnerCommand(response: Response, label: string): Promise<void> {
  const payload = await response.json().catch(() => null) as { success?: boolean; message?: string } | null;
  if (!response.ok || !payload?.success) {
    throw new ReconciliationCommandError(response.status >= 500 ? 503 : 409, `${label} failed: ${payload?.message || response.statusText}`);
  }
}
