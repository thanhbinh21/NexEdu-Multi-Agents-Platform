import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PayoutController, selectEarningsForAmount } from '../../src/payout/payout.controller.js';

const prismaMock = vi.hoisted(() => ({
  instructorPayoutProfile: { findUnique: vi.fn() },
  payout: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  instructorEarning: {
    aggregate: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
  payoutAllocation: {
    findMany: vi.fn(),
    updateMany: vi.fn(),
  },
  payoutAttempt: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  outboxEvent: { findUnique: vi.fn(), upsert: vi.fn() },
  commercialPolicy: { findFirst: vi.fn() },
  $executeRaw: vi.fn(),
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));

const auditMock = vi.hoisted(() => ({
  writeAuditLog: vi.fn(),
}));
const eligibilityMock = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(),
}));
const authorityMock = vi.hoisted(() => ({
  verifyAdminCapability: vi.fn().mockResolvedValue({ allowed: true, code: 200, message: 'OK', grantId: 'grant-1' }),
  consumeAdminReauthProof: vi.fn().mockResolvedValue({ valid: true, code: 200, message: 'OK', proofId: 'proof-1' }),
  readRuntimeSystemConfig: vi.fn().mockResolvedValue({ value: false, provenance: 'FALLBACK_DEFAULT', updatedAt: null, updatedBy: null }),
}));
vi.mock('@lms/nestjs-common', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@lms/nestjs-common')>();
  return {
    ...actual,
    verifyAdminCapability: authorityMock.verifyAdminCapability,
    consumeAdminReauthProof: authorityMock.consumeAdminReauthProof,
    readRuntimeSystemConfig: authorityMock.readRuntimeSystemConfig,
  };
});
vi.mock('../../src/lib/audit.js', () => auditMock);
vi.mock('../../src/lib/auth-client.js', () => ({
  createInternalNotification: vi.fn().mockResolvedValue(undefined),
  fetchAdminUsers: vi.fn().mockResolvedValue([]),
  fetchUsersByIds: vi.fn().mockResolvedValue({}),
  checkCreatorMutationEligibility: eligibilityMock.checkCreatorMutationEligibility,
}));

function decimal(value: number) {
  return { toNumber: () => value };
}

function normalizeText(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

function mockResponse(userId = 'creator-1', userRole = 'CREATOR') {
  const res: any = {
    locals: { userId, userRole },
    status: vi.fn(() => res),
    json: vi.fn((body) => body),
  };
  return res;
}

function setupSettlementMocks(attemptUpdateCount = 1) {
  let currentPayout: Record<string, unknown> = {
    id: '44444444-4444-4444-8444-444444444444',
    instructorId: 'creator-1',
    amount: decimal(100_000),
    status: 'APPROVED',
    adminNote: null,
    bankAccountMasked: '********9012',
    destinationSnapshot: { bankName: 'Example Bank', bankAccount: '123456789012', accountHolder: 'Creator' },
    settledAt: null,
    settlementReference: null,
    settlementIdempotencyKey: null,
    settlementRequestHash: null,
  };
  let rollbackCount = 0;
  const transaction = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    payout: {
      findUnique: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        if ('settlementIdempotencyKey' in where) {
          return currentPayout.settlementIdempotencyKey === where.settlementIdempotencyKey ? currentPayout : null;
        }
        return currentPayout;
      }),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        currentPayout = { ...currentPayout, ...data };
        return currentPayout;
      }),
    },
    payoutAttempt: {
      findFirst: vi.fn(async ({ where }: { where?: { status?: string } }) =>
        where?.status === 'UNKNOWN' ? null : { id: 'attempt-settle-1', payoutId: 'payout-settle-1', status: 'IN_PROGRESS' },
      ),
      updateMany: vi.fn().mockResolvedValue({ count: attemptUpdateCount }),
    },
    payoutAllocation: {
      findMany: vi.fn(async ({ where }: { where: { status: string } }) => where.status === 'RESERVED'
        ? [{ id: 'allocation-1', earningId: 'earning-1', amount: decimal(100_000) }]
        : [{ amount: decimal(100_000) }]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    instructorEarning: {
      findUnique: vi.fn().mockResolvedValue({ netAmount: decimal(200_000) }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    outboxEvent: prismaMock.outboxEvent,
  };
  prismaMock.payout.findUnique.mockImplementation(transaction.payout.findUnique);
  prismaMock.payout.update.mockImplementation(transaction.payout.update);
  prismaMock.payoutAttempt.findFirst.mockImplementation(transaction.payoutAttempt.findFirst);
  prismaMock.payoutAttempt.updateMany.mockImplementation(transaction.payoutAttempt.updateMany);
  prismaMock.payoutAllocation.findMany.mockImplementation(transaction.payoutAllocation.findMany);
  prismaMock.payoutAllocation.updateMany.mockImplementation(transaction.payoutAllocation.updateMany);
  prismaMock.instructorEarning.findUnique.mockImplementation(transaction.instructorEarning.findUnique);
  prismaMock.instructorEarning.updateMany.mockImplementation(transaction.instructorEarning.updateMany);
  prismaMock.$transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => {
    try {
      return await callback(transaction);
    } catch {
      rollbackCount += 1;
      throw new Error('TRANSACTION_ROLLED_BACK');
    }
  });
  return { transaction, getPayout: () => currentPayout, getRollbackCount: () => rollbackCount };
}

describe('partial FIFO payout allocation', () => {
  it('takes a partial amount from the oldest earning and skips reserved or settled value', () => {
    expect(selectEarningsForAmount([
      { id: 'oldest', netAmount: 80_000, reservedAmount: 20_000, settledAmount: 10_000 },
      { id: 'next', netAmount: 50_000 },
    ], 65_000)).toEqual({
      selected: [{ id: 'oldest', amount: 50_000 }, { id: 'next', amount: 15_000 }],
      total: 65_000,
    });
  });

  it('reports the exact reservable amount when the wallet does not cover the request', () => {
    expect(selectEarningsForAmount([{ id: 'earning', netAmount: 60_000, reservedAmount: 20_000 }], 50_000)).toEqual({
      selected: [{ id: 'earning', amount: 40_000 }],
      total: 40_000,
    });
  });
});

describe('payout controller', () => {
  let controller: PayoutController;
  let originalPayoutCreationEnabled: string | undefined;
  let originalPayoutSettlementEnabled: string | undefined;
  let originalPayoutSandboxApproved: string | undefined;

  beforeEach(() => {
    originalPayoutCreationEnabled = process.env.PAYOUT_CREATION_ENABLED;
    originalPayoutSettlementEnabled = process.env.PAYOUT_SETTLEMENT_ENABLED;
    originalPayoutSandboxApproved = process.env.PAYOUT_SANDBOX_APPROVED;
    vi.clearAllMocks();
    process.env.PAYOUT_CREATION_ENABLED = 'true';
    eligibilityMock.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true });
    prismaMock.$transaction.mockImplementation(async (callback: any) =>
      callback({
        instructorPayoutProfile: prismaMock.instructorPayoutProfile,
        instructorEarning: prismaMock.instructorEarning,
        payout: prismaMock.payout,
        payoutAllocation: prismaMock.payoutAllocation,
        payoutAttempt: prismaMock.payoutAttempt,
        outboxEvent: prismaMock.outboxEvent,
        commercialPolicy: prismaMock.commercialPolicy,
        $executeRaw: prismaMock.$executeRaw,
        $queryRaw: prismaMock.$queryRaw,
      }),
    );
    prismaMock.payout.findUnique.mockResolvedValue(null);
    prismaMock.payoutAttempt.findFirst.mockResolvedValue(null);
    prismaMock.payoutAttempt.findUnique.mockResolvedValue(null);
    prismaMock.outboxEvent.findUnique.mockResolvedValue(null);
    prismaMock.outboxEvent.upsert.mockResolvedValue({ id: 'outbox-event-1' });
    prismaMock.instructorEarning.findMany.mockResolvedValue([]);
    prismaMock.commercialPolicy.findFirst.mockResolvedValue({
      version: 'policy-1', payoutMinimum: decimal(50_000), payoutMaximum: decimal(10_000_000),
    });
    controller = new PayoutController(prismaMock as any);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    if (originalPayoutCreationEnabled === undefined) delete process.env.PAYOUT_CREATION_ENABLED;
    else process.env.PAYOUT_CREATION_ENABLED = originalPayoutCreationEnabled;
    if (originalPayoutSettlementEnabled === undefined) delete process.env.PAYOUT_SETTLEMENT_ENABLED;
    else process.env.PAYOUT_SETTLEMENT_ENABLED = originalPayoutSettlementEnabled;
    if (originalPayoutSandboxApproved === undefined) delete process.env.PAYOUT_SANDBOX_APPROVED;
    else process.env.PAYOUT_SANDBOX_APPROVED = originalPayoutSandboxApproved;
    expect(process.env.PAYOUT_CREATION_ENABLED === originalPayoutCreationEnabled).toBe(true);
  });

  it('fails closed when payout creation has not been explicitly enabled', async () => {
    delete process.env.PAYOUT_CREATION_ENABLED;
    const res = mockResponse();

    await controller.createPayout({ body: { amount: 50_000 }, headers: {} } as any, res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(prismaMock.instructorPayoutProfile.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.payout.create).not.toHaveBeenCalled();
    expect(eligibilityMock.checkCreatorMutationEligibility).not.toHaveBeenCalled();
  });

  it.each([
    ['CREATOR', { allowed: false, statusCode: 403, message: 'Creator credential is not available for mutation' }, 403],
    ['CREATOR', { allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked' }, 503],
    ['INSTRUCTOR', { allowed: false, statusCode: 403, message: 'Creator credential is not available for mutation' }, 403],
    ['INSTRUCTOR', { allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked' }, 503],
    ['ADMIN', { allowed: false, statusCode: 403, message: 'Creator credential is not available for mutation' }, 403],
  ] as const)('does not read or reserve payout funds for an ineligible %s identity', async (role, decision, statusCode) => {
    eligibilityMock.checkCreatorMutationEligibility.mockResolvedValue(decision);
    const res = mockResponse('creator-1', role);

    await controller.createPayout({ body: { amount: 50_000 }, headers: { 'x-trace-id': 'trace-payout-guard', 'idempotency-key': 'request-key-1' } } as any, res);

    expect(eligibilityMock.checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', role, 'trace-payout-guard');
    expect(res.status).toHaveBeenCalledWith(statusCode);
    expect(res.json.mock.calls[0][0].message).toBe(statusCode === 403
      ? 'Bạn không có quyền thực hiện thao tác này.'
      : 'Chưa xác minh được điều kiện tài khoản. Hãy thử lại sau.');
    expect(prismaMock.instructorPayoutProfile.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.payout.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.instructorEarning.aggregate).not.toHaveBeenCalled();
    expect(prismaMock.instructorEarning.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.payout.create).not.toHaveBeenCalled();
  });

  it('exposes payout creation capability without making a write request', async () => {
    delete process.env.PAYOUT_CREATION_ENABLED;
    const res = mockResponse();

    await controller.getPayoutCapability({ headers: { 'x-trace-id': 'trace-capability' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({ enabled: false, minimumAmount: 50_000, maximumAmount: 10_000_000 }),
      trace_id: 'trace-capability',
    }));
  });

  it('aggregates the filtered creation cohort across statuses and creators before paging', async () => {
    prismaMock.payout.findMany.mockResolvedValue([{
      id: 'payout-page-item',
      instructorId: 'creator-1',
      amount: decimal(50_000),
      bankAccountMasked: '********9012',
      status: 'PENDING',
      adminNote: null,
      processedAt: null,
      settledAt: null,
      transferStartedAt: null,
      attemptCount: 0,
      createdAt: new Date('2026-11-05T02:00:00.000Z'),
      updatedAt: new Date('2026-11-05T02:00:00.000Z'),
      attempts: [],
    }]);
    prismaMock.payout.count.mockResolvedValue(21);
    prismaMock.$queryRaw.mockResolvedValue([
      { statusGrouped: 0, bucketGrouped: 0, status: 'PENDING', bucketKey: '2026-11-05', requestCount: '2', totalAmount: '100000', creatorCount: '1' },
      { statusGrouped: 0, bucketGrouped: 0, status: 'APPROVED', bucketKey: '2026-11-05', requestCount: '1', totalAmount: '70000', creatorCount: '1' },
      { statusGrouped: 0, bucketGrouped: 0, status: 'PAID', bucketKey: '2026-11-04', requestCount: '3', totalAmount: '90000', creatorCount: '1' },
      { statusGrouped: 0, bucketGrouped: 1, status: 'PENDING', bucketKey: null, requestCount: '7', totalAmount: '350000', creatorCount: '1' },
      { statusGrouped: 0, bucketGrouped: 1, status: 'APPROVED', bucketKey: null, requestCount: '4', totalAmount: '280000', creatorCount: '1' },
      { statusGrouped: 0, bucketGrouped: 1, status: 'REJECTED', bucketKey: null, requestCount: '1', totalAmount: '30000', creatorCount: '1' },
      { statusGrouped: 0, bucketGrouped: 1, status: 'PAID', bucketKey: null, requestCount: '9', totalAmount: '270000', creatorCount: '1' },
      { statusGrouped: 1, bucketGrouped: 1, status: null, bucketKey: null, requestCount: '21', totalAmount: '930000', creatorCount: '1' },
    ]);

    const res = mockResponse('admin-1', 'ADMIN');
    await controller.listPayouts({
      query: {
        page: '2',
        limit: '10',
        instructorId: 'creator-1',
        from: '2026-11-01T17:00:00.000Z',
        to: '2026-12-01T17:00:00.000Z',
        interval: 'day',
      },
      headers: { 'x-trace-id': 'trace-payout-analytics' },
    } as any, res);

    const body = res.json.mock.calls[0][0];
    expect(res.status).toHaveBeenCalledWith(200);
    expect(body.data.pagination).toEqual({ page: 2, limit: 10, total: 21, totalPages: 3 });
    expect(body.data.items).toHaveLength(1);
    expect(body.data.analytics).toMatchObject({
      totalRequests: 21,
      uniqueCreators: 1,
      totalAmount: 930_000,
      statusTotals: {
        PENDING: { count: 7, amount: 350_000 },
        APPROVED: { count: 4, amount: 280_000 },
        REJECTED: { count: 1, amount: 30_000 },
        PAID: { count: 9, amount: 270_000 },
      },
      series: expect.arrayContaining([
        { bucketKey: '2026-11-05', status: 'PENDING', count: 2, amount: 100_000 },
        { bucketKey: '2026-11-04', status: 'PAID', count: 3, amount: 90_000 },
      ]),
    });
    expect(prismaMock.payout.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 10, take: 10 }));
    const analyticsSql = prismaMock.$queryRaw.mock.calls[0][0] as { sql: string; values: unknown[] };
    expect(analyticsSql.sql).toContain("timezone('Asia/Ho_Chi_Minh', p.created_at AT TIME ZONE 'UTC')");
    expect(analyticsSql.sql).toContain('GROUP BY GROUPING SETS');
    expect(analyticsSql.sql).toContain('p.instructor_id =');
    expect(analyticsSql.sql).toContain("p.created_at < (");
    expect(analyticsSql.values).toContain('creator-1');
  });

  it('khong cho tao payout neu chua co payout profile', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue(null);
    prismaMock.payout.findFirst.mockResolvedValue(null);
    const res = mockResponse();
    await controller.createPayout({ body: { amount: 50_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(normalizeText(res.json.mock.calls[0][0].message)).toContain('thong tin nhan thanh toan');
  });

  it('khong cho tao payout vuot so du kha dung', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue({
      instructorId: 'instructor-1',
      bankAccountMasked: '***1234',
    });
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.findMany.mockResolvedValue([{ id: 'earning-1', netAmount: decimal(50_000), payoutAllocations: [] }]);

    const res = mockResponse();
    await controller.createPayout({ body: { amount: 100_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(normalizeText(res.json.mock.calls[0][0].message)).toContain('vuot qua so du');
  });

  it('khong cho tao payout thu hai khi dang co PENDING', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue({
      instructorId: 'instructor-1',
      bankAccountMasked: '***1234',
    });
    prismaMock.payout.findFirst.mockResolvedValue({ id: 'payout-pending', status: 'PENDING' });
    const res = mockResponse();
    await controller.createPayout({ body: { amount: 50_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(normalizeText(res.json.mock.calls[0][0].message)).toContain('dang co mot yeu cau');
  });

  it('creates immutable allocations for exactly the reserved earnings', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue({ instructorId: 'instructor-1', bankAccount: '123456789012', bankName: 'Bank', accountHolder: 'Creator', bankAccountMasked: '********9012' });
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.findMany.mockResolvedValue([{ id: 'earning-1', netAmount: decimal(100_000), payoutAllocations: [] }]);
    prismaMock.payout.create.mockResolvedValue({ id: '33333333-3333-4333-8333-333333333333', instructorId: 'instructor-1', amount: decimal(100_000) });
    const res = mockResponse();

    await controller.createPayout({ body: { amount: 100_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

    expect(prismaMock.payout.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        allocations: { create: [{ earningId: 'earning-1', amount: 100_000 }] },
        destinationSnapshot: expect.objectContaining({ bankAccount: '123456789012' }),
        minimumAmount: 50_000,
        maximumAmount: 10_000_000,
        idempotencyKey: 'request-key-1',
      }),
    }));
    expect(prismaMock.outboxEvent.upsert).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(prismaMock.outboxEvent.upsert.mock.calls)).not.toContain('123456789012');
    expect(prismaMock.outboxEvent.upsert.mock.calls.map(([args]) => args.create.topic)).toEqual([
      'payment.payout.requested.v1',
      'payment.payout.status-changed.v1',
    ]);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('fails the competing reservation instead of creating a second payout', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue({ instructorId: 'instructor-1', bankAccount: '123456789012', bankName: 'Bank', accountHolder: 'Creator', bankAccountMasked: '********9012' });
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.findMany.mockResolvedValue([{ id: 'earning-1', netAmount: decimal(100_000), payoutAllocations: [] }]);
    prismaMock.payout.create.mockRejectedValue({ code: 'P2002' });
    const res = mockResponse();

    await controller.createPayout({ body: { amount: 100_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

    expect(prismaMock.payout.create).toHaveBeenCalledOnce();
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('rejects a manual PAID label before settlement evidence exists', async () => {
    const existing = {
      id: 'payout-1',
      instructorId: 'instructor-1',
      amount: decimal(100_000),
      status: 'APPROVED',
      adminNote: null,
    };
    prismaMock.payout.findUnique.mockResolvedValue(existing);

    const res = mockResponse('admin-1', 'ADMIN');
    await controller.updatePayout({ params: { id: 'payout-1' }, body: { status: 'PAID' }, headers: {} } as any, res, 'payout-1');

    expect(prismaMock.instructorEarning.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.payout.update).not.toHaveBeenCalled();
    expect(eligibilityMock.checkCreatorMutationEligibility).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('returns a conflict when another admin changes a payout before the locked transition', async () => {
    const pending = {
      id: 'payout-race', instructorId: 'creator-1', amount: decimal(100_000), status: 'PENDING', adminNote: null,
    };
    prismaMock.payout.findUnique
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce({ ...pending, status: 'REJECTED' });
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.updatePayout({
      params: { id: pending.id }, body: { status: 'APPROVED' }, headers: { 'x-trace-id': 'trace-payout-race' },
    } as any, res, pending.id);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json.mock.calls[0][0]).toMatchObject({
      success: false,
      code: 409,
      message: 'Yêu cầu rút tiền vừa được xử lý. Hãy tải lại danh sách.',
      trace_id: 'trace-payout-race',
    });
    expect(prismaMock.payout.update).not.toHaveBeenCalled();
    expect(prismaMock.outboxEvent.upsert).not.toHaveBeenCalled();
    expect(auditMock.writeAuditLog).not.toHaveBeenCalled();
  });

  it('keeps payout settlement disabled until the local sandbox flags are enabled', async () => {
    delete process.env.PAYOUT_SETTLEMENT_ENABLED;
    delete process.env.PAYOUT_SANDBOX_APPROVED;
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.settlePayout({ params: { id: '44444444-4444-4444-8444-444444444444' }, body: { settlementReference: 'DEV-TRANSFER-1' }, headers: { 'idempotency-key': 'settlement-key-off' } } as any, res, '44444444-4444-4444-8444-444444444444');

    expect(res.status).toHaveBeenCalledWith(503);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('settles a payout once and returns the same result for an idempotent repeat', async () => {
    process.env.PAYOUT_SETTLEMENT_ENABLED = 'true';
    process.env.PAYOUT_SANDBOX_APPROVED = 'true';
    const { transaction } = setupSettlementMocks();
    const request = {
      params: { id: '44444444-4444-4444-8444-444444444444' },
      body: { settlementReference: 'DEV-TRANSFER-1', transferredAt: '2026-11-06T12:00:00.000Z' },
      headers: { 'idempotency-key': 'settlement-key-1', 'x-trace-id': 'trace-settlement' },
    } as any;
    const firstResponse = mockResponse('admin-1', 'ADMIN');
    const duplicateResponse = mockResponse('admin-1', 'ADMIN');

    await controller.settlePayout(request, firstResponse, '44444444-4444-4444-8444-444444444444');
    await controller.settlePayout(request, duplicateResponse, '44444444-4444-4444-8444-444444444444');

    expect(firstResponse.status).toHaveBeenCalledWith(200);
    expect(duplicateResponse.status).toHaveBeenCalledWith(200);
    expect(transaction.payout.update).toHaveBeenCalledOnce();
    expect(transaction.payoutAllocation.updateMany).toHaveBeenCalledOnce();
    expect(transaction.payoutAttempt.updateMany).toHaveBeenCalledOnce();
    expect(transaction.outboxEvent.upsert).toHaveBeenCalledOnce();
    expect(transaction.outboxEvent.upsert.mock.calls[0]?.[0].create.payload).toEqual(expect.objectContaining({ status: 'PAID' }));
    expect(transaction.payout.findUnique).toHaveBeenCalledTimes(3);
  });

  it('finalizes a previously approved payout with an active attempt only once on manual approval', async () => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    vi.stubEnv('PAYOUT_SETTLEMENT_ENABLED', 'false');
    vi.stubEnv('PAYOUT_SANDBOX_APPROVED', 'false');
    const { transaction } = setupSettlementMocks();
    const id = '44444444-4444-4444-8444-444444444444';
    const request = {
      body: { manualTransferConfirmed: true },
      headers: { 'idempotency-key': `manual-approval:${id}` },
    } as any;
    const firstResponse = mockResponse('admin-1', 'ADMIN');
    const duplicateResponse = mockResponse('admin-1', 'ADMIN');

    await controller.settlePayout(request, firstResponse, id);
    await controller.settlePayout(request, duplicateResponse, id);

    expect(firstResponse.status).toHaveBeenCalledWith(200);
    expect(duplicateResponse.status).toHaveBeenCalledWith(200);
    expect(transaction.payoutAllocation.updateMany).toHaveBeenCalledOnce();
    expect(transaction.payoutAttempt.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'attempt-settle-1', status: { in: ['IN_PROGRESS', 'UNKNOWN'] } },
      data: { status: 'SETTLED', actorId: 'admin-1', settledAt: expect.any(Date) },
    });
    expect(transaction.payout.update).toHaveBeenCalledExactlyOnceWith({
      where: { id },
      data: expect.objectContaining({ status: 'PAID', settlementReference: null }),
    });
    expect(transaction.outboxEvent.upsert).toHaveBeenCalledOnce();
    expect(transaction.outboxEvent.upsert.mock.calls[0]?.[0].create.payload).toMatchObject({ status: 'PAID' });
  });

  it('rolls back allocation settlement if the transfer attempt changed concurrently', async () => {
    process.env.PAYOUT_SETTLEMENT_ENABLED = 'true';
    process.env.PAYOUT_SANDBOX_APPROVED = 'true';
    const { transaction, getRollbackCount } = setupSettlementMocks(0);
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.settlePayout({
      params: { id: '44444444-4444-4444-8444-444444444444' },
      body: { settlementReference: 'DEV-TRANSFER-2' },
      headers: { 'idempotency-key': 'settlement-key-2' },
    } as any, res, '44444444-4444-4444-8444-444444444444');

    expect(res.status).toHaveBeenCalledWith(409);
    expect(transaction.payoutAllocation.updateMany).toHaveBeenCalledOnce();
    expect(transaction.payoutAttempt.updateMany).toHaveBeenCalledOnce();
    expect(getRollbackCount()).toBe(1);
    expect(transaction.payout.update).not.toHaveBeenCalled();
    expect(transaction.outboxEvent.upsert).not.toHaveBeenCalled();
  });

  it('rejects a payout finalization when it has no immutable earning allocations', async () => {
    const existing = {
      id: 'payout-1', instructorId: 'instructor-1', amount: decimal(100_000), status: 'APPROVED', adminNote: null,
    };
    prismaMock.payout.findUnique.mockResolvedValue(existing);
    prismaMock.payoutAllocation.findMany.mockResolvedValue([]);
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.updatePayout({ params: { id: 'payout-1' }, body: { status: 'REJECTED', adminNote: 'Duplicate request' }, headers: {} } as any, res, 'payout-1');

    expect(res.status).toHaveBeenCalledWith(500);
    expect(prismaMock.instructorEarning.updateMany).not.toHaveBeenCalled();
  });
});
