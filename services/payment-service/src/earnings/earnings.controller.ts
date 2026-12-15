import { payoutProfileVersion } from '../lib/payout-profile.js';
import { Controller, Get, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { z } from 'zod';
import { AuthGuard, CreatorGuard } from '@lms/nestjs-common';
import { checkCreatorMutationEligibility } from '../lib/auth-client.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { summarizeCreatorEarnings } from './earnings-summary.js';
import { classifyOrderSources, payoutMode } from '../lib/payout-source.js';
import { expireOverduePendingOrders, expirePendingOrdersById } from '../lib/order-expiry.js';
import type { Prisma } from '../generated/prisma/index.js';

interface CreatorEarningStatement {
  id: string;
  orderId: string;
  courseId: string | null;
  creatorPathId: string | null;
  courseTitle: string | null;
  orderAmount: number | null;
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  revenueSharePct: number;
  platformFeePct: number;
  status: string;
  orderStatus: string | null;
  payoutStatus: string | null;
  payoutAllocationAmount: number | null;
  reservedAmount: number;
  withdrawnAmount: number;
  sourceMode: 'test' | 'live' | null;
  availableAt: Date | null;
  createdAt: Date;
}

function safeApiErrorMessage(code: number): string {
  if (code === 400) return 'Thông tin yêu cầu chưa hợp lệ. Hãy kiểm tra lại rồi thử lại.';
  if (code === 401) return 'Phiên đăng nhập không còn hợp lệ. Hãy đăng nhập lại.';
  if (code === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  if (code === 404) return 'Không tìm thấy dữ liệu yêu cầu.';
  if (code === 409) return 'Trạng thái vừa thay đổi hoặc chưa đủ điều kiện. Hãy tải lại rồi thử lại.';
  if (code === 503) return 'Thông tin doanh thu tạm thời chưa khả dụng. Hãy thử lại sau.';
  return 'Chưa xử lý được yêu cầu. Hãy thử lại sau.';
}

function apiError(res: Response, code: number, _message: string, traceId: string): Response {
  return res.status(code).json({ success: false, code, message: safeApiErrorMessage(code), data: null, trace_id: traceId } as ApiResponse<null>);
}

const payoutProfileSchema = z.object({
  bankAccount: z.string().trim().regex(/^[0-9]{8,20}$/, 'Số tài khoản chỉ gồm 8-20 chữ số'),
  bankName: z.string().trim().min(2, 'Tên ngân hàng là bắt buộc'),
  accountHolder: z.string().trim().min(2, 'Tên chủ tài khoản là bắt buộc'),
});

const creatorOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['PENDING', 'COMPLETED', 'FAILED', 'EXPIRED', 'REFUNDED']).optional(),
  productType: z.enum(['COURSE', 'CREATOR_PATH']).optional(),
  q: z.string().trim().max(200).optional(),
  days: z.coerce.number().int().refine((value) => [7, 30, 90].includes(value)).optional(),
}).strict();

function maskBankAccount(value: string): string {
  if (value.length <= 4) return '*'.repeat(value.length);
  const suffix = value.slice(-4);
  return `${'*'.repeat(Math.max(0, value.length - 4))}${suffix}`;
}

function publicProfile(instructorId: string, profile: Parameters<typeof payoutProfileVersion>[1] & { bankAccountMasked: string }) {
  const { bankName, bankAccountMasked, accountHolder, updatedAt } = profile;
  return { bankName, bankAccountMasked, accountHolder, updatedAt, profileVersion: payoutProfileVersion(instructorId, profile) };
}

@Controller('api/instructor')
@UseGuards(AuthGuard, CreatorGuard, ActiveAccountGuard)
export class EarningsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('orders')
  async getCreatorOrders(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const parsed = creatorOrdersQuerySchema.safeParse(req.query ?? {});
    if (!parsed.success) return apiError(res, 400, '', traceId);
    const { page, limit, status, productType, q, days } = parsed.data;
    const where: Prisma.OrderWhereInput = {
      instructorId: res.locals.userId as string,
      ...(status ? { status } : {}),
      ...(productType ? { productType } : {}),
      ...(q ? { OR: [{ productTitle: { contains: q, mode: 'insensitive' } }, { courseTitle: { contains: q, mode: 'insensitive' } }] } : {}),
      ...(days ? { createdAt: { gte: new Date(Date.now() - days * 24 * 60 * 60 * 1000) } } : {}),
    };
    try {
      const now = new Date();
      await expireOverduePendingOrders(this.prisma, traceId, now, { instructorId: res.locals.userId as string });
      const loadOrders = () => Promise.all([
        this.prisma.order.groupBy({
          by: ['status'],
          where,
          _count: { _all: true },
          _sum: { amount: true },
        }),
        this.prisma.order.findMany({
          where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit,
          select: { id: true, productType: true, productTitle: true, courseTitle: true, amount: true, currency: true, status: true, createdAt: true, paidAt: true, expiresAt: true },
        }),
      ] as const);
      let [orderGroups, orders] = await loadOrders();
      const overdueIds = orders
        .filter((order) => order.status === 'PENDING' && order.expiresAt && order.expiresAt.getTime() <= now.getTime())
        .map((order) => order.id);
      if (overdueIds.length > 0) {
        await expirePendingOrdersById(this.prisma, overdueIds, traceId, now);
        [orderGroups, orders] = await loadOrders();
      }
      const completedGroup = orderGroups.find(group => group.status === 'COMPLETED');
      const pendingGroup = orderGroups.find(group => group.status === 'PENDING');
      const summary = {
        totalOrders: orderGroups.reduce((total, group) => total + group._count._all, 0),
        completedOrders: completedGroup?._count._all ?? 0,
        pendingOrders: pendingGroup?._count._all ?? 0,
        completedAmount: completedGroup?._sum.amount?.toNumber() ?? 0,
      };
      return res.status(200).json({ success: true, code: 200, message: 'Đã tải đơn bán của bạn.', trace_id: traceId, data: {
        items: orders.map(order => ({ id: order.id, productType: order.productType, productTitle: order.productTitle || order.courseTitle || 'Nội dung đã mua', amount: order.amount.toNumber(), currency: order.currency, status: order.status, createdAt: order.createdAt.toISOString(), paidAt: order.paidAt?.toISOString() ?? null })),
        total: summary.totalOrders, page, limit, hasMore: page * limit < summary.totalOrders, summary,
      } });
    } catch {
      return apiError(res, 503, '', traceId);
    }
  }

  private async listCreatorEarnings(instructorId: string): Promise<CreatorEarningStatement[]> {
    const earnings = await this.prisma.instructorEarning.findMany({
      where: { instructorId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderId: true,
        courseId: true,
        creatorPathId: true,
        grossAmount: true,
        platformFee: true,
        netAmount: true,
        revenueSharePct: true,
        platformFeePct: true,
        status: true,
        createdAt: true,
        payoutAllocations: {
          orderBy: { createdAt: 'desc' },
          select: {
            amount: true,
            status: true,
            payout: { select: { status: true } },
          },
        },
        availableAt: true,
      },
    });
    const orders = await this.prisma.order.findMany({
      where: { instructorId, id: { in: earnings.map((earning) => earning.orderId) } },
      select: { id: true, status: true, amount: true, courseTitle: true, productTitle: true },
    });
    const orderById = new Map(orders.map((order) => [order.id, order]));
    const sourceByOrder = await classifyOrderSources(this.prisma, earnings.map((earning) => earning.orderId));

    return earnings.map((earning) => {
      const order = orderById.get(earning.orderId);
      const reservedAmount = earning.payoutAllocations
        .filter((allocation) => allocation.status === 'RESERVED')
        .reduce((sum, allocation) => sum + allocation.amount.toNumber(), 0);
      const withdrawnAmount = earning.payoutAllocations
        .filter((allocation) => allocation.status === 'SETTLED')
        .reduce((sum, allocation) => sum + allocation.amount.toNumber(), 0);
      const latestPayoutStatus = earning.payoutAllocations[0]?.payout.status ?? null;
      return {
        id: earning.id,
        orderId: earning.orderId,
        courseId: earning.courseId,
        creatorPathId: earning.creatorPathId,
        courseTitle: order?.courseTitle ?? order?.productTitle ?? null,
        orderAmount: order?.amount.toNumber() ?? null,
        grossAmount: earning.grossAmount.toNumber(),
        platformFee: earning.platformFee.toNumber(),
        netAmount: earning.netAmount.toNumber(),
        revenueSharePct: earning.revenueSharePct.toNumber(),
        platformFeePct: earning.platformFeePct.toNumber(),
        status: earning.status,
        orderStatus: order?.status ?? null,
        payoutStatus: latestPayoutStatus,
        payoutAllocationAmount: reservedAmount + withdrawnAmount,
        reservedAmount,
        withdrawnAmount,
        sourceMode: sourceByOrder.get(earning.orderId) ?? null,
        availableAt: earning.availableAt,
        createdAt: earning.createdAt,
      };
    });
  }

  @Get('earnings')
  async getInstructorEarnings(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const instructorId = res.locals.userId as string;

    try {
      const earnings = await this.listCreatorEarnings(instructorId);

      const response: ApiResponse<Omit<CreatorEarningStatement, 'sourceMode'>[]> = {
        success: true,
        code: 200,
        message: 'Đã tải thông tin doanh thu.',
        data: earnings.map(({ sourceMode: _sourceMode, ...statement }) => statement),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return apiError(res, 500, 'Server error', traceId);
    }
  }

  @Get('payout-profile')
  async getInstructorPayoutProfile(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const instructorId = res.locals.userId as string;

    try {
      const profile = await this.prisma.instructorPayoutProfile.findUnique({
        where: { instructorId },
        select: {
          bankName: true,
          bankAccount: true,
          bankAccountMasked: true,
          accountHolder: true,
          updatedAt: true,
        },
      });

      const response: ApiResponse<ReturnType<typeof publicProfile> | null> = {
        success: true,
        code: 200,
        message: 'Đã tải thông tin nhận thanh toán.',
        data: profile ? publicProfile(instructorId, profile) : null,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      return apiError(res, 500, 'Server error', traceId);
    }
  }

  @Put('payout-profile')
  async upsertInstructorPayoutProfile(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const instructorId = res.locals.userId as string;
    const parsed = payoutProfileSchema.safeParse(req.body);

    if (!parsed.success) {
      return apiError(res, 400, parsed.error.issues[0]?.message || 'Invalid payload', traceId);
    }

    const eligibility = await checkCreatorMutationEligibility(
      instructorId,
      res.locals.userRole as string | undefined,
      traceId,
    );
    if (!eligibility.allowed) return apiError(res, eligibility.statusCode, eligibility.message, traceId);

    const normalizedAccount = parsed.data.bankAccount.replace(/\s+/g, '');
    const masked = maskBankAccount(normalizedAccount);

    try {
      const profile = await this.prisma.instructorPayoutProfile.upsert({
        where: { instructorId },
        create: {
          instructorId,
          bankName: parsed.data.bankName.trim(),
          bankAccount: normalizedAccount,
          bankAccountMasked: masked,
          accountHolder: parsed.data.accountHolder.trim(),
        },
        update: {
          bankName: parsed.data.bankName.trim(),
          bankAccount: normalizedAccount,
          bankAccountMasked: masked,
          accountHolder: parsed.data.accountHolder.trim(),
        },
        select: {
          bankName: true,
          bankAccount: true,
          bankAccountMasked: true,
          accountHolder: true,
          updatedAt: true,
        },
      });

      const response: ApiResponse<ReturnType<typeof publicProfile>> = {
        success: true,
        code: 200,
        message: 'Đã lưu thông tin nhận thanh toán.',
        data: publicProfile(instructorId, profile),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch {
      return apiError(res, 500, 'Server error', traceId);
    }
  }

  @Get('earnings/summary')
  async getInstructorEarningsSummary(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const instructorId = res.locals.userId as string;

    try {
      const earnings = await this.listCreatorEarnings(instructorId);
      const summary = summarizeCreatorEarnings(earnings, payoutMode());
      const response: ApiResponse<typeof summary> = {
        success: true,
        code: 200,
        message: 'Đã tải số dư doanh thu.',
        data: summary,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return apiError(res, 500, 'Server error', traceId);
    }
  }
}
