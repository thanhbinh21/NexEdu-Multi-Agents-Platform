import { Controller, Get, Post, Req, Res, UseGuards, Param } from '@nestjs/common';
import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import type { ApiResponse, ContinuePaymentResult, CreateOrderResult, OrderDto } from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { logger } from '@lms/logger';
import { buildSePayPaymentInfo, loadSePayConfig } from '../lib/sepay.js';
import { fetchCourseById, type CourseLite } from '../lib/course-client.js';
import { appendOrderEvents, lockOrderForEventAppend, ORDER_EVENT_TYPES } from '../lib/order-aggregate.js';
import { enqueuePaymentRefundedOutbox } from '../lib/outbox.js';
import { getInstructorRevenueShareRatio } from '../lib/revenue-share.js';
import { AdminGuard, AuthGuard } from '@lms/nestjs-common';

const createOrderSchema = z.object({
  courseId: z.string().min(1),
});

const continuePaymentSchema = z.object({});
const PAYMENT_INSTRUCTIONS_TTL_MS = 15 * 60_000;

function apiError(
  res: Response,
  code: number,
  message: string,
  traceId: string,
): Response {
  const response: ApiResponse<null> = { success: false, code, message, data: null, trace_id: traceId };
  return res.status(code).json(response);
}

type PaymentOrderRecord = {
  id: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  courseTitle: string | null;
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

function toDto(order: PaymentOrderRecord): OrderDto {
  const amount =
    typeof order.amount === 'number' ? order.amount : order.amount.toNumber();
  return {
    id: order.id,
    userId: order.userId,
    courseId: order.courseId,
    courseVersionId: order.courseVersionId,
    courseTitle: order.courseTitle,
    amount,
    currency: order.currency,
    status: order.status as OrderDto['status'],
    paymentMethod: order.paymentMethod.toLowerCase() as OrderDto['paymentMethod'],
    paymentCode: order.paymentCode,
    paymentQrUrl: order.paymentQrUrl,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
  };
}

function toNumberAmount(amount: { toNumber: () => number } | number): number {
  return typeof amount === 'number' ? amount : amount.toNumber();
}

function isPaymentInfoStillUsable(order: Pick<PaymentOrderRecord, 'status' | 'paymentQrUrl' | 'expiresAt'>, now: Date): boolean {
  if (order.status !== 'PENDING' || !order.paymentQrUrl || !order.expiresAt) return false;
  return order.expiresAt.getTime() > now.getTime();
}

async function lockUserCourse(tx: Prisma.TransactionClient, userId: string, courseId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${userId}:${courseId}`})::bigint)`;
}

async function expirePendingOrder(
  tx: Prisma.TransactionClient,
  order: Pick<PaymentOrderRecord, 'id' | 'status'>,
  traceId: string,
  now: Date,
): Promise<void> {
  if (order.status !== 'PENDING') return;

  await lockOrderForEventAppend(tx, order.id);
  const current = await tx.order.findUnique({
    where: { id: order.id },
    select: { status: true },
  });
  if (current?.status !== 'PENDING') return;

  await appendOrderEvents(tx, order.id, [
    {
      eventType: ORDER_EVENT_TYPES.ORDER_EXPIRED,
      payload: {
        orderId: order.id,
        expiredAt: now.toISOString(),
        reason: 'payment_url_expired',
      },
      metadata: { traceId, source: 'payment-service' },
      occurredAt: now,
    },
  ]);

  await tx.order.update({
    where: { id: order.id },
    data: {
      status: 'EXPIRED',
      failureReason: 'Payment URL expired before payment completion',
    },
  });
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
  const config = loadSePayConfig();
  const paymentCode = generatePaymentCode();
  const { course, userId, traceId } = params;
  const paymentInfo = buildSePayPaymentInfo(config, { orderCode: paymentCode, amount: Math.round(course.price) });
  const revenueSharePct = getInstructorRevenueShareRatio();
  const platformFeePct = Number((1 - revenueSharePct).toFixed(4));

  const orderId = randomUUID();
  const now = new Date();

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
  const base = buildSePayPaymentInfo(loadSePayConfig(), {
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
  };
}

function toContinuePaymentResult(order: PaymentOrderRecord): ContinuePaymentResult {
  return {
    action: 'PAY',
    orderId: order.id,
    courseId: order.courseId,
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
    paymentInfo: null,
    amount: toNumberAmount(order.amount),
    currency: order.currency,
  };
}

function generatePaymentCode(): string {
  return `NEXEDU-${randomUUID().replace(/-/g, '').toUpperCase()}`;
}

@Controller()
export class OrderController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('api/orders')
  @UseGuards(AuthGuard)
  async createOrder(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;

    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, parsed.error.errors.map((e) => e.message).join(', '), traceId);
    }

    const { courseId } = parsed.data;

    try {
      // 1) Verify course (price, status) tu course-service.
      const course = await fetchCourseById(courseId, traceId);
      if (!course) {
        return apiError(res, 404, 'Course not found', traceId);
      }
      if (course.status !== 'PUBLISHED') {
        return apiError(res, 400, 'Course is not published', traceId);
      }
      if (!course.activeVersionId) {
        return apiError(res, 409, 'Course has no active published version', traceId);
      }
      if (course.price <= 0) {
        return apiError(
          res,
          400,
          'Course is free — dung endpoint enroll-free cua course-service',
          traceId,
        );
      }

      const now = new Date();
      const order = await this.prisma.$transaction(async (tx) => {
        await lockUserCourse(tx, userId, courseId);

        const alreadyPaid = await tx.order.findFirst({
          where: { userId, courseId, status: 'COMPLETED' },
          orderBy: { paidAt: 'desc' },
        });
        if (alreadyPaid) {
          return { kind: 'ALREADY_PAID' as const, order: alreadyPaid };
        }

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
          return { kind: 'PAY' as const, order: existingPending, created: false };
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

      if (order.kind === 'ALREADY_PAID') {
        return apiError(res, 409, 'You have already purchased this course', traceId);
      }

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
      logger.error({ err, courseId, userId }, 'createOrder error');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Post('api/orders/:id/continue')
  @UseGuards(AuthGuard)
  async continuePayment(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;
    const parsed = continuePaymentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return apiError(res, 400, parsed.error.errors.map((e) => e.message).join(', '), traceId);
    }

    try {
      const targetOrder = await this.prisma.order.findUnique({ where: { id } });
      if (!targetOrder) return apiError(res, 404, 'Order not found', traceId);
      if (targetOrder.userId !== userId) return apiError(res, 403, 'Forbidden', traceId);

      if (targetOrder.status === 'COMPLETED') {
        const response: ApiResponse<ContinuePaymentResult> = {
          success: true,
          code: 200,
          message: 'Course already purchased',
          data: toLearnResult(targetOrder),
          trace_id: traceId,
        };
        return res.status(200).json(response);
      }

      const course = await fetchCourseById(targetOrder.courseId, traceId);
      if (!course) return apiError(res, 404, 'Course not found', traceId);
      if (course.status !== 'PUBLISHED') return apiError(res, 400, 'Course is not published', traceId);
      if (course.price <= 0) return apiError(res, 400, 'Course is free', traceId);

      const now = new Date();
      const outcome = await this.prisma.$transaction(async (tx) => {
        await lockUserCourse(tx, userId, targetOrder.courseId);

        const alreadyPaid = await tx.order.findFirst({
          where: { userId, courseId: targetOrder.courseId, status: 'COMPLETED' },
          orderBy: { paidAt: 'desc' },
        });
        if (alreadyPaid) {
          return { kind: 'LEARN' as const, order: alreadyPaid };
        }

        const currentTarget = await tx.order.findUnique({ where: { id } });
        if (!currentTarget || currentTarget.userId !== userId) {
          return { kind: 'NOT_FOUND' as const };
        }

        if (isPaymentInfoStillUsable(currentTarget, now)) {
          return { kind: 'PAY' as const, order: currentTarget };
        }

        if (currentTarget.status === 'PENDING') {
          await expirePendingOrder(tx, currentTarget, traceId, now);
        }

        await expireStalePendingOrders(tx, userId, targetOrder.courseId, traceId, now);

        const existingPending = await tx.order.findFirst({
          where: {
            userId,
            courseId: targetOrder.courseId,
            status: 'PENDING',
            expiresAt: { gt: now },
          },
          orderBy: { createdAt: 'desc' },
        });
        if (existingPending && isPaymentInfoStillUsable(existingPending, now)) {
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

      if (outcome.kind === 'NOT_FOUND') {
        return apiError(res, 404, 'Order not found', traceId);
      }

      const data =
        outcome.kind === 'LEARN' ? toLearnResult(outcome.order) : toContinuePaymentResult(outcome.order);
      const response: ApiResponse<ContinuePaymentResult> = {
        success: true,
        code: 200,
        message: outcome.kind === 'LEARN' ? 'Course already purchased' : 'Payment instructions ready',
        data,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, orderId: id, userId }, 'continuePayment error');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Get('api/orders/my')
  @UseGuards(AuthGuard)
  async getMyOrders(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;

    try {
      const orders = await this.prisma.order.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      const response: ApiResponse<OrderDto[]> = {
        success: true,
        code: 200,
        message: 'OK',
        data: orders.map(toDto),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, userId }, 'getMyOrders error');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Get('api/orders/:id')
  @UseGuards(AuthGuard)
  async getOrder(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const userId = res.locals.userId as string;

    try {
      const order = await this.prisma.order.findUnique({ where: { id } });
      if (!order) return apiError(res, 404, 'Order not found', traceId);
      if (order.userId !== userId) return apiError(res, 403, 'Forbidden', traceId);

      const response: ApiResponse<OrderDto> = {
        success: true,
        code: 200,
        message: 'OK',
        data: toDto(order),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err, id }, 'getOrder error');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Post('api/orders/analytics/revenue')
  @UseGuards(AuthGuard)
  async getRevenueAnalytics(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';

    try {
      const { courseIds } = req.body as { courseIds: string[] };
      if (!Array.isArray(courseIds) || courseIds.length === 0) {
        const response: ApiResponse<{ totalRevenue: number }> = {
          success: true,
          code: 200,
          message: 'No courses provided',
          data: { totalRevenue: 0 },
          trace_id: traceId,
        };
        return res.status(200).json(response);
      }

      const aggregate = await this.prisma.order.aggregate({
        where: {
          courseId: { in: courseIds },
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
      logger.error({ err }, 'getRevenueAnalytics error');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Get('api/admin/revenue-analytics')
  @UseGuards(AdminGuard)
  async getAdminRevenueAnalytics(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const fromRaw = req.query.from as string | undefined;
    const toRaw = req.query.to as string | undefined;
    const from = fromRaw ? new Date(fromRaw) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = toRaw ? new Date(toRaw) : new Date();

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return apiError(res, 400, 'Invalid date range', traceId);
    }

    try {
      const [orderAgg, earningAgg, topCourses, topInstructors] = await Promise.all([
        this.prisma.order.aggregate({
          where: {
            status: 'COMPLETED',
            paidAt: { gte: from, lte: to },
          },
          _sum: { amount: true },
          _count: true,
        }),
        this.prisma.instructorEarning.aggregate({
          where: {
            createdAt: { gte: from, lte: to },
          },
          _sum: { netAmount: true, platformFee: true },
        }),
        this.prisma.order.groupBy({
          by: ['courseId'],
          where: {
            status: 'COMPLETED',
            paidAt: { gte: from, lte: to },
          },
          _sum: { amount: true },
          _count: { _all: true },
          orderBy: { _sum: { amount: 'desc' } },
          take: 5,
        }),
        this.prisma.order.groupBy({
          by: ['instructorId'],
          where: {
            status: 'COMPLETED',
            paidAt: { gte: from, lte: to },
          },
          _sum: { amount: true },
          _count: { _all: true },
          orderBy: { _sum: { amount: 'desc' } },
          take: 5,
        }),
      ]);

      const response: ApiResponse<{
        from: string;
        to: string;
        grossRevenue: number;
        platformFeeRevenue: number;
        instructorNetRevenue: number;
        totalCompletedOrders: number;
        topCourses: Array<{ courseId: string; grossRevenue: number; completedOrders: number }>;
        topInstructors: Array<{ instructorId: string; grossRevenue: number; completedOrders: number }>;
      }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: {
          from: from.toISOString(),
          to: to.toISOString(),
          grossRevenue: Number(orderAgg._sum.amount ?? 0),
          platformFeeRevenue: Number(earningAgg._sum.platformFee ?? 0),
          instructorNetRevenue: Number(earningAgg._sum.netAmount ?? 0),
          totalCompletedOrders: orderAgg._count ?? 0,
          topCourses: topCourses.map((item) => ({
            courseId: item.courseId,
            grossRevenue: Number(item._sum.amount ?? 0),
            completedOrders: item._count._all,
          })),
          topInstructors: topInstructors.map((item) => ({
            instructorId: item.instructorId,
            grossRevenue: Number(item._sum.amount ?? 0),
            completedOrders: item._count._all,
          })),
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err }, 'getAdminRevenueAnalytics error');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Get('api/admin/orders')
  @UseGuards(AdminGuard)
  async getAdminOrders(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
    const status = req.query.status as string | undefined;
    const userId = req.query.userId as string | undefined;
    const skip = (page - 1) * limit;

    try {
      const where: Record<string, unknown> = {};
      if (status && ['PENDING', 'COMPLETED', 'FAILED', 'EXPIRED', 'REFUNDED'].includes(status)) {
        where.status = status;
      }
      if (userId) {
        where.userId = userId;
      }

      const [orders, total] = await Promise.all([
        this.prisma.order.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          select: {
            id: true,
            userId: true,
            courseId: true,
            courseVersionId: true,
            courseTitle: true,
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
        this.prisma.order.count({ where }),
      ]);

      const response: ApiResponse<{
        orders: OrderDto[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: {
          orders: orders.map((o) => toDto(o as PaymentOrderRecord)),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      logger.error({ err }, 'getAdminOrders error');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }

  @Post('api/admin/orders/:orderId/refund')
  @UseGuards(AdminGuard)
  async refundOrderAdmin(
    @Param('orderId') orderId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = ((req as any).user?.userId as string) || (req.headers['x-user-id'] as string) || (res.locals.userId as string) || 'admin';
    const { refundReason, externalRefundReference } = (req.body ?? {}) as {
      refundReason?: string;
      externalRefundReference?: string;
    };

    if (!refundReason || refundReason.trim().length < 5) {
      return apiError(res, 400, 'A refund reason of at least 5 characters is required', traceId);
    }

    try {
      const transition = await this.prisma.$transaction(async (tx) => {
        await lockOrderForEventAppend(tx, orderId);
        const order = await tx.order.findUnique({ where: { id: orderId } });
        if (!order) return { kind: 'NOT_FOUND' as const };
        if (order.status === 'REFUNDED') return { kind: 'ALREADY_REFUNDED' as const, order };
        if (order.status !== 'COMPLETED') return { kind: 'INVALID_STATUS' as const, status: order.status };
        if (!order.courseVersionId) return { kind: 'MISSING_VERSION' as const };

        const earning = await tx.instructorEarning.findUnique({
          where: { orderId },
          select: {
            status: true,
            payoutAllocation: { select: { payout: { select: { status: true } } } },
          },
        });
        const payoutStatus = earning?.payoutAllocation?.payout.status;
        if (payoutStatus === 'PENDING' || payoutStatus === 'APPROVED') {
          return { kind: 'PAYOUT_PENDING' as const };
        }

        const refundedAt = new Date().toISOString();
        await appendOrderEvents(tx, orderId, [
          {
            eventType: ORDER_EVENT_TYPES.ORDER_REFUNDED,
            payload: {
              orderId,
              adminId,
              refundReason: refundReason.trim(),
              externalRefundReference: externalRefundReference?.trim() || null,
              refundedAt,
              earningStatusBeforeRefund: earning?.status ?? null,
            },
            metadata: { traceId, actorRole: 'ADMIN' },
          },
        ]);

        // Preserve already paid earning history; only unreleased balances reverse.
        if (earning && earning.status !== 'WITHDRAWN' && earning.status !== 'REFUNDED') {
          await tx.instructorEarning.updateMany({
            where: { orderId, status: { in: ['PENDING', 'AVAILABLE'] } },
            data: { status: 'REFUNDED' },
          });
        }

        const refunded = await tx.order.update({
          where: { id: orderId },
          data: { status: 'REFUNDED' },
        });
        await enqueuePaymentRefundedOutbox(tx, {
          order_id: refunded.id,
          user_id: refunded.userId,
          course_id: refunded.courseId,
          course_version_id: order.courseVersionId,
          refund_reason: refundReason.trim(),
          external_refund_reference: externalRefundReference?.trim() || null,
          refunded_at: refundedAt,
        }, traceId);
        return { kind: 'REFUNDED' as const, order: refunded };
      });

      if (transition.kind === 'NOT_FOUND') {
        return apiError(res, 404, 'Order not found', traceId);
      }
      if (transition.kind === 'ALREADY_REFUNDED') {
        return res.status(200).json({
          success: true,
          code: 200,
          message: 'Order already refunded',
          data: toDto(transition.order as PaymentOrderRecord),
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
      const updated = transition.order;

      logger.info({ orderId, adminId, traceId }, 'Admin refunded order and reconciled earning state');

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Order refunded successfully',
        data: toDto(updated as PaymentOrderRecord),
        trace_id: traceId,
      });
    } catch (err) {
      logger.error({ err, orderId, traceId }, 'refundOrderAdmin error');
      return apiError(res, 500, 'Internal server error', traceId);
    }
  }
}
