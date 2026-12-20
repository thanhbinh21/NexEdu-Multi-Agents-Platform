import { payoutProfileVersion } from '../lib/payout-profile.js';
import { classifyOrderSources, payoutMode, payoutSource } from '../lib/payout-source.js';
import { findSandboxDebits, loadSePayConfig, verifyNoPayoutTransaction, verifySandboxDebit } from '../lib/sepay.js';
import crypto from 'node:crypto';
import { Controller, Get, Post, Patch, Req, Res, UseGuards, Param } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/index.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { checkCreatorMutationEligibility, fetchUsersByIds } from '../lib/auth-client.js';
import { enqueueFinanceNotificationOutbox } from '../lib/outbox.js';
import { TOPICS } from '@lms/kafka-client';
import { writeAuditLog } from '../lib/audit.js';
import { logger } from '@lms/logger';
import { AdminGuard, AuthGuard, CreatorGuard, consumeAdminReauthProof, hashEvidence, readRuntimeSystemConfig, verifyAdminCapability } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

const listPayoutsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'PAID']).optional(),
  instructorId: z.string().trim().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  toExclusive: z.enum(['true', 'false']).optional(),
  interval: z.enum(['hour', 'day', 'month']).default('month'),
}).superRefine((query, context) => {
  if (Boolean(query.from) !== Boolean(query.to)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Both range boundaries are required.' });
    return;
  }
  if (query.from && query.to && new Date(query.from).getTime() >= new Date(query.to).getTime()) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'The exclusive end must be after the start.' });
  }
});

const PAYOUT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'PAID'] as const;

interface PayoutAnalyticsRow {
  statusGrouped: number;
  bucketGrouped: number;
  status: string | null;
  bucketKey: string | null;
  requestCount: string;
  totalAmount: string;
  creatorCount: string;
}

function createPayoutAnalytics(rows: PayoutAnalyticsRow[]) {
  const statusTotals = Object.fromEntries(PAYOUT_STATUSES.map((status) => [status, { count: 0, amount: 0 }])) as Record<
    (typeof PAYOUT_STATUSES)[number],
    { count: number; amount: number }
  >;
  const series: Array<{ bucketKey: string; status: (typeof PAYOUT_STATUSES)[number]; count: number; amount: number }> = [];
  let totalRequests = 0;
  let totalAmount = 0;
  let uniqueCreators = 0;

  for (const row of rows) {
    const count = Number(row.requestCount);
    const amount = Number(row.totalAmount);
    if (row.statusGrouped === 1 && row.bucketGrouped === 1) {
      totalRequests = count;
      totalAmount = amount;
      uniqueCreators = Number(row.creatorCount);
    } else if (row.statusGrouped === 0 && row.bucketGrouped === 1 && row.status && row.status in statusTotals) {
      statusTotals[row.status as (typeof PAYOUT_STATUSES)[number]] = { count, amount };
    } else if (row.statusGrouped === 0 && row.bucketGrouped === 0 && row.status && row.bucketKey && row.status in statusTotals) {
      series.push({
        bucketKey: row.bucketKey,
        status: row.status as (typeof PAYOUT_STATUSES)[number],
        count,
        amount,
      });
    }
  }

  return { totalRequests, uniqueCreators, totalAmount, statusTotals, series };
}

const updatePayoutSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  adminNote: z.string().trim().max(1000).optional(),
  cancellation: z.object({
    attemptId: z.string().uuid(), neverSubmitted: z.literal(true), noDebitOrPending: z.literal(true),
    evidenceReference: z.string().trim().min(3).max(160), reauthToken: z.string().min(1).max(256).optional(),
  }).strict().optional(),
});

function transferMemo(attempt: { id: string; destinationSnapshot: Prisma.JsonValue }) {
  const hex = attempt.id.replaceAll('-', '');
  // Older transfers were already issued with the full hexadecimal UUID.
  const snapshot = attempt.destinationSnapshot;
  const compact = snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot) && snapshot.memoFormat === 'NX36';
  return 'NX' + (compact ? BigInt('0x' + hex).toString(36).padStart(25, '0') : hex).toUpperCase();
}

const settlementEvidence = {
  attemptId: z.string().uuid(),
  debitConfirmed: z.literal(true),
  reauthToken: z.string().max(256).optional(),
};
const bankReferenceSchema = z.string().trim().min(3).max(200);
const settlePayoutSchema = z.union([
  z.object({
    manualTransferConfirmed: z.literal(true),
    simulation: z.literal(true).optional(),
    ...settlementEvidence,
    bankReference: bankReferenceSchema,
    note: z.string().trim().max(500).optional(),
  }).strict(),
  z.object({
    settlementReference: bankReferenceSchema,
    transferredAt: z.coerce.date().optional(),
    ...settlementEvidence,
  }).strict(),
]);

const manualDestinationSchema = z.object({
  bankName: z.string().trim().min(1),
  bankAccount: z.string().regex(/^\d{8,20}$/),
  accountHolder: z.string().trim().min(1),
});

const transferBlockingStatuses = ['IN_PROGRESS', 'UNKNOWN', 'VERIFIED_SENT'];
const reconciliationSchema = z.object({
  commandId: z.string().uuid(),
  attemptId: z.string().uuid(),
  outcome: z.enum(['SENT', 'NOT_SENT']),
  reason: z.string().trim().min(6).max(500),
  evidence: z.object({
    reference: z.string().trim().min(3).max(160),
    instructionReference: z.string().regex(/^[A-Z0-9][A-Z0-9._:-]{2,159}$/),
    documentSha256: z.string().regex(/^[a-f0-9]{64}$/),
    observedAt: z.string().datetime(),
    amountVnd: z.number().int().positive().safe(),
    destinationFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    reviewedBankEvidence: z.literal(true),
    finalResult: z.enum(['DEBIT_CONFIRMED', 'NOT_EXECUTED_NO_PENDING']),
  }).strict(),
  bankTransferReference: bankReferenceSchema.optional(),
  reauthToken: z.string().max(256).optional(),
}).strict().superRefine((input, ctx) => {
  if (input.outcome === 'SENT'
    ? !input.bankTransferReference || input.evidence.finalResult !== 'DEBIT_CONFIRMED'
    : input.bankTransferReference !== undefined || input.evidence.finalResult !== 'NOT_EXECUTED_NO_PENDING') {
    ctx.addIssue({ code: 'custom', message: 'Bank evidence must establish the final outcome of the original instruction' });
  }
});

function attemptDestinationFingerprint(attemptId: string, snapshot: unknown): string | null {
  const key = process.env.INTERNAL_SERVICE_SECRET;
  const destination = manualDestinationSchema.safeParse(snapshot);
  if (!key || !destination.success) return null;
  return crypto.createHmac('sha256', key)
    .update(hashEvidence({ purpose: 'PAYOUT_ATTEMPT_DESTINATION', attemptId, destination: destination.data }))
    .digest('hex');
}

function receiptOutcome(json: Prisma.JsonValue | null): 'VERIFIED_SENT' | 'FAILED' | null {
  if (!json || typeof json !== 'object' || Array.isArray(json) || json.origin !== 'ADMIN_BANK_EVIDENCE_ATTESTATION') return null;
  if (json.outcome === 'SENT') return 'VERIFIED_SENT';
  return json.outcome === 'NOT_SENT' ? 'FAILED' : null;
}

const createPayoutSchema = z.object({
  profileVersion: z.string().regex(/^[a-f0-9]{64}$/),
  amount: z.coerce.number().int('Số tiền rút phải là VND nguyên').min(50_000).max(10_000_000),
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

function payoutUpdateErrorCode(error: unknown): string {
  if (!(error instanceof Error)) return 'PAYOUT_UPDATE_FAILED';
  const knownFailureCodes: Record<string, string> = {
    PAYOUT_STATE_CHANGED: 'PAYOUT_STATE_CHANGED',
    PAYOUT_TRANSFER_IN_PROGRESS: 'PAYOUT_TRANSFER_IN_PROGRESS',
    'Payout earning reservation is not consistent': 'PAYOUT_ALLOCATION_INCONSISTENT',
    'Payout earning transition changed concurrently': 'PAYOUT_ALLOCATION_CHANGED',
    INVALID_EVENT_PAYLOAD: 'PAYOUT_NOTIFICATION_INVALID',
  };
  if (Object.hasOwn(knownFailureCodes, error.message)) return knownFailureCodes[error.message];
  const databaseCode = (error as Error & { code?: unknown }).code;
  return typeof databaseCode === 'string' && /^P\d{4}$/.test(databaseCode)
    ? `PRISMA_${databaseCode}`
    : 'PAYOUT_UPDATE_FAILED';
}

function payoutUpdateConflictMessage(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  if (error.message === 'PAYOUT_STATE_CHANGED') return 'Yêu cầu rút tiền vừa được xử lý. Hãy tải lại danh sách.';
  if (error.message === 'PAYOUT_TRANSFER_IN_PROGRESS') return 'Yêu cầu đang có lần chuyển cần đối soát. Hãy kiểm tra trạng thái trước khi thay đổi.';
  if (error.message === 'PAYOUT_SOURCE_MISMATCH') return 'Chưa xác minh được nguồn tiền của yêu cầu. Hãy kiểm tra lại trước khi duyệt.';
  if (error.message === 'PAYOUT_BANK_SNAPSHOT_REQUIRED') return 'Yêu cầu này cần Creator xác nhận lại thông tin ngân hàng trước khi duyệt.';
  if (error.message === 'Payout earning transition changed concurrently') return 'Phân bổ số dư vừa thay đổi. Hãy tải lại danh sách rồi thử lại.';
  return null;
}

function creatorEligibilityMessage(statusCode: number): string {
  if (statusCode === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  if (statusCode === 503) return 'Chưa xác minh được điều kiện tài khoản. Hãy thử lại sau.';
  return 'Chưa xử lý được yêu cầu. Hãy thử lại sau.';
}

export function selectEarningsForAmount(
  earnings: Array<{
    id: string;
    netAmount: number | { toNumber: () => number };
    reservedAmount?: number | { toNumber: () => number };
    settledAmount?: number | { toNumber: () => number };
  }>,
  amount: number,
) {
  const selected: Array<{ id: string; amount: number }> = [];
  let remaining = amount;
  for (const earning of earnings) {
    const available = toAmount(earning.netAmount)
      - toAmount(earning.reservedAmount ?? 0)
      - toAmount(earning.settledAmount ?? 0);
    const allocation = Math.min(remaining, Math.max(0, available));
    if (allocation === 0) continue;
    selected.push({ id: earning.id, amount: allocation });
    remaining -= allocation;
    if (remaining === 0) break;
  }

  return { selected, total: amount - remaining };
}

function mapPayout<T extends { amount: unknown }>(payout: T): Omit<T, 'amount'> & { amount: number } {
  const safe = { ...payout } as T & Record<string, unknown>;
  for (const key of ['destinationSnapshot', 'requestHash', 'idempotencyKey', 'settlementRequestHash', 'settlementIdempotencyKey', 'transferStartedBy']) {
    delete safe[key];
  }
  return { ...safe, amount: toAmount(payout.amount as { toNumber: () => number } | number) };
}

function creatorPayout(payout: {
  id: string; instructorId: string; amount: Prisma.Decimal; bankAccountMasked: string; status: string;
  processedAt: Date | null; settledAt: Date | null; transferStartedAt: Date | null; attemptCount: number;
  createdAt: Date; updatedAt: Date; attempts?: { id: string; status: string; attemptNumber: number }[];
}) {
  const { id, instructorId, bankAccountMasked, status, processedAt, settledAt, transferStartedAt,
    attemptCount, createdAt, updatedAt, attempts } = payout;
  return { id, instructorId, amount: toAmount(payout.amount), bankAccountMasked, status, processedAt,
    settledAt, transferStartedAt, attemptCount, createdAt, updatedAt, attempts };
}

@Controller()
export class PayoutController {
  constructor(private readonly prisma: PrismaService) {}

  // Read only the flag for rows already visible to the caller, never the bank snapshot.
  private async simulatedIds(items: { id: string; status: string }[]) {
    const ids = items.filter(item => item.status === 'PAID').map(item => item.id);
    const completed = ids.length ? await this.prisma.payout.findMany({
      where: { id: { in: ids }, destinationSnapshot: { path: ['settlement', 'simulation'], equals: true } },
      select: { id: true },
    }) : [];
    const activeIds = items.filter(item => item.status === 'PENDING' || item.status === 'APPROVED').map(item => item.id);
    if (!activeIds.length) return new Set(completed.map(row => row.id));
    const allocations = await this.prisma.payoutAllocation.findMany({
      where: { payoutId: { in: activeIds }, status: 'RESERVED' },
      select: { payoutId: true, earning: { select: { orderId: true } } },
    });
    const origins = await classifyOrderSources(this.prisma, allocations.map(allocation => allocation.earning.orderId));
    const payoutOrigins = new Map<string, string[]>();
    for (const allocation of allocations) {
      const origin = origins.get(allocation.earning.orderId);
      payoutOrigins.set(allocation.payoutId, [...(payoutOrigins.get(allocation.payoutId) ?? []), origin ?? 'unknown']);
    }
    return new Set([...completed.map(row => row.id), ...[...payoutOrigins]
      .filter(([, sources]) => sources.every(source => source === 'test'))
      .map(([payoutId]) => payoutId)]);
  }

  @Get('api/instructor/payouts/my')
  @UseGuards(AuthGuard, CreatorGuard, ActiveAccountGuard)
  async listMyPayouts(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const instructorId = res.locals.userId as string;

    try {
      const items = await this.prisma.payout.findMany({
        where: { instructorId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true, instructorId: true, amount: true, bankAccountMasked: true, status: true,
          processedAt: true, settledAt: true, transferStartedAt: true,
          attemptCount: true, createdAt: true, updatedAt: true,
          attempts: { orderBy: { attemptNumber: 'desc' }, take: 1, select: { id: true, status: true, attemptNumber: true } },
        },
      });

      const simulated = await this.simulatedIds(items);
      const response: ApiResponse<Array<ReturnType<typeof creatorPayout> & { simulation?: true }>> = {
        success: true,
        code: 200,
        message: 'Đã tải danh sách yêu cầu rút tiền.',
        data: items.map(item => ({
          ...creatorPayout(item),
          ...(simulated.has(item.id) ? { simulation: true as const } : {}),
        })),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listMyPayouts');
    }
  }

  @Get('api/instructor/payout-capability')
  @UseGuards(AuthGuard, CreatorGuard, ActiveAccountGuard)
  async getPayoutCapability(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    try {
      const policy = await this.prisma.commercialPolicy.findFirst({
        where: { status: 'ACTIVE', effectiveFrom: { lte: new Date() } },
        orderBy: { effectiveFrom: 'desc' },
        select: { payoutMinimum: true, payoutMaximum: true },
      });
    const response: ApiResponse<{ enabled: boolean; minimumAmount: number; maximumAmount: number }> = {
      success: true,
      code: 200,
      message: 'Đã tải điều kiện rút tiền.',
      data: {
        enabled: process.env.PAYOUT_CREATION_ENABLED === 'true',
        minimumAmount: policy?.payoutMinimum.toNumber() ?? 50_000,
        maximumAmount: policy?.payoutMaximum.toNumber() ?? 10_000_000,
      },
      trace_id: traceId,
    };
    return res.status(200).json(response);
    } catch {
      const response: ApiResponse<null> = { success: false, code: 500, message: 'Không kiểm tra được khả năng rút tiền.', data: null, trace_id: traceId };
      return res.status(500).json(response);
    }
  }

  @Post('api/instructor/payouts')
  @UseGuards(AuthGuard, CreatorGuard, ActiveAccountGuard)
  async createPayout(@Req() req: Request, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const instructorId = res.locals.userId as string;

    if (process.env.PAYOUT_CREATION_ENABLED !== 'true') {
      const response: ApiResponse<null> = {
        success: false,
        code: 503,
        message: 'Tạo yêu cầu rút tiền hiện chưa khả dụng. Hãy thử lại sau.',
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
        message: creatorEligibilityMessage(eligibility.statusCode),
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
        message: 'Số tiền rút cần là số VND nguyên trong phạm vi cho phép.',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    const idempotencyKey = readHeaderValue(req.headers['idempotency-key']).trim();
    if (!/^[A-Za-z0-9._:-]{8,200}$/.test(idempotencyKey)) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: 'Không thể xác nhận yêu cầu rút tiền. Hãy làm mới trang rồi thử lại.',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    const mode = payoutMode();
    if (!mode) {
      return res.status(503).json({
        success: false, code: 503, message: 'Tạo yêu cầu rút tiền hiện chưa khả dụng. Hãy thử lại sau.',
        data: null, trace_id: traceId,
      } satisfies ApiResponse<null>);
    }

    try {
      const { amount, profileVersion } = parsed.data;
      const requestHash = hashEvidence({ instructorId, amount, profileVersion });
      const result = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${instructorId}))`;

        const prior = await tx.payout.findUnique({ where: { idempotencyKey } });
        if (prior) {
          if (prior.instructorId !== instructorId || prior.requestHash !== requestHash) return { kind: 'IDEMPOTENCY_CONFLICT' as const };
          return { kind: 'DONE' as const, payout: prior, duplicate: true };
        }

        const active = await tx.payout.findFirst({ where: { instructorId, status: { in: ['PENDING', 'APPROVED'] } }, select: { id: true } });
        if (active) return { kind: 'ACTIVE_REQUEST' as const };

        await tx.$queryRaw`SELECT id FROM "instructor_payout_profiles" WHERE instructor_id = ${instructorId} FOR UPDATE`;
        const [profile, policy] = await Promise.all([
          tx.instructorPayoutProfile.findUnique({ where: { instructorId } }),
          tx.commercialPolicy.findFirst({ where: { status: 'ACTIVE' }, orderBy: { effectiveFrom: 'desc' } }),
        ]);
        if (!profile) return { kind: 'PROFILE_REQUIRED' as const };
        if (profileVersion !== payoutProfileVersion(instructorId, profile)) return { kind: 'PROFILE_CHANGED' as const };
        const minimumAmount = policy?.payoutMinimum.toNumber() ?? 50_000;
        const maximumAmount = policy?.payoutMaximum.toNumber() ?? 10_000_000;
        if (amount < minimumAmount || amount > maximumAmount) return { kind: 'AMOUNT_OUT_OF_POLICY' as const, minimumAmount, maximumAmount };

        await tx.$queryRaw`SELECT id FROM "instructor_earnings" WHERE instructor_id = ${instructorId} AND status = 'AVAILABLE' ORDER BY created_at ASC FOR UPDATE`;
        const earnings = await tx.instructorEarning.findMany({
          where: { instructorId, status: 'AVAILABLE' },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            orderId: true,
            netAmount: true,
            payoutAllocations: { where: { status: { in: ['RESERVED', 'SETTLED'] } }, select: { status: true, amount: true } },
          },
        });
        const sources = await classifyOrderSources(tx, earnings.map((earning) => earning.orderId));
        const eligibleEarnings = earnings.filter((earning) => sources.get(earning.orderId) === mode);
        const selected = selectEarningsForAmount(eligibleEarnings.map((earning) => ({
          id: earning.id,
          netAmount: earning.netAmount,
          reservedAmount: earning.payoutAllocations.filter((item) => item.status === 'RESERVED').reduce((sum, item) => sum + toAmount(item.amount), 0),
          settledAmount: earning.payoutAllocations.filter((item) => item.status === 'SETTLED').reduce((sum, item) => sum + toAmount(item.amount), 0),
        })), amount);
        if (selected.total !== amount || selected.selected.length === 0) return { kind: 'INSUFFICIENT_BALANCE' as const };

        const autoApproveFlag = await readRuntimeSystemConfig({
          caller: 'payment-service',
          key: 'payout_auto_approve_enabled',
          fallback: false,
          validate: (value): value is boolean => typeof value === 'boolean',
          traceId,
        });
        const initialStatus = autoApproveFlag.value ? 'APPROVED' : 'PENDING';
        const now = new Date();
        const created = await tx.payout.create({
          data: {
            instructorId,
            amount,
            minimumAmount,
            maximumAmount,
            idempotencyKey,
            requestHash,
            bankAccountMasked: profile.bankAccountMasked,
            status: initialStatus,
            ...(autoApproveFlag.value ? { adminNote: 'Tự động duyệt theo cấu hình hệ thống', processedAt: now } : {}),
            policyVersion: policy?.version || null,
            destinationSnapshot: {
              bankName: profile.bankName,
              bankAccount: profile.bankAccount,
              bankAccountMasked: profile.bankAccountMasked,
              accountHolder: profile.accountHolder,
              ...(autoApproveFlag.value ? { approvedBy: 'SYSTEM_AUTO_APPROVE', approvedAt: now.toISOString() } : {}),
            },
            allocations: { create: selected.selected.map((earning) => ({ earningId: earning.id, amount: earning.amount })) },
          },
        });
        const payoutEvent = {
          payout_id: created.id,
          creator_id: instructorId,
          amount_vnd: toAmount(created.amount),
        };
        await enqueueFinanceNotificationOutbox(tx, TOPICS.PAYOUT_REQUESTED, {
          ...payoutEvent,
          requested_at: created.createdAt?.toISOString() || new Date().toISOString(),
        }, traceId);
        await enqueueFinanceNotificationOutbox(tx, TOPICS.PAYOUT_STATUS_CHANGED, {
          ...payoutEvent,
          status: initialStatus,
          changed_at: created.createdAt?.toISOString() || new Date().toISOString(),
        }, traceId);
        return { kind: 'DONE' as const, payout: created, duplicate: false };
      });

      if (result.kind !== 'DONE') {
        if (result.kind === 'PROFILE_CHANGED') return res.status(409).json({
          success: false, code: 409, message: 'Tài khoản nhận tiền đã thay đổi. Hãy tải lại và xác nhận tài khoản mới.',
          data: null, trace_id: traceId,
        });
        const responseInfo = result.kind === 'PROFILE_REQUIRED'
          ? { code: 400, message: 'Vui lòng lưu thông tin nhận thanh toán trước khi rút tiền.' }
          : result.kind === 'AMOUNT_OUT_OF_POLICY'
            ? { code: 400, message: `Số tiền rút phải từ ${result.minimumAmount.toLocaleString('vi-VN')}đ đến ${result.maximumAmount.toLocaleString('vi-VN')}đ.` }
            : result.kind === 'INSUFFICIENT_BALANCE'
              ? { code: 400, message: 'Số tiền rút vượt quá số dư khả dụng.' }
              : result.kind === 'ACTIVE_REQUEST'
                ? { code: 409, message: 'Bạn đang có một yêu cầu rút tiền chưa hoàn tất.' }
                : { code: 409, message: 'Mã yêu cầu đã được dùng cho nội dung khác.' };
        const response: ApiResponse<null> = { success: false, ...responseInfo, data: null, trace_id: traceId };
        return res.status(response.code).json(response);
      }

      const payout = result.payout;

      await writeAuditLog({
        actorId: instructorId,
        actorRole: 'CREATOR',
        action: 'PAYOUT_REQUEST_CREATED',
        resourceType: 'PAYOUT',
        resourceId: payout.id,
        targetLabel: instructorId,
        payload: { amount, duplicate: result.duplicate },
        traceId,
      });

      const response: ApiResponse<ReturnType<typeof creatorPayout>> = {
        success: true,
        code: 201,
        message: result.duplicate ? 'Yêu cầu rút tiền đã được ghi nhận trước đó.' : 'Đã tạo yêu cầu rút tiền.',
        data: creatorPayout(payout),
        trace_id: traceId,
      };
      return res.status(result.duplicate ? 200 : 201).json(response);
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && err.code === 'P2002') {
        const response: ApiResponse<null> = { success: false, code: 409, message: 'Bạn đang có một yêu cầu rút tiền chưa hoàn tất.', data: null, trace_id: traceId };
        return res.status(409).json(response);
      }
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
        message: 'Bộ lọc yêu cầu rút tiền không hợp lệ.',
        data: null,
        trace_id: traceId,
      };
      return res.status(400).json(response);
    }

    try {
      const { page, limit, status, instructorId, from, to, toExclusive: toExclusiveRaw, interval } = parsed.data;
      const toExclusive = toExclusiveRaw !== 'false';
      const where: Prisma.PayoutWhereInput = {};
      if (status) where.status = status;
      if (instructorId) where.instructorId = instructorId;
      if (from && to) where.createdAt = { gte: new Date(from), ...(toExclusive ? { lt: new Date(to) } : { lte: new Date(to) }) };

      const intervalFormats = {
        hour: 'YYYY-MM-DD"T"HH24',
        day: 'YYYY-MM-DD',
        month: 'YYYY-MM',
      } as const;
      const sqlFilters: Prisma.Sql[] = [];
      if (from && to) {
        // `created_at` is a naive UTC timestamp; convert the ISO boundaries to naive UTC explicitly.
        sqlFilters.push(Prisma.sql`p.created_at >= (${from}::timestamptz AT TIME ZONE 'UTC')`);
        sqlFilters.push(
          toExclusive
            ? Prisma.sql`p.created_at < (${to}::timestamptz AT TIME ZONE 'UTC')`
            : Prisma.sql`p.created_at <= (${to}::timestamptz AT TIME ZONE 'UTC')`,
        );
      }
      if (status) sqlFilters.push(Prisma.sql`p.status::text = ${status}`);
      if (instructorId) sqlFilters.push(Prisma.sql`p.instructor_id = ${instructorId}`);
      const sqlWhere = sqlFilters.length > 0 ? Prisma.join(sqlFilters, ' AND ') : Prisma.sql`TRUE`;
      const bucketFormat = intervalFormats[interval];

      const [items, total, analyticsRows] = await Promise.all([
        this.prisma.payout.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true, instructorId: true, amount: true, bankAccountMasked: true, status: true,
            adminNote: true, processedAt: true, settledAt: true, transferStartedAt: true,
            attemptCount: true, createdAt: true, updatedAt: true,
            attempts: { orderBy: { attemptNumber: 'desc' }, take: 1, select: { id: true, status: true, attemptNumber: true } },
          },
        }),
        this.prisma.payout.count({ where }),
        this.prisma.$queryRaw<PayoutAnalyticsRow[]>(Prisma.sql`
          WITH filtered_payouts AS (
            SELECT
              p.status::text AS status,
              p.amount,
              p.instructor_id,
              to_char(
                date_trunc(
                  ${interval},
                  timezone('Asia/Ho_Chi_Minh', p.created_at AT TIME ZONE 'UTC')
                ),
                ${bucketFormat}
              ) AS bucket_key
            FROM payouts p
            WHERE ${sqlWhere}
          )
          SELECT
            GROUPING(status)::int AS "statusGrouped",
            GROUPING(bucket_key)::int AS "bucketGrouped",
            status AS "status",
            bucket_key AS "bucketKey",
            COUNT(*)::text AS "requestCount",
            COALESCE(SUM(amount), 0)::text AS "totalAmount",
            COUNT(DISTINCT instructor_id)::text AS "creatorCount"
          FROM filtered_payouts
          GROUP BY GROUPING SETS ((status, bucket_key), (status), ())
          ORDER BY "bucketKey" ASC NULLS FIRST, "status" ASC NULLS FIRST
        `),
      ]);

      const [instructorMap, simulated] = await Promise.all([
        fetchUsersByIds(items.map((item) => item.instructorId), traceId),
        this.simulatedIds(items),
      ]);
      const analytics = createPayoutAnalytics(analyticsRows);

      type PayoutListItem = Omit<(typeof items)[number], 'amount'> & {
        amount: number;
        simulation?: true;
        instructorName: string | null;
        instructorEmail: string | null;
      };

      const response: ApiResponse<{
        items: PayoutListItem[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
        analytics: ReturnType<typeof createPayoutAnalytics>;
      }> = {
        success: true,
        code: 200,
        message: 'Đã tải danh sách yêu cầu rút tiền.',
        data: {
          items: items.map((item) => {
            const instructor = instructorMap[item.instructorId] || null;
            return {
              ...item,
              ...(simulated.has(item.id) ? { simulation: true as const } : {}),
              amount: toAmount(item.amount),
              lastAttemptId: item.attempts[0]?.id ?? null,
              lastAttemptStatus: item.attempts[0]?.status ?? null,
              lastAttemptNumber: item.attempts[0]?.attemptNumber ?? null,
              instructorName: instructor?.name || null,
              instructorEmail: instructor?.email || null,
            };
          }),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
          analytics,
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
    const adminId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.payout.review', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    const parsed = updatePayoutSchema.safeParse(req.body);
    if (!parsed.success) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: 'Thông tin xử lý yêu cầu rút tiền không hợp lệ.',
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
          message: 'Không tìm thấy yêu cầu rút tiền.',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (existing.status === 'PAID' || existing.status === 'REJECTED') {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Yêu cầu rút tiền đã kết thúc và không thể thay đổi.',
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

      const { status: nextStatus, cancellation, adminNote } = parsed.data;
      if (cancellation) {
        if (nextStatus !== 'REJECTED' || existing.status !== 'APPROVED' || !adminNote || adminNote.length < 6) {
          return res.status(409).json({ success: false, code: 409, message: 'Ki?m tra l?i y?u c?u v? l? do h?y.', data: null, trace_id: traceId });
        }
        const permission = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.payout.settle', traceId });
        if (!permission.allowed) return res.status(permission.code).json({ success: false, code: permission.code, message: permission.message, data: null, trace_id: traceId });
      }
      const { payout, attempt } = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "payouts" WHERE id = ${id} FOR UPDATE`;
        const locked = await tx.payout.findUnique({ where: { id } });
        if (!locked || locked.status !== existing.status || nextStatus === locked.status) throw new Error('PAYOUT_STATE_CHANGED');
        if (locked.settledAt || locked.settlementReference || locked.settlementIdempotencyKey) throw new Error('PAYOUT_STATE_CHANGED');
        if (cancellation) {
          const attempt = await tx.payoutAttempt.findFirst({ where: { payoutId: id, id: cancellation.attemptId } });
          const fingerprint = attemptDestinationFingerprint(cancellation.attemptId, locked.destinationSnapshot);
          if (!attempt || attempt.status !== 'IN_PROGRESS' || attempt.attemptNumber !== locked.attemptCount
            || attempt.settledAt || attempt.providerReference || attempt.reconciliationEvidence || attempt.reconciliationCommandId
            || !attempt.actorId || attempt.actorId !== locked.transferStartedBy
            || !fingerprint || fingerprint !== attemptDestinationFingerprint(attempt.id, attempt.destinationSnapshot)
            || toAmount(attempt.amount) !== toAmount(locked.amount)) throw new Error('PAYOUT_TRANSFER_IN_PROGRESS');
          const source = await payoutSource(tx, id);
          if (!source || source !== payoutMode()) throw new Error('PAYOUT_SOURCE_MISMATCH');
          const config = loadSePayConfig();
          if (config.webhookMode !== source || !await verifyNoPayoutTransaction(config, transferMemo(attempt))) {
            throw new Error('PAYOUT_TRANSFER_IN_PROGRESS');
          }
          const evidence = { purpose: 'PAYOUT_CANCEL', payoutId: id, attemptId: attempt.id, amountVnd: toAmount(locked.amount),
            destinationFingerprint: fingerprint, neverSubmitted: true, noDebitOrPending: true, evidenceReference: cancellation.evidenceReference, reason: adminNote! };
          const sessionAllowed = source === 'test' && attempt.actorId === adminId;
          let authorization: { proofId: string } | { sessionConfirmed: true; traceId: string };
          if (sessionAllowed && !cancellation.reauthToken) {
            authorization = { sessionConfirmed: true, traceId };
          } else {
            const proof = await consumeAdminReauthProof({ caller: 'payment-service', actorId: adminId, operation: 'PAYOUT_SETTLE',
              targetId: id, payloadHash: hashEvidence(evidence), reauthToken: cancellation.reauthToken ?? '', traceId });
            if (!proof.valid || !proof.proofId) throw new Error('PAYOUT_STATE_CHANGED');
            authorization = { proofId: proof.proofId };
          }
          const ended = await tx.payoutAttempt.updateMany({
            where: { id: attempt.id, payoutId: id, status: 'IN_PROGRESS', providerReference: null, settledAt: null },
            data: { status: 'FAILED', failureReason: adminNote, reconciliationEvidence: {
              ...evidence, actorId: adminId, ...authorization, recordedAt: new Date().toISOString(),
            } },
          });
          if (ended.count !== 1) throw new Error('PAYOUT_STATE_CHANGED');
        }
        const activeAttempt = await tx.payoutAttempt.findFirst({ where: { payoutId: id, status: { not: 'FAILED' } }, select: { id: true } });
        if (activeAttempt) throw new Error('PAYOUT_TRANSFER_IN_PROGRESS');
        const shouldRelease = nextStatus === 'REJECTED';
        const approverId = readHeaderValue(req.headers['x-user-id']) || res.locals.userId as string;
        const source = shouldRelease ? null : await payoutSource(tx, id);
        if (!shouldRelease && (!source || source !== payoutMode())) throw new Error('PAYOUT_SOURCE_MISMATCH');

        const currentSnap = locked.destinationSnapshot && typeof locked.destinationSnapshot === 'object' && !Array.isArray(locked.destinationSnapshot)
          ? locked.destinationSnapshot as Record<string, unknown>
          : {};
        if (!shouldRelease && !manualDestinationSchema.safeParse(currentSnap).success) throw new Error('PAYOUT_BANK_SNAPSHOT_REQUIRED');

        if (shouldRelease) {
          const allocations = await tx.payoutAllocation.findMany({
            where: { payoutId: id, status: 'RESERVED' },
            select: { earningId: true, amount: true },
          });
          const allocationTotal = allocations.reduce((total, allocation) => total + toAmount(allocation.amount), 0);
          if (allocations.length === 0 || allocationTotal !== toAmount(existing.amount)) {
            throw new Error('Payout earning reservation is not consistent');
          }
          const released = await tx.payoutAllocation.updateMany({
            where: { payoutId: id, status: 'RESERVED' },
            data: { status: 'RELEASED' },
          });
          if (released.count !== allocations.length) throw new Error('Payout earning transition changed concurrently');
          await tx.instructorEarning.updateMany({
            where: { id: { in: allocations.map((allocation) => allocation.earningId) }, instructorId: existing.instructorId, status: 'PENDING' },
            data: { status: 'AVAILABLE' },
          });
        }

        const now = new Date();
        const attemptNumber = shouldRelease ? locked.attemptCount : locked.attemptCount + 1;
        const nextSnapshot = {
          ...currentSnap,
          ...(shouldRelease
            ? { rejectedBy: approverId, rejectedAt: now.toISOString() }
            : { approvedBy: approverId, approvedAt: now.toISOString(), approvalNote: parsed.data.adminNote ?? null }),
        };
        const transferAttempt = shouldRelease ? null : await tx.payoutAttempt.create({
          data: {
            payoutId: locked.id,
            attemptNumber,
            idempotencyKey: `payout-approved:${locked.id}`,
            requestHash: hashEvidence({ purpose: 'PAYOUT_APPROVED_TRANSFER', payoutId: locked.id, attemptNumber, approverId, source, amount: toAmount(locked.amount) }),
            status: 'IN_PROGRESS',
            amount: locked.amount,
            destinationSnapshot: { ...nextSnapshot, memoFormat: 'NX36' } as Prisma.InputJsonValue,
            actorId: approverId,
          },
        });
        const updated = await tx.payout.update({
          where: { id },
          data: {
            status: nextStatus,
            adminNote: parsed.data.adminNote ?? existing.adminNote,
            processedAt: now,
            destinationSnapshot: nextSnapshot as Prisma.InputJsonValue,
            ...(cancellation && { transferStartedAt: null, transferStartedBy: null }),
            ...(transferAttempt ? {
              attemptCount: attemptNumber,
              transferStartedAt: now,
              transferStartedBy: approverId,
            } : {}),
          },
        });
        await enqueueFinanceNotificationOutbox(tx, TOPICS.PAYOUT_STATUS_CHANGED, {
          payout_id: updated.id,
          creator_id: updated.instructorId,
          amount_vnd: toAmount(updated.amount),
          status: nextStatus,
          changed_at: updated.processedAt?.toISOString() || new Date().toISOString(),
        }, traceId);
        return { payout: updated, attempt: transferAttempt };
      }, { timeout: 15_000 });

      await writeAuditLog({
        actorId: res.locals.userId as string,
        actorRole: 'ADMIN',
        action: cancellation ? 'PAYOUT_CANCELLED' : `PAYOUT_${nextStatus}`,
        resourceType: 'PAYOUT',
        resourceId: payout.id,
        targetLabel: payout.instructorId,
        payload: { ...(cancellation && { attemptId: cancellation.attemptId }), beforeStatus: existing.status, afterStatus: payout.status, amount: toAmount(payout.amount) },
        traceId,
      });
      if (attempt) await writeAuditLog({ actorId: readHeaderValue(req.headers['x-user-id']) || res.locals.userId as string, actorRole: 'ADMIN', action: 'PAYOUT_TRANSFER_STARTED', resourceType: 'PAYOUT', resourceId: id, targetLabel: id, payload: { attemptId: attempt.id, attemptNumber: attempt.attemptNumber, createdDuringApproval: true }, traceId });

      const response: ApiResponse<ReturnType<typeof mapPayout>> = {
        success: true,
        code: 200,
        message: nextStatus === 'APPROVED' ? 'Đã duyệt yêu cầu rút tiền.' : 'Đã từ chối yêu cầu rút tiền.',
        data: mapPayout(payout),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      const conflictMessage = payoutUpdateConflictMessage(err);
      if (conflictMessage) {
        logger.warn({ errorCode: payoutUpdateErrorCode(err), traceId }, 'Admin payout update conflicted');
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: conflictMessage,
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }
      logger.error({ errorCode: payoutUpdateErrorCode(err), traceId }, 'Admin payout update failed');
      return handlePrismaError(err, res, traceId, 'updatePayout');
    }
  }

  @Get('api/admin/payouts/:id/details')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async getPayoutTransferDetails(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const actorId = readHeaderValue(req.headers['x-user-id']) || res.locals.userId;
    try {
      const payout = await this.prisma.payout.findUnique({
        where: { id },
        select: {
          id: true,
          instructorId: true,
          status: true,
          amount: true,
          bankAccountMasked: true,
          destinationSnapshot: true,
          adminNote: true,
          policyVersion: true,
          settlementReference: true,
          transferStartedAt: true,
          transferStartedBy: true,
          settledAt: true,
          processedAt: true,
          createdAt: true,
          attempts: {
            orderBy: { attemptNumber: 'desc' },
            select: {
              id: true,
              attemptNumber: true,
              status: true,
              providerReference: true,
              failureReason: true,
              actorId: true,
              amount: true,
              destinationSnapshot: true,
              reconciliationEvidence: true,
              createdAt: true,
              settledAt: true,
            },
          },
        },
      });
      if (!payout) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy yêu cầu rút tiền.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      const snapshot = payout.destinationSnapshot && typeof payout.destinationSnapshot === 'object' && !Array.isArray(payout.destinationSnapshot)
        ? payout.destinationSnapshot as Record<string, unknown>
        : {};
      const hasBankSnapshot = manualDestinationSchema.safeParse(snapshot).success;
      const approvedBy = typeof snapshot.approvedBy === 'string' ? snapshot.approvedBy : null;
      const source = await payoutSource(this.prisma, id);
      const settlementMode = source === payoutMode() ? source : null;
      const current = payout.attempts.find(a => a.status === 'IN_PROGRESS');
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Thông tin yêu cầu rút tiền đã được tải.',
        data: {
          payoutId: payout.id,
          instructorId: payout.instructorId,
          status: payout.status,
          ...(payout.status === 'PAID' && z.object({ simulation: z.literal(true) }).safeParse(snapshot.settlement).success
            ? { simulation: true } : {}),
          amount: toAmount(payout.amount),
          bankName: typeof snapshot.bankName === 'string' ? snapshot.bankName : '',
          bankAccountMasked: typeof snapshot.bankAccountMasked === 'string' ? snapshot.bankAccountMasked : payout.bankAccountMasked,
          accountHolder: typeof snapshot.accountHolder === 'string' ? snapshot.accountHolder : '',
          hasBankSnapshot,
          settlementMode,
          automaticVerification: settlementMode === 'test' && this.syncEnabled(),
          matchedDebitCount: z.object({ providerReferences: z.array(z.string()) }).safeParse(snapshot.settlement).data?.providerReferences.length,
          simulationContent: current ? transferMemo(current) : null,
          approvedBy,
          processedBy: payout.status === 'PAID' && typeof snapshot.settlement === 'object'
            && snapshot.settlement && 'actorId' in snapshot.settlement && typeof snapshot.settlement.actorId === 'string'
            ? snapshot.settlement.actorId : null,
          adminNote: payout.adminNote,
          policyVersion: payout.policyVersion,
          settlementReference: payout.settlementReference,
          transferStartedAt: payout.transferStartedAt,
          settledAt: payout.settledAt,
          processedAt: payout.processedAt,
          createdAt: payout.createdAt,
          attempts: payout.attempts.map(({ destinationSnapshot, reconciliationEvidence, amount, ...attempt }) => ({
            ...attempt,
            startedByMe: Boolean(actorId && attempt.actorId === actorId),
            canCancelWithSession: settlementMode === 'test' && attempt.status === 'IN_PROGRESS' && attempt.actorId === actorId,
            amountVnd: toAmount(amount),
            destinationFingerprint: attemptDestinationFingerprint(attempt.id, destinationSnapshot),
            reconciliationOutcome: receiptOutcome(reconciliationEvidence),
          })),
        },
        trace_id: traceId,
      } satisfies ApiResponse<Record<string, unknown>>);
    } catch {
      return res.status(500).json({ success: false, code: 500, message: 'Không tải được thông tin yêu cầu rút tiền. Hãy thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Post('api/admin/payouts/:id/bank-details/reveal')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async revealPayoutBankDetails(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    res.setHeader('Cache-Control', 'no-store');
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const actorId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'finance.payout.reveal_bank', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }

    const payout = await this.prisma.payout.findUnique({ where: { id }, select: {
      id: true, instructorId: true, status: true, amount: true, attemptCount: true,
      bankAccountMasked: true, destinationSnapshot: true,
    } });
    if (!payout) return res.status(404).json({ success: false, code: 404, message: 'Không tìm thấy yêu cầu rút tiền.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    const snapshot = payout.destinationSnapshot && typeof payout.destinationSnapshot === 'object' && !Array.isArray(payout.destinationSnapshot)
      ? payout.destinationSnapshot as Record<string, unknown>
      : {};
    const bankAccount = typeof snapshot.bankAccount === 'string' ? snapshot.bankAccount : null;
    if (!bankAccount) return res.status(409).json({ success: false, code: 409, message: 'Yêu cầu này chưa có số tài khoản đầy đủ.', data: null, trace_id: traceId } satisfies ApiResponse<null>);

    let qrAttemptId: string | null = null;
    if (payout.status === 'APPROVED') {
      try {
        const settleCap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'finance.payout.settle', traceId });
        if (settleCap.allowed && payoutMode() === 'live' && await payoutSource(this.prisma, id) === 'live') {
          const attempt = await this.prisma.payoutAttempt.findFirst({
            where: { payoutId: id, status: 'IN_PROGRESS', actorId },
            orderBy: { attemptNumber: 'desc' },
            select: { id: true, status: true, actorId: true, attemptNumber: true, amount: true, destinationSnapshot: true },
          });
          const payoutDestination = manualDestinationSchema.safeParse(snapshot);
          const attemptDestination = manualDestinationSchema.safeParse(attempt?.destinationSnapshot);
          if (attempt?.status === 'IN_PROGRESS' && attempt.actorId === actorId && attempt.attemptNumber === payout.attemptCount
            && toAmount(attempt.amount) === toAmount(payout.amount)
            && payoutDestination.success && attemptDestination.success
            && payoutDestination.data.bankName === attemptDestination.data.bankName
            && payoutDestination.data.bankAccount === attemptDestination.data.bankAccount
            && payoutDestination.data.accountHolder === attemptDestination.data.accountHolder) {
            qrAttemptId = attempt.id;
          }
        }
      } catch {
        qrAttemptId = null;
      }
    }

    const audited = await writeAuditLog({
      actorId,
      actorRole: 'ADMIN',
      action: 'PAYOUT_BANK_REVEALED',
      resourceType: 'PAYOUT',
      resourceId: payout.id,
      targetLabel: payout.instructorId,
      payload: { bankAccountMasked: payout.bankAccountMasked },
      traceId,
    });

    if (!audited) return res.status(503).json({
      success: false, code: 503, message: 'Chưa thể mở thông tin ngân hàng. Hãy thử lại sau.', data: null, trace_id: traceId,
    });
    return res.status(200).json({
      success: true,
      code: 200,
      message: 'Đã tải thông tin ngân hàng.',
      data: {
        payoutId: payout.id,
        bankName: typeof snapshot.bankName === 'string' ? snapshot.bankName : '',
        bankAccount,
        bankAccountMasked: typeof snapshot.bankAccountMasked === 'string' ? snapshot.bankAccountMasked : payout.bankAccountMasked,
        accountHolder: typeof snapshot.accountHolder === 'string' ? snapshot.accountHolder : '',
        qrAttemptId,
      },
      trace_id: traceId,
    });
  }

  @Post('api/admin/payouts/:id/transfer/start')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async startPayoutTransfer(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const adminId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.payout.settle', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    const idempotencyKey = readHeaderValue(req.headers['idempotency-key']).trim();
    if (!/^[A-Za-z0-9._:-]{8,200}$/.test(idempotencyKey)) {
      return res.status(400).json({ success: false, code: 400, message: 'Không thể bắt đầu chuyển khoản. Hãy làm mới trang rồi thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    const requestHash = crypto.createHash('sha256').update(`${adminId}:${id}:START`).digest('hex');
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "payouts" WHERE id = ${id} FOR UPDATE`;
        const prior = await tx.payoutAttempt.findUnique({ where: { idempotencyKey } });
        if (prior) return prior.requestHash === requestHash
          ? { kind: 'DONE' as const, attempt: prior, duplicate: true }
          : { kind: 'IDEMPOTENCY_CONFLICT' as const };
        const payout = await tx.payout.findUnique({ where: { id } });
        if (!payout) return { kind: 'NOT_FOUND' as const };
        if (payout.status !== 'APPROVED') return { kind: 'INVALID_STATUS' as const };
        const active = await tx.payoutAttempt.findFirst({ where: { payoutId: id, status: { in: transferBlockingStatuses } }, select: { id: true } });
        if (active) return { kind: 'ACTIVE_ATTEMPT' as const };
        const snapshot = payout.destinationSnapshot && typeof payout.destinationSnapshot === 'object' && !Array.isArray(payout.destinationSnapshot)
          ? payout.destinationSnapshot as Record<string, unknown>
          : {};
        if (!manualDestinationSchema.safeParse(snapshot).success || typeof snapshot.approvedBy !== 'string' || !snapshot.approvedBy.trim()) return { kind: 'BANK_SNAPSHOT_REQUIRED' as const };
        const source = await payoutSource(tx, id);
        if (!source || source !== payoutMode()) return { kind: 'SOURCE_MISMATCH' as const };
        const attemptNumber = payout.attemptCount + 1;
        const attempt = await tx.payoutAttempt.create({
          data: {
            payoutId: payout.id,
            attemptNumber,
            idempotencyKey,
            requestHash,
            status: 'IN_PROGRESS',
            amount: payout.amount,
            destinationSnapshot: { ...snapshot, memoFormat: 'NX36' } as Prisma.InputJsonValue,
            actorId: adminId,
          },
        });
        await tx.payout.update({ where: { id }, data: { transferStartedAt: new Date(), transferStartedBy: adminId, attemptCount: attemptNumber } });
        return { kind: 'DONE' as const, attempt, duplicate: false };
      });
      if (result.kind !== 'DONE') {
        const status = result.kind === 'NOT_FOUND' ? 404 : result.kind === 'IDEMPOTENCY_CONFLICT' ? 409 : result.kind === 'BANK_SNAPSHOT_REQUIRED' ? 409 : 409;
        const message = result.kind === 'NOT_FOUND'
          ? 'Không tìm thấy yêu cầu rút tiền.'
          : result.kind === 'BANK_SNAPSHOT_REQUIRED'
            ? 'Yêu cầu này cần Creator xác nhận lại thông tin ngân hàng trước khi chuyển.'
            : result.kind === 'ACTIVE_ATTEMPT'
              ? 'Lần chuyển khoản trước cần được đối soát trước khi tiếp tục.'
              : 'Yêu cầu rút tiền chưa ở trạng thái có thể bắt đầu chuyển.';
        return res.status(status).json({ success: false, code: status, message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'PAYOUT_TRANSFER_STARTED', resourceType: 'PAYOUT', resourceId: id, targetLabel: id, payload: { attemptId: result.attempt.id, attemptNumber: result.attempt.attemptNumber, duplicate: result.duplicate }, traceId });
      return res.status(result.duplicate ? 200 : 201).json({ success: true, code: result.duplicate ? 200 : 201, message: 'Lần chuyển khoản đã được ghi nhận.', data: { attemptId: result.attempt.id, status: result.attempt.status, attemptNumber: result.attempt.attemptNumber }, trace_id: traceId } satisfies ApiResponse<Record<string, unknown>>);
    } catch {
      return res.status(409).json({ success: false, code: 409, message: 'Không thể bắt đầu chuyển khoản ở trạng thái hiện tại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Post('api/admin/payouts/:id/transfer/uncertain')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async markPayoutTransferUncertain(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const adminId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.payout.settle', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    const attemptId = typeof req.body?.attemptId === 'string' ? req.body.attemptId : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!attemptId || reason.length < 5 || reason.length > 500) {
      return res.status(400).json({ success: false, code: 400, message: 'Cần chọn lần chuyển và ghi lý do đối soát.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    const changed = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "payouts" WHERE id = ${id} FOR UPDATE`;
      return tx.payoutAttempt.updateMany({
        where: { id: attemptId, payoutId: id, status: 'IN_PROGRESS', payout: { status: 'APPROVED' } },
        data: { status: 'UNKNOWN', failureReason: reason, reconciliationEvidence: {
          reportedBy: adminId, reportedAt: new Date().toISOString(),
        } },
      });
    });
    if (changed.count !== 1) return res.status(409).json({ success: false, code: 409, message: 'Lần chuyển khoản đã được cập nhật ở nơi khác.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    await writeAuditLog({ actorId: res.locals.userId as string, actorRole: 'ADMIN', action: 'PAYOUT_TRANSFER_OUTCOME_UNKNOWN', resourceType: 'PAYOUT', resourceId: id, targetLabel: id, payload: { attemptId, reason }, traceId });
    return res.status(200).json({ success: true, code: 200, message: 'Đã chuyển yêu cầu sang trạng thái cần đối soát.', data: { status: 'UNKNOWN' }, trace_id: traceId } satisfies ApiResponse<Record<string, unknown>>);
  }

  @Post('api/admin/payouts/:id/transfer/reconcile-not-sent')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async reconcilePayoutTransferNotSent(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    return this.recordBankReconciliation(req, res, id, true);
  }

  @Post('api/admin/payouts/:id/transfer/reconcile')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async reconcilePayoutTransfer(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    return this.recordBankReconciliation(req, res, id, false);
  }

  @Post('api/admin/payouts/:id/transfer/reconcile-sandbox')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async reconcileSandboxPayoutTransfer(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const adminId = readHeaderValue(req.headers['x-user-id']) || res.locals.userId || '';
    const fail = (code: number, message: string) => res.status(code).json({ success: false, code, message, data: null, trace_id: traceId });
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.payout.settle', traceId });
    if (!cap.allowed) return fail(cap.code, cap.message);
    const parsed = z.object({
      commandId: z.string().uuid(),
      attemptId: z.string().uuid(),
      reason: z.string().trim().min(6).max(500),
      noPendingInstruction: z.literal(true),
    }).strict().safeParse(req.body);
    if (!parsed.success) return fail(400, 'Vui lòng kiểm tra mã lệnh, lần chuyển, lý do đối soát và xác nhận không còn lệnh chờ.');
    if (payoutMode() !== 'test') return fail(409, 'Đối soát Sandbox chỉ áp dụng cho môi trường thử nghiệm.');
    const command = parsed.data;
    const payloadHash = hashEvidence({ purpose: 'PAYOUT_SANDBOX_UNKNOWN_RECONCILIATION', payoutId: id, ...command });
    const requestHash = hashEvidence({ actorId: adminId, payloadHash });
    const conflict = { code: 409, message: 'Chứng từ hoặc lượt chuyển đã thay đổi. Hãy tải lại chi tiết để đối chiếu.' };

    // Pre-read attempt & query SePay Sandbox outside any DB row lock.
    const priorBeforeLock = await this.prisma.payoutAttempt.findUnique({ where: { reconciliationCommandId: command.commandId } });
    if (priorBeforeLock) {
      const status = receiptOutcome(priorBeforeLock.reconciliationEvidence);
      if (priorBeforeLock.id !== command.attemptId || priorBeforeLock.payoutId !== id || priorBeforeLock.reconciliationRequestHash !== requestHash || !status) {
        return fail(conflict.code, conflict.message);
      }
      return res.status(200).json({ success: true, code: 200, message: 'Đã ghi nhận kết quả đối soát Sandbox.',
        data: { attemptId: command.attemptId, status, duplicate: true }, trace_id: traceId });
    }
    const targetAttempt = await this.prisma.payoutAttempt.findUnique({ where: { id: command.attemptId } });
    if (!targetAttempt || targetAttempt.payoutId !== id || targetAttempt.status !== 'UNKNOWN' || targetAttempt.reconciliationCommandId) {
      return fail(conflict.code, conflict.message);
    }
    let sandboxDebits: Awaited<ReturnType<typeof findSandboxDebits>>;
    try {
      sandboxDebits = await findSandboxDebits(loadSePayConfig(), transferMemo(targetAttempt), toAmount(targetAttempt.amount), targetAttempt.createdAt);
    } catch {
      return fail(503, 'Chưa thể tra cứu lịch sử SePay Sandbox lúc này. Yêu cầu vẫn giữ nguyên trạng thái UNKNOWN.');
    }
    if (sandboxDebits.length !== 1) return fail(409, sandboxDebits.length === 0
      ? 'Chưa có giao dịch ghi nợ xác nhận. Yêu cầu vẫn giữ nguyên trạng thái UNKNOWN.'
      : 'Có nhiều giao dịch ghi nợ khớp. Yêu cầu vẫn giữ nguyên trạng thái UNKNOWN để kiểm tra thủ công.');

    const outcome = 'SENT' as const;
    const selectedReference = sandboxDebits[0]?.reference;
    const status = 'VERIFIED_SENT' as const;
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "payouts" WHERE id = ${id} FOR UPDATE`;
        const prior = await tx.payoutAttempt.findUnique({ where: { reconciliationCommandId: command.commandId } });
        if (prior) {
          const priorStatus = receiptOutcome(prior.reconciliationEvidence);
          if (prior.id !== command.attemptId || prior.payoutId !== id || prior.reconciliationRequestHash !== requestHash || !priorStatus) return conflict;
          return { status: priorStatus, duplicate: true };
        }
        const payout = await tx.payout.findUnique({ where: { id } });
        const attempt = await tx.payoutAttempt.findUnique({ where: { id: command.attemptId } });
        if (!payout || payout.status !== 'APPROVED' || !attempt || attempt.payoutId !== id || attempt.attemptNumber !== payout.attemptCount
          || attempt.status !== 'UNKNOWN' || attempt.reconciliationCommandId) return conflict;
        if (payoutMode() !== 'test' || await payoutSource(tx, id) !== 'test') return conflict;
        const updated = await tx.payoutAttempt.updateMany({
          where: { id: attempt.id, payoutId: id, status: 'UNKNOWN', reconciliationCommandId: null },
          data: {
            status,
            providerReference: selectedReference,
            reconciliationCommandId: command.commandId,
            reconciliationRequestHash: requestHash,
            reconciliationEvidence: {
              ...command,
              outcome,
              matchedReferences: sandboxDebits.map((row) => row.reference),
              uncertainty: attempt.reconciliationEvidence,
              origin: 'SEPAY_SANDBOX_UNKNOWN_RECONCILIATION',
              actorId: adminId,
              initiatorId: attempt.actorId,
              recordedAt: new Date().toISOString(),
              payoutId: id,
            } as Prisma.InputJsonValue,
          },
        });
        if (updated.count !== 1) throw new Error('PAYOUT_TRANSFER_ATTEMPT_CHANGED');
        await tx.payout.update({
          where: { id },
          data: { settlementReference: selectedReference },
        });
        return { status, duplicate: false };
      }, { timeout: 15_000 });
      if ('code' in result) return fail(result.code, result.message);
      if (!result.duplicate) {
        await writeAuditLog({
          actorId: adminId, actorRole: 'ADMIN', action: 'PAYOUT_TRANSFER_RECONCILED_SANDBOX_' + outcome,
          resourceType: 'PAYOUT', resourceId: id, targetLabel: id,
          payload: { attemptId: command.attemptId, commandId: command.commandId, origin: 'SEPAY_SANDBOX_UNKNOWN_RECONCILIATION', matchedCount: sandboxDebits.length },
          traceId,
        });
      }
      return res.status(200).json({ success: true, code: 200, message: 'Đã ghi nhận kết quả đối soát Sandbox.',
        data: { attemptId: command.attemptId, status: result.status, duplicate: result.duplicate, matchedCount: sandboxDebits.length }, trace_id: traceId });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return fail(409, 'Mã lệnh hoặc mã chứng từ đã được ghi nhận. Hãy tải lại chi tiết.');
      return fail(503, 'Chưa xác nhận được kết quả. Hãy tải lại chi tiết và thử lại cùng yêu cầu.');
    }
  }

  private async recordBankReconciliation(req: Request, res: Response, id: string, notSentOnly: boolean) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const adminId = readHeaderValue(req.headers['x-user-id']) || res.locals.userId || '';
    const fail = (code: number, message: string) => res.status(code).json({ success: false, code, message, data: null, trace_id: traceId });
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.payout.settle', traceId });
    if (!cap.allowed) return fail(cap.code, cap.message);
    const parsed = reconciliationSchema.safeParse(req.body);
    if (!parsed.success || (notSentOnly && parsed.data.outcome !== 'NOT_SENT')) return fail(400, 'Kiểm tra lại chứng từ và kết luận cuối cùng của ngân hàng.');
    const { reauthToken, ...command } = parsed.data;
    const payloadHash = hashEvidence({ purpose: 'PAYOUT_TRANSFER_RECONCILIATION', payoutId: id, ...command });
    const requestHash = hashEvidence({ actorId: adminId, payloadHash });
    const conflict = { code: 409, message: 'Chứng từ hoặc lượt chuyển đã thay đổi. Hãy tải lại chi tiết để đối chiếu.' };
    try {
      const result = await this.prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "payouts" WHERE id = ${id} FOR UPDATE`;
        const prior = await tx.payoutAttempt.findUnique({ where: { reconciliationCommandId: command.commandId } });
        if (prior) {
          const status = receiptOutcome(prior.reconciliationEvidence);
          if (prior.id !== command.attemptId || prior.payoutId !== id || prior.reconciliationRequestHash !== requestHash || !status) return conflict;
          return { status, duplicate: true };
        }
        const payout = await tx.payout.findUnique({ where: { id } });
        const attempt = await tx.payoutAttempt.findUnique({ where: { id: command.attemptId } });
        if (!payout || payout.status !== 'APPROVED' || !attempt || attempt.payoutId !== id || attempt.attemptNumber !== payout.attemptCount
          || attempt.status !== 'UNKNOWN' || attempt.reconciliationCommandId || !attempt.actorId) return conflict;
        if (attempt.actorId === adminId) return { code: 403, message: 'Cần quản trị viên khác đối chiếu chứng từ ngân hàng.' };
        if (payoutMode() !== 'live' || await payoutSource(tx, id) !== 'live') return conflict;
        const now = Date.now();
        const observed = Date.parse(command.evidence.observedAt);
        if (observed < attempt.createdAt.getTime() || observed < now - 15 * 60_000 || observed > now + 5 * 60_000) {
          return { code: 409, message: 'Hãy kiểm tra lại chứng từ của lượt chuyển và nhập thời điểm vừa đối chiếu.' };
        }
        const fingerprint = attemptDestinationFingerprint(attempt.id, attempt.destinationSnapshot);
        if (!fingerprint || fingerprint !== command.evidence.destinationFingerprint || fingerprint !== attemptDestinationFingerprint(attempt.id, payout.destinationSnapshot)
          || toAmount(attempt.amount) !== command.evidence.amountVnd || toAmount(payout.amount) !== command.evidence.amountVnd
          || payout.settlementReference || attempt.providerReference) return conflict;

        const proof = await consumeAdminReauthProof({
          caller: 'payment-service', actorId: adminId, operation: 'PAYOUT_SETTLE', targetId: id, payloadHash, reauthToken: reauthToken ?? '', traceId,
        });
        if (!proof.valid || !proof.proofId) return { code: proof.valid ? 403 : proof.code, message: 'Hãy xác thực lại để ghi nhận đúng chứng từ này.' };
        const status = command.outcome === 'SENT' ? 'VERIFIED_SENT' : 'FAILED';
        const updated = await tx.payoutAttempt.updateMany({
          where: { id: attempt.id, payoutId: id, status: 'UNKNOWN', reconciliationCommandId: null },
          data: {
            status, providerReference: command.bankTransferReference,
            reconciliationCommandId: command.commandId, reconciliationRequestHash: requestHash,
            reconciliationEvidence: { ...command, uncertainty: attempt.reconciliationEvidence, origin: 'ADMIN_BANK_EVIDENCE_ATTESTATION', actorId: adminId, initiatorId: attempt.actorId,
              proofId: proof.proofId, recordedAt: new Date().toISOString(), payoutId: id },
          },
        });
        if (updated.count !== 1) throw new Error('PAYOUT_TRANSFER_ATTEMPT_CHANGED');
        await tx.payout.update({ where: { id }, data: command.outcome === 'SENT'
          ? { settlementReference: command.bankTransferReference }
          : { transferStartedAt: null, transferStartedBy: null } });
        return { status, duplicate: false };
      }, { timeout: 15_000 });
      if ('code' in result) return fail(result.code, result.message);
      if (!result.duplicate) await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'PAYOUT_TRANSFER_RECONCILED_' + command.outcome,
        resourceType: 'PAYOUT', resourceId: id, targetLabel: id, payload: { attemptId: command.attemptId, commandId: command.commandId, origin: 'ADMIN_BANK_EVIDENCE_ATTESTATION' }, traceId });
      return res.status(200).json({ success: true, code: 200, message: 'Đã ghi nhận kết quả đối soát ngân hàng.',
        data: { attemptId: command.attemptId, status: result.status, duplicate: result.duplicate }, trace_id: traceId });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return fail(409, 'Mã lệnh hoặc mã chứng từ đã được ghi nhận. Hãy tải lại chi tiết.');
      return fail(503, 'Chưa xác nhận được kết quả. Hãy tải lại chi tiết và thử lại cùng yêu cầu.');
    }
  }

  @Post('api/admin/payouts/:id/settle')
  @UseGuards(AuthGuard, AdminGuard, ActiveAccountGuard)
  async settlePayout(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const traceId = readHeaderValue(req.headers['x-trace-id']) || crypto.randomUUID();
    const parsed = settlePayoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, code: 400, message: 'Thông tin xác nhận chi trả chưa hợp lệ.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    const command = parsed.data;
    const manual = 'manualTransferConfirmed' in command;
    const idempotencyKey = readHeaderValue(req.headers['idempotency-key']).trim();
    if (!/^[A-Za-z0-9._:-]{8,200}$/.test(idempotencyKey)) {
      return res.status(400).json({ success: false, code: 400, message: 'Không thể xác nhận chi trả. Hãy làm mới trang rồi thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    const settlementEnabled = manual
      ? process.env.PAYOUT_MANUAL_APPROVAL_ENABLED === 'true'
      : ['development', 'test'].includes(process.env.NODE_ENV ?? '') && process.env.PAYOUT_SETTLEMENT_ENABLED === 'true' && process.env.PAYOUT_SANDBOX_APPROVED === 'true';
    if (!settlementEnabled) {
      return res.status(503).json({ success: false, code: 503, message: 'Chức năng xác nhận chi trả hiện chưa khả dụng.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }

    try {
      const adminId = (req.headers['x-user-id'] as string) || (res.locals.userId as string) || '';
      const cap = await verifyAdminCapability({ caller: 'payment-service', userId: adminId, capability: 'finance.payout.settle', traceId });
      if (!cap.allowed) {
        return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }

      const result = await this.commitSettlement(id, adminId, traceId, idempotencyKey, command);
      if (result.kind !== 'DONE') {
        if (result.kind === 'REAUTH_FAILED') {
          return res.status(result.code).json({ success: false, code: result.code, message: result.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
        }
        const code = result.kind === 'NOT_FOUND' ? 404 : result.kind === 'SAME_ACTOR_FORBIDDEN' ? 403 : 409;
        const message = result.kind === 'NOT_FOUND'
          ? 'Không tìm thấy yêu cầu rút tiền.'
          : result.kind === 'SAME_ACTOR_FORBIDDEN'
            ? 'Người duyệt yêu cầu rút tiền không thể tự ghi nhận đã chuyển khoản cho chính yêu cầu đó.'
            : result.kind === 'UNKNOWN_ATTEMPT_BLOCKED'
              ? 'Lần chuyển trước đang ở trạng thái bất định. Cần đối soát trước khi xác nhận chi trả.'
              : result.kind === 'REFERENCE_CONFLICT'
                ? 'Mã giao dịch không khớp. Hãy đối chiếu lại chứng từ của lượt chuyển.'
                : result.kind === 'BANK_SNAPSHOT_REQUIRED'
                  ? 'Yêu cầu Creator xác nhận lại thông tin ngân hàng trước khi duyệt.'
                  : result.kind === 'TRANSFER_NOT_STARTED'
                    ? 'Hãy bắt đầu lần chuyển và kiểm tra tài khoản trước khi xác nhận chi trả.'
                    : 'Yêu cầu chi trả đã thay đổi hoặc cần được đối soát.';
        return res.status(code).json({ success: false, code, message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      return res.status(200).json({ success: true, code: 200, message: result.duplicate ? 'Chi trả này đã được xác nhận.' : 'Đã xác nhận chuyển khoản.', data: mapPayout(result.payout), trace_id: traceId } satisfies ApiResponse<ReturnType<typeof mapPayout>>);
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && err.code === 'P2002') {
        return res.status(409).json({ success: false, code: 409, message: 'Mã giao dịch đã được dùng cho một yêu cầu khác.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }
      return res.status(409).json({ success: false, code: 409, message: 'Không thể xác nhận chi trả ở trạng thái hiện tại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  private async commitSettlement(id: string, adminId: string, traceId: string, idempotencyKey: string,
    command: z.infer<typeof settlePayoutSchema>, debits?: { amount: number; rows: Awaited<ReturnType<typeof findSandboxDebits>> }) {
    const manual = 'manualTransferConfirmed' in command;
    const { attemptId, debitConfirmed, reauthToken = '' } = command;
    const simulation = manual && command.simulation === true;
    const proofMode = simulation ? { simulation: true as const } : {};
    const settlementNote = manual ? command.note || null : null;
    const settlementReference = manual ? command.bankReference : command.settlementReference;
    const transferredAt = manual ? debits?.rows[0]?.date : command.transferredAt;
    const requestHash = hashEvidence({
      adminId, id, manual, attemptId, debitConfirmed, settlementReference, settlementNote, ...proofMode,
      transferredAt: transferredAt?.toISOString() ?? null,
    });
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "payouts" WHERE id = ${id} FOR UPDATE`;
      const keyOwner = await tx.payout.findUnique({ where: { settlementIdempotencyKey: idempotencyKey } });
      if (keyOwner) return keyOwner.status === 'PAID' && keyOwner.id === id && keyOwner.settlementRequestHash === requestHash && keyOwner.settlementReference === settlementReference
        ? { kind: 'DONE' as const, payout: keyOwner, duplicate: true }
        : { kind: 'IDEMPOTENCY_CONFLICT' as const };
      const existing = await tx.payout.findUnique({ where: { id } });
      if (!existing) return { kind: 'NOT_FOUND' as const };
      if (existing.status === 'PAID') {
        const sameConfirmation = existing.settlementRequestHash === requestHash && existing.settlementReference === settlementReference;
        return sameConfirmation
          ? { kind: 'DONE' as const, payout: existing, duplicate: true }
          : { kind: 'REFERENCE_CONFLICT' as const };
      }
      if (existing.status !== 'APPROVED') {
        return { kind: 'INVALID_STATUS' as const };
      }
      const snap = existing.destinationSnapshot && typeof existing.destinationSnapshot === 'object' && !Array.isArray(existing.destinationSnapshot)
        ? existing.destinationSnapshot as Record<string, unknown>
        : {};
      if (!debits && typeof snap.approvedBy === 'string' && snap.approvedBy !== 'SYSTEM_AUTO_APPROVE' && snap.approvedBy === adminId) {
        return { kind: 'SAME_ACTOR_FORBIDDEN' as const };
      }
      if (typeof snap.approvedBy !== 'string' || !snap.approvedBy.trim() || !manualDestinationSchema.safeParse(snap).success) {
        return { kind: 'BANK_SNAPSHOT_REQUIRED' as const };
      }
      const unknownAttempt = await tx.payoutAttempt.findFirst({
        where: { payoutId: id, status: 'UNKNOWN' },
        select: { id: true },
      });
      if (unknownAttempt) return { kind: 'UNKNOWN_ATTEMPT_BLOCKED' as const };
      const activeAttempt = await tx.payoutAttempt.findFirst({
        where: { payoutId: id, status: { in: ['IN_PROGRESS', 'VERIFIED_SENT'] } },
        orderBy: { attemptNumber: 'desc' },
      });
      if (!activeAttempt) return { kind: 'TRANSFER_NOT_STARTED' as const };
      if (activeAttempt.id !== attemptId) return { kind: 'ATTEMPT_MISMATCH' as const };
      const approval = z.object({ approvedBy: z.string().min(1) }).safeParse(activeAttempt.destinationSnapshot);
      if (!debits && approval.success && approval.data.approvedBy === adminId) return { kind: 'SAME_ACTOR_FORBIDDEN' as const };
      if (activeAttempt.status === 'VERIFIED_SENT') {
        if (existing.settlementReference !== settlementReference || activeAttempt.providerReference !== settlementReference
          || receiptOutcome(activeAttempt.reconciliationEvidence) !== 'VERIFIED_SENT') return { kind: 'REFERENCE_CONFLICT' as const };
      }
      const destinationFingerprint = attemptDestinationFingerprint(attemptId, activeAttempt.destinationSnapshot);
      const amountVnd = toAmount(activeAttempt.amount);
      if (!approval.success || approval.data.approvedBy !== snap.approvedBy
        || !activeAttempt.actorId || activeAttempt.actorId !== existing.transferStartedBy
        || activeAttempt.attemptNumber !== existing.attemptCount || amountVnd !== toAmount(existing.amount)
        || !destinationFingerprint || destinationFingerprint !== attemptDestinationFingerprint(attemptId, snap)) {
        return { kind: 'ATTEMPT_MISMATCH' as const };
      }
      const allocations = await tx.payoutAllocation.findMany({ where: { payoutId: id, status: 'RESERVED' }, select: { id: true, earningId: true, amount: true } });
      const total = allocations.reduce((sum, allocation) => sum + toAmount(allocation.amount), 0);
      if (allocations.length === 0 || total !== toAmount(existing.amount)) return { kind: 'ALLOCATION_MISMATCH' as const };

      const source = await payoutSource(tx, id);
      if (source !== (simulation || !manual ? 'test' : 'live') || source !== payoutMode()) {
        return { kind: 'SOURCE_MISMATCH' as const };
      }
      if (debits && (!simulation || activeAttempt.status !== 'IN_PROGRESS' || activeAttempt.actorId !== adminId
        || activeAttempt.providerReference || activeAttempt.settledAt || existing.settlementReference || existing.settledAt
        || activeAttempt.reconciliationEvidence || amountVnd !== debits.amount || debits.rows[0]?.reference !== settlementReference)) {
        return { kind: 'ATTEMPT_MISMATCH' as const };
      }
      if (!debits && simulation && (activeAttempt.status !== 'IN_PROGRESS'
        || !await verifySandboxDebit(loadSePayConfig(), settlementReference, transferMemo(activeAttempt), amountVnd))) {
        return { kind: 'REFERENCE_CONFLICT' as const };
      }
      let evidence;
      if (debits) {
        evidence = { providerReferences: debits.rows.map(row => row.reference), providerTransactionIds: debits.rows.map(row => row.id) };
      } else {
        const reauth = await consumeAdminReauthProof({
          caller: 'payment-service',
          actorId: adminId,
          operation: 'PAYOUT_SETTLE',
          targetId: id,
          payloadHash: hashEvidence({ payoutId: id, attemptId, settlementReference, amountVnd, destinationFingerprint, debitConfirmed, ...proofMode }),
          reauthToken,
          traceId,
        });
        if (!reauth.valid) {
          return { kind: 'REAUTH_FAILED' as const, code: reauth.code, message: reauth.message };
        }

        if (!reauth.proofId) return { kind: 'PROOF_REQUIRED' as const };
        evidence = { proofId: reauth.proofId };
      }
      const now = transferredAt ?? new Date();
      const allocationUpdate = await tx.payoutAllocation.updateMany({ where: { payoutId: id, status: 'RESERVED' }, data: { status: 'SETTLED' } });
      if (allocationUpdate.count !== allocations.length) throw new Error('PAYOUT_ALLOCATION_CHANGED');
      const attemptUpdate = await tx.payoutAttempt.updateMany({
        where: { id: activeAttempt.id, status: activeAttempt.status },
        data: { status: 'SETTLED', providerReference: settlementReference, settledAt: now },
      });
      if (attemptUpdate.count !== 1) throw new Error('PAYOUT_TRANSFER_ATTEMPT_CHANGED');
      for (const earningId of new Set(allocations.map((allocation) => allocation.earningId))) {
        const earning = await tx.instructorEarning.findUnique({ where: { id: earningId }, select: { instructorId: true, netAmount: true } });
        if (!earning || earning.instructorId !== existing.instructorId) throw new Error('PAYOUT_EARNING_MISMATCH');
        const settledRows = await tx.payoutAllocation.findMany({ where: { earningId, status: 'SETTLED' }, select: { amount: true } });
        const settledAmount = settledRows.reduce((sum, allocation) => sum + toAmount(allocation.amount), 0);
        if (settledAmount > toAmount(earning.netAmount)) throw new Error('PAYOUT_ALLOCATION_INCONSISTENT');
        if (settledAmount === toAmount(earning.netAmount)) {
          const withdrawn = await tx.instructorEarning.updateMany({ where: { id: earningId, instructorId: existing.instructorId, status: { in: ['AVAILABLE', 'PENDING'] } }, data: { status: 'WITHDRAWN' } });
          if (withdrawn.count !== 1) throw new Error('PAYOUT_EARNING_CHANGED');
        }
      }
      const settled = await tx.payout.update({ where: { id }, data: {
        status: 'PAID',
        settlementReference,
        destinationSnapshot: {
          ...snap,
          settlement: {
            actorId: adminId, ...evidence, attemptId, settlementReference, amountVnd, destinationFingerprint,
            debitConfirmed, ...proofMode, recordedAt: new Date().toISOString(), note: settlementNote,
          },
        } as Prisma.InputJsonValue,
        settlementIdempotencyKey: idempotencyKey,
        settlementRequestHash: requestHash,
        settledAt: now,
        processedAt: now,
        transferStartedAt: null,
        transferStartedBy: null,
      } });
      await enqueueFinanceNotificationOutbox(tx, TOPICS.PAYOUT_STATUS_CHANGED, {
        payout_id: settled.id,
        creator_id: settled.instructorId,
        amount_vnd: toAmount(settled.amount),
        status: 'PAID',
        ...proofMode,
        changed_at: settled.settledAt?.toISOString() || now.toISOString(),
      }, traceId);
      return { kind: 'DONE' as const, payout: settled, duplicate: false };
    });
    if (result.kind === 'DONE' && !result.duplicate) {
      await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'PAYOUT_SETTLED', resourceType: 'PAYOUT',
        resourceId: id, targetLabel: result.payout.instructorId, traceId,
        payload: debits ? { confirmationMethod: 'SEPAY_VERIFIED', attemptId, matchedDebitCount: debits.rows.length }
          : manual ? { confirmationMethod: simulation ? 'SEPAY_SANDBOX_MANUAL' : 'ADMIN_MANUAL' } : { settlementReference } });
    }
    return result;
  }

  private pollTimer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private lastAttemptId = '';

  private syncEnabled() {
    return process.env.PAYMENT_EMBEDDED_WORKERS !== 'false'
      && process.env.PAYOUT_MANUAL_APPROVAL_ENABLED === 'true' && payoutMode() === 'test';
  }

  onModuleInit() {
    if (!this.syncEnabled()) return;
    this.pollTimer = setInterval(() => {
      if (!this.running) this.running = this.syncPayoutDebits()
        .catch(() => { logger.warn({ errorCode: 'PAYOUT_SYNC_UNAVAILABLE' }, 'Payout verification deferred'); })
        .finally(() => { this.running = undefined; });
    }, 10_000);
    this.pollTimer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.pollTimer);
    await this.running;
  }

  async syncPayoutDebits() {
    if (!this.syncEnabled()) return;
    const attempts = await this.prisma.payoutAttempt.findMany({
      where: { status: 'IN_PROGRESS', payout: { status: 'APPROVED' }, id: { gt: this.lastAttemptId } },
      select: { id: true, payoutId: true, attemptNumber: true, actorId: true, amount: true, createdAt: true, destinationSnapshot: true },
      orderBy: { id: 'asc' }, take: 5,
    });
    this.lastAttemptId = attempts.length === 5 ? attempts[4].id : '';
    for (const attempt of attempts) {
      if (!attempt.actorId) continue;
      const traceId = crypto.randomUUID();
      try {
        const amount = toAmount(attempt.amount);
        const rows = await findSandboxDebits(loadSePayConfig(), transferMemo(attempt), amount, attempt.createdAt);
        if (!rows.length) continue;
        if (rows.length > 1) {
          const changed = await this.prisma.$transaction(async tx => {
            await tx.$queryRaw`SELECT id FROM "payouts" WHERE id = ${attempt.payoutId} FOR UPDATE`;
            const result = await tx.payoutAttempt.updateMany({
              where: {
                id: attempt.id, payoutId: attempt.payoutId, status: 'IN_PROGRESS', providerReference: null,
                settledAt: null, reconciliationEvidence: { equals: Prisma.DbNull },
                payout: { status: 'APPROVED', attemptCount: attempt.attemptNumber },
              },
              data: {
                status: 'UNKNOWN',
                failureReason: 'Multiple matching SePay Sandbox debits require manual review',
                reconciliationEvidence: {
                  origin: 'SEPAY_SANDBOX_AUTO_RECONCILIATION',
                  outcome: 'MULTIPLE_MATCHING_SANDBOX_DEBITS',
                  providerReferences: rows.map(row => row.reference),
                  providerTransactionIds: rows.map(row => row.id),
                  reportedAt: new Date().toISOString(),
                },
              },
            });
            return result.count === 1;
          });
          if (changed) logger.warn({ errorCode: 'PAYOUT_MULTIPLE_SANDBOX_DEBITS', traceId }, 'Multiple SePay Sandbox debits require manual review');
          continue;
        }
        const cap = await verifyAdminCapability({ caller: 'payment-service', userId: attempt.actorId, capability: 'finance.payout.settle', traceId });
        if (!cap.allowed) continue;
        const result = await this.commitSettlement(attempt.payoutId, attempt.actorId, traceId, 'sepay-debit:' + attempt.id, {
          manualTransferConfirmed: true, simulation: true, attemptId: attempt.id, debitConfirmed: true, bankReference: rows[0].reference,
        }, { amount, rows });
        if (result.kind !== 'DONE') logger.warn({ errorCode: result.kind, traceId }, 'Payout verification deferred');
      } catch {
        logger.warn({ errorCode: 'PAYOUT_DEBIT_CHECK_FAILED', traceId }, 'Payout verification deferred');
      }
    }
  }
}
