import crypto from 'node:crypto';
import { Controller, Get, Post, Patch, Req, Res, UseGuards, Param } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { checkCreatorMutationEligibility, fetchAdminUsers, fetchUsersByIds } from '../lib/auth-client.js';
import { enqueuePaymentNotificationIntent } from '../lib/notification-outbox.js';
import { writeAuditLog } from '../lib/audit.js';
import { AdminGuard, AuthGuard, InstructorGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

const listPayoutsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'PAID']).optional(),
  instructorId: z.string().trim().optional(),
});

const updatePayoutSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  adminNote: z.string().trim().max(1000).optional(),
});

const settlePayoutSchema = z.object({
  settlementReference: z.string().trim().min(3).max(200),
});

const createPayoutSchema = z.object({
  amount: z.coerce.number().positive('Số tiền rút phải lớn hơn 0'),
});

function toAmount(value: { toNumber: () => number } | number) {
  return typeof value === 'number' ? value : value.toNumber();
}

function readHeaderValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] || '';
  }
  return value || '';
}

async function selectEarningsForAmount(
  client: { instructorEarning: any },
  instructorId: string,
  amount: number,
  status: 'AVAILABLE' | 'PENDING',
) {
  const earnings = await client.instructorEarning.findMany({
    where: { instructorId, status },
    orderBy: { createdAt: 'asc' },
    select: { id: true, netAmount: true },
  });

  const selected: Array<{ id: string; amount: number }> = [];
  let total = 0;
  for (const earning of earnings) {
    const nextAmount = toAmount(earning.netAmount);
    if (total + nextAmount > amount) continue;
    selected.push({ id: earning.id, amount: nextAmount });
    total += nextAmount;
    if (total === amount) break;
  }

  return { selected, total };
}

function mapPayout<T extends { amount: unknown }>(payout: T): Omit<T, 'amount'> & { amount: number } {
  return { ...payout, amount: toAmount(payout.amount as { toNumber: () => number } | number) };
}

@Controller()
export class PayoutController {
  constructor(private readonly prisma: PrismaService) {}

  private async getAvailableBalance(instructorId: string): Promise<number> {
    const available = await this.prisma.instructorEarning.aggregate({
      where: { instructorId, status: 'AVAILABLE' },
      _sum: { netAmount: true },
    });
    return available._sum.netAmount?.toNumber() ?? 0;
  }

  @Get('api/instructor/payouts/my')
  @UseGuards(AuthGuard, InstructorGuard, ActiveAccountGuard)
  async listMyPayouts(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const instructorId = res.locals.userId as string;

    try {
      const items = await this.prisma.payout.findMany({
        where: { instructorId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      const response: ApiResponse<Array<ReturnType<typeof mapPayout>>> = {
        success: true,
        code: 200,
        message: 'Payout requests fetched',
        data: items.map(mapPayout),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listMyPayouts');
    }
  }

  @Get('api/instructor/payout-capability')
  @UseGuards(AuthGuard, InstructorGuard, ActiveAccountGuard)
  async getPayoutCapability(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const response: ApiResponse<{ enabled: boolean }> = {
      success: true,
      code: 200,
      message: 'Payout capability fetched',
      data: { enabled: process.env.PAYOUT_CREATION_ENABLED === 'true' },
      trace_id: traceId,
    };
    return res.status(200).json(response);
  }

  @Post('api/instructor/payouts')
  @UseGuards(AuthGuard, InstructorGuard, ActiveAccountGuard)
  async createPayout(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const instructorId = res.locals.userId as string;

    if (process.env.PAYOUT_CREATION_ENABLED !== 'true') {
      const response: ApiResponse<null> = {
        success: false,
        code: 503,
        message: 'Payout creation is temporarily unavailable while settlement allocation is being verified',
        data: null,
        trace_id: traceId,
      };
      return res.status(503).json(response);
    }

    const eligibility = await checkCreatorMutationEligibility(
      instructorId,
      res.locals.userRole as string | undefined,
      traceId,
    );
    if (!eligibility.allowed) {
      const response: ApiResponse<null> = {
        success: false,
        code: eligibility.statusCode,
        message: eligibility.message,
        data: null,
        trace_id: traceId,
      };
      return res.status(eligibility.statusCode).json(response);
    }

    const parsed = createPayoutSchema.safeParse(req.body);

    if (!parsed.success) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: parsed.error.issues[0]?.message || 'Body invalid',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    try {
      const amount = Math.round(parsed.data.amount);
      const [profile, pending, availableBalance, policy] = await Promise.all([
        this.prisma.instructorPayoutProfile.findUnique({ where: { instructorId } }),
        this.prisma.payout.findFirst({ where: { instructorId, status: 'PENDING' } }),
        this.getAvailableBalance(instructorId),
        this.prisma.commercialPolicy?.findFirst
          ? this.prisma.commercialPolicy.findFirst({ where: { status: 'ACTIVE' }, orderBy: { effectiveFrom: 'desc' } })
          : Promise.resolve(null),
      ]);

      if (!profile) {
        const response: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'Vui lòng lưu thông tin nhận thanh toán trước khi rút tiền',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(response);
      }

      if (pending) {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Bạn đang có một yêu cầu rút tiền chờ xử lý',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      if (amount > availableBalance) {
        const response: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'Số tiền rút vượt quá số dư khả dụng',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(response);
      }

      const selected = await selectEarningsForAmount(this.prisma, instructorId, amount, 'AVAILABLE');
      if (selected.total !== amount || selected.selected.length === 0) {
        const response: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'Số tiền rút hiện tại cần khớp với các khoản thu nhập khả dụng',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(response);
      }

      const notificationAdmins = await fetchAdminUsers(traceId);
      const payout = await this.prisma.$transaction(async (tx) => {
        const reservation = await tx.instructorEarning.updateMany({
          where: { id: { in: selected.selected.map((earning) => earning.id) }, instructorId, status: 'AVAILABLE' },
          data: { status: 'PENDING' },
        });
        if (reservation.count !== selected.selected.length) {
          throw new Error('Payout earning reservation changed concurrently');
        }

        const created = await tx.payout.create({
          data: {
            instructorId,
            amount,
            bankAccountMasked: profile.bankAccountMasked,
            status: 'PENDING',
            policyVersion: policy?.version || null,
            destinationSnapshot: {
              bankName: profile.bankName,
              bankAccountMasked: profile.bankAccountMasked,
              accountHolder: profile.accountHolder,
            },
            allocations: {
              create: selected.selected.map((earning) => ({ earningId: earning.id, amount: earning.amount })),
            },
          },
        });
        await Promise.all(notificationAdmins.map((admin) => enqueuePaymentNotificationIntent(tx, {
          recipientUserId: admin.id,
          recipientRole: 'ADMIN',
          type: 'PAYOUT_UPDATED',
          title: 'Có yêu cầu rút tiền mới',
          body: 'Giảng viên vừa tạo yêu cầu rút tiền cần xử lý.',
          eventId: `payout-request:${created.id}:${admin.id}`,
          metadata: { payoutId: created.id, instructorId, amount, route: '/admin/payouts' },
          sourceResourceType: 'PAYOUT',
          sourceResourceId: created.id,
          traceId,
        })));
        await enqueuePaymentNotificationIntent(tx, {
          recipientUserId: instructorId,
          recipientRole: 'CREATOR',
          type: 'PAYOUT_UPDATED',
          title: 'Yêu cầu rút tiền đã được tiếp nhận',
          body: 'Yêu cầu rút tiền của bạn đã được ghi nhận và đang chờ Admin xử lý.',
          eventId: `payout-request:${created.id}:creator`,
          metadata: { payoutId: created.id, instructorId, amount, route: '/instructor/settings' },
          sourceResourceType: 'PAYOUT',
          sourceResourceId: created.id,
          traceId,
        });
        return created;
      });

      await writeAuditLog({
        actorId: instructorId,
        actorRole: 'INSTRUCTOR',
        action: 'PAYOUT_REQUEST_CREATED',
        resourceType: 'PAYOUT',
        resourceId: payout.id,
        targetLabel: instructorId,
        payload: { amount, selectedEarningIds: selected.selected.map((earning) => earning.id) },
        traceId,
      });

      const response: ApiResponse<ReturnType<typeof mapPayout>> = {
        success: true,
        code: 201,
        message: 'Payout request created',
        data: mapPayout(payout),
        trace_id: traceId,
      };
      return res.status(201).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'createPayout');
    }
  }

  @Get('api/admin/payouts')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async listPayouts(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const parsed = listPayoutsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: parsed.error.issues[0]?.message || 'Query invalid',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    try {
      const { page, limit, status, instructorId } = parsed.data;
      const where: Record<string, unknown> = {};
      if (status) where.status = status;
      if (instructorId) where.instructorId = instructorId;

      const [items, total] = await Promise.all([
        this.prisma.payout.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.payout.count({ where }),
      ]);

      const instructorMap = await fetchUsersByIds(items.map((item) => item.instructorId), traceId);

      type PayoutListItem = Omit<(typeof items)[number], 'amount'> & {
        amount: number;
        instructorName: string | null;
        instructorEmail: string | null;
      };

      const response: ApiResponse<{
        items: PayoutListItem[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }> = {
        success: true,
        code: 200,
        message: 'Payouts fetched',
        data: {
          items: items.map((item) => {
            const instructor = instructorMap[item.instructorId] || null;
            return {
              ...item,
              amount: toAmount(item.amount),
              instructorName: instructor?.name || null,
              instructorEmail: instructor?.email || null,
            };
          }),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
        trace_id: traceId,
      };

      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listPayouts');
    }
  }

  @Patch('api/admin/payouts/:id')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async updatePayout(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const parsed = updatePayoutSchema.safeParse(req.body);
    if (!parsed.success) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: parsed.error.issues[0]?.message || 'Body invalid',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    try {
      const existing = await this.prisma.payout.findUnique({ where: { id } });
      if (!existing) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Payout not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (existing.status === 'PAID' || existing.status === 'REJECTED') {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Payout is already finalized',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      if (parsed.data.status === 'REJECTED' && !parsed.data.adminNote) {
        const response: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'Cần nhập lý do khi từ chối yêu cầu rút tiền',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(response);
      }

      const nextStatus = parsed.data.status;
      const payout = await this.prisma.$transaction(async (tx) => {
        const shouldRelease = nextStatus === 'REJECTED';

        if (shouldRelease) {
          const allocations = await tx.payoutAllocation.findMany({
            where: { payoutId: id },
            select: { earningId: true, amount: true },
          });
          const allocationTotal = allocations.reduce((total, allocation) => total + toAmount(allocation.amount), 0);
          if (allocations.length === 0 || allocationTotal !== toAmount(existing.amount)) {
            throw new Error('Payout earning reservation is not consistent');
          }

          const transition = await tx.instructorEarning.updateMany({
            where: { id: { in: allocations.map((allocation) => allocation.earningId) }, instructorId: existing.instructorId, status: 'PENDING' },
            data: { status: 'AVAILABLE' },
          });
          if (transition.count !== allocations.length) {
            throw new Error('Payout earning transition changed concurrently');
          }
        }

        const updated = await tx.payout.update({
          where: { id },
          data: {
            status: nextStatus,
            adminNote: parsed.data.adminNote ?? existing.adminNote,
            processedAt: new Date(),
          },
        });
        await enqueuePaymentNotificationIntent(tx, {
          recipientUserId: updated.instructorId,
          recipientRole: 'CREATOR',
          type: 'PAYOUT_UPDATED',
          title: nextStatus === 'REJECTED' ? 'Yêu cầu rút tiền bị từ chối' : 'Yêu cầu rút tiền đã được duyệt',
          body: nextStatus === 'REJECTED'
            ? parsed.data.adminNote || 'Admin đã từ chối yêu cầu rút tiền của bạn.'
            : 'Yêu cầu rút tiền của bạn đã được duyệt và đang chờ thanh toán.',
          eventId: `payout-update:${updated.id}:${nextStatus}`,
          metadata: { payoutId: updated.id, status: nextStatus, route: '/instructor/settings' },
          sourceResourceType: 'PAYOUT',
          sourceResourceId: updated.id,
          traceId,
        });
        return updated;
      });

      await writeAuditLog({
        actorId: res.locals.userId as string,
        actorRole: 'ADMIN',
        action: `PAYOUT_${nextStatus}`,
        resourceType: 'PAYOUT',
        resourceId: payout.id,
        targetLabel: payout.instructorId,
        payload: { before: existing, after: payout },
        traceId,
      });

      const response: ApiResponse<ReturnType<typeof mapPayout>> = {
        success: true,
        code: 200,
        message: 'Payout updated',
        data: mapPayout(payout),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'updatePayout');
    }
  }

  @Post('api/admin/payouts/:id/settle')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async settlePayout(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const parsed = settlePayoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Settlement reference is required', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    if (process.env.PAYOUT_SETTLEMENT_ENABLED !== 'true' || process.env.PAYOUT_SANDBOX_APPROVED !== 'true') {
      return res.status(503).json({ success: false, code: 503, message: 'Payout settlement remains safe-off until sandbox evidence is approved', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }

    try {
      const adminId = res.locals.userId as string;
      const payout = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.payout.findUnique({ where: { id } });
        if (!existing) throw new Error('PAYOUT_NOT_FOUND');
        if (existing.status === 'PAID') return existing;
        if (existing.status !== 'APPROVED') throw new Error(`PAYOUT_${existing.status}`);
        const allocations = await tx.payoutAllocation.findMany({ where: { payoutId: id }, select: { earningId: true, amount: true } });
        const total = allocations.reduce((sum, allocation) => sum + toAmount(allocation.amount), 0);
        if (allocations.length === 0 || total !== toAmount(existing.amount)) throw new Error('PAYOUT_ALLOCATION_MISMATCH');
        const attemptNumber = existing.attemptCount + 1;
        await tx.payoutAttempt.create({
          data: {
            payoutId: id,
            attemptNumber,
            status: 'SETTLED',
            amount: existing.amount,
            destinationSnapshot: existing.destinationSnapshot || {},
            providerReference: parsed.data.settlementReference,
            actorId: adminId,
            settledAt: new Date(),
          },
        });
        const earningUpdate = await tx.instructorEarning.updateMany({ where: { id: { in: allocations.map((allocation) => allocation.earningId) }, instructorId: existing.instructorId, status: 'PENDING' }, data: { status: 'WITHDRAWN' } });
        if (earningUpdate.count !== allocations.length) throw new Error('PAYOUT_EARNING_STATE_MISMATCH');
        const settled = await tx.payout.update({ where: { id }, data: { status: 'PAID', settlementReference: parsed.data.settlementReference, settledAt: new Date(), processedAt: new Date(), attemptCount: attemptNumber } });
        await enqueuePaymentNotificationIntent(tx, {
          recipientUserId: settled.instructorId,
          recipientRole: 'CREATOR',
          type: 'PAYOUT_UPDATED',
          title: 'Yêu cầu rút tiền đã thanh toán',
          body: 'Khoản rút tiền của bạn đã được xác nhận settlement.',
          eventId: `payout-update:${settled.id}:PAID`,
          metadata: { payoutId: settled.id, status: 'PAID', route: '/instructor/settings' },
          sourceResourceType: 'PAYOUT',
          sourceResourceId: settled.id,
          traceId,
        });
        return settled;
      });
      await writeAuditLog({ actorId: res.locals.userId as string, actorRole: 'ADMIN', action: 'PAYOUT_SETTLED', resourceType: 'PAYOUT', resourceId: payout.id, targetLabel: payout.instructorId, payload: { settlementReference: parsed.data.settlementReference }, traceId });
      return res.status(200).json({ success: true, code: 200, message: 'Payout settlement confirmed', data: mapPayout(payout), trace_id: traceId } satisfies ApiResponse<any>);
    } catch (err) {
      const message = err instanceof Error && err.message === 'PAYOUT_NOT_FOUND' ? 'Payout not found' : 'Payout settlement failed or was not eligible';
      const code = message === 'Payout not found' ? 404 : 409;
      return res.status(code).json({ success: false, code, message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }
}
