import { Controller, Get, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { z } from 'zod';
import { AuthGuard, CreatorGuard } from '@lms/nestjs-common';
import { checkCreatorMutationEligibility } from '../lib/auth-client.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { summarizeCreatorEarnings } from './earnings-summary.js';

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
  createdAt: Date;
}

function apiError(res: Response, code: number, message: string, traceId: string): Response {
  return res.status(code).json({ success: false, code, message, data: null, trace_id: traceId } as ApiResponse<null>);
}

const payoutProfileSchema = z.object({
  bankAccount: z.string().trim().regex(/^[0-9]{8,20}$/, 'Số tài khoản chỉ gồm 8-20 chữ số'),
  bankName: z.string().trim().min(2, 'Tên ngân hàng là bắt buộc'),
  accountHolder: z.string().trim().min(2, 'Tên chủ tài khoản là bắt buộc'),
});

function maskBankAccount(value: string): string {
  if (value.length <= 4) return '*'.repeat(value.length);
  const suffix = value.slice(-4);
  return `${'*'.repeat(Math.max(0, value.length - 4))}${suffix}`;
}

@Controller('api/instructor')
@UseGuards(AuthGuard, CreatorGuard, ActiveAccountGuard)
export class EarningsController {
  constructor(private readonly prisma: PrismaService) {}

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
        payoutAllocation: {
          select: {
            amount: true,
            payout: { select: { status: true } },
          },
        },
      },
    });
    const orders = await this.prisma.order.findMany({
      where: { instructorId, id: { in: earnings.map((earning) => earning.orderId) } },
      select: { id: true, status: true, amount: true, courseTitle: true, productTitle: true },
    });
    const orderById = new Map(orders.map((order) => [order.id, order]));

    return earnings.map((earning) => {
      const order = orderById.get(earning.orderId);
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
        payoutStatus: earning.payoutAllocation?.payout.status ?? null,
        payoutAllocationAmount: earning.payoutAllocation?.amount.toNumber() ?? null,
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

      const response: ApiResponse<
        CreatorEarningStatement[]
      > = {
        success: true,
        code: 200,
        message: 'Earnings fetched',
        data: earnings,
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
          bankAccountMasked: true,
          accountHolder: true,
          updatedAt: true,
        },
      });

      const response: ApiResponse<{
        bankName: string;
        bankAccountMasked: string;
        accountHolder: string;
        updatedAt: Date;
      } | null> = {
        success: true,
        code: 200,
        message: 'Payout profile fetched',
        data: profile,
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
          bankAccountMasked: true,
          accountHolder: true,
          updatedAt: true,
        },
      });

      const response: ApiResponse<typeof profile> = {
        success: true,
        code: 200,
        message: 'Payout profile saved',
        data: profile,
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
      const summary = summarizeCreatorEarnings(earnings);
      const response: ApiResponse<typeof summary> = {
        success: true,
        code: 200,
        message: 'Earnings summary fetched',
        data: summary,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return apiError(res, 500, 'Server error', traceId);
    }
  }
}
