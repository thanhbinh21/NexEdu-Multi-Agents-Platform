import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { SupportService } from '../../src/support/support.service';
import { AdminService } from '../../src/admin/admin.service';
import { SupportController } from '../../src/support/support.controller';
import { AdminController } from '../../src/admin/admin.controller';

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
    findUnique: vi.fn(),
    findFirst: vi.fn(),
  },
  supportCaseEvent: {
    create: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  notificationOutbox: {
    upsert: vi.fn(),
  },
  $queryRaw: vi.fn(),
  $executeRaw: vi.fn(),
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
    adminService = new AdminService(prismaMock as any, supportService);

    prismaMock.user.findMany.mockResolvedValue([
      { id: 'user-1', name: 'Hoc vien', email: 'student@example.com', role: 'STUDENT' },
      { id: 'admin-1', name: 'Admin', email: 'admin@example.com', role: 'ADMIN' },
    ]);
    prismaMock.user.findUnique.mockImplementation(async ({ where }: any) => where.id === 'admin-1'
      ? { id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' }
      : { id: 'user-1', role: 'STUDENT', status: 'ACTIVE' });
    prismaMock.auditLog.create.mockResolvedValue({ id: 'audit-1' });
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.$executeRaw.mockResolvedValue(1);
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

  it('sets reply HTTP status from ApiResponse code for new replies and replays', async () => {
    const supportResponse = { status: vi.fn().mockReturnThis() };
    const supportController = new SupportController({ reply: vi.fn().mockResolvedValue({ code: 200 }) } as any);
    await supportController.reply('ticket-1', {}, 'user-1', 'STUDENT', 'trace-1', supportResponse as any);
    expect(supportResponse.status).toHaveBeenCalledWith(200);

    const adminResponse = { status: vi.fn().mockReturnThis() };
    const adminController = new AdminController(
      { replySupportTicket: vi.fn().mockResolvedValue({ code: 201 }) } as any,
      { checkCapability: vi.fn().mockResolvedValue({ data: { allowed: true } }) } as any,
    );
    await adminController.replySupportTicket('ticket-1', {}, 'admin-1', 'trace-2', adminResponse as any);
    expect(adminResponse.status).toHaveBeenCalledWith(201);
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

  it('stores Creator as the requester role and notifies active Admins for a new ticket', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' });
    prismaMock.supportTicket.findUnique.mockResolvedValue(undefined);
    prismaMock.supportTicket.create.mockResolvedValue(ticket({ id: '6a9d6f04-ddf0-4df2-8f8d-2c252c0db424', userId: 'creator-1' }));

    await supportService.create({
      commandId: '6a9d6f04-ddf0-4df2-8f8d-2c252c0db424',
      subject: 'Can ho tro Creator',
      description: 'Toi can Admin ho tro ve tai khoan Creator.',
    }, 'creator-1', 'trace-creator-create');

    expect(prismaMock.supportTicket.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        id: '6a9d6f04-ddf0-4df2-8f8d-2c252c0db424',
        caseEvents: { create: expect.objectContaining({ actorRole: 'CREATOR' }) },
      }),
    }));
    expect(prismaMock.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { role: 'ADMIN', status: 'ACTIVE' },
    }));
    expect(prismaMock.notificationOutbox.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        recipientRole: 'ADMIN',
        type: 'SUPPORT_CASE_UPDATED',
        sourceResourceId: '6a9d6f04-ddf0-4df2-8f8d-2c252c0db424',
      }),
    }));
  });

  it('replays a support ticket creation command without creating a duplicate', async () => {
    const commandId = '6a9d6f04-ddf0-4df2-8f8d-2c252c0db424';
    const payload = {
      commandId,
      subject: 'Can ho tro thanh toan',
      description: 'Toi can kiem tra giao dich vua thanh toan',
      category: 'PAYMENT',
    };
    const existing = ticket({ id: commandId, userId: 'user-1', ...payload });
    prismaMock.supportTicket.findUnique.mockResolvedValue(undefined);
    prismaMock.supportTicket.create.mockResolvedValue(existing);
    await supportService.create(payload, 'user-1', 'trace-create-first');

    prismaMock.supportTicket.findUnique.mockResolvedValue(existing);
    const replay = await supportService.create(payload, 'user-1', 'trace-create-replay');

    expect(replay.code).toBe(200);
    expect(replay.data.id).toBe(commandId);
    expect(prismaMock.supportTicket.create).toHaveBeenCalledTimes(1);
  });

  it('rejects reusing a support ticket command for different content or another account', async () => {
    const commandId = '6a9d6f04-ddf0-4df2-8f8d-2c252c0db424';
    prismaMock.supportTicket.findUnique.mockResolvedValue(ticket({ id: commandId, userId: 'user-1' }));

    await expect(supportService.create({
      commandId,
      subject: 'Can ho tro khac',
      description: 'Toi can kiem tra giao dich vua thanh toan',
    }, 'user-1', 'trace-create-conflict')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 409,
    );
    await expect(supportService.create({
      commandId,
      subject: 'Can ho tro thanh toan',
      description: 'Toi can kiem tra giao dich vua thanh toan',
    }, 'another-user', 'trace-create-owner-conflict')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 409,
    );
    expect(prismaMock.supportTicket.create).not.toHaveBeenCalled();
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

    prismaMock.user.findUnique.mockResolvedValue({ id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' });
    prismaMock.supportTicket.findUnique.mockResolvedValue(ticket({ userId: 'user-1' }));
    const adminRead = await supportService.get('ticket-1', 'admin-1', 'ADMIN', 'trace-admin-get');
    expect(adminRead.code).toBe(200);
    expect(adminRead.data.id).toBe('ticket-1');
  });

  it('does not trust a stale Admin role claim after the account is demoted', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'admin-1', role: 'LEARNER', status: 'ACTIVE' });
    prismaMock.supportTicket.findUnique.mockResolvedValue(ticket({ userId: 'user-1' }));

    await expect(supportService.get('ticket-1', 'admin-1', 'ADMIN', 'trace-demoted-admin-get')).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );
    await expect(supportService.reply(
      'ticket-1', { message: 'Stale Admin reply' }, 'admin-1', 'ADMIN', 'trace-demoted-admin-reply',
    )).rejects.toSatisfy((error) => error instanceof HttpException && error.getStatus() === 403);

    expect(prismaMock.supportTicketReply.create).not.toHaveBeenCalled();
    expect(prismaMock.supportTicket.updateMany).not.toHaveBeenCalled();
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

  it('rejects closing a ticket until an Admin has replied', async () => {
    prismaMock.supportTicket.findUnique.mockResolvedValue(ticket({ status: 'IN_PROGRESS', caseVersion: 2 }));
    prismaMock.supportTicketReply.findFirst.mockResolvedValue(null);

    await expect(adminService.updateSupportTicket(
      'ticket-1',
      { status: 'CLOSED' },
      'admin-1',
      'trace-close-without-reply',
    )).rejects.toSatisfy((error) => error instanceof HttpException && error.getStatus() === 409);

    expect(prismaMock.supportTicketReply.findFirst).toHaveBeenCalledWith({
      where: { ticketId: 'ticket-1', authorRole: 'ADMIN' },
      select: { id: true },
    });
    expect(prismaMock.supportTicket.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.supportCaseEvent.create).not.toHaveBeenCalled();
  });

  it('allows closing a ticket after an Admin has replied', async () => {
    const adminReply = { id: 'admin-reply-1' };
    const closed = ticket({ status: 'CLOSED', closedAt: new Date(), caseVersion: 3 });
    prismaMock.supportTicket.findUnique.mockResolvedValue(ticket({ status: 'IN_PROGRESS', caseVersion: 2 }));
    prismaMock.supportTicketReply.findFirst.mockResolvedValue(adminReply);
    prismaMock.supportTicket.findUniqueOrThrow.mockResolvedValue(closed);

    const response = await adminService.updateSupportTicket(
      'ticket-1',
      { status: 'CLOSED' },
      'admin-1',
      'trace-close-after-reply',
    );

    expect(response.data.status).toBe('CLOSED');
    expect(prismaMock.supportTicket.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'ticket-1', caseVersion: 2 },
      data: expect.objectContaining({ status: 'CLOSED' }),
    }));
  });

  it('filters Admin support tickets by current requester role', async () => {
    prismaMock.user.findMany.mockResolvedValue([
      { id: 'creator-1', name: 'Creator', email: 'creator@example.com', role: 'CREATOR' },
    ]);
    prismaMock.supportTicket.findMany.mockResolvedValue([]);
    prismaMock.supportTicket.count.mockResolvedValue(0);

    const response = await adminService.listSupportTickets({ role: 'CREATOR' }, 'trace-creator-filter');

    expect(response.data.pagination.total).toBe(0);
    expect(prismaMock.supportTicket.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: { in: ['creator-1'] } }),
    }));
  });

  it('filters the support cohort with inclusive/exclusive UTC bounds and aggregates matching tickets before pagination', async () => {
    const from = '2026-10-31T17:00:00.000Z';
    const to = '2026-11-30T17:00:00.000Z';
    prismaMock.user.findMany.mockResolvedValue([
      { id: 'learner-1', name: 'Hoc vien', email: 'student@example.com', role: 'STUDENT' },
    ]);
    prismaMock.supportTicket.findMany.mockResolvedValue([ticket({ id: 'ticket-page-2' })]);
    prismaMock.supportTicket.count.mockResolvedValue(3);
    prismaMock.$queryRaw.mockResolvedValue([
      { bucketStart: new Date('2026-10-31T17:00:00.000Z'), status: 'OPEN', category: 'PAYMENT', count: 2 },
      { bucketStart: new Date('2026-11-01T17:00:00.000Z'), status: 'OPEN', category: 'PAYMENT', count: 1 },
    ]);

    const response = await supportService.listAdmin({
      page: 2,
      limit: 1,
      status: 'OPEN',
      category: 'PAYMENT',
      role: 'LEARNER',
      search: 'giao%_dich',
      from,
      to,
      interval: 'day',
    }, 'trace-support-cohort');

    expect(response.data.pagination).toMatchObject({ page: 2, limit: 1, total: 3 });
    expect(response.data.analytics).toEqual({
      summary: {
        total: 3,
        byStatus: { OPEN: 3, IN_PROGRESS: 0, CLOSED: 0 },
        byCategory: { PAYMENT: 3, COURSE: 0, ACCOUNT: 0, SYSTEM: 0, OTHER: 0 },
      },
      timeSeries: [
        { bucketStart: '2026-10-31T17:00:00.000Z', status: 'OPEN', count: 2 },
        { bucketStart: '2026-11-01T17:00:00.000Z', status: 'OPEN', count: 1 },
      ],
    });
    expect(prismaMock.supportTicket.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        createdAt: { gte: new Date(from), lt: new Date(to) },
        status: 'OPEN',
        category: 'PAYMENT',
        userId: { in: ['learner-1'] },
        OR: [
          { subject: { contains: 'giao\\%\\_dich', mode: 'insensitive' } },
          { description: { contains: 'giao\\%\\_dich', mode: 'insensitive' } },
        ],
      }),
      skip: 1,
      take: 1,
    }));
    const [query, ...parameters] = prismaMock.$queryRaw.mock.calls.at(-1)!;
    expect(query.join(' ')).toContain("AT TIME ZONE 'UTC'");
    expect(query.join(' ')).toContain("AT TIME ZONE 'Asia/Ho_Chi_Minh'");
    expect(query.join(' ')).toContain('GREATEST(');
    expect(query.join(' ')).toContain('created_at >=');
    expect(query.join(' ')).toContain('created_at <');
    expect(query.join(' ')).toContain('ESCAPE CHR(92)');
    expect(parameters).toContain(from);
    expect(parameters).toContain(to);
    expect(parameters).toContain('day');
    expect(parameters).toContain('OPEN');
    expect(parameters).toContain('PAYMENT');
    expect(parameters).toContain('LEARNER');
    expect(parameters).toContain('%giao\\%\\_dich%');
  });

  it('rejects partial support time ranges instead of silently dropping the date filter', async () => {
    await expect(supportService.listAdmin({ from: '2026-10-31T17:00:00.000Z' }, 'trace-partial-support-range'))
      .rejects.toSatisfy((error) => error instanceof HttpException && error.getStatus() === 400);

    expect(prismaMock.supportTicket.findMany).not.toHaveBeenCalled();
    expect(prismaMock.supportTicket.count).not.toHaveBeenCalled();
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it('counts only active Learner and Creator accounts for announcement audiences', async () => {
    prismaMock.user.findMany.mockResolvedValue([{ id: 'learner-1' }, { id: 'learner-2' }, { id: 'creator-1' }]);

    const response = await adminService.getNotificationAudienceCount('ALL_USERS', 'trace-audience-count');

    expect(response.data).toMatchObject({
      audience: 'ALL_USERS',
      recipientCount: 3,
      snapshotHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      generatedAt: expect.any(String),
      expiresAt: expect.any(String),
    });
    expect(prismaMock.user.findMany).toHaveBeenCalledWith({
      where: { status: 'ACTIVE', role: { in: ['LEARNER', 'STUDENT', 'CREATOR'] } },
      orderBy: { id: 'asc' },
      select: { id: true },
    });
  });

  it('does not allow Admin accounts to open user support requests', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' });

    await expect(supportService.create({
      subject: 'Admin support request', description: 'Admins use the shared support inbox',
    }, 'admin-1', 'trace-admin-request')).rejects.toMatchObject({ status: 403 });
    expect(prismaMock.supportTicket.create).not.toHaveBeenCalled();
  });

  it('keeps a support ticket in progress when its requester adds more details', async () => {
    const inProgress = ticket({ status: 'IN_PROGRESS', caseVersion: 2 });
    prismaMock.supportTicket.findUnique.mockResolvedValue(inProgress);
    prismaMock.supportTicket.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.supportTicketReply.create.mockResolvedValue({ id: 'reply-requester', ticketId: inProgress.id });
    prismaMock.supportTicket.findUniqueOrThrow.mockResolvedValue(ticket({ status: 'IN_PROGRESS', replies: [] }));

    await supportService.reply(inProgress.id, { message: 'Van can them ho tro' }, 'user-1', 'STUDENT', 'trace-in-progress-reply');

    expect(prismaMock.supportTicket.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'IN_PROGRESS' }),
      data: expect.not.objectContaining({ status: expect.anything() }),
    }));
  });

  it('replays the same support reply command once and rejects a changed payload', async () => {
    const commandId = 'f641886c-cb07-48ce-83e8-562a7bc67a56';
    const existingReply = {
      id: commandId,
      ticketId: 'ticket-1',
      authorId: 'user-1',
      authorRole: 'STUDENT',
      message: 'Can ho tro thanh toan',
      createdAt: new Date(),
    };
    prismaMock.supportTicket.findUnique.mockResolvedValue(ticket({ status: 'IN_PROGRESS' }));
    prismaMock.supportTicketReply.findUnique.mockResolvedValue(existingReply);
    prismaMock.supportTicket.findUniqueOrThrow.mockResolvedValue(ticket({ status: 'IN_PROGRESS', replies: [existingReply] }));

    const replay = await supportService.reply(
      'ticket-1',
      { commandId, message: 'Can ho tro thanh toan' },
      'user-1',
      'STUDENT',
      'trace-replay',
    );

    expect(replay.code).toBe(200);
    expect(replay.data.replies).toEqual([expect.objectContaining({ id: commandId })]);
    expect(prismaMock.$executeRaw).toHaveBeenCalledTimes(1);
    expect(prismaMock.supportTicket.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.supportTicketReply.create).not.toHaveBeenCalled();
    expect(prismaMock.supportCaseEvent.create).not.toHaveBeenCalled();

    await expect(supportService.reply(
      'ticket-1',
      { commandId, message: 'A different reply body' },
      'user-1',
      'STUDENT',
      'trace-replay-conflict',
    )).rejects.toSatisfy((error) => error instanceof HttpException && error.getStatus() === 409);
    expect(prismaMock.$executeRaw).toHaveBeenCalledTimes(2);
    expect(prismaMock.supportTicketReply.create).not.toHaveBeenCalled();

    const adminReply = { ...existingReply, authorId: 'admin-1', authorRole: 'ADMIN' };
    prismaMock.supportTicketReply.findUnique.mockResolvedValue(adminReply);
    prismaMock.supportTicket.findUniqueOrThrow.mockResolvedValue(ticket({ status: 'IN_PROGRESS', replies: [adminReply] }));
    const adminReplay = await adminService.replySupportTicket(
      'ticket-1',
      { commandId, message: 'Can ho tro thanh toan' },
      'admin-1',
      'trace-admin-replay',
    );

    expect(adminReplay.code).toBe(200);
    expect(adminReplay.data.replies).toEqual([expect.objectContaining({ id: commandId })]);
    expect(prismaMock.$executeRaw).toHaveBeenCalledTimes(3);
    expect(prismaMock.supportTicket.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.supportTicketReply.create).not.toHaveBeenCalled();
    expect(prismaMock.auditLog.create).not.toHaveBeenCalled();
    await expect(adminService.replySupportTicket(
      'ticket-1',
      { commandId, message: 'A different admin reply body' },
      'admin-1',
      'trace-admin-replay-conflict',
    )).rejects.toSatisfy((error) => error instanceof HttpException && error.getStatus() === 409);
    expect(prismaMock.supportTicketReply.create).not.toHaveBeenCalled();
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
