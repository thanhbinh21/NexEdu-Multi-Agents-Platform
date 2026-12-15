import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, readHeaderValue } from '@lms/nestjs-common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

const querySchema = z.object({
  tab: z.enum(['inflow', 'payout', 'earning']).default('inflow'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(160).optional(),
  currency: z.string().trim().length(3).optional(),
  status: z.string().trim().max(40).optional(),
  verification: z.enum(['ALL', 'PROVIDER_VERIFIED', 'MANUAL_RECORDED', 'UNVERIFIED']).optional(),
});

const TAB_STATUSES: Record<'inflow' | 'payout' | 'earning', readonly string[]> = {
  inflow: ['PENDING', 'COMPLETED', 'FAILED', 'EXPIRED', 'REFUNDED'],
  payout: ['PENDING', 'APPROVED', 'REJECTED', 'PAID'],
  earning: ['HELD', 'PENDING', 'AVAILABLE', 'WITHDRAWN', 'REFUNDED'],
};

type StatusGroupRow = {
  status: string;
  _count: { _all: number };
  _sum: { amount?: unknown; netAmount?: unknown };
};

function buildStatusBreakdown(groups: StatusGroupRow[], amountField: 'amount' | 'netAmount' = 'amount') {
  const breakdown: Record<string, { count: number; totalAmountDecimal: string; totalAmountMinor: string }> = {};
  for (const group of groups) {
    const dec = decimalToString(group._sum[amountField] ?? 0);
    breakdown[group.status] = {
      count: group._count._all,
      totalAmountDecimal: dec,
      totalAmountMinor: toMinorUnits(dec, 'VND'),
    };
  }
  return breakdown;
}

function decimalToString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (value && typeof (value as { toString?: () => string }).toString === 'function') {
    return (value as { toString: () => string }).toString();
  }
  return '0';
}

function toMinorUnits(value: unknown, currency = 'VND'): string {
  const raw = decimalToString(value).trim();
  const scale = currency.toUpperCase() === 'VND' ? 0 : 2;
  const neg = raw.startsWith('-');
  const clean = neg ? raw.slice(1) : raw;
  const [intPart = '0', fracPart = ''] = clean.split('.');
  const paddedFrac = (fracPart + '0'.repeat(scale)).slice(0, scale);
  const digits = `${intPart}${paddedFrac}`.replace(/^0+(?=\d)/, '') || '0';
  return `${neg && digits !== '0' ? '-' : ''}${digits}`;
}

function sumDecimalsByCurrency(
  rows: Array<{ currency?: string | null; amountDecimal: string }>,
): Record<string, string> {
  const totals = new Map<string, bigint>();
  for (const row of rows) {
    const cur = (row.currency || 'VND').toUpperCase();
    const minor = BigInt(toMinorUnits(row.amountDecimal, cur));
    totals.set(cur, (totals.get(cur) ?? 0n) + minor);
  }
  const out: Record<string, string> = {};
  for (const [cur, val] of totals.entries()) {
    out[cur] = val.toString();
  }
  return out;
}

@Controller('api/admin/transactions')
@UseGuards(AdminGuard, ActiveAccountGuard)
export class AdminTransactionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Tham số truy vấn sổ phát sinh chưa hợp lệ.',
        data: null,
        trace_id: traceId,
      });
    }

    const { tab, page, limit, search, currency, status: rawStatus, verification } = parsed.data;
    const normalizedStatus = rawStatus && rawStatus.toUpperCase() !== 'ALL' ? rawStatus.toUpperCase() : undefined;
    if (normalizedStatus && !TAB_STATUSES[tab].includes(normalizedStatus)) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: 'Bộ lọc trạng thái không hợp lệ cho phân mục này.',
        data: null,
        trace_id: traceId,
      });
    }

    const skip = (page - 1) * limit;
    const asOf = new Date().toISOString();
    const emptyResponse = (message: string) => res.status(200).json({
      success: true,
      code: 200,
      message,
      data: {
        tab,
        asOf,
        items: [],
        pagination: { page, limit, total: 0, totalPages: 1 },
        summary: {
          totalCount: 0,
          totalsByCurrency: {},
          totalAmount: 0,
          currency: currency?.toUpperCase() || 'VND',
          statusFilter: normalizedStatus ?? 'ALL',
          statusBreakdown: {},
          mixedStatuses: false,
        },
      },
      trace_id: traceId,
    });

    try {
      if (tab === 'inflow') {
        if (verification === 'MANUAL_RECORDED') {
          return emptyResponse('Đã tải sổ tiền vào đã xác nhận.');
        }
        const where: Record<string, unknown> = { status: normalizedStatus ?? 'COMPLETED' };
        if (currency) where.currency = currency.toUpperCase();
        if (verification === 'PROVIDER_VERIFIED') where.providerTransactionId = { not: null };
        else if (verification === 'UNVERIFIED') where.providerTransactionId = null;
        if (search) {
          where.OR = [
            { id: { contains: search, mode: 'insensitive' } },
            { userId: { contains: search, mode: 'insensitive' } },
            { paymentCode: { contains: search, mode: 'insensitive' } },
            { providerTransactionId: { contains: search, mode: 'insensitive' } },
          ];
        }
        const [rows, total, currencyGroups, statusGroups] = await Promise.all([
          this.prisma.order.findMany({
            where,
            orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
            skip,
            take: limit,
            select: {
              id: true,
              userId: true,
              amount: true,
              currency: true,
              status: true,
              paymentMethod: true,
              paymentCode: true,
              providerTransactionId: true,
              paidAt: true,
              createdAt: true,
            },
          }),
          this.prisma.order.count({ where }),
          this.prisma.order.groupBy({
            by: ['currency'],
            where,
            _sum: { amount: true },
            _count: { _all: true },
          }),
          typeof this.prisma.order.groupBy === 'function'
            ? this.prisma.order.groupBy({
                by: ['status'],
                where,
                _sum: { amount: true },
                _count: { _all: true },
              })
            : Promise.resolve([]),
        ]);

        const items = rows.map((row) => {
          const amountDecimal = decimalToString(row.amount);
          const providerVerified = Boolean(row.providerTransactionId);
          return {
            ...row,
            amount: Number(amountDecimal),
            amountDecimal,
            amountMinor: toMinorUnits(amountDecimal, row.currency),
            providerVerified,
            verificationStatus: providerVerified ? 'PROVIDER_VERIFIED' : 'UNVERIFIED',
            basis: 'PAID_AT_VERIFIED_SETTLEMENT',
          };
        });

        const totalsByCurrency: Record<string, { totalAmountDecimal: string; totalAmountMinor: string; count: number }> = {};
        for (const group of currencyGroups) {
          const dec = decimalToString(group._sum.amount ?? 0);
          totalsByCurrency[group.currency] = {
            totalAmountDecimal: dec,
            totalAmountMinor: toMinorUnits(dec, group.currency),
            count: group._count._all,
          };
        }
        const statusBreakdown = buildStatusBreakdown(statusGroups as unknown as StatusGroupRow[]);

        return res.status(200).json({
          success: true,
          code: 200,
          message: 'Đã tải sổ tiền vào đã xác nhận.',
          data: {
            tab,
            asOf,
            items,
            pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
            summary: {
              totalCount: total,
              totalsByCurrency,
              totalAmount: Number(totalsByCurrency.VND?.totalAmountDecimal ?? Object.values(totalsByCurrency)[0]?.totalAmountDecimal ?? '0'),
              currency: currency?.toUpperCase() || Object.keys(totalsByCurrency)[0] || 'VND',
              statusFilter: normalizedStatus ?? 'COMPLETED',
              statusBreakdown,
              mixedStatuses: !normalizedStatus && Object.keys(statusBreakdown).length > 1,
            },
          },
          trace_id: traceId,
        });
      }

      if (tab === 'payout') {
        if ((currency && currency.toUpperCase() !== 'VND') || verification === 'PROVIDER_VERIFIED') {
          return emptyResponse('Đã tải sổ chi trả Creator.');
        }
        // Simulation history stays in payouts, outside the bank disbursement ledger.
        const where: Record<string, unknown> = {
          destinationSnapshot: { path: ['settlement', 'simulation'], equals: Prisma.AnyNull },
        };
        if (normalizedStatus) where.status = normalizedStatus;
        if (verification === 'MANUAL_RECORDED') {
          where.AND = [{ OR: [{ status: 'PAID' }, { settlementReference: { not: null } }] }];
        } else if (verification === 'UNVERIFIED') {
          where.AND = [{ status: { not: 'PAID' }, settlementReference: null }];
        }
        if (search) {
          where.OR = [
            { id: { contains: search, mode: 'insensitive' } },
            { instructorId: { contains: search, mode: 'insensitive' } },
            { settlementReference: { contains: search, mode: 'insensitive' } },
          ];
        }
        const [rows, total, agg, statusGroups] = await Promise.all([
          this.prisma.payout.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take: limit,
            select: {
              id: true,
              instructorId: true,
              amount: true,
              bankAccountMasked: true,
              status: true,
              settlementReference: true,
              attemptCount: true,
              transferStartedAt: true,
              settledAt: true,
              createdAt: true,
            },
          }),
          this.prisma.payout.count({ where }),
          this.prisma.payout.aggregate({ where, _sum: { amount: true } }),
          typeof this.prisma.payout.groupBy === 'function'
            ? this.prisma.payout.groupBy({
                by: ['status'],
                where,
                _sum: { amount: true },
                _count: { _all: true },
              })
            : Promise.resolve([]),
        ]);

        const items = rows.map((row) => {
          const amountDecimal = decimalToString(row.amount);
          return {
            ...row,
            currency: 'VND',
            amount: Number(amountDecimal),
            amountDecimal,
            amountMinor: toMinorUnits(amountDecimal, 'VND'),
            providerVerified: false,
            verificationStatus: row.status === 'PAID' || row.settlementReference ? 'MANUAL_RECORDED' : 'UNVERIFIED',
          };
        });
        const totalDecimal = decimalToString(agg._sum.amount ?? 0);
        const statusBreakdown = buildStatusBreakdown(statusGroups as unknown as StatusGroupRow[]);

        return res.status(200).json({
          success: true,
          code: 200,
          message: 'Đã tải sổ chi trả Creator.',
          data: {
            tab,
            asOf,
            items,
            pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
            summary: {
              totalCount: total,
              totalsByCurrency: { VND: { totalAmountDecimal: totalDecimal, totalAmountMinor: toMinorUnits(totalDecimal, 'VND'), count: total } },
              totalAmount: Number(totalDecimal),
              currency: 'VND',
              statusFilter: normalizedStatus ?? 'ALL',
              statusBreakdown,
              mixedStatuses: !normalizedStatus && Object.keys(statusBreakdown).length > 1,
            },
          },
          trace_id: traceId,
        });
      }

      if (currency && currency.toUpperCase() !== 'VND') {
        return emptyResponse('Đã tải sổ nghĩa vụ Creator.');
      }
      const where: Record<string, unknown> = {};
      if (normalizedStatus) where.status = normalizedStatus;
      if (search) {
        where.OR = [
          { id: { contains: search, mode: 'insensitive' } },
          { orderId: { contains: search, mode: 'insensitive' } },
          { instructorId: { contains: search, mode: 'insensitive' } },
        ];
      }
      const [rows, total, agg, statusGroups] = await Promise.all([
        this.prisma.instructorEarning.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip,
          take: limit,
          select: {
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
            availableAt: true,
            createdAt: true,
          },
        }),
        this.prisma.instructorEarning.count({ where }),
        this.prisma.instructorEarning.aggregate({ where, _sum: { netAmount: true } }),
        typeof this.prisma.instructorEarning.groupBy === 'function'
          ? this.prisma.instructorEarning.groupBy({
              by: ['status'],
              where,
              _sum: { netAmount: true },
              _count: { _all: true },
            })
          : Promise.resolve([]),
      ]);

      const items = rows.map((row) => {
        const grossDecimal = decimalToString(row.grossAmount);
        const feeDecimal = decimalToString(row.platformFee);
        const netDecimal = decimalToString(row.netAmount);
        return {
          ...row,
          currency: 'VND',
          amount: Number(netDecimal),
          amountDecimal: netDecimal,
          amountMinor: toMinorUnits(netDecimal, 'VND'),
          grossAmount: Number(grossDecimal),
          grossAmountDecimal: grossDecimal,
          platformFee: Number(feeDecimal),
          platformFeeDecimal: feeDecimal,
          netAmount: Number(netDecimal),
          netAmountDecimal: netDecimal,
          netAmountMinor: toMinorUnits(netDecimal, 'VND'),
          revenueSharePct: Number(row.revenueSharePct),
          platformFeePct: Number(row.platformFeePct),
        };
      });
      const totalNetDecimal = decimalToString(agg._sum.netAmount ?? 0);
      const statusBreakdown = buildStatusBreakdown(statusGroups as unknown as StatusGroupRow[], 'netAmount');

      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải sổ nghĩa vụ Creator.',
        data: {
          tab,
          asOf,
          items,
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
          summary: {
            totalCount: total,
            totalsByCurrency: { VND: { totalAmountDecimal: totalNetDecimal, totalAmountMinor: toMinorUnits(totalNetDecimal, 'VND'), count: total } },
            totalAmount: Number(totalNetDecimal),
            currency: 'VND',
            statusFilter: normalizedStatus ?? 'ALL',
            statusBreakdown,
            mixedStatuses: !normalizedStatus && Object.keys(statusBreakdown).length > 1,
            pageNetMinorSum: sumDecimalsByCurrency(items.map((i) => ({ currency: 'VND', amountDecimal: i.netAmountDecimal }))).VND ?? '0',
          },
        },
        trace_id: traceId,
      });
    } catch {
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa thể tải sổ phát sinh tài chính. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      });
    }
  }
}
