import { Controller, Get, Post, Req, Res, UseGuards, Param } from '@nestjs/common';
import { Request, Response } from 'express';
import { randomBytes, randomUUID } from 'crypto';
import { z } from 'zod';
import type { ApiResponse, ContinuePaymentResult, CreatorPathPurchaseQuoteDto, CreateOrderResult, OrderDto, OrderLineDto } from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { logger } from '@lms/logger';
import { buildSePayPaymentInfo, loadSePayConfig, type SePayConfig } from '../lib/sepay.js';
import { fetchCourseByIdWithStatus, fetchCreatorPathPurchaseCatalog, type CourseLite } from '../lib/course-client.js';
import { checkEnrollmentStatus } from '../lib/learning-client.js';
import { appendOrderEvents, lockOrderForEventAppend, lockUserCreatorContentCheckout, ORDER_EVENT_TYPES } from '../lib/order-aggregate.js';
import { expirePendingOrder, expirePendingOrdersById } from '../lib/order-expiry.js';
import { enqueueCreatorPathOrderRefundedOutbox, enqueuePaymentRefundedOutbox } from '../lib/outbox.js';
import { ensureActiveCommercialPolicy, validateCommercialPolicyRatios } from '../lib/commercial-policy.js';
import {
  AdminGuard,
  AuthGuard,
  InternalGuard,
  InternalScopes,
  consumeAdminReauthProof,
  hashEvidence,
  readRuntimeSystemConfig,
  verifyAdminCapability,
} from '@lms/nestjs-common';
import { recordPaymentReconciliationItem } from '../lib/payment-reconciliation.js';
import { writeAuditLog } from '../lib/audit.js';
import { checkCreatorMutationEligibility, fetchUsersByIds } from '../lib/auth-client.js';
import { canonicalRole } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

const createOrderSchema = z.object({
  courseId: z.string().min(1),
  expectedCourseVersionId: z.string().uuid().optional(),
  expectedPriceVnd: z.number().finite().nonnegative().optional(),
});

const continuePaymentSchema = z.object({
  expectedCourseVersionId: z.string().uuid().optional(),
  expectedPriceVnd: z.number().finite().nonnegative().optional(),
});
const PAYMENT_INSTRUCTIONS_TTL_MS = 15 * 60_000;
const DEVELOPMENT_CHECKOUT_DISABLED_MESSAGE = 'Thanh toán có phí hiện chưa khả dụng. Hãy thử lại sau.';
const CREATOR_PATH_PURCHASE_DISABLED_MESSAGE = 'Thanh toán lộ trình Creator hiện chưa khả dụng. Hãy thử lại sau.';
// Leave room below the shared read bulkhead while resolving one Creator Path quote.
const CREATOR_PATH_ENROLLMENT_CHECK_CONCURRENCY = 4;
const DEVELOPMENT_REFUND_CONFIRM_DISABLED_MESSAGE = 'Xác nhận hoàn tiền hiện chưa khả dụng. Hãy thử lại sau.';

class SePayConfigurationUnavailableError extends Error {
  constructor() {
    super('SEPAY_CONFIGURATION_UNAVAILABLE');
    this.name = 'SePayConfigurationUnavailableError';
  }
}

function requireSePayConfig(): SePayConfig {
  try {
    return loadSePayConfig();
  } catch {
    throw new SePayConfigurationUnavailableError();
  }
}

function safeApiErrorMessage(code: number): string {
  if (code === 400) return 'Thông tin yêu cầu chưa hợp lệ. Hãy kiểm tra lại rồi thử lại.';
  if (code === 401) return 'Phiên đăng nhập không còn hợp lệ. Hãy đăng nhập lại.';
  if (code === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  if (code === 404) return 'Không tìm thấy dữ liệu yêu cầu.';
  if (code === 409) return 'Trạng thái vừa thay đổi hoặc chưa đủ điều kiện. Hãy tải lại rồi thử lại.';
  if (code === 410) return 'Sản phẩm này không còn hỗ trợ giao dịch mới.';
  if (code === 422) return 'Thông tin chưa đáp ứng điều kiện xử lý. Hãy kiểm tra lại.';
  if (code === 503) return 'Thanh toán hiện chưa khả dụng. Hãy thử lại sau.';
  return 'Chưa xử lý được yêu cầu. Hãy thử lại sau.';
}

function isPricedCheckoutEnabled(): boolean {
  return process.env.NODE_ENV !== 'development' || process.env.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED === 'true';
}

function isCreatorPathPurchaseEnabled(): boolean {
  return process.env.PAYMENT_CREATOR_PATH_PURCHASE_ENABLED === 'true';
}

function isDevelopmentRefundConfirmationEnabled(): boolean {
  return process.env.NODE_ENV !== 'development' || process.env.PAYMENT_DEVELOPMENT_REFUND_CONFIRM_ENABLED === 'true';
}

async function lockInstructorEarningForRefund(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "instructor_earnings" WHERE order_id = ${orderId} FOR UPDATE`;
}
const commercialPolicySchema = z.object({
  version: z.string().trim().min(1).max(80),
  revenueSharePct: z.coerce.number().min(0).max(1),
  platformFeePct: z.coerce.number().min(0).max(1),
  currency: z.string().trim().length(3).default('VND'),
  earningHoldHours: z.coerce.number().int().min(0).max(24 * 365).default(168),
  payoutMinimum: z.coerce.number().int().min(1).default(50_000),
  payoutMaximum: z.coerce.number().int().min(1).default(10_000_000),
  effectiveFrom: z.coerce.date().optional(),
  reason: z.string().trim().min(5).max(500),
}).refine((policy) => policy.payoutMaximum >= policy.payoutMinimum, {
  message: 'Giới hạn rút tối đa phải lớn hơn hoặc bằng giới hạn tối thiểu',
  path: ['payoutMaximum'],
});
const reconciliationImportSchema = z.object({
  provider: z.string().trim().min(2).max(40),
  providerTransactionId: z.string().trim().min(1).max(200),
  paymentCode: z.string().trim().max(120).optional(),
  amount: z.coerce.number().finite().nonnegative(),
  currency: z.string().trim().length(3).default('VND'),
  idempotencyKey: z.string().trim().min(8).max(200),
  payload: z.record(z.string(), z.unknown()).default({}),
});
const reconciliationResolveSchema = z.object({
  resolution: z.enum(['EXPECTED_DUPLICATE', 'OWNER_REVIEWED', 'MANUAL_ESCALATION']),
  reason: z.string().trim().min(5).max(1000),
});

function apiError(
  res: Response,
  code: number,
  _message: string,
  traceId: string,
): Response {
  const response: ApiResponse<null> = { success: false, code, message: safeApiErrorMessage(code), data: null, trace_id: traceId };
  return res.status(code).json(response);
}

type PaymentOrderRecord = {
  id: string;
  userId: string;
  productType: 'COURSE' | 'CREATOR_PATH';
  courseId: string | null;
  courseVersionId: string | null;
  creatorPathId: string | null;
  courseTitle: string | null;
  productTitle: string | null;
  purchaseManifest?: unknown;
  lines?: Array<{
    lineId: string;
    contentId: string;
    courseVersionId: string;
    contentTitle: string;
    contentSlug: string | null;
    unitPrice: { toNumber: () => number } | number;
    chargedAmount: { toNumber: () => number } | number;
    accessAtQuote: string;
  }>;
  amount: { toNumber: () => number } | number;
  currency: string;
  status: string;
  paymentMethod: string;
  paymentCode: string;
  paymentQrUrl: string | null;
  paidAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function toDto(order: PaymentOrderRecord, exposePendingTransferInstructions = true): OrderDto {
  const amount =
    typeof order.amount === 'number' ? order.amount : order.amount.toNumber();
  const redactPendingInstructions = !exposePendingTransferInstructions && order.status === 'PENDING';
  return {
    id: order.id,
    userId: order.userId,
    courseId: order.courseId,
    courseVersionId: order.courseVersionId,
    courseTitle: order.courseTitle,
    productType: order.productType,
    creatorPathId: order.creatorPathId,
    creatorPathSlug: getCreatorPathSlug(order.purchaseManifest),
    productTitle: order.productTitle,
    ...(order.lines ? { lines: order.lines.map((line): OrderLineDto => ({
      lineId: line.lineId,
      contentId: line.contentId,
      courseVersionId: line.courseVersionId,
      contentTitle: line.contentTitle,
      contentSlug: line.contentSlug,
      unitPrice: toNumberAmount(line.unitPrice),
      chargedAmount: toNumberAmount(line.chargedAmount),
      accessAtQuote: line.accessAtQuote === 'ALREADY_OWNED' ? 'ALREADY_OWNED' : 'NEW',
    })) } : {}),
    amount,
    currency: order.currency,
    status: order.status as OrderDto['status'],
    paymentMethod: order.paymentMethod.toLowerCase() as OrderDto['paymentMethod'],
    paymentCode: redactPendingInstructions ? order.id.slice(0, 8).toUpperCase() : order.paymentCode,
    paymentQrUrl: redactPendingInstructions ? null : order.paymentQrUrl,
    checkoutEnabled: exposePendingTransferInstructions,
    expiresAt: order.expiresAt ? order.expiresAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
  };
}

function getCreatorPathSlug(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const slug = (value as Record<string, unknown>).pathSlug;
  return typeof slug === 'string' && slug.length > 0 ? slug : null;
}

function toNumberAmount(amount: { toNumber: () => number } | number): number {
  return typeof amount === 'number' ? amount : amount.toNumber();
}

function isPaymentInfoStillUsable(order: Pick<PaymentOrderRecord, 'status' | 'paymentQrUrl' | 'expiresAt'>, now: Date): boolean {
  if (order.status !== 'PENDING' || !order.expiresAt) return false;
  return order.expiresAt.getTime() > now.getTime();
}

async function lockUserCourse(tx: Prisma.TransactionClient, userId: string, courseId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${userId}:${courseId}`})::bigint)`;
}

async function expireStalePendingOrders(
  tx: Prisma.TransactionClient,
  userId: string,
  courseId: string,
  traceId: string,
  now: Date,
): Promise<void> {
  const staleOrders = await tx.order.findMany({
    where: {
      userId,
      courseId,
      status: 'PENDING',
      OR: [
        { expiresAt: null },
        { expiresAt: { lte: now } },
        { paymentQrUrl: null },
      ],
    },
    select: { id: true, status: true },
  });

  for (const order of staleOrders) {
    await expirePendingOrder(tx, order, traceId, now);
  }
}

async function createPendingOrder(
  tx: Prisma.TransactionClient,
  params: {
    course: CourseLite;
    userId: string;
    traceId: string;
  },
): Promise<PaymentOrderRecord> {
  const config = requireSePayConfig();
  const paymentCode = generatePaymentCode();
  const { course, userId, traceId } = params;
  const paymentInfo = buildSePayPaymentInfo(config, { orderCode: paymentCode, amount: Math.round(course.price) });
  const orderId = randomUUID();
  const now = new Date();
  const policy = await ensureActiveCommercialPolicy(tx, now);
  const revenueSharePct = policy.revenueSharePct;
  const platformFeePct = policy.platformFeePct;

  await appendOrderEvents(tx, orderId, [
    {
      eventType: ORDER_EVENT_TYPES.ORDER_CREATED,
      payload: {
        orderId,
        userId,
        courseId: course.id,
        courseVersionId: course.activeVersionId,
        instructorId: course.instructorId,
        courseTitle: course.title,
        amount: course.price,
        revenueSharePct,
        platformFeePct,
        commercialPolicyVersion: policy.version,
        commercialPolicySnapshot: policy,
        currency: config.currency,
        paymentCode,
        traceId,
      },
      metadata: { traceId, actorId: userId, source: 'payment-service' },
      occurredAt: now,
    },
    {
      eventType: ORDER_EVENT_TYPES.PAYMENT_INSTRUCTIONS_GENERATED,
      payload: {
        orderId,
        provider: 'sepay',
        paymentCode,
        qrCodeUrl: paymentInfo.qrCodeUrl,
        expiresAt: new Date(now.getTime() + PAYMENT_INSTRUCTIONS_TTL_MS).toISOString(),
      },
      metadata: { traceId, actorId: userId, source: 'payment-service' },
      occurredAt: now,
    },
  ]);

  return tx.order.create({
    data: {
      id: orderId,
      userId,
      courseId: course.id,
      courseVersionId: course.activeVersionId,
      instructorId: course.instructorId,
      courseTitle: course.title,
      amount: course.price,
      revenueSharePct,
      platformFeePct,
      commercialPolicyId: policy.id,
      commercialPolicyVersion: policy.version,
      commercialPolicySnapshot: policy,
      currency: config.currency,
      status: 'PENDING',
      paymentMethod: 'SEPAY',
      paymentCode,
      paymentQrUrl: paymentInfo.qrCodeUrl,
      expiresAt: new Date(now.getTime() + PAYMENT_INSTRUCTIONS_TTL_MS),
      traceId,
      webhookAudits: {
        create: {
          provider: 'sepay',
          signatureValid: true,
          outcome: 'PAYMENT_INSTRUCTIONS_CREATED',
          payload: { paymentCode, amount: paymentInfo.amount, currency: paymentInfo.currency },
          note: 'Created SePay QR payment instructions',
        },
      },
    },
  });
}

function paymentInfoForOrder(order: PaymentOrderRecord) {
  const base = buildSePayPaymentInfo(requireSePayConfig(), {
    orderCode: order.paymentCode,
    amount: toNumberAmount(order.amount),
  });
  return { provider: 'sepay' as const, ...base, expiresAt: order.expiresAt?.toISOString() || new Date().toISOString() };
}

function toCreateOrderResult(order: PaymentOrderRecord): CreateOrderResult {
  return {
    orderId: order.id,
    paymentInfo: paymentInfoForOrder(order),
    amount: toNumberAmount(order.amount),
    currency: order.currency,
    courseVersionId: order.courseVersionId,
  };
}

function toCreatorPathOrderResult(order: PaymentOrderRecord): CreateOrderResult {
  return {
    orderId: order.id,
    paymentInfo: paymentInfoForOrder(order),
    amount: toNumberAmount(order.amount),
    currency: order.currency,
    productType: 'CREATOR_PATH',
    creatorPathId: order.creatorPathId,
  };
}

function toContinuePaymentResult(order: PaymentOrderRecord): ContinuePaymentResult {
  return {
    action: 'PAY',
    orderId: order.id,
    courseId: order.courseId,
    productType: order.productType,
    creatorPathId: order.creatorPathId,
    paymentInfo: paymentInfoForOrder(order),
    amount: toNumberAmount(order.amount),
    currency: order.currency,
  };
}

function toLearnResult(order: Pick<PaymentOrderRecord, 'id' | 'courseId' | 'amount' | 'currency'>): ContinuePaymentResult {
  return {
    action: 'LEARN',
    orderId: order.id,
    courseId: order.courseId,
    productType: 'COURSE',
    creatorPathId: null,
    paymentInfo: null,
    amount: toNumberAmount(order.amount),
    currency: order.currency,
  };
}

type CreatorPathQuoteManifest = {
  pricingModel?: 'PATH_FIXED';
  pathPriceVnd?: number;
  pathId: string;
  pathSlug: string;
  pathRevision: number;
  pathFingerprint: string;
  creatorId: string;
  title: string;
  learningMode?: 'FREE' | 'SEQUENTIAL';
  contentOrder?: string[];
  contents: Array<{
    lineId: string;
    contentId: string;
    courseVersionId: string;
    title: string;
    slug: string | null;
    unitPriceVnd: number;
    chargedAmountVnd: number;
    accessAtQuote: 'NEW' | 'ALREADY_OWNED';
  }>;
};

type CreatorPathQuoteSnapshot = { manifest: CreatorPathQuoteManifest; amount: number };

function isCreatorPathQuoteManifest(value: unknown): value is CreatorPathQuoteManifest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return typeof record.pathId === 'string' && typeof record.pathSlug === 'string' && Number.isSafeInteger(record.pathRevision)
    && typeof record.pathFingerprint === 'string' && typeof record.creatorId === 'string'
    && typeof record.title === 'string'
    && (record.pricingModel === undefined || (record.pricingModel === 'PATH_FIXED'
      && Number.isSafeInteger(record.pathPriceVnd) && Number(record.pathPriceVnd) >= 0))
    && (record.learningMode === undefined || record.learningMode === 'FREE' || record.learningMode === 'SEQUENTIAL')
    && (record.contentOrder === undefined || (Array.isArray(record.contentOrder) && record.contentOrder.every((id) => typeof id === 'string')))
    && Array.isArray(record.contents)
    && record.contents.every((value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
      const line = value as Record<string, unknown>;
      return typeof line.lineId === 'string' && typeof line.contentId === 'string'
        && typeof line.courseVersionId === 'string' && typeof line.title === 'string'
        && (line.slug === null || typeof line.slug === 'string')
        && typeof line.unitPriceVnd === 'number' && Number.isSafeInteger(line.unitPriceVnd)
        && typeof line.chargedAmountVnd === 'number' && Number.isSafeInteger(line.chargedAmountVnd)
        && (line.accessAtQuote === 'NEW' || line.accessAtQuote === 'ALREADY_OWNED');
    });
}

function toPathQuoteDto(snapshot: CreatorPathQuoteSnapshot, quoteId: string | null, expiresAt: Date | null): CreatorPathPurchaseQuoteDto {
  return {
    quoteId,
    pathId: snapshot.manifest.pathId,
    slug: snapshot.manifest.pathSlug,
    pathRevision: snapshot.manifest.pathRevision,
    pathFingerprint: snapshot.manifest.pathFingerprint,
    creatorId: snapshot.manifest.creatorId,
    title: snapshot.manifest.title,
    amount: snapshot.amount,
    currency: 'VND',
    expiresAt: expiresAt?.toISOString() ?? null,
    requiresRegistration: snapshot.amount === 0,
    contents: snapshot.manifest.contents.map((content) => ({
      contentId: content.contentId,
      courseVersionId: content.courseVersionId,
      title: content.title,
      slug: content.slug,
      unitPriceVnd: content.unitPriceVnd,
      chargedAmountVnd: content.chargedAmountVnd,
      accessAtQuote: content.accessAtQuote,
    })),
  };
}

function generatePaymentCode(): string {
  // SePay extracts at most 30 alphanumeric suffix characters after its configured prefix.
  return `NEX${randomBytes(15).toString('hex').toUpperCase()}`;
}

@Controller()
export class OrderController {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveCreatorPathQuote(pathId: string, userId: string, traceId: string): Promise<
    | { kind: 'FOUND'; snapshot: CreatorPathQuoteSnapshot }
    | { kind: 'NOT_FOUND' }
    | { kind: 'UNAVAILABLE' }
    | { kind: 'CONTENT_UNAVAILABLE' }
  > {
    const lookup = await fetchCreatorPathPurchaseCatalog(pathId, traceId);
    if (lookup.kind !== 'FOUND') return { kind: lookup.kind };
    const catalog = lookup.catalog;
    if (catalog.priceVnd === null || !Number.isSafeInteger(catalog.priceVnd) || catalog.priceVnd < 0
      || catalog.contents.some((content) => !content.available || !content.courseVersionId)) {
      return { kind: 'CONTENT_UNAVAILABLE' };
    }

    const accessStatesPromise = (async () => {
      const states: Awaited<ReturnType<typeof checkEnrollmentStatus>>[] = [];
      for (let offset = 0; offset < catalog.contents.length; offset += CREATOR_PATH_ENROLLMENT_CHECK_CONCURRENCY) {
        const batch = await Promise.all(catalog.contents
          .slice(offset, offset + CREATOR_PATH_ENROLLMENT_CHECK_CONCURRENCY)
          .map((content) => checkEnrollmentStatus(userId, content.contentId, traceId)));
        states.push(...batch);
      }
      return states;
    })();
    const [accessStates, priorPathPurchases, priorContentPurchases] = await Promise.all([
      accessStatesPromise,
      this.prisma.orderLine.findMany({
        where: {
          contentId: { in: catalog.contents.map((content) => content.contentId) },
          accessAtQuote: 'NEW',
          order: { userId, productType: 'CREATOR_PATH', status: 'COMPLETED' },
        },
        select: { contentId: true },
      }),
      this.prisma.order.findMany({
        where: {
          userId, productType: 'COURSE', courseId: { in: catalog.contents.map((content) => content.contentId) }, status: 'COMPLETED',
        },
        select: { courseId: true },
      }),
    ]);
    if (accessStates.some((state) => state === 'UNAVAILABLE')) return { kind: 'UNAVAILABLE' };
    const alreadyPurchased = new Set(priorPathPurchases.map((line) => line.contentId));
    for (const order of priorContentPurchases) {
      if (order.courseId) alreadyPurchased.add(order.courseId);
    }
    const manifest: CreatorPathQuoteManifest = {
      pricingModel: 'PATH_FIXED',
      pathPriceVnd: catalog.priceVnd,
      pathId: catalog.pathId,
      pathSlug: catalog.pathSlug,
      pathRevision: catalog.pathRevision,
      pathFingerprint: catalog.pathFingerprint,
      creatorId: catalog.creatorId,
      title: catalog.title,
      learningMode: catalog.learningMode,
      contentOrder: catalog.contentOrder,
      contents: catalog.contents.map((content, index) => {
        const owned = accessStates[index] === 'ACTIVE' || alreadyPurchased.has(content.contentId);
        const unitPriceVnd = 0; // Fulfillment lines are not individually priced.
        return {
          lineId: content.contentId,
          contentId: content.contentId,
          courseVersionId: content.courseVersionId!,
          title: content.title,
          slug: content.slug,
          unitPriceVnd,
          chargedAmountVnd: owned ? 0 : unitPriceVnd,
          accessAtQuote: owned ? 'ALREADY_OWNED' : 'NEW',
        };
      }),
    };
    const samePathOrders = await this.prisma.order.findMany({
      where: { userId, productType: 'CREATOR_PATH', creatorPathId: pathId, status: 'COMPLETED' },
      select: { id: true },
    });
    return { kind: 'FOUND', snapshot: { manifest, amount: samePathOrders.length ? 0 : catalog.priceVnd } };
  }

  private async issueCreatorPathQuote(userId: string, snapshot: CreatorPathQuoteSnapshot): Promise<CreatorPathPurchaseQuoteDto> {
    if (snapshot.amount === 0) return toPathQuoteDto(snapshot, null, null);
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    const quote = await this.prisma.creatorPathPurchaseQuote.create({
      data: {
        userId,
        pathId: snapshot.manifest.pathId,
        pathRevision: snapshot.manifest.pathRevision,
        pathFingerprint: snapshot.manifest.pathFingerprint,
        manifest: snapshot.manifest as unknown as Prisma.InputJsonValue,
        amount: snapshot.amount,
        currency: 'VND',
        expiresAt,
      },
      select: { id: true },
    });
    return toPathQuoteDto(snapshot, quote.id, expiresAt);
  }

  @Get('api/creator-paths/:pathId/quote')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async quoteCreatorPath(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pathId)) {
      return apiError(res, 400, 'A valid Creator Path ID is required', traceId);
    }
    try {
      const resolved = await this.resolveCreatorPathQuote(pathId, userId, traceId);
      if (resolved.kind === 'NOT_FOUND') return apiError(res, 404, 'Creator Path not found', traceId);
      if (resolved.kind === 'UNAVAILABLE') return apiError(res, 503, 'Ownership could not be verified. Try again before checkout.', traceId);
      if (resolved.kind === 'CONTENT_UNAVAILABLE') return apiError(res, 409, 'A Content in this path is not currently available for purchase', traceId);
      if (resolved.snapshot.amount > 0 && !isCreatorPathPurchaseEnabled()) {
        return apiError(res, 503, CREATOR_PATH_PURCHASE_DISABLED_MESSAGE, traceId);
      }
      const quote = await this.issueCreatorPathQuote(userId, resolved.snapshot);
      return res.status(200).json({ success: true, code: 200, message: quote.requiresRegistration ? 'Lộ trình Creator đã sẵn sàng để đăng ký miễn phí.' : 'Đã tạo báo giá lộ trình Creator.', data: quote, trace_id: traceId });
    } catch (error) {
      logger.error({ errorCode: 'CREATOR_PATH_QUOTE_FAILED', traceId }, 'Creator Path quote failed');
      return apiError(res, 503, 'Creator Path price or access could not be verified. Try again.', traceId);
    }
  }

  @Post('api/creator-paths/:pathId/orders')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createCreatorPathOrder(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;
    const quoteId = (req.body as { quoteId?: unknown } | undefined)?.quoteId;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pathId)
      || typeof quoteId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(quoteId)) {
      return apiError(res, 400, 'A Creator Path and a server-issued quote are required', traceId);
    }
    if (!isPricedCheckoutEnabled()) return apiError(res, 503, DEVELOPMENT_CHECKOUT_DISABLED_MESSAGE, traceId);
    const sepayConfigFlag = await readRuntimeSystemConfig({
      caller: 'payment-service',
      key: 'sepay_enabled',
      fallback: true,
      validate: (value): value is boolean => typeof value === 'boolean',
      traceId,
    });
    if (!sepayConfigFlag.value) {
      return res.status(503).json({
        success: false,
        code: 503,
        message: DEVELOPMENT_CHECKOUT_DISABLED_MESSAGE,
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const quote = await this.prisma.creatorPathPurchaseQuote.findUnique({ where: { id: quoteId } });
      if (!quote || quote.pathId !== pathId || quote.userId !== userId) return apiError(res, 404, 'Creator Path quote not found', traceId);
      if (!isCreatorPathQuoteManifest(quote.manifest)) return apiError(res, 409, 'Creator Path quote is invalid; request a new quote', traceId);

      if (quote.orderId) {
        const quotedOrder = await this.prisma.order.findUnique({ where: { id: quote.orderId } });
        if (quotedOrder?.userId === userId && quotedOrder.productType === 'CREATOR_PATH' && quotedOrder.creatorPathId === pathId) {
          if (quotedOrder.status === 'PENDING' && isPaymentInfoStillUsable(quotedOrder, new Date())) {
            if (!isPricedCheckoutEnabled()) return apiError(res, 503, DEVELOPMENT_CHECKOUT_DISABLED_MESSAGE, traceId);
            const data = toCreatorPathOrderResult(quotedOrder);
            return res.status(200).json({ success: true, code: 200, message: 'Đơn lộ trình Creator đã sẵn sàng thanh toán.', data, trace_id: traceId });
          }
          if (quotedOrder.status === 'COMPLETED') return apiError(res, 409, 'This Creator Path order has already been paid', traceId);
        }
      }

      if (quote.amount.toNumber() > 0 && !isCreatorPathPurchaseEnabled()) {
        return apiError(res, 503, CREATOR_PATH_PURCHASE_DISABLED_MESSAGE, traceId);
      }

      const current = await this.resolveCreatorPathQuote(pathId, userId, traceId);
      if (current.kind === 'NOT_FOUND') return apiError(res, 404, 'Creator Path not found', traceId);
      if (current.kind === 'UNAVAILABLE') return apiError(res, 503, 'Ownership could not be verified. Try again before checkout.', traceId);
      if (current.kind === 'CONTENT_UNAVAILABLE') return apiError(res, 409, 'A Content in this path is not currently available for purchase', traceId);
      const quoteChanged = hashEvidence(current.snapshot.manifest) !== hashEvidence(quote.manifest)
        || current.snapshot.amount !== quote.amount.toNumber();
      if (quoteChanged || quote.expiresAt.getTime() <= Date.now() || quote.orderId) {
        const refreshedQuote = await this.issueCreatorPathQuote(userId, current.snapshot);
        return res.status(409).json({
          success: false, code: 409, message: 'Báo giá hoặc trạng thái lộ trình vừa thay đổi. Hãy xem lại mức giá mới trước khi tiếp tục.',
          data: { quote: refreshedQuote }, trace_id: traceId,
        });
      }
      if (current.snapshot.amount <= 0) return apiError(res, 409, 'This Creator Path should be registered through Learning without a payment order', traceId);

      const config = requireSePayConfig();
      const paymentCode = generatePaymentCode();
      const paymentInfo = buildSePayPaymentInfo(config, { orderCode: paymentCode, amount: current.snapshot.amount });
      const orderId = randomUUID();
      const now = new Date();
      const policyResult = await this.prisma.$transaction(async (tx) => {
        await lockUserCreatorContentCheckout(tx, userId);
        const lockedQuote = await tx.creatorPathPurchaseQuote.findUnique({ where: { id: quoteId } });
        if (!lockedQuote || lockedQuote.orderId || lockedQuote.expiresAt.getTime() <= Date.now()) return { kind: 'QUOTE_STALE' as const };

        const newlyPurchasedContents = current.snapshot.manifest.contents.filter((entry) => entry.accessAtQuote === 'NEW').map((entry) => entry.contentId);
        const completedLines = await tx.orderLine.findMany({
          where: {
            contentId: { in: newlyPurchasedContents }, accessAtQuote: 'NEW',
            order: { userId, productType: 'CREATOR_PATH', status: 'COMPLETED' },
          },
          select: { contentId: true },
        });
        if (current.snapshot.manifest.pricingModel !== 'PATH_FIXED' && completedLines.length > 0) return { kind: 'QUOTE_STALE' as const };
        const completedPath = await tx.order.findFirst({
          where: { userId, creatorPathId: pathId, productType: 'CREATOR_PATH', status: 'COMPLETED' },
          select: { id: true },
        });
        if (completedPath) return { kind: 'QUOTE_STALE' as const };

        const pending = await tx.order.findFirst({
          where: { userId, creatorPathId: pathId, productType: 'CREATOR_PATH', status: 'PENDING', expiresAt: { gt: now } },
          include: { lines: true }, orderBy: { createdAt: 'desc' },
        });
        if (pending) {
          const sameSnapshot = hashEvidence(pending.purchaseManifest) === hashEvidence(current.snapshot.manifest)
            && Math.round(pending.amount.toNumber()) === current.snapshot.amount;
          if (sameSnapshot && isPaymentInfoStillUsable(pending, now)) {
            await tx.creatorPathPurchaseQuote.update({ where: { id: quoteId }, data: { orderId: pending.id } });
            return { kind: 'PAY' as const, order: pending, created: false };
          }
          await expirePendingOrder(tx, pending, traceId, now);
        }

        const chargedContentIds = current.snapshot.manifest.contents
          .filter((entry) => entry.accessAtQuote === 'NEW' && entry.chargedAmountVnd > 0)
          .map((entry) => entry.contentId);
        if (chargedContentIds.length > 0) {
          const [pendingPathLine, pendingContentOrder, completedContentOrder] = await Promise.all([
            tx.orderLine.findFirst({
              where: {
                contentId: { in: chargedContentIds }, accessAtQuote: 'NEW', chargedAmount: { gt: 0 },
                order: {
                  userId, productType: 'CREATOR_PATH', status: 'PENDING', expiresAt: { gt: now },
                  creatorPathId: { not: pathId },
                },
              },
              select: { orderId: true },
            }),
            tx.order.findFirst({
              where: { userId, productType: 'COURSE', courseId: { in: chargedContentIds }, status: 'PENDING', expiresAt: { gt: now } },
              select: { id: true },
            }),
            tx.order.findFirst({
              where: { userId, productType: 'COURSE', courseId: { in: chargedContentIds }, status: 'COMPLETED' },
              select: { id: true },
            }),
          ]);
          if (pendingPathLine || pendingContentOrder) return { kind: 'PENDING_CONTENT_CHECKOUT' as const };
          if (completedContentOrder) return { kind: 'QUOTE_STALE' as const };
        }

        const revenuePolicy = await ensureActiveCommercialPolicy(tx, now);
        const ttlExpiresAt = new Date(now.getTime() + PAYMENT_INSTRUCTIONS_TTL_MS);
        await appendOrderEvents(tx, orderId, [
          {
            eventType: ORDER_EVENT_TYPES.ORDER_CREATED,
            payload: {
              orderId, userId, productType: 'CREATOR_PATH', creatorPathId: pathId,
              courseId: null, courseVersionId: null, instructorId: current.snapshot.manifest.creatorId,
              productTitle: current.snapshot.manifest.title, pathRevision: current.snapshot.manifest.pathRevision,
              pathFingerprint: current.snapshot.manifest.pathFingerprint, amount: current.snapshot.amount,
              revenueSharePct: revenuePolicy.revenueSharePct, platformFeePct: revenuePolicy.platformFeePct,
              commercialPolicyVersion: revenuePolicy.version, commercialPolicySnapshot: revenuePolicy,
              currency: config.currency, paymentCode, traceId,
            },
            metadata: { traceId, actorId: userId, source: 'payment-service', productType: 'CREATOR_PATH' },
            occurredAt: now,
          },
          {
            eventType: ORDER_EVENT_TYPES.PAYMENT_INSTRUCTIONS_GENERATED,
            payload: { orderId, provider: 'sepay', paymentCode, qrCodeUrl: paymentInfo.qrCodeUrl, expiresAt: ttlExpiresAt.toISOString() },
            metadata: { traceId, actorId: userId, source: 'payment-service' },
            occurredAt: now,
          },
        ]);
        const order = await tx.order.create({
          data: {
            id: orderId, userId, productType: 'CREATOR_PATH', courseId: null, courseVersionId: null,
            creatorPathId: pathId, productTitle: current.snapshot.manifest.title,
            purchaseManifest: current.snapshot.manifest as unknown as Prisma.InputJsonValue,
            instructorId: current.snapshot.manifest.creatorId,
            amount: current.snapshot.amount, revenueSharePct: revenuePolicy.revenueSharePct,
            platformFeePct: revenuePolicy.platformFeePct, commercialPolicyId: revenuePolicy.id,
            commercialPolicyVersion: revenuePolicy.version,
            commercialPolicySnapshot: revenuePolicy as unknown as Prisma.InputJsonValue,
            currency: config.currency, status: 'PENDING', paymentMethod: 'SEPAY', paymentCode,
            paymentQrUrl: paymentInfo.qrCodeUrl, expiresAt: ttlExpiresAt, traceId,
            webhookAudits: { create: { provider: 'sepay', signatureValid: true, outcome: 'PAYMENT_INSTRUCTIONS_CREATED', payload: { paymentCode, amount: current.snapshot.amount, currency: config.currency }, note: 'Created SePay QR payment instructions for Creator Path' } },
            lines: { create: current.snapshot.manifest.contents.map((line) => ({
              lineId: line.lineId, contentId: line.contentId, courseVersionId: line.courseVersionId,
              contentTitle: line.title, contentSlug: line.slug, unitPrice: line.unitPriceVnd,
              chargedAmount: line.chargedAmountVnd, accessAtQuote: line.accessAtQuote,
            })) },
          },
          include: { lines: true },
        });
        await tx.creatorPathPurchaseQuote.update({ where: { id: quoteId }, data: { orderId: order.id } });
        return { kind: 'PAY' as const, order, created: true };
      });
      if (policyResult.kind === 'PENDING_CONTENT_CHECKOUT') {
        return apiError(res, 409, 'A paid Content in this path is part of another pending checkout. Complete that order or wait for it to expire before continuing.', traceId);
      }
      if (policyResult.kind === 'QUOTE_STALE') {
        const refreshed = await this.resolveCreatorPathQuote(pathId, userId, traceId);
        const nextQuote = refreshed.kind === 'FOUND' ? await this.issueCreatorPathQuote(userId, refreshed.snapshot) : null;
        return res.status(409).json({ success: false, code: 409, message: 'Quyền sở hữu lộ trình vừa thay đổi. Hãy xem lại báo giá mới trước khi tiếp tục.', data: { quote: nextQuote }, trace_id: traceId });
      }
      const order = policyResult.order as PaymentOrderRecord;
      const result: CreateOrderResult = toCreatorPathOrderResult(order);
      return res.status(policyResult.created ? 201 : 200).json({ success: true, code: policyResult.created ? 201 : 200, message: 'Đơn lộ trình Creator đã sẵn sàng thanh toán.', data: result, trace_id: traceId });
    } catch (error) {
      const configUnavailable = error instanceof SePayConfigurationUnavailableError;
      logger.error({ errorCode: configUnavailable ? 'SEPAY_CONFIGURATION_UNAVAILABLE' : 'CREATOR_PATH_ORDER_CREATE_FAILED', traceId }, 'Creator Path order creation failed');
      return apiError(res, configUnavailable ? 503 : 500, 'Creator Path order could not be created', traceId);
    }
  }

  @Post('api/orders')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createOrder(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;

    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, parsed.error.issues.map((e) => e.message).join(', '), traceId);
    }

    const sepayConfigFlag = await readRuntimeSystemConfig({
      caller: 'payment-service',
      key: 'sepay_enabled',
      fallback: true,
      validate: (value): value is boolean => typeof value === 'boolean',
      traceId,
    });
    if (!sepayConfigFlag.value) {
      return res.status(503).json({
        success: false,
        code: 503,
        message: DEVELOPMENT_CHECKOUT_DISABLED_MESSAGE,
        data: null,
        trace_id: traceId,
      });
    }

    const { courseId, expectedCourseVersionId, expectedPriceVnd } = parsed.data;

    try {
      // 1) Verify course (price, status) tu course-service.
      const courseLookup = await fetchCourseByIdWithStatus(courseId, traceId);
      if (courseLookup.kind === 'NOT_FOUND') {
        return apiError(res, 404, 'Course not found', traceId);
      }
      if (courseLookup.kind === 'UNAVAILABLE') {
        return apiError(res, 503, 'Course sale availability could not be verified. Try again before paying.', traceId);
      }
      const course = courseLookup.course;
      if (course.creatorResourceKind !== 'COURSE') {
        return apiError(res, 410, 'Only Course products are available for new orders', traceId);
      }
      if (course.status !== 'PUBLISHED') {
        return apiError(res, 400, 'Course is not published', traceId);
      }
      if (!course.activeVersionId) {
        return apiError(res, 409, 'Course has no active published version', traceId);
      }
      if (expectedCourseVersionId && course.activeVersionId !== expectedCourseVersionId) {
        return apiError(res, 409, 'Phiên bản khóa học đã thay đổi hoặc không khớp với ưu đãi mong muốn', traceId);
      }
      if (expectedPriceVnd !== undefined && Math.round(course.price) !== Math.round(expectedPriceVnd)) {
        return apiError(res, 409, 'Giá khóa học đã thay đổi so với ưu đãi hiển thị', traceId);
      }
      if (course.price <= 0) {
        return apiError(
          res,
          400,
          'Nội dung này miễn phí. Hãy chọn ghi danh miễn phí để bắt đầu học.',
          traceId,
        );
      }
      if (course.servingStatus !== 'AVAILABLE') {
        return apiError(res, 503, 'Course content is temporarily unavailable. Try again before paying.', traceId);
      }
      const now = new Date();
      const order = await this.prisma.$transaction(async (tx) => {
        await lockUserCourse(tx, userId, courseId);

        const enrollmentReason = await checkEnrollmentStatus(userId, courseId, traceId);
        if (enrollmentReason === 'UNAVAILABLE') return { kind: 'OWNER_UNAVAILABLE' as const };
        if (enrollmentReason === 'REVOKED') return { kind: 'ACCESS_REVOKED' as const };
        if (enrollmentReason === 'ACTIVE') return { kind: 'ACCESS_ACTIVE' as const };
        if (enrollmentReason === 'COURSE_VERSION_MISMATCH') return { kind: 'ACCESS_VERSION_CONFLICT' as const };

        const alreadyPaid = await tx.order.findFirst({
          where: { userId, courseId, status: 'COMPLETED' },
          orderBy: { paidAt: 'desc' },
        });
        if (alreadyPaid) {
          return { kind: 'ALREADY_PAID' as const, order: alreadyPaid };
        }
        if (course.saleStatus !== 'OPEN') return { kind: 'COURSE_SALES_STOPPED' as const };
        if (!isPricedCheckoutEnabled()) return { kind: 'CHECKOUT_DISABLED' as const };

        await expireStalePendingOrders(tx, userId, courseId, traceId, now);

        const existingPending = await tx.order.findFirst({
          where: {
            userId,
            courseId,
            courseVersionId: course.activeVersionId,
            status: 'PENDING',
            expiresAt: { gt: now },
          },
          orderBy: { createdAt: 'desc' },
        });
        if (existingPending && isPaymentInfoStillUsable(existingPending, now)) {
          if (Math.round(toNumberAmount(existingPending.amount)) === Math.round(course.price)) {
            return { kind: 'PAY' as const, order: existingPending, created: false };
          }
          await expirePendingOrder(tx, existingPending, traceId, now);
        }

        return {
          kind: 'PAY' as const,
          order: await createPendingOrder(tx, {
            course,
            userId,
            traceId,
          }),
          created: true,
        };
      });

      if (order.kind === 'OWNER_UNAVAILABLE') {
        return apiError(res, 503, 'Course access could not be verified. Try again before paying.', traceId);
      }
      if (order.kind === 'ACCESS_REVOKED') {
        return apiError(res, 409, 'Course access has been revoked. Contact support; payment cannot restore access.', traceId);
      }
      if (order.kind === 'ACCESS_ACTIVE') {
        return apiError(res, 409, 'Course access is already active. Continue learning instead of purchasing again.', traceId);
      }
      if (order.kind === 'ACCESS_VERSION_CONFLICT') {
        return apiError(res, 409, 'Course access is tied to another version. Review access or contact support before paying again.', traceId);
      }

      if (order.kind === 'ALREADY_PAID') {
        return apiError(res, 409, 'You have already purchased this course', traceId);
      }
      if (order.kind === 'COURSE_SALES_STOPPED') {
        return apiError(res, 409, 'Course sales are stopped. You can keep using existing access.', traceId);
      }
      if (order.kind === 'CHECKOUT_DISABLED') return apiError(res, 503, DEVELOPMENT_CHECKOUT_DISABLED_MESSAGE, traceId);

      logger.info({ orderId: order.order.id, courseId, userId, traceId, created: order.created }, 'Order ready');

      const data = toCreateOrderResult(order.order);
      const response: ApiResponse<CreateOrderResult> = {
        success: true,
        code: order.created ? 201 : 200,
        message: 'Order ready for payment',
        data,
        trace_id: traceId,
      };
      return res.status(response.code).json(response);
    } catch (err) {
      const configUnavailable = err instanceof SePayConfigurationUnavailableError;
      logger.error({ errorCode: configUnavailable ? 'SEPAY_CONFIGURATION_UNAVAILABLE' : 'ORDER_CREATE_FAILED', traceId }, 'Order creation failed');
      return apiError(res, configUnavailable ? 503 : 500, 'Internal server error', traceId);
    }
  }

  @Post('api/orders/:id/continue')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async continuePayment(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;
    const parsed = continuePaymentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return apiError(res, 400, parsed.error.issues.map((e) => e.message).join(', '), traceId);
    }

    const sepayConfigFlag = await readRuntimeSystemConfig({
      caller: 'payment-service',
      key: 'sepay_enabled',
      fallback: true,
      validate: (value): value is boolean => typeof value === 'boolean',
      traceId,
    });
    if (!sepayConfigFlag.value) {
      return res.status(503).json({
        success: false,
        code: 503,
        message: DEVELOPMENT_CHECKOUT_DISABLED_MESSAGE,
        data: null,
        trace_id: traceId,
      });
    }

    const { expectedCourseVersionId, expectedPriceVnd } = parsed.data;

    try {
      const targetOrder = await this.prisma.order.findUnique({ where: { id } });
      if (!targetOrder) return apiError(res, 404, 'Order not found', traceId);
      if (targetOrder.userId !== userId) return apiError(res, 403, 'Forbidden', traceId);

      if (targetOrder.productType === 'CREATOR_PATH') {
        if (targetOrder.status === 'COMPLETED') {
          const result: ContinuePaymentResult = {
            action: 'LEARN', orderId: targetOrder.id, courseId: null, productType: 'CREATOR_PATH',
            creatorPathId: targetOrder.creatorPathId, paymentInfo: null,
            amount: toNumberAmount(targetOrder.amount), currency: targetOrder.currency,
          };
          return res.status(200).json({ success: true, code: 200, message: 'Đã nhận thanh toán; hệ thống đang mở quyền học lộ trình.', data: result, trace_id: traceId });
        }
        if (!isPricedCheckoutEnabled()) return apiError(res, 503, DEVELOPMENT_CHECKOUT_DISABLED_MESSAGE, traceId);
        const now = new Date();
        if (targetOrder.status === 'PENDING' && isPaymentInfoStillUsable(targetOrder, now)) {
          const result = toContinuePaymentResult(targetOrder);
          return res.status(200).json({ success: true, code: 200, message: 'Thông tin thanh toán lộ trình Creator đã sẵn sàng.', data: result, trace_id: traceId });
        }
        if (targetOrder.status === 'PENDING') {
          await this.prisma.$transaction((tx) => expirePendingOrder(tx, targetOrder, traceId, now));
        }
        return apiError(res, 409, 'Creator Path payment instructions expired. Request a new quote before paying.', traceId);
      }
      const targetCourseId = targetOrder.courseId;
      if (!targetCourseId) return apiError(res, 409, 'Course order is missing its Course reference', traceId);

      const now = new Date();
      const outcome = await this.prisma.$transaction(async (tx) => {
        await lockUserCourse(tx, userId, targetCourseId);

        const currentTarget = await tx.order.findUnique({ where: { id } });
        if (!currentTarget || currentTarget.userId !== userId) return { kind: 'NOT_FOUND' as const };
        if (!currentTarget.courseId) return { kind: 'NOT_FOUND' as const };

        const enrollmentReason = await checkEnrollmentStatus(userId, currentTarget.courseId, traceId);
        if (enrollmentReason === 'UNAVAILABLE') return { kind: 'OWNER_UNAVAILABLE' as const };
        if (enrollmentReason === 'REVOKED') return { kind: 'ACCESS_REVOKED' as const };
        if (enrollmentReason === 'ACTIVE') return { kind: 'LEARN' as const, order: currentTarget };
        if (enrollmentReason === 'COURSE_VERSION_MISMATCH') return { kind: 'ACCESS_VERSION_CONFLICT' as const };

        const alreadyPaid = await tx.order.findFirst({
          where: { userId, courseId: targetCourseId, status: 'COMPLETED' },
          orderBy: { paidAt: 'desc' },
        });
        if (alreadyPaid) return { kind: 'PAID_ACCESS_MISSING' as const };

        const courseLookup = await fetchCourseByIdWithStatus(currentTarget.courseId, traceId);
        if (courseLookup.kind === 'UNAVAILABLE') return { kind: 'COURSE_UNAVAILABLE' as const };
        if (courseLookup.kind === 'NOT_FOUND') return { kind: 'COURSE_NOT_FOUND' as const };
        const course = courseLookup.course;
        if (course.servingStatus !== 'AVAILABLE') return { kind: 'COURSE_SERVING_UNAVAILABLE' as const };
        if (course.saleStatus !== 'OPEN') return { kind: 'COURSE_SALES_STOPPED' as const };
        if (course.status !== 'PUBLISHED') return { kind: 'COURSE_NOT_PUBLISHED' as const };
        if (course.creatorResourceKind !== 'COURSE') {
          if (isPricedCheckoutEnabled() && isPaymentInfoStillUsable(currentTarget, now)
            && (expectedCourseVersionId === undefined || currentTarget.courseVersionId === expectedCourseVersionId)
            && (expectedPriceVnd === undefined || Math.round(toNumberAmount(currentTarget.amount)) === Math.round(expectedPriceVnd))) {
            return { kind: 'PAY' as const, order: currentTarget };
          }
          return { kind: 'LEGACY_SALE_RETIRED' as const };
        }
        if (!course.activeVersionId) return { kind: 'NO_ACTIVE_VERSION' as const };
        if (expectedCourseVersionId && course.activeVersionId !== expectedCourseVersionId) {
          return { kind: 'VERSION_MISMATCH' as const };
        }
        if (expectedPriceVnd !== undefined && Math.round(course.price) !== Math.round(expectedPriceVnd)) {
          return { kind: 'PRICE_MISMATCH' as const };
        }
        if (course.price <= 0) return { kind: 'COURSE_FREE' as const };
        if (!isPricedCheckoutEnabled()) return { kind: 'CHECKOUT_DISABLED' as const };

        const isUsable = isPaymentInfoStillUsable(currentTarget, now);
        const matchesVersion = currentTarget.courseVersionId === course.activeVersionId;
        const matchesPrice = Math.round(toNumberAmount(currentTarget.amount)) === Math.round(course.price);

        if (isUsable && matchesVersion && matchesPrice) {
          return { kind: 'PAY' as const, order: currentTarget };
        }

        if (currentTarget.status === 'PENDING') {
          await expirePendingOrder(tx, currentTarget, traceId, now);
        }

        await expireStalePendingOrders(tx, userId, targetCourseId, traceId, now);

        const existingPending = await tx.order.findFirst({
          where: {
            userId,
            courseId: targetCourseId,
            courseVersionId: course.activeVersionId,
            status: 'PENDING',
            expiresAt: { gt: now },
          },
          orderBy: { createdAt: 'desc' },
        });
        if (
          existingPending &&
          isPaymentInfoStillUsable(existingPending, now) &&
          Math.round(toNumberAmount(existingPending.amount)) === Math.round(course.price)
        ) {
          return { kind: 'PAY' as const, order: existingPending };
        }

        return {
          kind: 'PAY' as const,
          order: await createPendingOrder(tx, {
            course,
            userId,
            traceId,
          }),
        };
      });

      if (outcome.kind === 'VERSION_MISMATCH') {
        return apiError(res, 409, 'Phiên bản khóa học đã thay đổi hoặc không khớp với ưu đãi mong muốn', traceId);
      }
      if (outcome.kind === 'PRICE_MISMATCH') {
        return apiError(res, 409, 'Giá khóa học đã thay đổi so với ưu đãi hiển thị', traceId);
      }
      if (outcome.kind === 'NO_ACTIVE_VERSION') {
        return apiError(res, 409, 'Course has no active published version', traceId);
      }

      if (outcome.kind === 'NOT_FOUND') {
        return apiError(res, 404, 'Order not found', traceId);
      }
      if (outcome.kind === 'OWNER_UNAVAILABLE') {
        return apiError(res, 503, 'Course access could not be verified. Try again before paying.', traceId);
      }
      if (outcome.kind === 'ACCESS_REVOKED') {
        return apiError(res, 409, 'Course access has been revoked. Contact support; payment cannot restore access.', traceId);
      }
      if (outcome.kind === 'ACCESS_VERSION_CONFLICT') {
        return apiError(res, 409, 'Course access is tied to another version. Review access or contact support before paying again.', traceId);
      }
      if (outcome.kind === 'PAID_ACCESS_MISSING') {
        return apiError(res, 409, 'Payment was completed, but current course access is not active. Contact support instead of paying again.', traceId);
      }
      if (outcome.kind === 'COURSE_NOT_FOUND') return apiError(res, 404, 'Course not found', traceId);
      if (outcome.kind === 'COURSE_UNAVAILABLE') return apiError(res, 503, 'Course sale availability could not be verified. Try again before paying.', traceId);
      if (outcome.kind === 'COURSE_SERVING_UNAVAILABLE') return apiError(res, 503, 'Course content is temporarily unavailable. Try again before paying.', traceId);
      if (outcome.kind === 'COURSE_SALES_STOPPED') return apiError(res, 409, 'Course sales are stopped. You can keep using existing access.', traceId);
      if (outcome.kind === 'COURSE_NOT_PUBLISHED') return apiError(res, 400, 'Course is not published', traceId);
      if (outcome.kind === 'COURSE_FREE') return apiError(res, 400, 'Course is free', traceId);
      if (outcome.kind === 'LEGACY_SALE_RETIRED') return apiError(res, 410, 'Sản phẩm này đã ngừng bán.', traceId);
      if (outcome.kind === 'CHECKOUT_DISABLED') return apiError(res, 503, DEVELOPMENT_CHECKOUT_DISABLED_MESSAGE, traceId);

      const data =
        outcome.kind === 'LEARN' ? toLearnResult(outcome.order) : toContinuePaymentResult(outcome.order);
      const response: ApiResponse<ContinuePaymentResult> = {
        success: true,
        code: 200,
        message: outcome.kind === 'LEARN' ? 'Bạn đã có quyền truy cập khóa học.' : 'Thông tin thanh toán đã sẵn sàng.',
        data,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      const configUnavailable = err instanceof SePayConfigurationUnavailableError;
      logger.error({ errorCode: configUnavailable ? 'SEPAY_CONFIGURATION_UNAVAILABLE' : 'CONTINUE_PAYMENT_FAILED', traceId }, 'Continue payment failed');
      return apiError(res, configUnavailable ? 503 : 500, 'Internal server error', traceId);
    }
  }

  @Get('api/orders/my')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getMyOrders(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;

    try {
      const query = {
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      } as const;
      let orders = await this.prisma.order.findMany(query);
      const now = new Date();
      const overdueIds = orders
        .filter((order) => order.status === 'PENDING' && order.expiresAt && order.expiresAt.getTime() <= now.getTime())
        .map((order) => order.id);
      if (overdueIds.length > 0) {
        await expirePendingOrdersById(this.prisma, overdueIds, traceId, now);
        orders = await this.prisma.order.findMany(query);
      }

      const response: ApiResponse<OrderDto[]> = {
        success: true,
        code: 200,
        message: 'OK',
        data: orders.map((order) => toDto(order, isPricedCheckoutEnabled())),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ errorCode: 'USER_ORDERS_UNAVAILABLE', traceId }, 'User orders unavailable');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Get('api/orders/:id')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getOrder(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;

    try {
      let order = await this.prisma.order.findUnique({ where: { id }, include: { lines: true } });
      if (!order) return apiError(res, 404, 'Order not found', traceId);
      if (order.userId !== userId) return apiError(res, 403, 'Forbidden', traceId);
      const now = new Date();
      if (order.status === 'PENDING' && order.expiresAt && order.expiresAt.getTime() <= now.getTime()) {
        await this.prisma.$transaction((tx) => expirePendingOrder(tx, id, traceId, now, { onlyIfExpired: true }));
        order = await this.prisma.order.findUnique({ where: { id }, include: { lines: true } });
        if (!order) return apiError(res, 404, 'Order not found', traceId);
      }

      const response: ApiResponse<OrderDto> = {
        success: true,
        code: 200,
        message: 'OK',
        data: toDto(order, isPricedCheckoutEnabled()),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ errorCode: 'ORDER_UNAVAILABLE', traceId }, 'Order unavailable');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Get('internal/orders/:id/entitlement-evidence')
  @UseGuards(InternalGuard)
  @InternalScopes('payment:order:read')
  async getEntitlementEvidence(@Req() req: Request, @Res() res: Response, @Param('id') id: string): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = String(req.query.userId || '');
    const courseId = String(req.query.courseId || '');
    const courseVersionId = String(req.query.courseVersionId || '');
    if (!userId || !courseId || !courseVersionId) return apiError(res, 400, 'userId, courseId and courseVersionId are required', traceId);

    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) return apiError(res, 404, 'Payment order not found', traceId);
    if (order.userId !== userId || order.courseId !== courseId || order.courseVersionId !== courseVersionId) {
      return apiError(res, 409, 'Payment order ownership or version precondition failed', traceId);
    }
    if (order.status !== 'COMPLETED') return apiError(res, 409, `Payment order is ${order.status}, not COMPLETED`, traceId);

    const evidence = {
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
    };
    return res.status(200).json({
      success: true,
      code: 200,
      message: 'Payment entitlement evidence fetched',
      data: { ...evidence, evidenceHash: hashEvidence(evidence) },
      trace_id: traceId,
    });
  }

  @Get('internal/orders/:id/creator-path-entitlement')
  @UseGuards(InternalGuard)
  @InternalScopes('payment:order:read')
  async getCreatorPathOrderProof(@Req() req: Request, @Res() res: Response, @Param('id') id: string): Promise<Response> {
    const traceId = String(req.headers['x-trace-id'] || '');
    const userId = String(req.query.userId || '');
    const creatorPathId = String(req.query.creatorPathId || '');
    if (!userId || !creatorPathId) return apiError(res, 400, 'Thông tin lộ trình không hợp lệ.', traceId);
    try {
      const order = await this.prisma.order.findUnique({ where: { id } });
      if (!order || order.userId !== userId || order.creatorPathId !== creatorPathId
        || order.productType !== 'CREATOR_PATH' || order.status !== 'COMPLETED') {
        return apiError(res, 404, 'Không tìm thấy quyền mua lộ trình.', traceId);
      }
      const data = { orderId: id, userId, creatorPathId, status: 'COMPLETED', authoritative: true };
      return res.status(200).json({ success: true, code: 200, message: 'Đã xác nhận quyền mua lộ trình.',
        data: { ...data, evidenceHash: hashEvidence(data) }, trace_id: traceId });
    } catch {
      return apiError(res, 503, 'Chưa thể xác nhận quyền mua lộ trình.', traceId);
    }
  }

  @Get('internal/orders/:id/creator-path-title')
  @UseGuards(InternalGuard)
  @InternalScopes('payment:order:read')
  async getCreatorPathOrderTitle(@Req() req: Request, @Res() res: Response, @Param('id') id: string): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = String(req.query.userId || '');
    const creatorPathId = String(req.query.creatorPathId || '');
    if (!userId || !creatorPathId) return apiError(res, 400, 'Creator Path title lookup is invalid', traceId);

    try {
      const order = await this.prisma.order.findUnique({
        where: { id },
        select: { id: true, userId: true, productType: true, creatorPathId: true, productTitle: true },
      });
      if (!order || order.userId !== userId || order.productType !== 'CREATOR_PATH'
        || order.creatorPathId !== creatorPathId || !order.productTitle?.trim()) {
        return apiError(res, 404, 'Creator Path title not found', traceId);
      }
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Creator Path title loaded',
        data: { orderId: order.id, userId: order.userId, creatorPathId: order.creatorPathId, title: order.productTitle.trim() },
        trace_id: traceId,
      });
    } catch {
      logger.error({ event: 'payment.creator_path_title.lookup_failed', traceId }, 'Creator Path order title lookup failed');
      return apiError(res, 503, 'Creator Path title is temporarily unavailable', traceId);
    }
  }

  @Get('internal/orders/:id/earning-evidence')
  @UseGuards(InternalGuard)
  @InternalScopes('payment:order:read')
  async getEarningEvidence(@Req() req: Request, @Res() res: Response, @Param('id') id: string): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const earning = await this.prisma.instructorEarning.findUnique({ where: { orderId: id } });
    if (!earning) return apiError(res, 404, 'Instructor earning not found', traceId);
    return res.status(200).json({
      success: true,
      code: 200,
      message: 'Instructor earning evidence fetched',
      data: {
        orderId: earning.orderId,
        earningId: earning.id,
        status: earning.status,
        netAmount: earning.netAmount.toString(),
        authoritative: true,
        evidenceHash: hashEvidence({ orderId: earning.orderId, earningId: earning.id, status: earning.status, netAmount: earning.netAmount.toString() }),
      },
      trace_id: traceId,
    });
  }

  @Get('internal/orders/:id/support-evidence')
  @UseGuards(InternalGuard)
  @InternalScopes('payment:order:read')
  async getSupportEvidence(@Req() req: Request, @Res() res: Response, @Param('id') id: string): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = String(req.query.userId || '');
    if (!userId) return apiError(res, 400, 'userId is required', traceId);
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) return apiError(res, 404, 'Payment order not found', traceId);
    if (order.userId !== userId) return apiError(res, 403, 'Payment order does not belong to the requester', traceId);
    const refund = await this.prisma.refund.findUnique({
      where: { orderId: order.id },
      include: { events: { orderBy: { createdAt: 'asc' } } },
    });
    const evidence = {
      orderId: order.id,
      userId: order.userId,
      courseId: order.courseId,
      courseVersionId: order.courseVersionId,
      status: order.status,
      amount: order.amount.toString(),
      currency: order.currency,
      paidAt: order.paidAt?.toISOString() || null,
      refund,
      authoritative: true,
    };
    return res.status(200).json({ success: true, code: 200, message: 'Payment support evidence fetched', data: { ...evidence, evidenceHash: hashEvidence(evidence) }, trace_id: traceId });
  }

  @Post('api/orders/analytics/revenue')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getRevenueAnalytics(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';

    try {
      const actorId = String((req as any).user?.userId || res.locals?.userId || '').trim();
      const tokenRole = String((req as any).user?.userRole || res.locals?.userRole || '').trim();
      if (!actorId) return apiError(res, 401, 'Unauthorized', traceId);

      const role = canonicalRole(tokenRole);
      const isAdmin = role === 'admin';
      const isCreator = role === 'creator';
      if (!isAdmin && !isCreator) return apiError(res, 403, 'Revenue analytics is only available to approved Creators', traceId);
      if (isCreator) {
        const eligibility = await checkCreatorMutationEligibility(actorId, tokenRole, traceId);
        if (!eligibility.allowed) return apiError(res, eligibility.statusCode, eligibility.message, traceId);
      }

      const body = req.body as { courseIds?: unknown } | undefined;
      const rawCourseIds = body?.courseIds;
      if (rawCourseIds !== undefined && !Array.isArray(rawCourseIds)) return apiError(res, 400, 'courseIds must be an array', traceId);
      const requestedCourseIds = Array.isArray(rawCourseIds) ? rawCourseIds : [];
      if (requestedCourseIds.length > 25) return apiError(res, 400, 'A maximum of 25 courses may be queried at once', traceId);
      if (requestedCourseIds.some((id) => typeof id !== 'string' || !id.trim() || id.trim().length > 200)) {
        return apiError(res, 400, 'courseIds contains an invalid course ID', traceId);
      }
      const courseIds = [...new Set((requestedCourseIds as string[]).map((id) => id.trim()))];
      if (courseIds.length === 0) {
        const response: ApiResponse<{ totalRevenue: number }> = {
          success: true,
          code: 200,
          message: 'No courses provided',
          data: { totalRevenue: 0 },
          trace_id: traceId,
        };
        return res.status(200).json(response);
      }

      if (isCreator) {
        const ownership = await Promise.all(courseIds.map(async (courseId) => ({
          courseId,
          result: await fetchCourseByIdWithStatus(courseId, traceId),
        })));
        if (ownership.some(({ result }) => result.kind === 'UNAVAILABLE')) {
          return apiError(res, 503, 'Course ownership authorization is unavailable', traceId);
        }
        if (ownership.some(({ courseId, result }) => result.kind !== 'FOUND'
          || result.course.id !== courseId || result.course.instructorId !== actorId)) {
          return apiError(res, 403, 'One or more courses are not owned by the current Creator', traceId);
        }
      }

      const aggregate = await this.prisma.order.aggregate({
        where: {
          courseId: { in: courseIds },
          ...(isCreator ? { instructorId: actorId } : {}),
          status: 'COMPLETED',
        },
        _sum: {
          amount: true,
        },
      });

      const response: ApiResponse<{ totalRevenue: number }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: { totalRevenue: Number(aggregate._sum.amount ?? 0) },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ errorCode: 'REVENUE_ANALYTICS_UNAVAILABLE', traceId }, 'Revenue analytics unavailable');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Get('api/admin/revenue-analytics')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async getAdminRevenueAnalytics(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const fromRaw = req.query.from as string | undefined;
    const toRaw = req.query.to as string | undefined;
    const intervalRaw = req.query.interval as string | undefined;
    const toExclusiveRaw = req.query.toExclusive as string | undefined;
    const from = fromRaw ? new Date(fromRaw) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = toRaw ? new Date(toRaw) : new Date();
    const interval = intervalRaw ?? 'day';
    const intervalFormats: Record<string, string> = {
      hour: 'YYYY-MM-DD"T"HH24',
      day: 'YYYY-MM-DD',
      month: 'YYYY-MM',
    };
    const toExclusive = toExclusiveRaw === 'true';

    if (
      Number.isNaN(from.getTime())
      || Number.isNaN(to.getTime())
      || from.getTime() > to.getTime()
      || (toExclusiveRaw !== undefined && !['true', 'false'].includes(toExclusiveRaw))
      || !Object.hasOwn(intervalFormats, interval)
    ) {
      return apiError(res, 400, 'Invalid date range', traceId);
    }

    try {
      const paidAtFilter = {
        gte: from,
        ...(toExclusive ? { lt: to } : { lte: to }),
      };
      const completedOrderFilter = {
        status: 'COMPLETED',
        paidAt: paidAtFilter,
      } satisfies Prisma.OrderWhereInput;
      const paidAtUpperBound = toExclusive
        ? Prisma.sql`o.paid_at < ${to}`
        : Prisma.sql`o.paid_at <= ${to}`;
      const bucketFormat = intervalFormats[interval]!;

      const [orderAgg, topCourses, topInstructors, seriesRows] = await Promise.all([
        this.prisma.order.aggregate({
          where: completedOrderFilter,
          _sum: { amount: true },
          _count: { _all: true },
        }),
        this.prisma.order.groupBy({
          by: ['courseId'],
          where: {
            ...completedOrderFilter,
            productType: 'COURSE',
          },
          _sum: { amount: true },
          _count: { _all: true },
          orderBy: { _sum: { amount: 'desc' } },
          take: 5,
        }),
        this.prisma.order.groupBy({
          by: ['instructorId'],
          where: completedOrderFilter,
          _sum: { amount: true },
          _count: { _all: true },
          orderBy: { _sum: { amount: 'desc' } },
          take: 5,
        }),
        this.prisma.$queryRaw<Array<{
          bucketKey: string;
          grossRevenue: Prisma.Decimal;
          platformFeeRevenue: Prisma.Decimal;
          creatorAccruedRevenue: Prisma.Decimal;
          completedOrders: number;
          anomalousEarningsCount?: number;
        }>>(Prisma.sql`
          WITH completed_orders AS (
            SELECT
              o.id,
              o.amount,
              timezone('Asia/Ho_Chi_Minh', o.paid_at AT TIME ZONE 'UTC') AS paid_local
            FROM orders o
            WHERE o.status = 'COMPLETED'
              AND o.paid_at >= ${from}
              AND ${paidAtUpperBound}
          ),
          order_series AS (
            SELECT
              to_char(date_trunc(${interval}, paid_local), ${bucketFormat}) AS "bucketKey",
              SUM(amount) AS "grossRevenue",
              COUNT(*)::int AS "completedOrders"
            FROM completed_orders
            GROUP BY 1
          ),
          earning_series AS (
            SELECT
              to_char(date_trunc(${interval}, completed_orders.paid_local), ${bucketFormat}) AS "bucketKey",
              COALESCE(SUM(earning.platform_fee), 0) AS "platformFeeRevenue",
              COALESCE(SUM(earning.net_amount), 0) AS "creatorAccruedRevenue",
              COUNT(*) FILTER (
                WHERE earning.id IS NULL
                  OR ABS(completed_orders.amount - (earning.platform_fee + earning.net_amount)) >= 0.005
                  OR earning.platform_fee < 0
                  OR earning.net_amount < 0
              )::int AS "anomalousEarningsCount"
            FROM completed_orders
            LEFT JOIN instructor_earnings earning ON earning.order_id = completed_orders.id
            GROUP BY 1
          )
          SELECT
            order_series."bucketKey",
            order_series."grossRevenue",
            earning_series."platformFeeRevenue",
            earning_series."creatorAccruedRevenue",
            order_series."completedOrders",
            earning_series."anomalousEarningsCount"
          FROM order_series
          INNER JOIN earning_series USING ("bucketKey")
          ORDER BY order_series."bucketKey" ASC
        `),
      ]);
      const grossRevenue = toNumberAmount(orderAgg._sum?.amount ?? 0);
      const platformFeeRevenue = seriesRows.reduce((total, row) => total + toNumberAmount(row.platformFeeRevenue), 0);
      const instructorNetRevenue = seriesRows.reduce((total, row) => total + toNumberAmount(row.creatorAccruedRevenue), 0);
      const anomalousEarningsCount = seriesRows.reduce((total, row) => total + Number(row.anomalousEarningsCount ?? 0), 0);
      const integrityWarning = Math.abs(grossRevenue - (platformFeeRevenue + instructorNetRevenue)) >= 0.005 || anomalousEarningsCount > 0;
      const topCourseIds = topCourses.flatMap((item) => item.courseId ? [item.courseId] : []);
      const topInstructorIds = topInstructors.map((item) => item.instructorId).filter(Boolean);
      const [courseTitleRows, instructorUserMap] = await Promise.all([
        topCourseIds.length > 0 && typeof this.prisma.order.findMany === 'function'
          ? this.prisma.order.findMany({
              where: { courseId: { in: topCourseIds }, courseTitle: { not: null } },
              distinct: ['courseId'],
              select: { courseId: true, courseTitle: true },
            }).catch(() => [])
          : Promise.resolve([]),
        topInstructorIds.length > 0
          ? fetchUsersByIds(topInstructorIds, traceId).catch(() => ({}))
          : Promise.resolve({}),
      ]);
      const courseTitleById = new Map(
        (courseTitleRows as Array<{ courseId: string | null; courseTitle: string | null }>)
          .filter((r) => r.courseId && r.courseTitle)
          .map((r) => [r.courseId!, r.courseTitle!]),
      );

      const response: ApiResponse<{
        from: string;
        to: string;
        interval: 'hour' | 'day' | 'month';
        timeZone: 'Asia/Ho_Chi_Minh';
        grossRevenue: number;
        platformFeeRevenue: number;
        instructorNetRevenue: number;
        creatorAccruedRevenue: number;
        totalCompletedOrders: number;
        integrityWarning: boolean;
        anomalousEarningsCount: number;
        dateBasis: { grossRevenue: string; earningRevenue: string };
        formulas: { grossRevenue: string; platformFeeRevenue: string; instructorNetRevenue: string; creatorAccruedRevenue: string };
        series: Array<{
          bucketKey: string;
          grossRevenue: number;
          platformFeeRevenue: number;
          creatorAccruedRevenue: number;
          completedOrders: number;
        }>;
        topCourses: Array<{ courseId: string; courseTitle?: string; grossRevenue: number; completedOrders: number }>;
        topInstructors: Array<{ instructorId: string; instructorName?: string; grossRevenue: number; completedOrders: number }>;
      }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: {
          from: from.toISOString(),
          to: to.toISOString(),
          interval: interval as 'hour' | 'day' | 'month',
          timeZone: 'Asia/Ho_Chi_Minh',
          grossRevenue,
          platformFeeRevenue,
          instructorNetRevenue,
          creatorAccruedRevenue: instructorNetRevenue,
          totalCompletedOrders: orderAgg._count._all,
          integrityWarning,
          anomalousEarningsCount,
          dateBasis: { grossRevenue: 'orders.paidAt', earningRevenue: 'orders.paidAt via orderId' },
          formulas: {
            grossRevenue: 'SUM(completed orders.amount)',
            platformFeeRevenue: 'SUM(earning.platformFee for completed orders)',
            instructorNetRevenue: 'SUM(earning.netAmount for completed orders)',
            creatorAccruedRevenue: 'SUM(earning.netAmount for completed orders)',
          },
          series: seriesRows.map((row) => ({
            bucketKey: row.bucketKey,
            grossRevenue: toNumberAmount(row.grossRevenue),
            platformFeeRevenue: toNumberAmount(row.platformFeeRevenue),
            creatorAccruedRevenue: toNumberAmount(row.creatorAccruedRevenue),
            completedOrders: row.completedOrders,
          })),
          topCourses: topCourses.flatMap((item) => item.courseId === null ? [] : [{
            courseId: item.courseId,
            ...(courseTitleById.get(item.courseId) ? { courseTitle: courseTitleById.get(item.courseId) } : {}),
            grossRevenue: toNumberAmount(item._sum?.amount ?? 0),
            completedOrders: item._count._all,
          }]),
          topInstructors: topInstructors.map((item) => {
            const name = (instructorUserMap as Record<string, { name?: string }>)[item.instructorId]?.name;
            return {
              instructorId: item.instructorId,
              ...(name ? { instructorName: name } : {}),
              grossRevenue: toNumberAmount(item._sum?.amount ?? 0),
              completedOrders: item._count._all,
            };
          }),
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ errorCode: 'ADMIN_REVENUE_ANALYTICS_UNAVAILABLE', traceId }, 'Admin revenue analytics unavailable');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Get('api/admin/orders')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async getAdminOrders(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
    const statusRaw = typeof req.query.status === 'string' ? req.query.status : undefined;
    const status = statusRaw && ['PENDING', 'COMPLETED', 'FAILED', 'EXPIRED', 'REFUNDED'].includes(statusRaw)
      ? statusRaw
      : undefined;
    const userId = typeof req.query.userId === 'string' ? req.query.userId : undefined;
    const searchRaw = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const search = searchRaw.length > 0 ? searchRaw : undefined;
    const fromRaw = typeof req.query.from === 'string' ? req.query.from : undefined;
    const toRaw = typeof req.query.to === 'string' ? req.query.to : undefined;
    const intervalRaw = typeof req.query.interval === 'string' ? req.query.interval : undefined;
    const toExclusiveRaw = typeof req.query.toExclusive === 'string' ? req.query.toExclusive : undefined;
    const hasDateRange = fromRaw !== undefined || toRaw !== undefined;
    const from = fromRaw === undefined ? undefined : new Date(fromRaw);
    const to = toRaw === undefined ? undefined : new Date(toRaw);
    const intervalFormats: Record<string, string> = {
      hour: 'YYYY-MM-DD"T"HH24',
      day: 'YYYY-MM-DD',
      month: 'YYYY-MM',
    };
    const interval = intervalRaw ?? 'month';
    const toExclusive = toExclusiveRaw === 'true';

    if (
      (hasDateRange && (!from || !to || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from.getTime() > to.getTime()))
      || (toExclusiveRaw !== undefined && !['true', 'false'].includes(toExclusiveRaw))
      || !Object.hasOwn(intervalFormats, interval)
    ) {
      return apiError(res, 400, 'Invalid date range', traceId);
    }

    const skip = (page - 1) * limit;

    try {
      const where: Record<string, unknown> = {};
      if (status) where.status = status;
      if (userId) {
        where.userId = userId;
      }
      if (search) {
        where.OR = [
          { id: { contains: search, mode: 'insensitive' } },
          { paymentCode: { contains: search, mode: 'insensitive' } },
          { userId: { contains: search, mode: 'insensitive' } },
        ];
      }
      if (hasDateRange) {
        where.createdAt = {
          gte: from,
          ...(toExclusive ? { lt: to } : { lte: to }),
        };
      }

      const statusCondition = status
        ? Prisma.sql`AND o.status::text = ${status}`
        : Prisma.sql``;
      const userCondition = userId
        ? Prisma.sql`AND o.user_id = ${userId}`
        : Prisma.sql``;
      const searchPattern = search ? `%${search}%` : null;
      const searchCondition = searchPattern
        ? Prisma.sql`AND (o.id ILIKE ${searchPattern} OR o.payment_code ILIKE ${searchPattern} OR o.user_id ILIKE ${searchPattern})`
        : Prisma.sql``;
      const rawToCondition = !hasDateRange
        ? Prisma.sql``
        : toExclusive
          ? Prisma.sql`o.created_at < (${to!}::timestamptz AT TIME ZONE 'UTC')`
          : Prisma.sql`o.created_at <= (${to!}::timestamptz AT TIME ZONE 'UTC')`;
      const dateCondition = hasDateRange
        ? Prisma.sql`AND o.created_at >= (${from!}::timestamptz AT TIME ZONE 'UTC') AND ${rawToCondition}`
        : Prisma.sql``;
      const bucketFormat = intervalFormats[interval]!;

      const [orders, aggregate, groupedStatuses, statusTimeline] = await Promise.all([
        this.prisma.order.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          select: {
            id: true,
            userId: true,
            productType: true,
            courseId: true,
            courseVersionId: true,
            creatorPathId: true,
            courseTitle: true,
            productTitle: true,
            amount: true,
            currency: true,
            status: true,
            paymentMethod: true,
            paymentCode: true,
            paymentQrUrl: true,
            paidAt: true,
            expiresAt: true,
            createdAt: true,
            updatedAt: true,
            instructorId: true,
          },
        }),
        this.prisma.order.aggregate({
          where,
          _sum: { amount: true },
          _count: { _all: true },
        }),
        this.prisma.order.groupBy({
          by: ['status'],
          where,
          _count: { _all: true },
        }),
        this.prisma.$queryRaw<Array<{
          bucketKey: string;
          pending: number;
          completed: number;
          failed: number;
          expired: number;
          refunded: number;
        }>>(Prisma.sql`
          WITH filtered_orders AS (
            SELECT
              o.status::text AS status,
              timezone('Asia/Ho_Chi_Minh', o.created_at AT TIME ZONE 'UTC') AS created_local
            FROM orders o
            WHERE TRUE
              ${statusCondition}
              ${userCondition}
              ${searchCondition}
              ${dateCondition}
          )
          SELECT
            to_char(date_trunc(${interval}, created_local), ${bucketFormat}) AS "bucketKey",
            COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending,
            COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed,
            COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed,
            COUNT(*) FILTER (WHERE status = 'EXPIRED')::int AS expired,
            COUNT(*) FILTER (WHERE status = 'REFUNDED')::int AS refunded
          FROM filtered_orders
          GROUP BY 1
          ORDER BY 1 ASC
        `),
      ]);
      const total = aggregate._count._all;
      const byStatus: Record<'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED', number> = {
        PENDING: 0,
        COMPLETED: 0,
        FAILED: 0,
        EXPIRED: 0,
        REFUNDED: 0,
      };
      for (const item of groupedStatuses) {
        byStatus[item.status as keyof typeof byStatus] = item._count._all;
      }

      const response: ApiResponse<{
        orders: OrderDto[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
        summary: {
          totalOrders: number;
          totalAmount: number;
          byStatus: typeof byStatus;
        };
        statusTimeline: typeof statusTimeline;
      }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: {
          orders: orders.map((o) => toDto(o as PaymentOrderRecord)),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
          summary: {
            totalOrders: total,
            totalAmount: toNumberAmount(aggregate._sum.amount ?? 0),
            byStatus,
          },
          statusTimeline,
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ errorCode: 'ADMIN_ORDERS_UNAVAILABLE', traceId }, 'Admin orders unavailable');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Get('api/admin/commercial-policy')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async getCommercialPolicy(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const policy = await this.prisma.commercialPolicy.findFirst({
        where: { status: 'ACTIVE', effectiveFrom: { lte: new Date() }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }] },
        orderBy: { effectiveFrom: 'desc' },
      });
      return res.status(200).json({ success: true, code: 200, message: 'Commercial policy fetched', data: policy, trace_id: traceId });
    } catch {
      return apiError(res, 500, 'Commercial policy unavailable', traceId);
    }
  }

  @Get('api/admin/commercial-policy/history')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async getCommercialPolicyHistory(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const rows = await this.prisma.commercialPolicy.findMany({
        orderBy: [{ createdAt: 'desc' }],
        take: 50,
      });
      const active = rows.find((r) => r.status === 'ACTIVE') ?? null;
      const pendingProposals = rows.filter((r) => r.status === 'PENDING_APPROVAL');
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải lịch sử và đề xuất chính sách thương mại.',
        data: { active, pendingProposals, history: rows },
        trace_id: traceId,
      });
    } catch {
      return apiError(res, 500, 'Commercial policy history unavailable', traceId);
    }
  }

  @Post('api/admin/commercial-policy/proposals')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async proposeCommercialPolicy(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const actorId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'config.edit', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    }

    const parsed = commercialPolicySchema.safeParse(req.body);
    if (!parsed.success) return apiError(res, 400, parsed.error.issues[0]?.message || 'Thông tin đề xuất chính sách chưa hợp lệ.', traceId);
    if (!validateCommercialPolicyRatios(parsed.data.revenueSharePct, parsed.data.platformFeePct)) {
      return res.status(400).json({ success: false, code: 400, message: 'Tỷ lệ phần Creator và phí nền tảng phải cộng đúng 100%.', data: null, trace_id: traceId });
    }

    const basePolicyId = typeof req.body?.basePolicyId === 'string' && req.body.basePolicyId.trim() ? req.body.basePolicyId.trim() : null;
    try {
      const currentActive = await this.prisma.commercialPolicy.findFirst({
        where: { status: 'ACTIVE', effectiveFrom: { lte: new Date() }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }] },
        orderBy: { effectiveFrom: 'desc' },
        select: { id: true },
      });
      if (currentActive && (!basePolicyId || currentActive.id !== basePolicyId)) {
        return res.status(409).json({
          success: false,
          code: 409,
          message: basePolicyId
            ? 'Chính sách hiện hành đã thay đổi. Vui lòng tải lại bản mới trước khi tạo đề xuất.'
            : 'Thiếu mã chính sách nền (basePolicyId) để kiểm tra xung đột sửa đổi.',
          data: { currentActiveId: currentActive.id },
          trace_id: traceId,
        });
      }

      const proposal = await this.prisma.commercialPolicy.create({
        data: {
          version: parsed.data.version,
          status: 'PENDING_APPROVAL',
          revenueSharePct: parsed.data.revenueSharePct,
          platformFeePct: parsed.data.platformFeePct,
          currency: parsed.data.currency,
          earningHoldHours: parsed.data.earningHoldHours,
          payoutMinimum: parsed.data.payoutMinimum,
          payoutMaximum: parsed.data.payoutMaximum,
          effectiveFrom: parsed.data.effectiveFrom || new Date(),
          reason: parsed.data.reason,
          actorId,
          proposedBy: actorId,
          basePolicyId: currentActive?.id ?? basePolicyId,
        },
      });
      await writeAuditLog({
        actorId,
        actorRole: 'ADMIN',
        action: 'COMMERCIAL_POLICY_PROPOSED',
        resourceType: 'COMMERCIAL_POLICY',
        resourceId: proposal.id,
        targetLabel: proposal.version,
        payload: { basePolicyId: proposal.basePolicyId, reason: proposal.reason },
        traceId,
      });
      return res.status(201).json({ success: true, code: 201, message: 'Đã tạo đề xuất chính sách mới. Cần một Admin khác phê duyệt để áp dụng.', data: proposal, trace_id: traceId });
    } catch {
      return res.status(409).json({ success: false, code: 409, message: 'Mã phiên bản chính sách đã tồn tại hoặc không hợp lệ.', data: null, trace_id: traceId });
    }
  }

  @Post('api/admin/commercial-policy/proposals/:id/approve')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async approveCommercialPolicyProposal(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const actorId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'config.approve', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    }

    const reauthToken = typeof req.body?.reauthToken === 'string' ? req.body.reauthToken : '';
    try {
      const outcome = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "commercial_policies" WHERE status = 'ACTIVE' OR id = ${id} FOR UPDATE`;
        const proposal = await tx.commercialPolicy.findUnique({ where: { id } });
        if (!proposal) return { kind: 'NOT_FOUND' as const };
        if (proposal.status !== 'PENDING_APPROVAL') return { kind: 'NOT_PENDING' as const };
        const proposer = proposal.proposedBy || proposal.actorId;
        if (proposer === actorId) return { kind: 'SAME_ACTOR_FORBIDDEN' as const };

        const now = new Date();
        const currentActive = await tx.commercialPolicy.findFirst({
          where: { status: 'ACTIVE', effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
          orderBy: { effectiveFrom: 'desc' },
        });
        if (proposal.basePolicyId && currentActive && currentActive.id !== proposal.basePolicyId) {
          return { kind: 'STALE_BASE' as const };
        }

        const reauth = await consumeAdminReauthProof({
          caller: 'payment-service',
          actorId,
          operation: 'COMMERCIAL_POLICY_APPROVE',
          targetId: proposal.id,
          payloadHash: hashEvidence({ version: proposal.version, basePolicyId: proposal.basePolicyId ?? null }),
          reauthToken,
          traceId,
        });
        if (!reauth.valid) {
          return { kind: 'REAUTH_FAILED' as const, code: reauth.code, message: reauth.message };
        }

        if (currentActive) {
          await tx.commercialPolicy.update({
            where: { id: currentActive.id },
            data: { status: 'SUPERSEDED', effectiveTo: now },
          });
        }
        const activated = await tx.commercialPolicy.update({
          where: { id: proposal.id, status: 'PENDING_APPROVAL' },
          data: { status: 'ACTIVE', approvedBy: actorId, approvedAt: now, effectiveFrom: now },
        });
        return { kind: 'ACTIVATED' as const, policy: activated, proposer, basePolicyId: proposal.basePolicyId };
      });
      if (outcome.kind === 'NOT_FOUND') {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy đề xuất chính sách.', data: null, trace_id: traceId });
      }
      if (outcome.kind === 'NOT_PENDING') {
        return res.status(409).json({ success: false, code: 409, message: 'Đề xuất này không còn ở trạng thái chờ phê duyệt.', data: null, trace_id: traceId });
      }
      if (outcome.kind === 'SAME_ACTOR_FORBIDDEN') {
        return res.status(403).json({
          success: false,
          code: 403,
          message: 'Người đề xuất không thể tự phê duyệt chính sách thương mại của chính mình.',
          data: null,
          trace_id: traceId,
        });
      }
      if (outcome.kind === 'REAUTH_FAILED') {
        return res.status(outcome.code).json({ success: false, code: outcome.code, message: outcome.message, data: null, trace_id: traceId });
      }
      if (outcome.kind === 'STALE_BASE') {
        return res.status(409).json({
          success: false,
          code: 409,
          message: 'Chính sách nền đã thay đổi trước khi phê duyệt. Hãy tạo đề xuất mới từ phiên bản hiện hành.',
          data: null,
          trace_id: traceId,
        });
      }
      await writeAuditLog({
        actorId,
        actorRole: 'ADMIN',
        action: 'COMMERCIAL_POLICY_APPROVED',
        resourceType: 'COMMERCIAL_POLICY',
        resourceId: outcome.policy.id,
        targetLabel: outcome.policy.version,
        payload: { proposedBy: outcome.proposer, approvedBy: actorId, basePolicyId: outcome.basePolicyId },
        traceId,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã phê duyệt và kích hoạt chính sách thương mại mới.', data: outcome.policy, trace_id: traceId });
    } catch {
      return res.status(409).json({ success: false, code: 409, message: 'Không thể kích hoạt đề xuất vào lúc này.', data: null, trace_id: traceId });
    }
  }

  @Post('api/admin/commercial-policy/proposals/:id/reject')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async rejectCommercialPolicyProposal(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const actorId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'config.approve', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    }
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 5) {
      return res.status(400).json({ success: false, code: 400, message: 'Cần nhập lý do từ chối hoặc hủy đề xuất (tối thiểu 5 ký tự).', data: null, trace_id: traceId });
    }
    try {
      const outcome = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "commercial_policies" WHERE id = ${id} FOR UPDATE`;
        const proposal = await tx.commercialPolicy.findUnique({ where: { id } });
        if (!proposal) return { kind: 'NOT_FOUND' as const };
        if (proposal.status !== 'PENDING_APPROVAL') return { kind: 'NOT_PENDING' as const };
        const updated = await tx.commercialPolicy.update({
          where: { id, status: 'PENDING_APPROVAL' },
          data: { status: 'REJECTED', rejectedBy: actorId, rejectedAt: new Date(), rejectedReason: reason },
        });
        return { kind: 'REJECTED' as const, updated };
      });
      if (outcome.kind === 'NOT_FOUND') {
        return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy đề xuất chính sách.', data: null, trace_id: traceId });
      }
      if (outcome.kind === 'NOT_PENDING') {
        return res.status(409).json({ success: false, code: 409, message: 'Đề xuất không ở trạng thái chờ duyệt.', data: null, trace_id: traceId });
      }
      await writeAuditLog({
        actorId,
        actorRole: 'ADMIN',
        action: 'COMMERCIAL_POLICY_REJECTED',
        resourceType: 'COMMERCIAL_POLICY',
        resourceId: id,
        targetLabel: outcome.updated.version,
        payload: { reason },
        traceId,
      });
      return res.status(200).json({ success: true, code: 200, message: 'Đã từ chối đề xuất chính sách.', data: outcome.updated, trace_id: traceId });
    } catch {
      return res.status(409).json({ success: false, code: 409, message: 'Không thể từ chối đề xuất vào lúc này.', data: null, trace_id: traceId });
    }
  }

  @Post('api/admin/commercial-policy')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async createCommercialPolicy(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    return res.status(409).json({
      success: false,
      code: 409,
      message: 'Thay đổi chính sách thương mại yêu cầu tạo đề xuất và được Admin độc lập phê duyệt qua quy trình dual-control.',
      data: null,
      trace_id: traceId,
    });
  }

  @Get('api/admin/payment-reconciliation')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async listPaymentReconciliation(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const where = status ? { status } : {};
    try {
      const [items, total] = await Promise.all([
        this.prisma.paymentReconciliationItem.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
        this.prisma.paymentReconciliationItem.count({ where }),
      ]);
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Payment reconciliation queue fetched',
        data: {
          items: items.map((item) => ({ ...item, amount: item.amount.toNumber() })),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
        trace_id: traceId,
      });
    } catch (error) {
      logger.error({ errorCode: 'PAYMENT_RECONCILIATION_LIST_FAILED', traceId }, 'Payment reconciliation list failed');
      return apiError(res, 500, 'Payment reconciliation unavailable', traceId);
    }
  }

  @Post('api/admin/payment-reconciliation/import')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async importPaymentReconciliation(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const actorId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'finance.reconcile', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    }
    const parsed = reconciliationImportSchema.safeParse(req.body);
    if (!parsed.success) return apiError(res, 400, parsed.error.issues[0]?.message || 'Invalid reconciliation import', traceId);
    try {
      const existing = await this.prisma.paymentReconciliationItem.findUnique({ where: { idempotencyKey: parsed.data.idempotencyKey } });
      if (existing) return res.status(200).json({ success: true, code: 200, message: 'Reconciliation import already recorded', data: { ...existing, amount: existing.amount.toNumber() }, trace_id: traceId });

      const order = parsed.data.paymentCode
        ? await this.prisma.order.findUnique({ where: { paymentCode: parsed.data.paymentCode } })
        : null;
      const providerTransaction = await this.prisma.paymentProviderTransaction.findUnique({
        where: { provider_providerTransactionId: { provider: parsed.data.provider, providerTransactionId: parsed.data.providerTransactionId } },
      });
      const reason = providerTransaction
        ? 'DUPLICATE_PROVIDER_TRANSACTION' as const
        : !order
          ? 'UNMATCHED_PROVIDER_TRANSACTION' as const
          : Math.round(order.amount.toNumber()) !== Math.round(parsed.data.amount)
            ? 'AMOUNT_MISMATCH' as const
            : order.status === 'EXPIRED'
              ? 'LATE_PAYMENT' as const
              : 'MANUAL_REVIEW' as const;
      const item = await recordPaymentReconciliationItem(this.prisma, {
        provider: parsed.data.provider,
        providerTransactionId: parsed.data.providerTransactionId,
        orderId: order?.id || null,
        paymentCode: parsed.data.paymentCode || null,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        reason,
        payload: parsed.data.payload as Prisma.InputJsonValue,
        idempotencyKey: parsed.data.idempotencyKey,
      });
      await writeAuditLog({
        actorId,
        actorRole: 'ADMIN',
        action: 'PAYMENT_RECONCILIATION_IMPORTED',
        resourceType: 'PAYMENT_RECONCILIATION',
        resourceId: item.id,
        targetLabel: parsed.data.providerTransactionId,
        payload: { reason, orderId: order?.id || null, idempotencyKey: parsed.data.idempotencyKey, evidenceHash: item.evidenceHash },
        traceId,
      });
      return res.status(201).json({ success: true, code: 201, message: 'Payment reconciliation item queued for review', data: { ...item, amount: item.amount.toNumber() }, trace_id: traceId });
    } catch (error) {
      logger.error({ errorCode: 'PAYMENT_RECONCILIATION_IMPORT_FAILED', traceId }, 'Payment reconciliation import failed');
      return apiError(res, 409, 'Payment reconciliation import conflicts with an existing provider transaction', traceId);
    }
  }

  @Post('api/admin/payment-reconciliation/:id/resolve')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async resolvePaymentReconciliation(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const actorId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'finance.reconcile', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    }
    const parsed = reconciliationResolveSchema.safeParse(req.body);
    if (!parsed.success) return apiError(res, 400, parsed.error.issues[0]?.message || 'Invalid reconciliation resolution', traceId);
    try {
      const item = await this.prisma.paymentReconciliationItem.findUnique({ where: { id } });
      if (!item) return apiError(res, 404, 'Payment reconciliation item not found', traceId);
      if (item.status === 'RESOLVED') return res.status(200).json({ success: true, code: 200, message: 'Payment reconciliation item already resolved', data: item, trace_id: traceId });
      const resolved = await this.prisma.paymentReconciliationItem.update({
        where: { id },
        data: { status: 'RESOLVED', resolution: `${parsed.data.resolution}: ${parsed.data.reason}`, resolvedBy: actorId, resolvedAt: new Date() },
      });
      await writeAuditLog({ actorId, actorRole: 'ADMIN', action: 'PAYMENT_RECONCILIATION_RESOLVED', resourceType: 'PAYMENT_RECONCILIATION', resourceId: id, targetLabel: item.providerTransactionId, payload: { resolution: parsed.data.resolution, reason: parsed.data.reason }, traceId });
      return res.status(200).json({ success: true, code: 200, message: 'Payment reconciliation item resolved without mutating order state', data: { ...resolved, amount: resolved.amount.toNumber() }, trace_id: traceId });
    } catch (error) {
      logger.error({ errorCode: 'PAYMENT_RECONCILIATION_RESOLVE_FAILED', traceId }, 'Payment reconciliation resolution failed');
      return apiError(res, 500, 'Payment reconciliation resolution failed', traceId);
    }
  }

  @Get('api/admin/orders/:orderId/refunds')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async getOrderRefundsAdmin(
    @Param('orderId') orderId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { id: true } });
      if (!order) {
        return apiError(res, 404, 'Order not found', traceId);
      }
      const refunds = await this.prisma.refund.findMany({
        where: { orderId },
        orderBy: { createdAt: 'desc' },
      });
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'OK',
        data: {
          orderId,
          refunds: refunds.map((r) => ({
            ...r,
            amount: toNumberAmount(r.amount),
          })),
        },
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ errorCode: 'ADMIN_ORDER_REFUNDS_UNAVAILABLE', traceId }, 'Admin order refunds unavailable');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Post('api/admin/orders/:orderId/refund')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async refundOrderAdmin(
    @Param('orderId') orderId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = ((req as any).user?.userId as string) || (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.refund', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    }
    const { refundReason, externalRefundReference } = (req.body ?? {}) as {
      refundReason?: string;
      externalRefundReference?: string;
    };
    const cleanExternalRef = typeof externalRefundReference === 'string' ? externalRefundReference.trim() : '';

    if (!refundReason || refundReason.trim().length < 5) {
      return apiError(res, 400, 'A refund reason of at least 5 characters is required', traceId);
    }

    try {
      const transition = await this.prisma.$transaction(async (tx) => {
        await lockOrderForEventAppend(tx, orderId);
        const order = await tx.order.findUnique({ where: { id: orderId } });
        if (!order) return { kind: 'NOT_FOUND' as const };
        const existingRefund = await tx.refund.findUnique({ where: { orderId } });
        if (existingRefund && ['REQUESTED', 'EXECUTION_PENDING', 'CONFIRMED'].includes(existingRefund.status)) {
          return { kind: 'ALREADY_REQUESTED' as const, refund: existingRefund };
        }
        if (order.status !== 'COMPLETED') return { kind: 'INVALID_STATUS' as const, status: order.status };
        if (order.productType === 'COURSE' ? !order.courseVersionId : (!order.creatorPathId || !isCreatorPathQuoteManifest(order.purchaseManifest))) {
          return { kind: 'MISSING_VERSION' as const };
        }

        const earning = await tx.instructorEarning.findUnique({
          where: { orderId },
          select: {
            status: true,
            payoutAllocations: {
              where: { status: { in: ['RESERVED', 'SETTLED'] } },
              select: { status: true, payout: { select: { status: true } } },
            },
          },
        });
        const payoutStatuses = earning?.payoutAllocations.map((allocation) => allocation.payout.status) ?? [];
        if (payoutStatuses.some((status) => status === 'PENDING' || status === 'APPROVED')) {
          return { kind: 'PAYOUT_PENDING' as const };
        }
        if (payoutStatuses.includes('PAID') || earning?.status === 'WITHDRAWN') {
          return { kind: 'PAYOUT_SETTLED' as const };
        }

        const now = new Date();
        const refund = existingRefund
          ? await tx.refund.update({
              where: { id: existingRefund.id },
              data: {
                status: 'EXECUTION_PENDING',
                failureReason: null,
                failedAt: null,
                executionPendingAt: now,
                attemptCount: { increment: 1 },
                ...(cleanExternalRef ? { providerReference: cleanExternalRef } : {}),
              },
            })
          : await tx.refund.create({
              data: {
                orderId,
                status: 'EXECUTION_PENDING',
                amount: order.amount,
                currency: order.currency,
                reason: refundReason.trim(),
                requestedBy: adminId,
                ...(cleanExternalRef ? { providerReference: cleanExternalRef } : {}),
                executionPendingAt: now,
                attemptCount: 1,
              },
            });
        await tx.refundEvent.createMany({
          data: [
            {
              refundId: refund.id,
              status: existingRefund ? 'EXECUTION_PENDING' : 'REQUESTED',
              actorId: adminId,
              actorRole: 'ADMIN',
              reason: refundReason.trim(),
              evidenceHash: hashEvidence({ orderId, amount: order.amount.toString(), currency: order.currency, orderStatus: order.status }),
              metadata: { traceId, earningStatus: earning?.status ?? null },
            },
            ...(!existingRefund ? [{
              refundId: refund.id,
              status: 'EXECUTION_PENDING',
              actorId: adminId,
              actorRole: 'ADMIN',
              reason: 'Refund request accepted for provider settlement',
              evidenceHash: hashEvidence({ refundId: refund.id, orderId }),
              metadata: { traceId },
            }] : []),
          ],
        });
        return { kind: 'REFUND_PENDING' as const, refund };
      });

      if (transition.kind === 'NOT_FOUND') {
        return apiError(res, 404, 'Order not found', traceId);
      }
      if (transition.kind === 'ALREADY_REQUESTED') {
        return res.status(200).json({
          success: true,
          code: 200,
          message: 'Refund settlement is already in progress',
          data: transition.refund,
          trace_id: traceId,
        });
      }

      if (transition.kind === 'INVALID_STATUS') {
        return apiError(res, 400, `Cannot refund order with status ${transition.status}`, traceId);
      }
      if (transition.kind === 'MISSING_VERSION') {
        return apiError(res, 409, 'Order is missing its purchase-time course version and cannot be safely refunded', traceId);
      }
      if (transition.kind === 'PAYOUT_PENDING') {
        return apiError(res, 409, 'Resolve the pending payout before refunding this order', traceId);
      }
      if (transition.kind === 'PAYOUT_SETTLED') {
        return apiError(res, 409, 'Refund after payout settlement requires a separate provider recovery case', traceId);
      }
      logger.info({ orderId, adminId, traceId, refundId: transition.refund.id }, 'Admin requested refund settlement');

      return res.status(200).json({
          success: true,
          code: 200,
          message: 'Refund requested and awaiting settlement evidence',
          data: transition.refund,
          trace_id: traceId,
      });
    } catch (err) {
      logger.error({ errorCode: 'REFUND_REQUEST_FAILED', traceId }, 'Refund request failed');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Post('api/admin/refunds/:refundId/confirm')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async confirmRefund(@Param('refundId') refundId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (!isDevelopmentRefundConfirmationEnabled()) {
      return apiError(res, 503, DEVELOPMENT_REFUND_CONFIRM_DISABLED_MESSAGE, traceId);
    }
    const adminId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.refund', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    }
    const reference = typeof req.body?.settlementReference === 'string' ? req.body.settlementReference.trim() : '';
    if (!reference) return apiError(res, 400, 'A provider settlement reference is required', traceId);

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const refundPointer = await tx.refund.findUnique({ where: { id: refundId }, select: { orderId: true } });
        if (!refundPointer) return { kind: 'NOT_FOUND' as const };
        await lockOrderForEventAppend(tx, refundPointer.orderId);

        const refund = await tx.refund.findUnique({ where: { id: refundId } });
        if (!refund) return { kind: 'NOT_FOUND' as const };
        if (refund.status === 'CONFIRMED') {
          return refund.providerReference === reference
            ? { kind: 'DONE' as const, refund }
            : { kind: 'REFERENCE_CONFLICT' as const };
        }
        if (refund.status !== 'EXECUTION_PENDING') return { kind: 'INVALID' as const, status: refund.status };
        const currentOrder = await tx.order.findUnique({ where: { id: refund.orderId } });
        if (!currentOrder || currentOrder.status !== 'COMPLETED'
          || (currentOrder.productType === 'COURSE' && !currentOrder.courseVersionId)
          || (currentOrder.productType === 'CREATOR_PATH' && (!currentOrder.creatorPathId || !isCreatorPathQuoteManifest(currentOrder.purchaseManifest)))) {
          return { kind: 'PRECONDITION_FAILED' as const };
        }
        await lockInstructorEarningForRefund(tx, currentOrder.id);
        const earning = await tx.instructorEarning.findUnique({
          where: { orderId: currentOrder.id },
          select: {
            status: true,
            payoutAllocations: {
              where: { status: { in: ['RESERVED', 'SETTLED'] } },
              select: { status: true, payout: { select: { status: true } } },
            },
          },
        });
        const payoutStatuses = earning?.payoutAllocations.map((allocation) => allocation.payout.status) ?? [];
        if (payoutStatuses.some((status) => status === 'PENDING' || status === 'APPROVED')) return { kind: 'PAYOUT_PENDING' as const };
        if (earning?.status === 'REFUNDED') return { kind: 'PRECONDITION_FAILED' as const };
        if (payoutStatuses.includes('PAID') || earning?.status === 'WITHDRAWN') {
          return { kind: 'PAYOUT_SETTLED' as const };
        }

        const now = new Date();
        const earningTransition = earning
          ? await tx.instructorEarning.updateMany({
              where: { orderId: refund.orderId, status: earning.status },
              data: { status: 'REFUNDED' },
            })
          : null;
        if (earningTransition && earningTransition.count !== 1) return { kind: 'PRECONDITION_FAILED' as const };
        const orderTransition = await tx.order.updateMany({
          where: { id: currentOrder.id, status: 'COMPLETED' },
          data: { status: 'REFUNDED' },
        });
        if (orderTransition.count !== 1) throw new Error('Refund order state changed while locked');
        const order = { ...currentOrder, status: 'REFUNDED' };
        await appendOrderEvents(tx, order.id, [
          {
            eventType: ORDER_EVENT_TYPES.ORDER_REFUNDED,
            payload: {
              orderId: order.id,
              refundId: refund.id,
              settlementReference: reference,
              refundReason: refund.reason,
              refundedAt: now.toISOString(),
            },
            metadata: { traceId, actorId: adminId, evidenceOrigin: 'OPERATOR_REFERENCE', providerVerified: false },
            occurredAt: now,
          },
        ]);
        const confirmed = await tx.refund.update({ where: { id: refund.id }, data: { status: 'CONFIRMED', providerReference: reference, confirmedAt: now } });
        await tx.refundEvent.create({ data: { refundId, status: 'CONFIRMED', actorId: adminId, actorRole: 'ADMIN', reason: 'Operator supplied settlement reference; provider settlement was not independently verified', settlementReference: reference, evidenceHash: hashEvidence({ refundId, orderId: order.id, reference }), metadata: { traceId, evidenceOrigin: 'OPERATOR_REFERENCE', providerVerified: false } } });
        if (order.productType === 'CREATOR_PATH') {
          const purchaseManifest = order.purchaseManifest as unknown as CreatorPathQuoteManifest;
          const lines = await tx.orderLine.findMany({ where: { orderId: order.id }, orderBy: { createdAt: 'asc' } });
          await enqueueCreatorPathOrderRefundedOutbox(tx, {
            ...(purchaseManifest.pricingModel === 'PATH_FIXED' ? { pricing_model: 'PATH_FIXED' as const } : {}),
            order_id: order.id,
            user_id: order.userId,
            creator_path_id: order.creatorPathId!,
            path_revision: purchaseManifest.pathRevision,
            path_fingerprint: purchaseManifest.pathFingerprint,
            entries: lines.map((line) => ({
              line_id: line.lineId, content_id: line.contentId, course_version_id: line.courseVersionId,
              access_at_quote: line.accessAtQuote as 'NEW' | 'ALREADY_OWNED',
            })),
            refund_reason: refund.reason,
            external_refund_reference: reference,
            refunded_at: now.toISOString(),
          }, traceId);
        } else {
          await enqueuePaymentRefundedOutbox(tx, {
            order_id: order.id, user_id: order.userId, course_id: order.courseId!, course_version_id: order.courseVersionId!,
            refund_reason: refund.reason, external_refund_reference: reference, refunded_at: now.toISOString(),
          }, traceId);
        }
        return { kind: 'CONFIRMED' as const, refund: confirmed };
      });
      if (result.kind === 'NOT_FOUND') return apiError(res, 404, 'Refund not found', traceId);
      if (result.kind === 'INVALID') return apiError(res, 409, `Refund is ${result.status}, not EXECUTION_PENDING`, traceId);
      if (result.kind === 'REFERENCE_CONFLICT') return apiError(res, 409, 'Refund is already confirmed with a different settlement reference', traceId);
      if (result.kind === 'PRECONDITION_FAILED') return apiError(res, 409, 'Order is not in a refundable completed state', traceId);
      if (result.kind === 'PAYOUT_PENDING') return apiError(res, 409, 'Resolve the pending payout before confirming this refund', traceId);
      if (result.kind === 'PAYOUT_SETTLED') return apiError(res, 409, 'Refund after payout settlement requires a separate provider recovery case', traceId);
      return res.status(200).json({
        success: true,
        code: 200,
        message: result.kind === 'DONE'
          ? 'Operator refund reference already recorded; provider settlement remains unverified'
          : 'Operator refund reference recorded; provider settlement remains unverified',
        data: result.refund,
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ errorCode: 'REFUND_CONFIRM_FAILED', traceId }, 'Refund confirmation failed');
      return apiError(res, 409, 'Refund settlement reference is already used or confirmation failed', traceId);
    }
  }

  @Post('api/admin/refunds/:refundId/fail')
  @UseGuards(AdminGuard, ActiveAccountGuard)
  async failRefund(@Param('refundId') refundId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || 'admin';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.refund', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
    }
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 5) return apiError(res, 400, 'A refund failure reason is required', traceId);
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const refundPointer = await tx.refund.findUnique({ where: { id: refundId }, select: { orderId: true } });
        if (!refundPointer) return { kind: 'NOT_FOUND' as const };
        await lockOrderForEventAppend(tx, refundPointer.orderId);

        const refund = await tx.refund.findUnique({ where: { id: refundId } });
        if (!refund) return { kind: 'NOT_FOUND' as const };
        if (refund.status !== 'EXECUTION_PENDING') return { kind: 'INVALID' as const, status: refund.status };
        const currentOrder = await tx.order.findUnique({ where: { id: refund.orderId } });
        if (!currentOrder || currentOrder.status !== 'COMPLETED'
          || (currentOrder.productType === 'COURSE' && !currentOrder.courseVersionId)
          || (currentOrder.productType === 'CREATOR_PATH' && (!currentOrder.creatorPathId || !isCreatorPathQuoteManifest(currentOrder.purchaseManifest)))) {
          return { kind: 'PRECONDITION_FAILED' as const };
        }
        const failed = await tx.refund.update({ where: { id: refundId }, data: { status: 'FAILED', failureReason: reason, failedAt: new Date() } });
        await tx.refundEvent.create({ data: { refundId, status: 'FAILED', actorId: adminId, actorRole: 'ADMIN', reason, metadata: { traceId } } });
        return { kind: 'FAILED' as const, refund: failed };
      });
      if (result.kind === 'NOT_FOUND') return apiError(res, 404, 'Refund not found', traceId);
      if (result.kind === 'INVALID') return apiError(res, 409, `Refund is ${result.status}, not EXECUTION_PENDING`, traceId);
      if (result.kind === 'PRECONDITION_FAILED') return apiError(res, 409, 'Order is not in a refundable completed state', traceId);
      return res.status(200).json({ success: true, code: 200, message: 'Refund marked failed and can be retried', data: result.refund, trace_id: traceId });
    } catch (err) {
      logger.error({ errorCode: 'REFUND_FAILURE_RECORD_FAILED', traceId }, 'Refund failure record failed');
      return apiError(res, 409, 'Refund cannot be marked failed', traceId);
    }
  }
}
