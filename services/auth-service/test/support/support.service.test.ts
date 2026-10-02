import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { SupportService } from '../../src/support/support.service';
import { AdminService } from '../../src/admin/admin.service';

const prismaMock = {
  supportTicket: {
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    count: vi.fn(),
  },
  supportTicketReply: {
    create: vi.fn(),
  },
  supportCaseEvent: {
    create: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  $transaction: vi.fn(),
};

function ticket(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ticket-1',
    userId: 'user-1',
    subject: 'Can ho tro thanh toan',
    description: 'Toi can kiem tra giao dich vua thanh toan',
    category: 'PAYMENT',
    status: 'OPEN',
    priority: 'NORMAL',
    createdAt: new Date(),
    updatedAt: new Date(),
    closedAt: null,
    replies: [],
    ...overrides,
  };
}

describe('support Nest services', () => {
  let supportService: SupportService;
  let adminService: AdminService;

  beforeEach(() => {
    vi.clearAllMocks();
    supportService = new SupportService(prismaMock as any);
    adminService = new AdminService(prismaMock as any);

    prismaMock.user.findMany.mockResolvedValue([
      { id: 'user-1', name: 'Hoc vien', email: 'student@example.com', role: 'STUDENT' },
      { id: 'admin-1', name: 'Admin', email: 'admin@example.com', role: 'ADMIN' },
    ]);
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-1', status: 'ACTIVE' });
    prismaMock.auditLog.create.mockResolvedValue({ id: 'audit-1' });
    prismaMock.$transaction.mockImplementation(async (operation: any) => {
      if (typeof operation === 'function') return operation(prismaMock);
      return Promise.all(operation);
    });
    prismaMock.supportCaseEvent.create.mockResolvedValue({ id: 'case-event-1' });
    prismaMock.supportTicket.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.supportTicket.findUniqueOrThrow.mockImplementation(async () => ticket({ status: 'IN_PROGRESS' }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: {
        orderId: 'order-1',
        userId: 'user-1',
        courseId: 'course-1',
        courseVersionId: 'version-1',
        status: 'COMPLETED',
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('user tao va xem ticket cua minh', async () => {
    const created = ticket();
    prismaMock.supportTicket.create.mockResolvedValue(created);
    prismaMock.supportTicket.findUnique.mockResolvedValue(created);

    const createResponse = await supportService.create(
      {
        subject: 'Can ho tro thanh toan',
        description: 'Toi can kiem tra giao dich vua thanh toan',
        category: 'PAYMENT',
      },
      'user-1',
      'trace-1',
    );
    const getResponse = await supportService.get('ticket-1', 'user-1', 'STUDENT', 'trace-1');

    expect(createResponse.code).toBe(201);
    expect(getResponse.code).toBe(200);
    expect(getResponse.data.id).toBe('ticket-1');
  });

  it('user khong xem duoc ticket cua nguoi khac', async () => {
    prismaMock.supportTicket.findUnique.mockResolvedValue(ticket({ userId: 'other-user' }));

    await expect(supportService.get('ticket-1', 'user-1', 'STUDENT', 'trace-1')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );
  });

  it('blocks restricted actors from private Support reads and writes while preserving active Admin ticket access', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-1', status: 'SUSPENDED' });

    await expect(supportService.create({
      subject: 'Can ho tro thanh toan',
      description: 'Toi can kiem tra giao dich vua thanh toan',
    }, 'user-1', 'trace-restricted-create')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );
    await expect(supportService.listMy('user-1', 'trace-restricted-list')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );
    await expect(supportService.get('ticket-1', 'user-1', 'STUDENT', 'trace-restricted-get')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );
    await expect(supportService.reply('ticket-1', { message: 'Tiep tuc xu ly' }, 'user-1', 'STUDENT', 'trace-restricted-reply')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );

    expect(prismaMock.supportTicket.create).not.toHaveBeenCalled();
    expect(prismaMock.supportTicket.findMany).not.toHaveBeenCalled();
    expect(prismaMock.supportTicket.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.supportTicketReply.create).not.toHaveBeenCalled();

    prismaMock.user.findUnique.mockResolvedValue({ id: 'admin-1', status: 'ACTIVE' });
    prismaMock.supportTicket.findUnique.mockResolvedValue(ticket({ userId: 'user-1' }));
    const adminRead = await supportService.get('ticket-1', 'admin-1', 'ADMIN', 'trace-admin-get');
    expect(adminRead.code).toBe(200);
    expect(adminRead.data.id).toBe('ticket-1');
  });

  it('stores bounded learning/order context for an auditable support handoff', async () => {
    const created = ticket({ courseId: 'course-1', orderId: 'order-1', sourceRoute: '/learn/course-1', traceId: 'trace-context' });
    prismaMock.supportTicket.create.mockResolvedValue(created);

    await supportService.create(
      {
        subject: 'Chua vao duoc khoa hoc',
        description: 'Toi da thanh toan nhung chua thay quyen truy cap khoa hoc.',
        category: 'COURSE',
        courseId: 'course-1',
        orderId: 'order-1',
        sourceRoute: '/learn/course-1',
        traceId: 'trace-context',
      },
      'user-1',
      'trace-request',
    );

    expect(prismaMock.supportTicket.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        userId: 'user-1',
        courseId: 'course-1',
        orderId: 'order-1',
        sourceRoute: '/learn/course-1',
        traceId: 'trace-context',
      }),
    }));
  });

  it('rejects external source routes instead of persisting arbitrary redirect context', async () => {
    await expect(supportService.create({
      subject: 'Can ho tro thanh toan',
      description: 'Toi can kiem tra giao dich vua thanh toan',
      category: 'PAYMENT',
      sourceRoute: 'https://evil.example/redirect',
    }, 'user-1', 'trace-unsafe')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 400,
    );
  });

  it('admin list, update va reply ticket', async () => {
    const existing = ticket();
    const updated = ticket({ status: 'IN_PROGRESS' });
    prismaMock.supportTicket.findMany.mockResolvedValue([existing]);
    prismaMock.supportTicket.count.mockResolvedValue(1);
    prismaMock.supportTicket.findUnique.mockResolvedValue(existing);
    prismaMock.supportTicket.update.mockResolvedValue(updated);
    prismaMock.supportTicketReply.create.mockResolvedValue({ id: 'reply-1', ticketId: 'ticket-1' });

    const listResponse = await adminService.listSupportTickets({}, 'trace-1');
    const updateResponse = await adminService.updateSupportTicket(
      'ticket-1',
      { status: 'IN_PROGRESS' },
      'admin-1',
      'trace-1',
    );
    const replyResponse = await adminService.replySupportTicket(
      'ticket-1',
      { message: 'Admin dang kiem tra' },
      'admin-1',
      'trace-1',
    );

    expect(listResponse.code).toBe(200);
    expect(updateResponse.code).toBe(200);
    expect(replyResponse.code).toBe(201);
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ actorId: 'admin-1', action: 'SUPPORT_TICKET_REPLIED' }),
      }),
    );
  });

  it('returns support incident counts and explicit rate unavailability without crossing into learning DB', async () => {
    prismaMock.supportTicket.findMany.mockResolvedValue([
      {
        category: 'PAYMENT',
        createdAt: new Date('2026-08-20T10:00:00Z'),
        closedAt: new Date('2026-08-20T12:00:00Z'),
        replies: [{ authorRole: 'ADMIN', createdAt: new Date('2026-08-20T10:30:00Z') }],
      },
    ]);

    const response = await adminService.getSupportMetrics({}, 'trace-support-metrics');

    expect(response.code).toBe(200);
    expect(response.data.incidentsByCategory.PAYMENT).toBe(1);
    expect(response.data.ratePer100Enrollments).toMatchObject({ status: 'NOT_AVAILABLE', value: null });
    expect(response.data.responseTimeMinutes).toBe(30);
    expect(response.data.resolutionTimeMinutes).toBe(120);
  });

  it('computes support incident rate when the caller supplies the learning cohort denominator', async () => {
    prismaMock.supportTicket.findMany.mockResolvedValue([
      { category: 'PAYMENT', createdAt: new Date('2026-08-20T10:00:00Z'), closedAt: null, replies: [] },
      { category: 'SYSTEM', createdAt: new Date('2026-08-20T11:00:00Z'), closedAt: null, replies: [] },
    ]);

    const response = await adminService.getSupportMetrics({ enrollmentDenominator: '4' }, 'trace-support-rate');

    expect(response.data.ratePer100Enrollments).toMatchObject({ status: 'AVAILABLE', value: 50, numerator: 2, denominator: 4 });
  });
});
