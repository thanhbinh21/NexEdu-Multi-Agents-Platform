import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PayoutController } from '../../src/payout/payout.controller.js';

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
    updateMany: vi.fn(),
  },
  payoutAllocation: {
    findMany: vi.fn(),
  },
  $transaction: vi.fn(),
}));

const auditMock = vi.hoisted(() => ({
  writeAuditLog: vi.fn(),
}));

vi.mock('../../src/lib/audit.js', () => auditMock);
vi.mock('../../src/lib/auth-client.js', () => ({
  createInternalNotification: vi.fn().mockResolvedValue(undefined),
  fetchAdminUsers: vi.fn().mockResolvedValue([]),
  fetchUsersByIds: vi.fn().mockResolvedValue({}),
}));

function decimal(value: number) {
  return { toNumber: () => value };
}

function normalizeText(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

function mockResponse(userId = 'instructor-1', userRole = 'INSTRUCTOR') {
  const res: any = {
    locals: { userId, userRole },
    status: vi.fn(() => res),
    json: vi.fn((body) => body),
  };
  return res;
}

describe('payout controller', () => {
  let controller: PayoutController;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PAYOUT_CREATION_ENABLED = 'true';
    prismaMock.$transaction.mockImplementation(async (callback: any) =>
      callback({
        instructorEarning: prismaMock.instructorEarning,
        payout: prismaMock.payout,
        payoutAllocation: prismaMock.payoutAllocation,
      }),
    );
    controller = new PayoutController(prismaMock as any);
  });

  it('fails closed when payout creation has not been explicitly enabled', async () => {
    delete process.env.PAYOUT_CREATION_ENABLED;
    const res = mockResponse();

    await controller.createPayout({ body: { amount: 50_000 }, headers: {} } as any, res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(prismaMock.instructorPayoutProfile.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.payout.create).not.toHaveBeenCalled();
  });

  it('exposes payout creation capability without making a write request', async () => {
    delete process.env.PAYOUT_CREATION_ENABLED;
    const res = mockResponse();

    await controller.getPayoutCapability({ headers: { 'x-trace-id': 'trace-capability' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: { enabled: false },
      trace_id: 'trace-capability',
    }));
  });

  it('khong cho tao payout neu chua co payout profile', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue(null);
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.aggregate.mockResolvedValue({ _sum: { netAmount: decimal(100_000) } });

    const res = mockResponse();
    await controller.createPayout({ body: { amount: 50_000 }, headers: {} } as any, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(normalizeText(res.json.mock.calls[0][0].message)).toContain('thong tin nhan thanh toan');
  });

  it('khong cho tao payout vuot so du kha dung', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue({
      instructorId: 'instructor-1',
      bankAccountMasked: '***1234',
    });
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.aggregate.mockResolvedValue({ _sum: { netAmount: decimal(50_000) } });

    const res = mockResponse();
    await controller.createPayout({ body: { amount: 100_000 }, headers: {} } as any, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(normalizeText(res.json.mock.calls[0][0].message)).toContain('vuot qua so du');
  });

  it('khong cho tao payout thu hai khi dang co PENDING', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue({
      instructorId: 'instructor-1',
      bankAccountMasked: '***1234',
    });
    prismaMock.payout.findFirst.mockResolvedValue({ id: 'payout-pending', status: 'PENDING' });
    prismaMock.instructorEarning.aggregate.mockResolvedValue({ _sum: { netAmount: decimal(100_000) } });

    const res = mockResponse();
    await controller.createPayout({ body: { amount: 50_000 }, headers: {} } as any, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(normalizeText(res.json.mock.calls[0][0].message)).toContain('dang co mot yeu cau');
  });

  it('creates immutable allocations for exactly the reserved earnings', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue({ instructorId: 'instructor-1', bankAccountMasked: '***1234' });
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.aggregate.mockResolvedValue({ _sum: { netAmount: decimal(100_000) } });
    prismaMock.instructorEarning.findMany.mockResolvedValue([{ id: 'earning-1', netAmount: decimal(100_000) }]);
    prismaMock.instructorEarning.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.payout.create.mockResolvedValue({ id: 'payout-1', instructorId: 'instructor-1', amount: decimal(100_000) });
    const res = mockResponse();

    await controller.createPayout({ body: { amount: 100_000 }, headers: {} } as any, res);

    expect(prismaMock.payout.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        allocations: { create: [{ earningId: 'earning-1', amount: 100_000 }] },
      }),
    }));
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('fails the competing reservation instead of creating a second payout', async () => {
    prismaMock.instructorPayoutProfile.findUnique.mockResolvedValue({ instructorId: 'instructor-1', bankAccountMasked: '***1234' });
    prismaMock.payout.findFirst.mockResolvedValue(null);
    prismaMock.instructorEarning.aggregate.mockResolvedValue({ _sum: { netAmount: decimal(100_000) } });
    prismaMock.instructorEarning.findMany.mockResolvedValue([{ id: 'earning-1', netAmount: decimal(100_000) }]);
    prismaMock.instructorEarning.updateMany.mockResolvedValue({ count: 0 });
    const res = mockResponse();

    await controller.createPayout({ body: { amount: 100_000 }, headers: {} } as any, res);

    expect(prismaMock.payout.create).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
  });

  it('admin PAID chuyen earning sang WITHDRAWN va ghi audit', async () => {
    const existing = {
      id: 'payout-1',
      instructorId: 'instructor-1',
      amount: decimal(100_000),
      status: 'APPROVED',
      adminNote: null,
    };
    const paid = { ...existing, status: 'PAID', processedAt: new Date() };
    prismaMock.payout.findUnique.mockResolvedValue(existing);
    prismaMock.payoutAllocation.findMany.mockResolvedValue([{ earningId: 'earning-1', amount: decimal(100_000) }]);
    prismaMock.instructorEarning.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.payout.update.mockResolvedValue(paid);

    const res = mockResponse('admin-1', 'ADMIN');
    await controller.updatePayout({ params: { id: 'payout-1' }, body: { status: 'PAID' }, headers: {} } as any, res, 'payout-1');

    expect(prismaMock.instructorEarning.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { in: ['earning-1'] }, status: 'PENDING' }),
        data: { status: 'WITHDRAWN' },
      }),
    );
    expect(auditMock.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: 'admin-1', action: 'PAYOUT_PAID', resourceId: 'payout-1' }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('rejects a payout finalization when it has no immutable earning allocations', async () => {
    const existing = {
      id: 'payout-1', instructorId: 'instructor-1', amount: decimal(100_000), status: 'APPROVED', adminNote: null,
    };
    prismaMock.payout.findUnique.mockResolvedValue(existing);
    prismaMock.payoutAllocation.findMany.mockResolvedValue([]);
    const res = mockResponse('admin-1', 'ADMIN');

    await controller.updatePayout({ params: { id: 'payout-1' }, body: { status: 'PAID' }, headers: {} } as any, res, 'payout-1');

    expect(res.status).toHaveBeenCalledWith(500);
    expect(prismaMock.instructorEarning.updateMany).not.toHaveBeenCalled();
  });
});
