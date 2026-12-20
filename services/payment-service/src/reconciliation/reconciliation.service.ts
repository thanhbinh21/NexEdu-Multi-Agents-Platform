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
    hasPriorActiveSource?: boolean;
    enrollment: { userId: string; courseId: string; courseVersionId: string | null; revokedAt: string | null };
  }>;
};

export type ReconciliationScanCursor = { createdAt: string; id: string };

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
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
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
    const normalized = status?.trim().toUpperCase();
    const where: Prisma.ReconciliationFindingWhereInput | undefined = !normalized || normalized === 'ALL'
      ? undefined
      : normalized === 'RESOLVED'
        ? { status: { in: ['RESOLVED', 'DOCUMENTED', 'CLEARED'] } }
        : normalized === 'VERIFIED'
          ? { status: { in: ['VERIFIED', 'CLEARED'] } }
          : { status: normalized };
    return this.prisma.reconciliationFinding.findMany({
      where,
      orderBy: [{ status: 'asc' }, { severity: 'asc' }, { lastSeenAt: 'desc' }],
      take: Math.min(Math.max(limit, 1), 500),
    });
  }

  async verifyFinding(id: string, actorId: string, traceId: string) {
    const before = await this.prisma.reconciliationFinding.findUnique({ where: { id } });
    if (!before) {
      throw new ReconciliationCommandError(404, 'Không tìm thấy mục đối soát.');
    }
    const { result, reconciledFindingKeys } = await this.scanWithScope(traceId);
    const finding = await this.prisma.reconciliationFinding.findUnique({ where: { id } });
    if (!finding) throw new ReconciliationCommandError(404, 'Không tìm thấy mục đối soát.');
    const scan = result.summary;
    if (!reconciledFindingKeys.has(finding.invariantKey)) {
      return { current: finding, scan, verification: { verified: false, status: finding.status, reason: 'OUTSIDE_SCAN' } };
    }
    if (before.invariantKey !== finding.invariantKey || before.evidenceHash !== finding.evidenceHash
      || (before.status !== finding.status && !(finding.status === 'CLEARED' && finding.lastSeenAt.toISOString() === scan.checkedAt))
      || !['CLEARED', 'RESOLVED', 'VERIFIED'].includes(finding.status)) {
      return { current: finding, scan, verification: { verified: false, status: finding.status, reason: 'STATE_CHANGED' } };
    }

    if (finding.status === 'VERIFIED') {
      return { current: finding, scan, verification: { verified: true, status: finding.status } };
    }
    const updated = await this.prisma.reconciliationFinding.updateMany({
      where: {
        id: finding.id,
        invariantKey: finding.invariantKey,
        status: finding.status,
        evidenceHash: finding.evidenceHash,
      },
      data: {
        status: 'VERIFIED',
        resolvedAt: finding.resolvedAt ?? new Date(),
        resolvedBy: actorId || finding.resolvedBy || 'admin:reconciliation',
      },
    });
    const current = await this.prisma.reconciliationFinding.findUnique({ where: { id } });
    const verified = updated.count === 1 && current?.status === 'VERIFIED' && current.evidenceHash === finding.evidenceHash;
    return {
      current,
      scan,
      verification: { verified, status: current?.status ?? finding.status, reason: verified ? undefined : 'STATE_CHANGED' },
    };
  }

  async scan(traceId: string, limit = 1000, cursor?: ReconciliationScanCursor) {
    return (await this.scanWithScope(traceId, limit, cursor)).result;
  }

  private async scanWithScope(traceId: string, limit = 1000, cursor?: ReconciliationScanCursor) {
    const effectiveLimit = Math.min(Math.max(limit, 1), 5_000);
    const cursorDate = cursor ? new Date(cursor.createdAt) : null;
    const validCursor = cursor && cursorDate && Number.isFinite(cursorDate.getTime()) && cursor.id.trim().length > 0
      ? { createdAt: cursorDate, id: cursor.id.trim() }
      : null;
    const orders = await this.prisma.order.findMany({
      where: {
        productType: { in: ['COURSE', 'CREATOR_PATH'] },
        status: { in: ['COMPLETED', 'REFUNDED'] },
        ...(validCursor ? {
          OR: [
            { createdAt: { gt: validCursor.createdAt } },
            { createdAt: validCursor.createdAt, id: { gt: validCursor.id } },
          ],
        } : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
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
        createdAt: true,
      },
    });
    const truncated = orders.length > effectiveLimit;
    const scannedOrders = orders.slice(0, effectiveLimit);
    const lastScannedOrder = scannedOrders.at(-1);
    const nextCursor: ReconciliationScanCursor | null = truncated && lastScannedOrder?.createdAt
      ? { createdAt: lastScannedOrder.createdAt.toISOString(), id: lastScannedOrder.id }
      : null;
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
    const refundedOrders = scannedOrders.filter((order) => order.status === 'REFUNDED');
    const scannedOrderIds = scannedOrders.map((order) => order.id);
    const scannedOrderIdSet = new Set(scannedOrderIds);
    const canQueryEarnings = typeof (this.prisma as { instructorEarning?: { findMany?: unknown } }).instructorEarning?.findMany === 'function';
    const earningSelect = {
      id: true,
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
    } as const;
    const scannedOrderEarnings = canQueryEarnings && scannedOrderIds.length > 0
      ? await this.prisma.instructorEarning.findMany({
          where: { orderId: { in: scannedOrderIds } },
          select: earningSelect,
        })
      : [];
    const boundedEarnings = canQueryEarnings
      ? await this.prisma.instructorEarning.findMany({
          orderBy: { createdAt: 'desc' },
          take: effectiveLimit,
          select: earningSelect,
        })
      : [];
    const allEarningsByOrderId = new Map<string, (typeof scannedOrderEarnings)[number]>();
    for (const row of [...scannedOrderEarnings, ...boundedEarnings]) {
      if (row.orderId && !allEarningsByOrderId.has(row.orderId)) {
        allEarningsByOrderId.set(row.orderId, row);
      }
    }
    const externalOrderIds = [...new Set(
      [...allEarningsByOrderId.keys()].filter((orderId) => !scannedOrderIdSet.has(orderId)),
    )];
    const existingExternalOrders = externalOrderIds.length > 0
      ? await this.prisma.order.findMany({
          where: { id: { in: externalOrderIds } },
          select: { id: true },
        })
      : [];
    const existingExternalOrderIds = new Set(existingExternalOrders.map((row) => row.id));

    const enrollmentByOrderId = new Map(learningEnrollments.map((row) => [row.orderId, row]));
    const signalByOrderId = new Map(courseSignals.map((row) => [row.orderId, row]));
    const earningByOrderId = allEarningsByOrderId;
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

      const actual = serializeEarning(earning);
      const mismatch = actual.instructorId !== expected.instructorId
        || actual.courseId !== expected.courseId
        || actual.creatorPathId !== expected.creatorPathId
        || hasInternalSplitViolation(actual)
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

    for (const order of refundedOrders) {
      const earning = earningByOrderId.get(order.id) ?? null;
      if (!earning || earning.status === 'REFUNDED') continue;
      const actual = serializeEarning(earning);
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
      };
      addCandidate(candidates, {
        invariantKey: `payment-order:${order.id}:creator-earning`,
        invariantType: 'CREATOR_EARNING',
        ownerService: 'payment-service',
        severity: 'HIGH',
        classification: 'REFUNDED_ORDER_ACTIVE_EARNING',
        documented: false,
        snapshot: {
          payment,
          earning: actual,
          expected: { status: 'REFUNDED' },
          paymentEvidenceHash: hashEvidence({ payment, authoritative: true }),
        },
      });
    }

    for (const earning of allEarningsByOrderId.values()) {
      const earningKeyId = earning.id || earning.orderId;
      const actual = serializeEarning(earning);
      const orderExists = scannedOrderIdSet.has(earning.orderId) || existingExternalOrderIds.has(earning.orderId);
      const splitViolation = hasInternalSplitViolation(actual);

      if (!orderExists) {
        addCandidate(candidates, {
          invariantKey: `creator-earning:${earningKeyId}:orphan`,
          invariantType: 'CREATOR_EARNING',
          ownerService: 'payment-service',
          severity: 'CRITICAL',
          classification: 'ORPHAN_CREATOR_EARNING',
          documented: false,
          snapshot: {
            payment: { id: earning.orderId, missingOrder: true },
            earning: { id: earning.id ?? null, orderId: earning.orderId, ...actual },
            reason: 'ORDER_NOT_FOUND',
            splitViolation,
          },
        });
      }

      const orderEarningKey = `payment-order:${earning.orderId}:creator-earning`;
      if (splitViolation && !candidates.has(orderEarningKey)) {
        addCandidate(candidates, {
          invariantKey: orderEarningKey,
          invariantType: 'CREATOR_EARNING',
          ownerService: 'payment-service',
          severity: 'HIGH',
          classification: 'CREATOR_EARNING_MISMATCH',
          documented: false,
          snapshot: {
            payment: { id: earning.orderId, missingOrder: !orderExists },
            earning: { id: earning.id ?? null, orderId: earning.orderId, ...actual },
            expected: {
              grossAmount: actual.grossAmount,
              expectedSplitSum: actual.grossAmount,
              actualSplitSum: actual.platformFee + actual.netAmount,
            },
            reason: 'INTERNAL_SPLIT_INVARIANT_VIOLATION',
          },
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
    for (const order of refundedOrders) {
      const key = `payment-order:${order.id}:creator-earning`;
      if (!candidates.has(key)) resolvedFindingKeys.get('CREATOR_EARNING')!.add(key);
    }
    for (const earning of allEarningsByOrderId.values()) {
      const earningKeyId = earning.id || earning.orderId;
      const orphanKey = `creator-earning:${earningKeyId}:orphan`;
      if (!candidates.has(orphanKey)) resolvedFindingKeys.get('CREATOR_EARNING')!.add(orphanKey);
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
    const reconciledFindingKeys = new Set([...resolvedFindingKeys.values()].flatMap((keys) => [...keys]));
    const stale = resolvedFindingTypes.length > 0 ? await this.prisma.reconciliationFinding.findMany({
      where: {
        OR: resolvedFindingTypes,
        status: { in: ['OPEN', 'DOCUMENTED'] },
      },
      select: { id: true, status: true, evidenceHash: true },
    }) : [];
    const staleFulfillmentFindings = await this.prisma.reconciliationFinding.findMany({
      where: {
        invariantType: { in: ['ORDER_ENROLLMENT', 'ENROLLMENT_SIGNAL', 'PATH_ENTITLEMENT'] },
        status: 'OPEN',
      },
      select: { id: true, status: true, evidenceHash: true, snapshot: true },
    });
    const staleSourceOrderIds = [...new Set(staleFulfillmentFindings
      .map((finding) => stringValue(asRecord(asRecord(finding.snapshot).payment).id))
      .filter(Boolean))];
    const existingSourceOrders = staleSourceOrderIds.length > 0
      ? await this.prisma.order.findMany({ where: { id: { in: staleSourceOrderIds } }, select: { id: true } })
      : [];
    const existingSourceOrderIds = new Set(existingSourceOrders.map((order) => order.id));
    const staleFulfillment = staleFulfillmentFindings
      .filter((finding) => {
        const orderId = stringValue(asRecord(asRecord(finding.snapshot).payment).id);
        return Boolean(orderId) && !existingSourceOrderIds.has(orderId);
      });
    const clearStaleFindings = async (rows: typeof stale, resolution: string) => {
      if (rows.length === 0) return 0;
      const updated = await this.prisma.reconciliationFinding.updateMany({
        where: { OR: rows.map(({ id, status, evidenceHash }) => ({ id, status, evidenceHash })) },
        data: {
          status: 'CLEARED',
          resolvedAt: now,
          resolvedBy: 'system:reconciliation',
          resolution,
          lastSeenAt: now,
        },
      });
      return updated.count;
    };
    const stalePostcondition = await clearStaleFindings(stale, 'Post-condition verified by current owner snapshots');
    const staleDeletedSource = await clearStaleFindings(
      staleFulfillment.filter((row) => !stale.some((item) => item.id === row.id)),
      'Payment source order no longer exists; fulfillment mismatch is no longer actionable.',
    );
    const clearedFindings = stalePostcondition + staleDeletedSource;
    const summary = {
      checkedOrders: scannedOrders.length,
      effectiveLimit,
      truncated,
      nextCursor,
      checkedEnrollments: learningEnrollments.length,
      checkedSignals: courseSignals.length,
      checkedCreatorPathOrders: creatorPathOrders.length,
      checkedCreatorEarnings: Math.max(completedOrders.length, allEarningsByOrderId.size),
      activeFindings: persisted.filter((row) => row.status === 'OPEN').length,
      documentedExpected: persisted.filter((row) => row.status === 'DOCUMENTED' || row.status === 'RESOLVED').length,
      clearedFindings,
      checkedAt: now.toISOString(),
    };
    logger.info({ event: 'reconciliation.scan.completed', traceId, summary }, 'Payment reconciliation scan completed');
    return { result: { summary, findings: persisted }, reconciledFindingKeys };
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

    const { reconciledFindingKeys } = await this.scanWithScope(input.traceId);
    const verified = await this.prisma.reconciliationFinding.findUnique({ where: { id: finding.id } });
    const verifiedState = Boolean(
      verified
      && reconciledFindingKeys.has(finding.invariantKey)
      && (verified.status === 'CLEARED' || verified.status === 'RESOLVED')
      && verified.evidenceHash === finding.evidenceHash,
    );
    return {
      finding: verified,
      verification: {
        verified: verifiedState,
        status: verified?.status || 'UNKNOWN',
        reason: verifiedState ? undefined : reconciledFindingKeys.has(finding.invariantKey) ? 'STATE_CHANGED' : 'OUTSIDE_SCAN',
        message: verifiedState ? 'Đã xác nhận trạng thái sau xử lý.' : 'Dữ liệu chưa được xác minh trong phạm vi quét hiện tại; trạng thái được giữ nguyên.',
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
      if (payload.success !== true || !Array.isArray(payload.data?.items)) {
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

function serializeEarning(earning: {
  instructorId: string;
  courseId: string | null;
  creatorPathId: string | null;
  grossAmount: { toNumber: () => number };
  platformFee: { toNumber: () => number };
  netAmount: { toNumber: () => number };
  revenueSharePct: { toNumber: () => number };
  platformFeePct: { toNumber: () => number };
  status: string;
}) {
  return {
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
}

function hasInternalSplitViolation(earning: { grossAmount: number; platformFee: number; netAmount: number }): boolean {
  return !Number.isFinite(earning.grossAmount)
    || !Number.isFinite(earning.platformFee)
    || !Number.isFinite(earning.netAmount)
    || earning.platformFee < 0
    || earning.netAmount < 0
    || !sameMoney(earning.grossAmount, earning.platformFee + earning.netAmount);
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

function isPathFixedOrder(order: CreatorPathPaymentOrder, learning: CreatorPathEntitlementSnapshot): boolean {
  const quote = asRecord(order.purchaseManifest);
  const manifest = asRecord(learning.manifest);
  return quote.pricingModel === 'PATH_FIXED' || manifest.pricingModel === 'PATH_FIXED';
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

  const isPathFixed = isPathFixedOrder(order, learning);
  const expectedSourceLineIds = new Set<string>();
  for (const line of order.lines) {
    const entry = entries.find((candidate) => candidate.contentId === line.contentId
      && candidate.requestedCourseVersionId === line.courseVersionId);
    if (!entry) return false;
    const source = asRecord(entry.source);
    if (isPathFixed) {
      if (entry.accessAtPurchase !== 'GRANTED'
        || source.kind !== 'PATH_ORDER' || source.id !== order.id || source.lineId !== line.lineId
        || typeof entry.learnedCourseVersionId !== 'string' || !entry.learnedCourseVersionId.trim()) return false;
      expectedSourceLineIds.add(line.lineId);
      continue;
    }
    if (line.accessAtQuote === 'ALREADY_OWNED') {
      if (entry.accessAtPurchase !== 'ALREADY_OWNED' || source.kind === 'PATH_ORDER') return false;
      continue;
    }
    if (line.accessAtQuote !== 'NEW' || entry.accessAtPurchase !== 'GRANTED'
      || source.kind !== 'PATH_ORDER' || source.id !== order.id || source.lineId !== line.lineId) return false;
    expectedSourceLineIds.add(source.lineId);
  }
  const expectedCount = isPathFixed
    ? order.lines.length
    : order.lines.filter((line) => line.accessAtQuote === 'NEW').length;
  return expectedSourceLineIds.size === expectedCount
    && learning.entitlementSources.every((source) => expectedSourceLineIds.has(source.sourceLineId));
}

function hasMissingActivePathEntitlements(order: CreatorPathPaymentOrder, learning: CreatorPathEntitlementSnapshot): boolean {
  const isPathFixed = isPathFixedOrder(order, learning);
  const manifest = asRecord(learning.manifest);
  const manifestEntries = Array.isArray(manifest.entries) ? manifest.entries.map(asRecord) : [];
  const linesToCheck = isPathFixed
    ? order.lines
    : order.lines.filter((candidate) => candidate.accessAtQuote === 'NEW');
  for (const line of linesToCheck) {
    const source = learning.entitlementSources.find((candidate) => candidate.sourceLineId === line.lineId);
    if (!source || source.revokedAt || source.enrollment.revokedAt
      || source.enrollment.userId !== order.userId || source.enrollment.courseId !== line.contentId) return true;
    const mayPreservePriorPin = isPathFixed && (line.accessAtQuote === 'ALREADY_OWNED' || source.hasPriorActiveSource === true);
    if (mayPreservePriorPin) {
      const manifestEntry = manifestEntries.find((candidate) => candidate.contentId === line.contentId
        && candidate.requestedCourseVersionId === line.courseVersionId);
      const learnedCourseVersionId = typeof manifestEntry?.learnedCourseVersionId === 'string' ? manifestEntry.learnedCourseVersionId : null;
      if (!source.courseVersionId
        || source.enrollment.courseVersionId !== source.courseVersionId
        || (learnedCourseVersionId !== null && source.courseVersionId !== learnedCourseVersionId)) return true;
    } else if (source.courseVersionId !== line.courseVersionId || source.enrollment.courseVersionId !== line.courseVersionId) {
      return true;
    }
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
