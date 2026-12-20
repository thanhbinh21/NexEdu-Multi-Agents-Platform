import * as sepay from '../../src/lib/sepay.js';
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminTransactionsController } from '../../src/reconciliation/admin-transactions.controller.js';
import { hashEvidence } from '@lms/nestjs-common';
import { PayoutController, selectEarningsForAmount } from '../../src/payout/payout.controller.js';

import { classifyOrderSources, payoutMode, payoutSource } from '../../src/lib/payout-source.js';

vi.mock('../../src/lib/payout-source.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/lib/payout-source.js')>(),
  payoutMode: vi.fn(() => 'live'),
  payoutSource: vi.fn(async () => 'live'),
  classifyOrderSources: vi.fn(async (_tx, ids: string[]) => new Map(ids.map((id) => [id, 'live']))),
}));

const prismaMock = vi.hoisted(() => ({
  instructorPayoutProfile: { findUnique: vi.fn() },
  payout: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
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
    findMany: vi.fn(),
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
    setHeader: vi.fn(),
    json: vi.fn((body) => body),
  };
  return res;
}

const profile = { instructorId: 'creator-1', bankAccount: '123456789012', bankName: 'Bank', accountHolder: 'Creator', bankAccountMasked: '********9012', updatedAt: new Date(0) };
const profileVersion = createHmac('sha256', 'unit-key').update(JSON.stringify([
  'PAYOUT_PROFILE', profile.instructorId, profile.updatedAt, profile.bankName, profile.bankAccount, profile.accountHolder,
])).digest('hex');

function setupSettlementMocks(attemptUpdateCount = 1) {
  let currentPayout: Record<string, unknown> = {
    id: '44444444-4444-4444-8444-444444444444',
    instructorId: 'creator-1',
    amount: decimal(100_000),
    status: 'APPROVED',
    adminNote: null,
    bankAccountMasked: '********9012',
    attemptCount: 1, transferStartedBy: 'sender',
    destinationSnapshot: { approvedBy: 'reviewer', bankName: 'Example Bank', bankAccount: '123456789012', accountHolder: 'Creator' },
    settledAt: null,
    settlementReference: null,
    settlementIdempotencyKey: null,
    settlementRequestHash: null,
  };
  const destinationSnapshot = currentPayout.destinationSnapshot;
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
        where?.status === 'UNKNOWN' ? null : {
          id: '55555555-5555-4555-8555-555555555555', payoutId: currentPayout.id, status: 'IN_PROGRESS',
          attemptNumber: 1, actorId: 'sender', amount: decimal(100_000), destinationSnapshot,
        },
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
      findUnique: vi.fn().mockResolvedValue({ instructorId: 'creator-1', netAmount: decimal(200_000) }),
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
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'unit-key');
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
    prismaMock.payoutAttempt.findFirst.mockReset().mockResolvedValue(null);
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

    await controller.createPayout({ body: { profileVersion, amount: 50_000 }, headers: {} } as any, res);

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

    await controller.createPayout({ body: { profileVersion, amount: 50_000 }, headers: { 'x-trace-id': 'trace-payout-guard', 'idempotency-key': 'request-key-1' } } as any, res);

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

  it('identifies simulated settlements without fetching bank snapshots into Creator history', async () => {
    const paid = { instructorId: 'creator-1', amount: decimal(500_000), status: 'PAID', attempts: [] };
    prismaMock.payout.findMany.mockResolvedValueOnce([{ ...paid, id: 'sim' }, { ...paid, id: 'bank' }])
      .mockResolvedValueOnce([{ id: 'sim' }]);
    const res = mockResponse();
    await controller.listMyPayouts({ headers: {} } as any, res);
    const items = res.json.mock.calls[0][0].data;
    expect(items[0]).toMatchObject({ id: 'sim', simulation: true });
    expect(items[1]).not.toHaveProperty('simulation');
    expect(prismaMock.payout.findMany.mock.calls[0][0].select).not.toHaveProperty('destinationSnapshot');
    expect(prismaMock.payout.findMany.mock.calls[1][0]).toEqual({
      where: { id: { in: ['sim', 'bank'] }, destinationSnapshot: { path: ['settlement', 'simulation'], equals: true } },
      select: { id: true },
    });
  });

  it('identifies test-source active requests in Creator history without exposing bank details', async () => {
    prismaMock.payout.findMany.mockResolvedValueOnce([
      { id: 'test-active', instructorId: 'creator-1', amount: decimal(200_000), status: 'APPROVED', attempts: [{ status: 'IN_PROGRESS' }] },
      { id: 'live-active', instructorId: 'creator-1', amount: decimal(100_000), status: 'PENDING', attempts: [] },
    ]);
    prismaMock.payoutAllocation.findMany.mockResolvedValue([
      { payoutId: 'test-active', earning: { orderId: 'test-order' } },
      { payoutId: 'live-active', earning: { orderId: 'live-order' } },
    ]);
    vi.mocked(classifyOrderSources).mockResolvedValueOnce(new Map([['test-order', 'test'], ['live-order', 'live']]));

    const res = mockResponse();
    await controller.listMyPayouts({ headers: {} } as any, res);

    expect(res.json.mock.calls[0][0].data).toEqual([
      expect.objectContaining({ id: 'test-active', status: 'APPROVED', simulation: true }),
      expect.objectContaining({ id: 'live-active', status: 'PENDING' }),
    ]);
    expect(res.json.mock.calls[0][0].data[1]).not.toHaveProperty('simulation');
    expect(prismaMock.payoutAllocation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { payoutId: { in: ['test-active', 'live-active'] }, status: 'RESERVED' },
      select: { payoutId: true, earning: { select: { orderId: true } } },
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
    await controller.createPayout({ body: { profileVersion, amount: 50_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(normalizeText(res.json.mock.calls[0][0].message)).toContain('thong tin nhan thanh toan');
  });

  it('khong cho tao payout vuot so du kha dung', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue(profile);
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.findMany.mockResolvedValue([{ id: 'earning-1', netAmount: decimal(50_000), payoutAllocations: [] }]);

    const res = mockResponse();
    await controller.createPayout({ body: { profileVersion, amount: 100_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(normalizeText(res.json.mock.calls[0][0].message)).toContain('vuot qua so du');
  });

  it('khong cho tao payout thu hai khi dang co PENDING', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue(profile);
    prismaMock.payout.findFirst.mockResolvedValue({ id: 'payout-pending', status: 'PENDING' });
    const res = mockResponse();
    await controller.createPayout({ body: { profileVersion, amount: 50_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(normalizeText(res.json.mock.calls[0][0].message)).toContain('dang co mot yeu cau');
  });

  it('blocks a concurrent profile replacement even with identical last four digits', async () => {
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue({ ...profile, bankAccount: '999999999012' });
    const res = mockResponse();
    await controller.createPayout({ body: { profileVersion, amount: 50000 }, headers: { 'idempotency-key': 'request-stale' } } as any, res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(prismaMock.instructorEarning.findMany).not.toHaveBeenCalled();
    expect(prismaMock.payout.create).not.toHaveBeenCalled();
  });

  it('reserves FIFO earnings from only the validated current mode', async () => {
    vi.mocked(payoutMode).mockReturnValueOnce('test');
    vi.mocked(classifyOrderSources).mockResolvedValueOnce(new Map([
      ['order-test-1', 'test'], ['order-test-2', 'test'], ['order-live', 'live'], ['order-unknown', null],
    ]));
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue(profile);
    prismaMock.instructorEarning.findMany.mockResolvedValue([
      { id: 'test-1', orderId: 'order-test-1', netAmount: decimal(25_000), payoutAllocations: [] },
      { id: 'test-2', orderId: 'order-test-2', netAmount: decimal(25_000), payoutAllocations: [] },
      { id: 'live', orderId: 'order-live', netAmount: decimal(50_000), payoutAllocations: [] },
      { id: 'unknown', orderId: 'order-unknown', netAmount: decimal(50_000), payoutAllocations: [] },
    ]);
    prismaMock.payout.create.mockResolvedValue({ id: '66666666-6666-4666-8666-666666666666', instructorId: 'creator-1', amount: decimal(50_000) });
    const res = mockResponse();

    await controller.createPayout({ body: { profileVersion, amount: 50_000 }, headers: { 'idempotency-key': 'request-key-test' } } as any, res);

    expect(classifyOrderSources).toHaveBeenCalledOnce();
    expect(prismaMock.payout.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        allocations: { create: [{ earningId: 'test-1', amount: 25_000 }, { earningId: 'test-2', amount: 25_000 }] },
      }),
    }));
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('creates immutable allocations for exactly the reserved earnings', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue(profile);
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.findMany.mockResolvedValue([{ id: 'earning-1', orderId: 'order-1', netAmount: decimal(100_000), payoutAllocations: [] }]);
    prismaMock.payout.create.mockResolvedValue({ id: '33333333-3333-4333-8333-333333333333', instructorId: 'instructor-1', amount: decimal(100_000) });
    const res = mockResponse();

    await controller.createPayout({ body: { profileVersion, amount: 100_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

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
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue(profile);
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.findMany.mockResolvedValue([{ id: 'earning-1', orderId: 'order-1', netAmount: decimal(100_000), payoutAllocations: [] }]);
    prismaMock.payout.create.mockRejectedValue({ code: 'P2002' });
    const res = mockResponse();

    await controller.createPayout({ body: { profileVersion, amount: 100_000 }, headers: { 'idempotency-key': 'request-key-1' } } as any, res);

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

  it('prepares one transfer attempt atomically when an admin approves a payout', async () => {
    const pending = {
      id: '88888888-8888-4888-8888-888888888888', instructorId: 'creator-1', amount: decimal(200_000), status: 'PENDING',
      adminNote: null, attemptCount: 0, destinationSnapshot: {
        bankName: 'Example Bank', bankAccount: '123456789012', accountHolder: 'Creator', bankAccountMasked: '********9012',
      },
    };
    const approved = { ...pending, status: 'APPROVED' };
    prismaMock.payout.findUnique.mockResolvedValueOnce(pending).mockResolvedValueOnce(pending);
    prismaMock.payout.update.mockResolvedValue(approved);
    prismaMock.payoutAttempt.create.mockResolvedValue({ id: 'attempt-created', attemptNumber: 1, status: 'IN_PROGRESS' });
    const res = mockResponse('reviewer', 'ADMIN');

    await controller.updatePayout({
      params: { id: pending.id }, body: { status: 'APPROVED' }, headers: { 'x-user-id': 'reviewer' },
    } as any, res, pending.id);

    expect(payoutSource).toHaveBeenCalled();
    expect(prismaMock.payoutAttempt.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      payoutId: pending.id, attemptNumber: 1, status: 'IN_PROGRESS', actorId: 'reviewer', amount: pending.amount,
      destinationSnapshot: expect.objectContaining({ memoFormat: 'NX36' }),
    }) });
    expect(prismaMock.payout.update).toHaveBeenCalledWith({ where: { id: pending.id }, data: expect.objectContaining({
      status: 'APPROVED', attemptCount: 1, transferStartedBy: 'reviewer',
    }) });
    expect(res.json.mock.calls[0][0]).toEqual(expect.objectContaining({ success: true }));
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('requires evidence and scoped reauth on the legacy NOT_SENT route', async () => {
    prismaMock.payoutAttempt.updateMany.mockResolvedValue({ count: 0 });
    const res = mockResponse('reviewer', 'ADMIN');
    await controller.reconcilePayoutTransferNotSent({ headers: {}, body: { attemptId: 'attempt-1', reason: 'No debit confirmed' } } as any, res, 'payout-1');
    expect(res.status).toHaveBeenCalledWith(400);
    expect(prismaMock.payoutAttempt.updateMany).not.toHaveBeenCalled();
    expect(authorityMock.consumeAdminReauthProof).not.toHaveBeenCalled();
  });

  const payoutId = '44444444-4444-4444-8444-444444444444';
  const attemptId = '55555555-5555-4555-8555-555555555555';
  const commandId = '66666666-6666-4666-8666-666666666666';
  function setupUnknown() {
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'local-unit-secret');
    const destinationSnapshot = { bankName: 'Example Bank', bankAccount: '123456789012', accountHolder: 'Creator' };
    const amount = decimal(100_000);
    const attempt = { id: attemptId, payoutId, attemptNumber: 1, status: 'UNKNOWN', actorId: 'sender', amount,
      destinationSnapshot, createdAt: new Date(Date.now() - 120_000), reconciliationCommandId: null };
    const payout = { id: payoutId, status: 'APPROVED', amount, attemptCount: 1, attempts: [attempt], destinationSnapshot };
    prismaMock.payout.findUnique.mockResolvedValue(payout);
    prismaMock.payoutAttempt.findUnique.mockImplementation(async ({ where }) => where.id === attemptId ? attempt : null);
    prismaMock.payoutAttempt.updateMany.mockResolvedValue({ count: 1 });
    const destinationFingerprint = createHmac('sha256', 'local-unit-secret')
      .update(hashEvidence({ purpose: 'PAYOUT_ATTEMPT_DESTINATION', attemptId, destination: destinationSnapshot })).digest('hex');
    const command = { commandId, attemptId, outcome: 'NOT_SENT', reason: 'Bank confirmed cancellation', evidence: {
      reference: 'BANK-CASE-41', instructionReference: 'BANK-INSTRUCTION-41', documentSha256: 'a'.repeat(64), observedAt: new Date().toISOString(),
      amountVnd: 100_000, destinationFingerprint, reviewedBankEvidence: true, finalResult: 'NOT_EXECUTED_NO_PENDING',
    } };
    return { attempt, command };
  }

  it('binds the entire final bank decision to one scoped proof and writes the independent receipt', async () => {
    const { command } = setupUnknown();
    const res = mockResponse('reviewer', 'ADMIN');
    await controller.reconcilePayoutTransferNotSent({ headers: {}, body: { ...command, reauthToken: 'current-proof' } } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(authorityMock.consumeAdminReauthProof).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'reviewer', operation: 'PAYOUT_SETTLE', targetId: payoutId,
      payloadHash: hashEvidence({ purpose: 'PAYOUT_TRANSFER_RECONCILIATION', payoutId, ...command }),
    }));
    expect(prismaMock.payoutAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      status: 'FAILED', reconciliationCommandId: commandId, reconciliationEvidence: expect.objectContaining({
        actorId: 'reviewer', initiatorId: 'sender', proofId: 'proof-1', origin: 'ADMIN_BANK_EVIDENCE_ATTESTATION', outcome: 'NOT_SENT',
      }),
    }) }));
    expect(prismaMock.payoutAllocation.updateMany).not.toHaveBeenCalled();
  });

  it.each(['self', 'unattributed', 'old', 'predates', 'future', 'amount', 'destination', 'pending', 'no proof', 'no capability'])('holds the original attempt for %s evidence', async (problem) => {
    const { command, attempt } = setupUnknown();
    let actor = 'reviewer';
    if (problem === 'self') actor = 'sender';
    if (problem === 'unattributed') attempt.actorId = '';
    if (problem === 'old') command.evidence.observedAt = new Date(Date.now() - 16 * 60_000).toISOString();
    if (problem === 'predates') command.evidence.observedAt = new Date(attempt.createdAt.getTime() - 1000).toISOString();
    if (problem === 'future') command.evidence.observedAt = new Date(Date.now() + 6 * 60_000).toISOString();
    if (problem === 'amount') command.evidence.amountVnd++;
    if (problem === 'destination') command.evidence.destinationFingerprint = 'b'.repeat(64);
    if (problem === 'pending') command.evidence.finalResult = 'PENDING';
    if (problem === 'no proof') authorityMock.consumeAdminReauthProof.mockResolvedValueOnce({ valid: false, code: 403 });
    if (problem === 'no capability') authorityMock.verifyAdminCapability.mockResolvedValueOnce({ allowed: false, code: 403 });
    const res = mockResponse(actor, 'ADMIN');
    await controller.reconcilePayoutTransferNotSent({ headers: {}, body: { ...command, reauthToken: 'proof' } } as any, res, payoutId);
    expect(res.status.mock.calls[0][0]).toBeGreaterThanOrEqual(400);
    expect(prismaMock.payoutAttempt.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.payout.update).not.toHaveBeenCalled();
  });

  it('reads an expired committed receipt without consuming a second proof', async () => {
    const { command, attempt } = setupUnknown();
    command.evidence.observedAt = new Date(Date.now() - 20 * 60_000).toISOString();
    const payloadHash = hashEvidence({ purpose: 'PAYOUT_TRANSFER_RECONCILIATION', payoutId, ...command });
    prismaMock.payoutAttempt.findUnique.mockResolvedValueOnce({
      ...attempt, status: 'FAILED', reconciliationEvidence: { origin: 'ADMIN_BANK_EVIDENCE_ATTESTATION', outcome: 'NOT_SENT' },
      reconciliationRequestHash: hashEvidence({ actorId: 'reviewer', payloadHash }),
    });
    const res = mockResponse('reviewer', 'ADMIN');
    await controller.reconcilePayoutTransferNotSent({ headers: {}, body: command } as any, res, payoutId);
    expect(res.json.mock.calls[0][0].data).toEqual({ status: 'FAILED', attemptId, duplicate: true });
    expect(authorityMock.consumeAdminReauthProof).not.toHaveBeenCalled();
    expect(prismaMock.payout.update).not.toHaveBeenCalled();
  });

  it('shows operator-entered bank references as manually recorded in the payout ledger', async () => {
    const payout = {
      findMany: vi.fn().mockResolvedValue([{ id: 'paid', amount: 100_000, status: 'PAID', settlementReference: 'BANK-REF' }]),
      count: vi.fn().mockResolvedValue(1),
      aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 100_000 } }),
    };
    const res = mockResponse('admin-1', 'ADMIN');
    await new AdminTransactionsController({ payout } as any).list({ query: { tab: 'payout' }, headers: {} } as any, res);
    expect(res.json.mock.calls[0][0].data.items[0]).toMatchObject({ providerVerified: false, verificationStatus: 'MANUAL_RECORDED' });
  });

  it('keeps payout settlement disabled until the local sandbox flags are enabled', async () => {
    delete process.env.PAYOUT_SETTLEMENT_ENABLED;
    delete process.env.PAYOUT_SANDBOX_APPROVED;
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.settlePayout({ params: { id: '44444444-4444-4444-8444-444444444444' }, body: { attemptId, debitConfirmed: true, settlementReference: 'DEV-TRANSFER-1' }, headers: { 'idempotency-key': 'settlement-key-off' } } as any, res, '44444444-4444-4444-8444-444444444444');

    expect(res.status).toHaveBeenCalledWith(503);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('never accepts a synthetic settlement command against real earnings', async () => {
    vi.stubEnv('PAYOUT_SETTLEMENT_ENABLED', 'true');
    vi.stubEnv('PAYOUT_SANDBOX_APPROVED', 'true');
    const { transaction } = setupSettlementMocks();
    const res = mockResponse('admin-1', 'ADMIN');
    await controller.settlePayout({ headers: { 'idempotency-key': 'synthetic-denied' },
      body: { attemptId, debitConfirmed: true, settlementReference: 'DEV-TRANSFER-3' } } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(transaction.payout.update).not.toHaveBeenCalled();
  });

  it('settles a payout once and returns the same result for an idempotent repeat', async () => {
    process.env.PAYOUT_SETTLEMENT_ENABLED = 'true';
    process.env.PAYOUT_SANDBOX_APPROVED = 'true';
    vi.mocked(payoutMode).mockReturnValueOnce('test');
    vi.mocked(payoutSource).mockResolvedValueOnce('test');
    const { transaction } = setupSettlementMocks();
    const request = {
      params: { id: '44444444-4444-4444-8444-444444444444' },
      body: { attemptId, debitConfirmed: true, settlementReference: 'DEV-TRANSFER-1', transferredAt: '2026-11-06T12:00:00.000Z' },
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

  it.each([undefined, '', '   ', 'AB'])('requires a real reference field (%s)', async bankReference => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    const { transaction } = setupSettlementMocks();
    const res = mockResponse('admin-1', 'ADMIN');
    await controller.settlePayout({ body: { manualTransferConfirmed: true, attemptId, debitConfirmed: true, bankReference },
      headers: { 'idempotency-key': 'manual-invalid' } } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(transaction.payoutAllocation.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    [{ attemptId: '99999999-9999-4999-8999-999999999999' }, {}, 409],
    [{}, { amount: decimal(99999) }, 409],
    [{}, { destinationSnapshot: { ...profile, approvedBy: 'reviewer' } }, 409],
    [{}, { destinationSnapshot: profile }, 409],
    [{}, { destinationSnapshot: { ...profile, approvedBy: 'admin-1' } }, 403],
  ] as const)('blocks stale or inconsistent settlement %j %j', async (body, patch, status) => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    const { transaction, getPayout } = setupSettlementMocks();
    Object.assign(getPayout(), patch);
    const res = mockResponse('admin-1', 'ADMIN');
    await controller.settlePayout({ body: { manualTransferConfirmed: true, attemptId, debitConfirmed: true, bankReference: 'BANK-41', ...body },
      headers: { 'idempotency-key': 'manual-invalid' } } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(status);
    expect(transaction.payoutAllocation.updateMany).not.toHaveBeenCalled();
  });

  it('replays only the original Creator request without exposing bank or audit fields', async () => {
    const amount = 50000;
    const requestHash = hashEvidence({ instructorId: 'creator-1', amount, profileVersion });
    prismaMock.payout.findUnique.mockResolvedValue({ id: payoutId, instructorId: 'creator-1', amount, requestHash,
      adminNote: 'private', destinationSnapshot: profile, settlementReference: 'internal-ref', bankAccountMasked: profile.bankAccountMasked });
    const headers = { 'idempotency-key': 'original-request' };
    const res = mockResponse();
    await controller.createPayout({ body: { amount, profileVersion }, headers } as any, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].data).toMatchObject({ id: payoutId, bankAccountMasked: profile.bankAccountMasked });
    expect(JSON.stringify(res.json.mock.calls)).not.toMatch(/private|internal-ref|123456789012/);
    const changed = mockResponse();
    await controller.createPayout({ body: { amount, profileVersion: 'a'.repeat(64) }, headers } as any, changed);
    expect(changed.status).toHaveBeenCalledWith(409);
    expect(prismaMock.instructorPayoutProfile.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.payout.create).not.toHaveBeenCalled();
  });

  it('keeps the actor and time of an uncertainty report even if audit delivery fails', async () => {
    auditMock.writeAuditLog.mockResolvedValueOnce(false);
    prismaMock.payoutAttempt.updateMany.mockResolvedValue({ count: 1 });
    const res = mockResponse('admin-1', 'ADMIN');
    await controller.markPayoutTransferUncertain({ headers: {}, body: { attemptId, reason: 'Debit pending' } } as any, res, payoutId);
    expect(prismaMock.payoutAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'UNKNOWN', reconciliationEvidence: {
        reportedBy: 'admin-1', reportedAt: expect.any(String),
      } }),
    }));
  });

  it.each(['clear', 'debit', 'unavailable', 'missing evidence', 'submitted', 'stale', 'UNKNOWN', 'SETTLED', 'VERIFIED_SENT', 'initiator', 'session', 'bad proof', 'race'])(
    'cancels only the exact unpaid attempt with independent confirmation (%s)', async scenario => {
      const { attempt, command } = setupUnknown();
      attempt.status = ['UNKNOWN', 'SETTLED', 'VERIFIED_SENT'].includes(scenario) ? scenario : 'IN_PROGRESS';
      const payout = { id: payoutId, instructorId: 'creator', status: 'APPROVED', amount: attempt.amount, attemptCount: 1,
        transferStartedBy: 'sender', destinationSnapshot: { ...attempt.destinationSnapshot, approvedBy: 'sender' } };
      prismaMock.payout.findUnique.mockResolvedValue(payout);
      prismaMock.payoutAttempt.findFirst.mockResolvedValueOnce(attempt).mockResolvedValue(null);
      prismaMock.payoutAllocation.findMany.mockResolvedValue([{ earningId: 'e1', amount: decimal(70000) }, { earningId: 'e2', amount: decimal(30000) }]);
      prismaMock.payoutAllocation.updateMany.mockResolvedValue({ count: 2 });
      prismaMock.payout.update.mockResolvedValue({ ...payout, status: 'REJECTED' });
      if (scenario === 'race') prismaMock.payoutAttempt.updateMany.mockResolvedValueOnce({ count: 0 });
      if (scenario === 'bad proof') authorityMock.consumeAdminReauthProof.mockResolvedValueOnce({ valid: false, code: 403 });
      const session = scenario === 'session';
      if (session) {
        vi.mocked(payoutSource).mockResolvedValueOnce('test');
        vi.mocked(payoutMode).mockReturnValueOnce('test');
      }
      const config = vi.spyOn(sepay, 'loadSePayConfig').mockReturnValue({ webhookMode: session ? 'test' : 'live',
        apiUrl: session ? 'https://userapi-sandbox.sepay.vn/v2' : 'https://userapi.sepay.vn/v2', verifyTimeoutMs: 3000 } as sepay.SePayConfig);
      const read = vi.fn().mockResolvedValue(Response.json({ status: 'success', data: [], meta: { pagination: { total: scenario === 'debit' ? 1 : 0, has_more: false } } }));
      if (scenario === 'unavailable') read.mockRejectedValueOnce(new Error('timeout'));
      vi.stubGlobal('fetch', read);
      const res = mockResponse(session || scenario === 'initiator' ? 'sender' : 'other', 'ADMIN');
      const cancellation = { attemptId: scenario === 'stale' ? commandId : attemptId, neverSubmitted: scenario !== 'submitted', noDebitOrPending: true, evidenceReference: scenario === 'missing evidence' ? undefined : 'REVIEW-43', reauthToken: session ? undefined : 'proof' };
      try {
        await controller.updatePayout({ headers: {}, body: { status: 'REJECTED', adminNote: command.reason, cancellation } } as any, res, payoutId);
      } finally {
        config.mockRestore();
        vi.unstubAllGlobals();
      }
      if (scenario !== 'clear' && !session && scenario !== 'initiator') {
        expect(res.status).toHaveBeenCalledWith(['missing evidence', 'submitted'].includes(scenario) ? 400 : 409);
        expect(prismaMock.payoutAllocation.updateMany).not.toHaveBeenCalled();
        return;
      }
      expect(res.status).toHaveBeenCalledWith(200);
      if (session) expect(authorityMock.consumeAdminReauthProof).not.toHaveBeenCalled();
      expect(read.mock.calls[0][0].searchParams.get('transaction_content')).toBe('NX' + attemptId.replaceAll('-', ''));
      expect(prismaMock.payoutAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }));
      expect(prismaMock.payoutAllocation.updateMany).toHaveBeenCalledWith({ where: { payoutId, status: 'RESERVED' }, data: { status: 'RELEASED' } });
      expect(auditMock.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'PAYOUT_CANCELLED' }));
    });

  it.each(['IN_PROGRESS', 'UNKNOWN', 'VERIFIED_SENT'])('blocks rejection after a concurrent %s', async status => {
    prismaMock.payout.findUnique.mockResolvedValue({ id: payoutId, status: 'APPROVED' });
    prismaMock.payoutAttempt.findFirst.mockResolvedValue({ id: attemptId, status });
    const res = mockResponse('admin-1', 'ADMIN');
    await controller.updatePayout({ headers: {}, body: { status: 'REJECTED', adminNote: 'Review failed' } } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(prismaMock.payoutAllocation.updateMany).not.toHaveBeenCalled();
  });

  it.each(['old proof', 'wrong role', 'unknown', 'duplicate reference'])('rejects %s before payout commit', async problem => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    const { transaction, getRollbackCount } = setupSettlementMocks();
    if (problem === 'old proof') authorityMock.consumeAdminReauthProof.mockResolvedValueOnce({ valid: false, code: 403 });
    if (problem === 'wrong role') authorityMock.verifyAdminCapability.mockResolvedValueOnce({ allowed: false, code: 403 });
    if (problem === 'unknown') transaction.payoutAttempt.findFirst.mockResolvedValueOnce({ id: attemptId } as any);
    if (problem === 'duplicate reference') transaction.payout.update.mockRejectedValueOnce({ code: 'P2002' });
    const res = mockResponse('admin-1', 'ADMIN');
    await controller.settlePayout({ headers: { 'idempotency-key': 'manual-blocked' },
      body: { attemptId, manualTransferConfirmed: true, bankReference: 'BANK-42', debitConfirmed: true } } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(['unknown', 'duplicate reference'].includes(problem) ? 409 : 403);
    if (problem === 'duplicate reference') expect(getRollbackCount()).toBe(1);
    else expect(transaction.payoutAllocation.updateMany).not.toHaveBeenCalled();
    expect(transaction.outboxEvent.upsert).not.toHaveBeenCalled();
  });

  it('reveals bank details without reauth and only returns the caller’s current matching transfer attempt', async () => {
    const destinationSnapshot = { bankName: 'Bank', bankAccount: '123456789012', accountHolder: 'Creator' };
    prismaMock.payout.findUnique.mockResolvedValue({
      id: payoutId, instructorId: 'creator-1', status: 'APPROVED', amount: decimal(100_000), attemptCount: 1,
      bankAccountMasked: '********9012', destinationSnapshot,
    });
    prismaMock.payoutAttempt.findFirst.mockResolvedValue({
      id: attemptId, status: 'IN_PROGRESS', actorId: 'admin-1', attemptNumber: 1, amount: decimal(100_000),
      destinationSnapshot: { ...destinationSnapshot },
    });
    const events: string[] = [];
    auditMock.writeAuditLog.mockImplementationOnce(async () => { events.push('audit'); return true; });
    const res = mockResponse('admin-1', 'ADMIN');
    res.json.mockImplementationOnce(body => { events.push('response'); return body; });

    await controller.revealPayoutBankDetails({ headers: { 'x-user-id': 'admin-1' } } as any, res, payoutId);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(authorityMock.verifyAdminCapability).toHaveBeenCalledWith(expect.objectContaining({
      caller: 'payment-service', userId: 'admin-1', capability: 'finance.payout.reveal_bank',
    }));
    expect(authorityMock.verifyAdminCapability).toHaveBeenCalledWith(expect.objectContaining({
      caller: 'payment-service', userId: 'admin-1', capability: 'finance.payout.settle',
    }));
    expect(authorityMock.consumeAdminReauthProof).not.toHaveBeenCalled();
    expect(auditMock.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'admin-1', actorRole: 'ADMIN', action: 'PAYOUT_BANK_REVEALED', resourceId: payoutId,
      payload: { bankAccountMasked: '********9012' },
    }));
    expect(events).toEqual(['audit', 'response']);
    expect(res.json.mock.calls[0][0].data).toEqual({
      payoutId, bankName: 'Bank', bankAccount: '123456789012', bankAccountMasked: '********9012',
      accountHolder: 'Creator', qrAttemptId: attemptId,
    });
  });

  it('omits the QR attempt when its owner, amount, destination, or freshness does not match', async () => {
    const destinationSnapshot = { bankName: 'Bank', bankAccount: '123456789012', accountHolder: 'Creator' };
    prismaMock.payout.findUnique.mockResolvedValue({
      id: payoutId, instructorId: 'creator-1', status: 'APPROVED', amount: decimal(100_000), attemptCount: 2,
      bankAccountMasked: '********9012', destinationSnapshot,
    });
    const attempts = [
      { id: attemptId, status: 'IN_PROGRESS', actorId: 'other-admin', attemptNumber: 2, amount: decimal(100_000), destinationSnapshot },
      { id: attemptId, status: 'IN_PROGRESS', actorId: 'admin-1', attemptNumber: 2, amount: decimal(99_999), destinationSnapshot },
      { id: attemptId, status: 'IN_PROGRESS', actorId: 'admin-1', attemptNumber: 2, amount: decimal(100_000), destinationSnapshot: { ...destinationSnapshot, bankAccount: '999999999999' } },
      { id: attemptId, status: 'IN_PROGRESS', actorId: 'admin-1', attemptNumber: 1, amount: decimal(100_000), destinationSnapshot },
      null,
    ];

    for (const attempt of attempts) {
      auditMock.writeAuditLog.mockResolvedValueOnce(true);
      prismaMock.payoutAttempt.findFirst.mockResolvedValueOnce(attempt as any);
      const res = mockResponse('admin-1', 'ADMIN');
      await controller.revealPayoutBankDetails({ headers: { 'x-user-id': 'admin-1' } } as any, res, payoutId);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json.mock.calls[0][0].data.qrAttemptId).toBeNull();
    }
  });

  it('omits the QR attempt when payout is not approved', async () => {
    prismaMock.payout.findUnique.mockResolvedValue({
      id: payoutId, instructorId: 'creator-1', status: 'PENDING', amount: decimal(100_000), attemptCount: 0,
      bankAccountMasked: '********9012', destinationSnapshot: profile,
    });
    auditMock.writeAuditLog.mockResolvedValueOnce(true);
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.revealPayoutBankDetails({ headers: { 'x-user-id': 'admin-1' } } as any, res, payoutId);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].data.qrAttemptId).toBeNull();
    expect(authorityMock.verifyAdminCapability).toHaveBeenCalledOnce();
    expect(prismaMock.payoutAttempt.findFirst).not.toHaveBeenCalled();
  });

  it('omits the QR attempt when the caller lacks payout settlement capability', async () => {
    const destinationSnapshot = { bankName: 'Bank', bankAccount: '123456789012', accountHolder: 'Creator' };
    prismaMock.payout.findUnique.mockResolvedValue({
      id: payoutId, instructorId: 'creator-1', status: 'APPROVED', amount: decimal(100_000), attemptCount: 1,
      bankAccountMasked: '********9012', destinationSnapshot,
    });
    auditMock.writeAuditLog.mockResolvedValueOnce(true);
    authorityMock.verifyAdminCapability
      .mockResolvedValueOnce({ allowed: true, code: 200, message: 'OK', grantId: 'reveal-grant' })
      .mockResolvedValueOnce({ allowed: false, code: 403, message: 'Denied' });
    prismaMock.payoutAttempt.findFirst.mockResolvedValue({
      id: attemptId, status: 'IN_PROGRESS', actorId: 'admin-1', attemptNumber: 1, amount: decimal(100_000),
      destinationSnapshot,
    });
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.revealPayoutBankDetails({ headers: { 'x-user-id': 'admin-1' } } as any, res, payoutId);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].data.qrAttemptId).toBeNull();
  });

  it('denies bank reveal before reading or auditing when reveal capability is absent', async () => {
    authorityMock.verifyAdminCapability.mockResolvedValueOnce({ allowed: false, code: 403, message: 'Denied' });
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.revealPayoutBankDetails({ headers: { 'x-user-id': 'admin-1' } } as any, res, payoutId);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(prismaMock.payout.findUnique).not.toHaveBeenCalled();
    expect(auditMock.writeAuditLog).not.toHaveBeenCalled();
    expect(JSON.stringify(res.json.mock.calls)).not.toContain(profile.bankAccount);
  });

  it('denies bank reveal when durable audit fails', async () => {
    prismaMock.payout.findUnique.mockResolvedValue({ id: payoutId, destinationSnapshot: profile });
    auditMock.writeAuditLog.mockResolvedValueOnce(false);
    const res = mockResponse('admin-1', 'ADMIN');
    await controller.revealPayoutBankDetails({ headers: {} } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain(profile.bankAccount);
  });

  it.each(['wrong owner', 'overallocated'])('rolls back inconsistent earning (%s)', async problem => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    const { transaction, getRollbackCount } = setupSettlementMocks();
    transaction.instructorEarning.findUnique.mockResolvedValueOnce({
      instructorId: problem === 'wrong owner' ? 'creator-2' : 'creator-1', netAmount: decimal(problem === 'overallocated' ? 50000 : 100000),
    });
    const res = mockResponse('admin-1', 'ADMIN');
    await controller.settlePayout({ headers: { 'idempotency-key': 'mismatched-earning' },
      body: { attemptId, manualTransferConfirmed: true, bankReference: 'BANK-42', debitConfirmed: true } } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(getRollbackCount()).toBe(1);
    expect(transaction.outboxEvent.upsert).not.toHaveBeenCalled();
  });

  it('finalizes a previously approved payout with an active attempt only once on manual approval', async () => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    vi.stubEnv('PAYOUT_SETTLEMENT_ENABLED', 'false');
    vi.stubEnv('PAYOUT_SANDBOX_APPROVED', 'false');
    const { transaction } = setupSettlementMocks();
    const id = '44444444-4444-4444-8444-444444444444';
    const request = {
      body: { manualTransferConfirmed: true, attemptId, debitConfirmed: true, bankReference: ' BANK-41 ', note: 'Internal' },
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
      where: { id: attemptId, status: 'IN_PROGRESS' },
      data: { status: 'SETTLED', providerReference: 'BANK-41', settledAt: expect.any(Date) },
    });
    expect(transaction.payout.update).toHaveBeenCalledExactlyOnceWith({
      where: { id },
      data: expect.objectContaining({ status: 'PAID', settlementReference: 'BANK-41',
        destinationSnapshot: expect.objectContaining({ settlement: expect.objectContaining({
          actorId: 'admin-1', proofId: 'proof-1', attemptId, note: 'Internal',
        }) }) }),
    });
    expect(transaction.outboxEvent.upsert).toHaveBeenCalledOnce();
    expect(transaction.outboxEvent.upsert.mock.calls[0]?.[0].create.payload).toMatchObject({ status: 'PAID' });
  });

  it('requires the exact verified reference and preserves the independent receipt through settlement', async () => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    const { transaction, getPayout } = setupSettlementMocks();
    const snapshot = getPayout().destinationSnapshot;
    Object.assign(getPayout(), { settlementReference: 'BANK-41' });
    const attempt = {
      id: attemptId, payoutId, attemptNumber: 1, amount: decimal(100000), actorId: 'sender', status: 'VERIFIED_SENT',
      destinationSnapshot: snapshot, providerReference: 'BANK-41',
      reconciliationEvidence: { origin: 'ADMIN_BANK_EVIDENCE_ATTESTATION', outcome: 'SENT' },
    };
    for (const bankReference of ['BANK-42', 'BANK-41']) {
      transaction.payoutAttempt.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(attempt);
      const res = mockResponse('admin-1', 'ADMIN');
      await controller.settlePayout({ headers: { 'idempotency-key': 'verified-settlement' },
        body: { manualTransferConfirmed: true, attemptId, debitConfirmed: true, bankReference } } as any, res, payoutId);
      expect(res.status).toHaveBeenCalledWith(bankReference === 'BANK-41' ? 200 : 409);
    }
    const destinationFingerprint = createHmac('sha256', 'unit-key').update(hashEvidence({
      purpose: 'PAYOUT_ATTEMPT_DESTINATION', attemptId,
      destination: { bankName: 'Example Bank', bankAccount: '123456789012', accountHolder: 'Creator' },
    })).digest('hex');
    expect(authorityMock.consumeAdminReauthProof).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      actorId: 'admin-1', targetId: payoutId, operation: 'PAYOUT_SETTLE',
      payloadHash: hashEvidence({ payoutId, attemptId, settlementReference: 'BANK-41', amountVnd: 100000, destinationFingerprint, debitConfirmed: true }),
    }));
    expect(transaction.payoutAttempt.updateMany.mock.calls[0][0].data).not.toHaveProperty('reconciliationEvidence');
  });

  it('preserves the whole attempt UUID in the configured NX + 25 alphanumeric characters', async () => {
    const snapshot = { ...profile, memoFormat: 'NX36' };
    prismaMock.payout.findUnique.mockResolvedValue({
      id: payoutId, amount: decimal(50000), status: 'APPROVED', destinationSnapshot: profile,
      attempts: [{ id: attemptId, actorId: 'sender', status: 'IN_PROGRESS', amount: decimal(50000), destinationSnapshot: snapshot }],
    });
    const res = mockResponse('sender', 'ADMIN');
    await controller.getPayoutTransferDetails({ headers: {} } as any, res, payoutId);
    const memo = res.json.mock.calls[0][0].data.simulationContent;
    expect(memo).toMatch(/^NX[0-9A-Z]{25}$/);
    expect(memo.slice(2)).toBe(BigInt('0x' + attemptId.replaceAll('-', '')).toString(36).padStart(25, '0').toUpperCase());
  });

  it('distinguishes the initiating Admin from a competing operator in transfer details', async () => {
    prismaMock.payout.findUnique.mockResolvedValue({
      id: payoutId, amount: decimal(50000), status: 'APPROVED', destinationSnapshot: profile,
      transferStartedBy: 'sender', attempts: [{ id: attemptId, actorId: 'sender', status: 'IN_PROGRESS', amount: decimal(50000), destinationSnapshot: profile }],
    });
    for (const actor of ['sender', 'other']) {
      const res = mockResponse(actor, 'ADMIN');
      await controller.getPayoutTransferDetails({ headers: {} } as any, res, payoutId);
      const data = res.json.mock.calls[0][0].data;
      expect(data.attempts[0].startedByMe).toBe(actor === 'sender');
      expect(data.simulationContent).toBe('NX' + attemptId.replace(/-/g, '').toUpperCase());
      expect(data.processedBy).toBeNull();
      expect(JSON.stringify(data)).not.toContain(profile.bankAccount);
    }
  });

  it('returns a committed start after ACK loss and rejects another Admin using that key', async () => {
    prismaMock.payout.findUnique.mockResolvedValue({ id: payoutId, status: 'APPROVED', amount: decimal(50000),
      attemptCount: 0, destinationSnapshot: { ...profile, approvedBy: 'reviewer' } });
    prismaMock.payoutAttempt.create.mockImplementation(async ({ data }) => {
      const attempt = { ...data, id: attemptId };
      prismaMock.payoutAttempt.findUnique.mockResolvedValue(attempt);
      return attempt;
    });
    prismaMock.payout.update.mockResolvedValue({});
    for (const [actor, status] of [['sender', 201], ['sender', 200], ['other', 409]] as const) {
      const res = mockResponse(actor, 'ADMIN');
      await controller.startPayoutTransfer({ headers: { 'idempotency-key': 'payout-start-1' } } as any, res, payoutId);
      expect(res.status).toHaveBeenCalledWith(status);
    }
    expect(prismaMock.payoutAttempt.create).toHaveBeenCalledOnce();
    expect(prismaMock.payoutAllocation.updateMany).not.toHaveBeenCalled();
  });

  it('releases exactly once on rejection after approval without a blocking attempt', async () => {
    const row = { id: payoutId, instructorId: 'creator-1', status: 'APPROVED', amount: decimal(50000), destinationSnapshot: { approvedBy: 'reviewer' } };
    prismaMock.payout.findUnique.mockResolvedValue(row);
    prismaMock.payoutAllocation.findMany.mockResolvedValue([{ earningId: 'earning-1', amount: decimal(50000) }]);
    prismaMock.payoutAllocation.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.payout.update.mockImplementation(async ({ data }) => Object.assign(row, data));
    for (const status of [200, 409]) {
      const res = mockResponse('admin-1', 'ADMIN');
      await controller.updatePayout({ headers: {}, body: { status: 'REJECTED', adminNote: 'Review failed' } } as any, res, payoutId);
      expect(res.status).toHaveBeenCalledWith(status);
    }
    expect(row.destinationSnapshot).toMatchObject({ approvedBy: 'reviewer', rejectedBy: 'admin-1' });
    expect(prismaMock.payoutAllocation.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { payoutId, status: 'RESERVED' }, data: { status: 'RELEASED' },
    });
    expect(prismaMock.outboxEvent.upsert).toHaveBeenCalledOnce();
  });

  it('keeps the original approver independent after SENT verification', async () => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    const { transaction, getPayout } = setupSettlementMocks();
    Object.assign(getPayout(), { settlementReference: 'BANK-41', destinationSnapshot: {
      bankName: 'Test', accountHolder: 'Creator', bankAccount: '123456789', approvedBy: 'later-reviewer',
    } });
    transaction.payoutAttempt.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: attemptId, status: 'VERIFIED_SENT', providerReference: 'BANK-41',
      destinationSnapshot: { approvedBy: 'original-approver' }, reconciliationEvidence: { origin: 'ADMIN_BANK_EVIDENCE_ATTESTATION', outcome: 'SENT' },
    } as any);
    const res = mockResponse('original-approver', 'ADMIN');
    await controller.settlePayout({ headers: { 'idempotency-key': 'manual-original' }, body: { manualTransferConfirmed: true, attemptId, debitConfirmed: true, bankReference: 'BANK-41' } } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(transaction.payoutAllocation.updateMany).not.toHaveBeenCalled();
  });

  it('rolls back allocation settlement if the transfer attempt changed concurrently', async () => {
    process.env.PAYOUT_SETTLEMENT_ENABLED = 'true';
    process.env.PAYOUT_SANDBOX_APPROVED = 'true';
    vi.mocked(payoutMode).mockReturnValueOnce('test');
    vi.mocked(payoutSource).mockResolvedValueOnce('test');
    const { transaction, getRollbackCount } = setupSettlementMocks(0);
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.settlePayout({
      params: { id: '44444444-4444-4444-8444-444444444444' },
      body: { attemptId, debitConfirmed: true, settlementReference: 'DEV-TRANSFER-2' },
      headers: { 'idempotency-key': 'settlement-key-2' },
    } as any, res, '44444444-4444-4444-8444-444444444444');

    expect(res.status).toHaveBeenCalledWith(409);
    expect(transaction.payoutAllocation.updateMany).toHaveBeenCalledOnce();
    expect(transaction.payoutAttempt.updateMany).toHaveBeenCalledOnce();
    expect(getRollbackCount()).toBe(1);
    expect(transaction.payout.update).not.toHaveBeenCalled();
    expect(transaction.outboxEvent.upsert).not.toHaveBeenCalled();
  });

  it('keeps multiple matching sandbox debits in UNKNOWN for manual review', async () => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    const { transaction, getPayout } = setupSettlementMocks();
    const candidate = { id: attemptId, payoutId, attemptNumber: 1, actorId: 'sender', amount: decimal(100000), createdAt: new Date('2026-01-01') };
    prismaMock.payoutAttempt.findMany.mockResolvedValueOnce([candidate]).mockResolvedValueOnce([candidate]).mockResolvedValueOnce([]);
    vi.mocked(payoutMode).mockReturnValue('test');
    vi.mocked(payoutSource).mockResolvedValue('test');
    const config = vi.spyOn(sepay, 'loadSePayConfig').mockReturnValue({ webhookMode: 'test', accountNumber: '00011122',
      apiUrl: 'https://userapi-sandbox.sepay.vn/v2', verifyTimeoutMs: 3000 } as sepay.SePayConfig);
    const row = { id: 'tx1', transfer_type: 'out', account_number: '00011122', transaction_date: '2026-01-02 12:00:00',
      transaction_content: 'NX' + attemptId.replaceAll('-', ''), amount_out: 100000, amount_in: 0, reference_number: 'SB123' };
    let data = [{ ...row, account_number: '00022233' }, { ...row, transfer_type: 'in', amount_in: 100000, amount_out: 0 }];
    vi.stubGlobal('fetch', async () => Response.json({ status: 'success', data, meta: { pagination: { total: data.length, has_more: false } } }));
    try {
      await controller.syncPayoutDebits();
      expect(transaction.payout.update).not.toHaveBeenCalled();
      data = [{ ...row, transaction_date: '2026-01-02 12:01:00', reference_number: 'SB124', id: 'tx2' }, row, ...data];
      await controller.syncPayoutDebits();
      await controller.syncPayoutDebits();
      expect(getPayout()).toMatchObject({ status: 'APPROVED', settlementReference: null });
      expect(transaction.payoutAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: attemptId, payoutId, status: 'IN_PROGRESS' }),
        data: expect.objectContaining({
          status: 'UNKNOWN',
          reconciliationEvidence: expect.objectContaining({
            outcome: 'MULTIPLE_MATCHING_SANDBOX_DEBITS', providerReferences: ['SB123', 'SB124'], providerTransactionIds: ['tx1', 'tx2'],
          }),
        }),
      }));
      expect(transaction.payoutAllocation.updateMany).not.toHaveBeenCalled();
      expect(transaction.outboxEvent.upsert).not.toHaveBeenCalled();
      expect(auditMock.writeAuditLog).not.toHaveBeenCalled();
      expect(authorityMock.consumeAdminReauthProof).not.toHaveBeenCalled();
    } finally {
      config.mockRestore();
      vi.mocked(payoutMode).mockReturnValue('live');
      vi.mocked(payoutSource).mockResolvedValue('live');
      vi.unstubAllGlobals();
    }
  });

  it.each([true, false])('settles only a matched sandbox debit with a mode-bound proof (%s)', async matched => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    const { transaction } = setupSettlementMocks();
    vi.mocked(payoutMode).mockReturnValueOnce('test');
    vi.mocked(payoutSource).mockResolvedValueOnce('test');
    const config = vi.spyOn(sepay, 'loadSePayConfig').mockReturnValue({ webhookMode: 'test' } as sepay.SePayConfig);
    const check = vi.spyOn(sepay, 'verifySandboxDebit').mockResolvedValue(matched);
    try {
      const res = mockResponse('admin-1', 'ADMIN');
      await controller.settlePayout({ headers: { 'idempotency-key': 'sandbox-manual' },
        body: { manualTransferConfirmed: true, simulation: true, attemptId, debitConfirmed: true, bankReference: 'SB123' } } as any, res, payoutId);
      expect(check).toHaveBeenCalledWith({ webhookMode: 'test' }, 'SB123', 'NX' + attemptId.replace(/-/g, ''), 100000);
      expect(res.status).toHaveBeenCalledWith(matched ? 200 : 409);
      expect(transaction.payout.update).toHaveBeenCalledTimes(matched ? 1 : 0);
      expect(authorityMock.consumeAdminReauthProof).toHaveBeenCalledTimes(matched ? 1 : 0);
      if (matched) {
        expect(transaction.outboxEvent.upsert.mock.calls[0][0].create.payload).toMatchObject({ simulation: true });
        expect(transaction.payout.update.mock.calls[0][0].data.destinationSnapshot).toMatchObject({ settlement: { simulation: true } });
        expect(auditMock.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ payload: { confirmationMethod: 'SEPAY_SANDBOX_MANUAL' } }));
      }
    } finally {
      config.mockRestore();
      check.mockRestore();
    }
  });

  it.each([null, 'test'] as const)('blocks bank settlement for origin %s before consuming proof', async origin => {
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    const { transaction } = setupSettlementMocks();
    vi.mocked(payoutSource).mockResolvedValueOnce(origin);
    const res = mockResponse('admin-1', 'ADMIN');
    await controller.settlePayout({ headers: { 'idempotency-key': 'no-mixed-source' },
      body: { manualTransferConfirmed: true, attemptId, debitConfirmed: true, bankReference: 'BANK-41' } } as any, res, payoutId);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(authorityMock.consumeAdminReauthProof).not.toHaveBeenCalled();
    expect(transaction.payoutAllocation.updateMany).not.toHaveBeenCalled();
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

  it('PAY-05: reconciles a Test-mode UNKNOWN payout attempt strictly via sandbox evidence without releasing RESERVED', async () => {
    const command = {
      commandId,
      attemptId,
      reason: 'Check SePay sandbox history for stuck attempt',
      noPendingInstruction: true,
    };
    const payout = {
      id: payoutId, instructorId: 'creator-1', status: 'APPROVED', amount: decimal(100_000),
      attemptCount: 1, settlementReference: null, destinationSnapshot: { bankName: 'VPBank', bankAccount: '123456789012', accountHolder: 'NGUYEN A' },
    };
    const attempt = {
      id: attemptId, payoutId, attemptNumber: 1, status: 'UNKNOWN', amount: decimal(100_000),
      destinationSnapshot: payout.destinationSnapshot, actorId: 'admin-sender', providerReference: null,
      reconciliationCommandId: null, reconciliationRequestHash: null, reconciliationEvidence: { reportedBy: 'admin-sender' },
      createdAt: new Date('2026-12-20T00:00:00.000Z'),
    };
    vi.mocked(payoutMode).mockReturnValue('test');
    vi.mocked(payoutSource).mockResolvedValue('test');
    const configSpy = vi.spyOn(sepay, 'loadSePayConfig').mockReturnValue({ webhookMode: 'test', apiUrl: 'https://userapi-sandbox.sepay.vn/v2', verifyTimeoutMs: 3000 } as sepay.SePayConfig);
    const debitSpy = vi.spyOn(sepay, 'findSandboxDebits').mockResolvedValue([]);
    try {
      // 1. Live reconcile endpoint still rejects Test mode (409)
      prismaMock.payout.findUnique.mockResolvedValue(payout);
      prismaMock.payoutAttempt.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(attempt);
      const liveRes = mockResponse('admin-other', 'ADMIN');
      await controller.reconcilePayoutTransfer({
        headers: {}, body: {
          commandId, attemptId, outcome: 'NOT_SENT', reason: 'Wrong live endpoint',
          evidence: {
            reference: 'REF-1', instructionReference: 'INST-1', documentSha256: 'a'.repeat(64),
            observedAt: new Date().toISOString(), amountVnd: 100_000,
            destinationFingerprint: 'b'.repeat(64), reviewedBankEvidence: true, finalResult: 'NOT_EXECUTED_NO_PENDING',
          },
        },
      } as any, liveRes, payoutId);
      expect(liveRes.status).toHaveBeenCalledWith(409);

      // 2. Sandbox reconcile lookup failure fails closed (503, keeps UNKNOWN)
      debitSpy.mockRejectedValueOnce(new Error('sandbox timeout'));
      prismaMock.payoutAttempt.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(attempt);
      prismaMock.payoutAttempt.updateMany.mockClear();
      const timeoutRes = mockResponse('admin-other', 'ADMIN');
      await controller.reconcileSandboxPayoutTransfer({ headers: {}, body: command } as any, timeoutRes, payoutId);
      expect(timeoutRes.status).toHaveBeenCalledWith(503);
      expect(prismaMock.payoutAttempt.updateMany).not.toHaveBeenCalled();

      // 3. No posted debit is not proof that the original instruction cannot still settle.
      prismaMock.$transaction.mockClear();
      prismaMock.payoutAttempt.updateMany.mockClear();
      prismaMock.payoutAllocation.updateMany.mockClear();
      debitSpy.mockResolvedValueOnce([]);
      prismaMock.payout.findUnique.mockResolvedValue(payout);
      prismaMock.payoutAttempt.findUnique
        .mockResolvedValueOnce(null) // pre-lock prior
        .mockResolvedValueOnce(attempt) // pre-lock target
        .mockResolvedValueOnce(null) // in-TX prior
        .mockResolvedValueOnce(attempt); // in-TX target
      prismaMock.payoutAttempt.updateMany.mockResolvedValueOnce({ count: 1 });
      const notSentRes = mockResponse('admin-other', 'ADMIN');
      await controller.reconcileSandboxPayoutTransfer({ headers: {}, body: command } as any, notSentRes, payoutId);
      expect(notSentRes.status).toHaveBeenCalledWith(409);
      expect(notSentRes.json.mock.calls[0]?.[0].message).toContain('UNKNOWN');
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
      expect(prismaMock.payoutAttempt.updateMany).not.toHaveBeenCalled();
      expect(prismaMock.payoutAllocation.updateMany).not.toHaveBeenCalled();

      // 4. Multiple matching debits need manual review; do not finalize one as the payout.
      debitSpy.mockResolvedValueOnce([
        { id: 'sb-1', reference: 'SB-DEBIT-1', date: new Date() },
        { id: 'sb-2', reference: 'SB-DEBIT-2', date: new Date() },
      ]);
      prismaMock.payoutAttempt.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(attempt);
      const ambiguousRes = mockResponse('admin-other', 'ADMIN');
      await controller.reconcileSandboxPayoutTransfer({ headers: {}, body: command } as any, ambiguousRes, payoutId);
      expect(ambiguousRes.status).toHaveBeenCalledWith(409);
      expect(ambiguousRes.json.mock.calls[0]?.[0].message).toContain('UNKNOWN');
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
      expect(prismaMock.payoutAttempt.updateMany).not.toHaveBeenCalled();

      // 5. Sandbox confirms exactly 1 debit -> VERIFIED_SENT with providerReference
      debitSpy.mockResolvedValueOnce([{ id: 'sb-1', reference: 'SB-DEBIT-1', date: new Date() }]);
      prismaMock.payoutAttempt.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(attempt)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(attempt);
      prismaMock.payoutAttempt.updateMany.mockResolvedValueOnce({ count: 1 });
      const sentRes = mockResponse('admin-other', 'ADMIN');
      await controller.reconcileSandboxPayoutTransfer({ headers: {}, body: { ...command, commandId: '99999999-9999-4999-8999-999999999999' } } as any, sentRes, payoutId);
      expect(sentRes.status).toHaveBeenCalledWith(200);
      expect(prismaMock.payoutAttempt.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'VERIFIED_SENT', providerReference: 'SB-DEBIT-1' }),
      }));

      // 6. Rejects Live mode on sandbox endpoint (409)
      vi.mocked(payoutMode).mockReturnValueOnce('live');
      const rejectLiveRes = mockResponse('admin-other', 'ADMIN');
      await controller.reconcileSandboxPayoutTransfer({ headers: {}, body: command } as any, rejectLiveRes, payoutId);
      expect(rejectLiveRes.status).toHaveBeenCalledWith(409);
    } finally {
      configSpy.mockRestore();
      debitSpy.mockRestore();
    }
  });
});
