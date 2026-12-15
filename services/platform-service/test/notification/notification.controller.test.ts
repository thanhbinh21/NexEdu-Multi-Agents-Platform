import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from '../../src/health/health.controller.js';
import { NotificationController } from '../../src/notification/notification.controller.js';
import { NotificationService } from '../../src/notification/notification.service.js';
import { AuthSecurityEmailService } from '../../src/notification/auth-security-email.service.js';
import { EmailDeliveryService } from '../../src/notification/email-delivery.service.js';
import * as userLib from '../../src/lib/user.js';

const mailerMocks = vi.hoisted(() => ({
  sendEmail: vi.fn(),
  sendAdminNotificationEmail: vi.fn(),
  sendAuthEmail: vi.fn(),
  sendCreatorInvitationEmail: vi.fn(),
  getEmailVerificationTemplate: vi.fn(),
  getCreatorInvitationTemplate: vi.fn(),
  getPasswordResetTemplate: vi.fn(),
  getAuthSecurityAlertTemplate: vi.fn(),
  EmailDeliveryError: class EmailDeliveryError extends Error {
    constructor(readonly code = 'EMAIL_DELIVERY_UNCERTAIN') {
      super(code);
      this.name = 'EmailDeliveryError';
    }
  },
}));
vi.mock('../../src/notification/resend.adapter.js', async original => ({
  ...await original<typeof import('../../src/notification/resend.adapter.js')>(),
  sendEmail: mailerMocks.sendEmail,
  sendAdminNotificationEmail: mailerMocks.sendAdminNotificationEmail,
  sendAuthEmail: mailerMocks.sendAuthEmail,
  sendCreatorInvitationEmail: mailerMocks.sendCreatorInvitationEmail,
  getEmailVerificationTemplate: mailerMocks.getEmailVerificationTemplate,
  getCreatorInvitationTemplate: mailerMocks.getCreatorInvitationTemplate,
  getPasswordResetTemplate: mailerMocks.getPasswordResetTemplate,
  getAuthSecurityAlertTemplate: mailerMocks.getAuthSecurityAlertTemplate,
  EmailDeliveryError: mailerMocks.EmailDeliveryError,
}));
vi.mock('@lms/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn(), fatal: vi.fn() },
}));

import { logger } from '@lms/logger';
import { DrainTracker } from '@lms/nestjs-common';

it('keeps authentication email work tracked until its provider result settles', async () => {
  const tracker = new DrainTracker();
  let complete!: () => void;
  mailerMocks.sendAuthEmail.mockImplementationOnce(() => new Promise((resolve) => { complete = () => resolve({ simulated: false }); }));
  const delivery = new EmailDeliveryService(tracker);
  const pending = delivery.sendAuthEmail({ to: 'learner@example.test', idempotencyKey: 'test-only-command', subject: 'Test', text: 'Test', html: '<p>Test</p>' });
  await tracker.beginDrain();
  const drainedEarly = await tracker.waitForDrain(0);
  complete();
  await pending;
  expect(drainedEarly).toBe(false);
  await expect(tracker.waitForDrain(0)).resolves.toBe(true);
});

it('reports unready during drain without issuing a database query', async () => {
  const tracker = new DrainTracker();
  await tracker.beginDrain();
  const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) };
  const res: any = { status: vi.fn(() => res), json: vi.fn() };
  await new HealthController(prisma as any, tracker).ready({ headers: {} } as any, res);
  expect(res.status).toHaveBeenCalledWith(503);
  expect(res.json.mock.calls[0][0]).toMatchObject({ success: false, code: 503, data: { ready: false } });
  expect(prisma.$queryRaw).not.toHaveBeenCalled();
});

const authSecurityRequest = {
  userId: 'user-123',
  type: 'SYSTEM',
  metadata: { securityEventType: 'PASSWORD_CHANGED' },
  eventId: 'audit-event-123',
  occurredAt: new Date().toISOString(),
  sourceService: 'auth-service',
  sourceResourceType: 'USER',
  sourceResourceId: 'user-123',
  securityEventType: 'PASSWORD_CHANGED',
  recipientEmailSnapshot: 'user@example.test',
};
const longOwnerEmail = `${'a'.repeat(64)}@${['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(63), 'd'.repeat(60), 'ee'].join('.')}`;

function installNotificationStore(prisma: any): Map<string, Record<string, any>> {
  const rows = new Map<string, Record<string, any>>();
  let nextId = 0;

  prisma.notification.upsert.mockImplementation(async ({ where, create, update }: any) => {
    const existing = rows.get(where.eventId);
    if (existing) {
      Object.assign(existing, update);
      return { ...existing };
    }
    const row = {
      id: `notification-${++nextId}`,
      attemptCount: 0,
      lastError: null,
      createdAt: new Date(1_000),
      ...create,
      updatedAt: new Date(1_000),
    };
    rows.set(where.eventId, row);
    return { ...row };
  });
  prisma.notification.findUnique.mockImplementation(async ({ where }: any) => {
    const row = where.eventId
      ? rows.get(where.eventId)
      : [...rows.values()].find((candidate) => candidate.id === where.id);
    return row ? { ...row } : null;
  });
  prisma.notification.updateMany.mockImplementation(async ({ where, data }: any) => {
    const row = [...rows.values()].find((candidate) => candidate.id === where.id);
    if (
      !row
      || row.status !== where.status
      || row.attemptCount !== where.attemptCount
      || row.updatedAt.getTime() !== where.updatedAt.getTime()
    ) return { count: 0 };
    row.status = data.status;
    row.lastError = data.lastError;
    row.attemptCount += data.attemptCount.increment;
    row.updatedAt = new Date(row.updatedAt.getTime() + 1);
    return { count: 1 };
  });
  prisma.notification.update.mockImplementation(async ({ where, data }: any) => {
    const row = [...rows.values()].find((candidate) => candidate.id === where.id);
    if (!row) throw new Error('NOTIFICATION_NOT_FOUND');
    Object.assign(row, data);
    row.updatedAt = new Date(row.updatedAt.getTime() + 1);
    return { ...row };
  });

  return rows;
}

function createController(prisma: any, events: any, broadcasts: any = {}) {
  const emailDelivery = new EmailDeliveryService(new DrainTracker());
  return new NotificationController(
    new NotificationService(prisma),
    new AuthSecurityEmailService(prisma, emailDelivery),
    emailDelivery,
    events,
    broadcasts,
  );
}

describe('NotificationController', () => {
  let notificationController: NotificationController;
  let prismaMock: any;
  let eventsMock: any;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('WEB_APP_URL', 'http://localhost:3000');

    prismaMock = {
      creatorLearningReminderPreference: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn().mockImplementation(async ({ create, update }: any) => ({ enabled: update.enabled ?? create.enabled })),
      },
      notification: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
        updateMany: vi.fn(),
        upsert: vi.fn(),
        update: vi.fn(),
        create: vi.fn(),
        deleteMany: vi.fn(),
      },
    };

    eventsMock = { retryNotification: vi.fn() };
    notificationController = createController(prismaMock, eventsMock);
    vi.spyOn(userLib, 'getUserStatus').mockResolvedValue({ ok: true, id: 'user-123', role: 'STUDENT', status: 'ACTIVE' });
    mailerMocks.sendEmail.mockResolvedValue(undefined);
    mailerMocks.sendAdminNotificationEmail.mockResolvedValue({
      deliveryMode: 'DEV_SINK',
      sinkRecordedAt: '2026-12-05T10:00:00.000Z',
      simulated: true,
    });
    mailerMocks.sendAuthEmail.mockResolvedValue({ simulated: false, messageId: '<delivery-123@resend.dev>' });
    mailerMocks.sendCreatorInvitationEmail.mockResolvedValue({ simulated: false, messageId: '<gmail-message-id@gmail.com>' });
    mailerMocks.getEmailVerificationTemplate.mockReturnValue({
      subject: 'Mã xác minh NexEdu',
      text: 'code text',
      html: 'code html',
    });
    mailerMocks.getPasswordResetTemplate.mockReturnValue({
      subject: 'Thiết lập mật khẩu NexEdu',
      text: 'reset text',
      html: 'reset html',
    });
    mailerMocks.getCreatorInvitationTemplate.mockReturnValue({ subject: 'invite subject', text: 'invite text', html: 'invite html' });
    mailerMocks.getAuthSecurityAlertTemplate.mockReturnValue({
      subject: 'NexEdu security alert',
      text: 'security text',
      html: 'security html',
    });
  });

  describe('health', () => {
    it('should return 200 with service info', () => {
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      new HealthController().health({ headers: {} } as any, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: {
            service: 'notification-service',
          },
        }),
      );
    });
  });

  describe('listMyNotifications', () => {
    it('shows the current payout wording for historical paid notifications', async () => {
      const json = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json }), locals: { userId: 'creator-1' } };
      prismaMock.notification.findMany.mockResolvedValue([{
        type: 'PAYOUT_UPDATED', metadata: { status: 'PAID', simulation: true }, body: 'Dữ liệu kiểm thử',
      }]);
      prismaMock.notification.count.mockResolvedValue(1);
      await notificationController.listMyNotifications({ query: {}, headers: {} } as any, res);
      expect(json.mock.calls[0][0].data.items[0]).toMatchObject({
        title: 'Yêu cầu rút tiền đã hoàn tất',
        body: 'Quản trị viên đã xác nhận chi trả cho yêu cầu rút tiền của bạn.',
        metadata: { status: 'PAID', simulation: true },
      });
    });

    it('should return empty list when no notifications found', async () => {
      const req: any = { query: {}, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      prismaMock.notification.findMany.mockResolvedValue([]);
      prismaMock.notification.count.mockResolvedValue(0);

      await notificationController.listMyNotifications(req, res);
      expect(prismaMock.notification.findMany.mock.calls[0][0].where).toMatchObject({ OR: [{ sourceResourceType: null }, { sourceResourceType: { not: 'DUAL_NOTIFICATION' } }] });
      expect(prismaMock.notification.count.mock.calls[0][0].where).toMatchObject({ OR: [{ sourceResourceType: null }, { sourceResourceType: { not: 'DUAL_NOTIFICATION' } }] });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: expect.objectContaining({
            items: [],
            unreadCount: 0,
            nextCursor: null,
          }),
        }),
      );
    });

    it('should return notifications list and handle pagination', async () => {
      const req: any = { query: { limit: '2' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      const mockNotifications = [
        { id: 'notif-1', title: 'Notif 1', createdAt: new Date() },
        { id: 'notif-2', title: 'Notif 2', createdAt: new Date() },
        { id: 'notif-3', title: 'Notif 3', createdAt: new Date() }, // One extra to indicate hasMore
      ];

      prismaMock.notification.findMany.mockResolvedValue(mockNotifications);
      prismaMock.notification.count.mockResolvedValue(5);

      await notificationController.listMyNotifications(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: expect.objectContaining({
            items: mockNotifications.slice(0, 2),
            unreadCount: 5,
            nextCursor: 'notif-2',
          }),
        }),
      );
    });

    it('does not expose an email recipient snapshot in the public notification feed', async () => {
      const req: any = { query: {}, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-123' } };
      prismaMock.notification.findMany.mockResolvedValue([{
        id: 'security-email-1',
        userId: 'user-123',
        type: 'SYSTEM',
        channel: 'EMAIL',
        sourceService: 'auth-service',
        metadata: { securityEventType: 'PASSWORD_CHANGED', recipientEmailSnapshot: 'user@example.test' },
      }]);
      prismaMock.notification.count.mockResolvedValue(1);

      await notificationController.listMyNotifications(req, res);

      const response = jsonMock.mock.calls[0][0];
      expect(response.data.items[0].metadata).toEqual({ securityEventType: 'PASSWORD_CHANGED' });
      expect(JSON.stringify(response)).not.toContain('user@example.test');
    });

    it('denies a suspended account before reading private notifications', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'user-123', role: 'STUDENT', status: 'SUSPENDED' });
      const req: any = { query: {}, headers: { 'x-trace-id': 'trace-suspended' } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-123' } };

      await notificationController.listMyNotifications(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: null, trace_id: 'trace-suspended' }));
      expect(prismaMock.notification.findMany).not.toHaveBeenCalled();
      expect(prismaMock.notification.count).not.toHaveBeenCalled();
    });

    it('returns a permission denial when Auth restricts the current account', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: false, reason: 'forbidden' });
      const req: any = { query: {}, headers: { 'x-trace-id': 'trace-admin-allowlist-denied' } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'admin-123' } };

      await notificationController.listMyNotifications(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ code: 403, data: null, trace_id: 'trace-admin-allowlist-denied' }));
      expect(prismaMock.notification.findMany).not.toHaveBeenCalled();
    });

    it('fails closed when Auth cannot verify the account', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: false, reason: 'unavailable' });
      const req: any = { query: {}, headers: { 'x-trace-id': 'trace-auth-down' } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-123' } };

      await notificationController.listMyNotifications(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: null, trace_id: 'trace-auth-down' }));
      expect(prismaMock.notification.findMany).not.toHaveBeenCalled();
    });

    it('denies a stale Admin role before reading notification history', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'admin-123', role: 'STUDENT', status: 'ACTIVE' });
      const req: any = { query: {}, headers: { 'x-trace-id': 'trace-stale-admin', 'x-user-role': 'ADMIN' }, userId: 'admin-123', userRole: 'ADMIN' };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: {} };

      await notificationController.listAdminNotifications(req, res);

      expect(userLib.getUserStatus).toHaveBeenCalledWith('admin-123', 'trace-stale-admin');
      expect(res.status).toHaveBeenCalledWith(403);
      expect(prismaMock.notification.findMany).not.toHaveBeenCalled();
      expect(prismaMock.notification.count).not.toHaveBeenCalled();
    });

    it('returns a permission denial when Auth restricts the current Admin', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: false, reason: 'forbidden' });
      const req: any = { query: {}, headers: { 'x-trace-id': 'trace-admin-allowlist-denied', 'x-user-role': 'ADMIN' }, userId: 'admin-123', userRole: 'ADMIN' };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: {} };

      await notificationController.listAdminNotifications(req, res);

      expect(userLib.getUserStatus).toHaveBeenCalledWith('admin-123', 'trace-admin-allowlist-denied');
      expect(res.status).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ code: 403, data: null, trace_id: 'trace-admin-allowlist-denied' }));
      expect(prismaMock.notification.findMany).not.toHaveBeenCalled();
    });

    it('allows an active Admin to read notification history', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'admin-123', role: 'ADMIN', status: 'ACTIVE' });
      const req: any = { query: {}, headers: { 'x-trace-id': 'trace-active-admin', 'x-user-role': 'ADMIN' }, userId: 'admin-123', userRole: 'ADMIN' };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: {} };
      prismaMock.notification.findMany.mockResolvedValue([]);
      prismaMock.notification.count.mockResolvedValue(0);

      await notificationController.listAdminNotifications(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(prismaMock.notification.findMany).toHaveBeenCalledOnce();
      expect(prismaMock.notification.count).toHaveBeenCalledOnce();
    });

    it('supports includeBroadcasts=true and search across userId, title, and id while redacting email snapshots', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'admin-123', role: 'ADMIN', status: 'ACTIVE' });
      const req: any = {
        query: { includeBroadcasts: 'true', search: 'khóa học', channel: 'EMAIL', status: 'MOCKED' },
        headers: { 'x-trace-id': 'trace-admin-history-search', 'x-user-role': 'ADMIN' },
        userId: 'admin-123',
        userRole: 'ADMIN',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: {} };
      prismaMock.notification.findMany.mockResolvedValue([
        {
          id: 'notif-1',
          userId: 'user-1',
          type: 'ADMIN_BROADCAST',
          channel: 'EMAIL',
          status: 'MOCKED',
          metadata: { recipientEmailSnapshot: 'secret@example.test', deliveryMode: 'DEV_SINK' },
        },
      ]);
      prismaMock.notification.count.mockResolvedValue(1);

      await notificationController.listAdminNotifications(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      const findArgs = prismaMock.notification.findMany.mock.calls[0][0];
      expect(findArgs.where).not.toHaveProperty('type');
      expect(findArgs.where.channel).toBe('EMAIL');
      expect(findArgs.where.status).toBe('MOCKED');
      expect(findArgs.where.OR).toEqual([
        { userId: { contains: 'khóa học', mode: 'insensitive' } },
        { title: { contains: 'khóa học', mode: 'insensitive' } },
        { id: { contains: 'khóa học', mode: 'insensitive' } },
      ]);
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('secret@example.test');
    });
  });

  describe('learning reminder preference', () => {
    it('defaults to enabled for the authenticated active learner', async () => {
      const req: any = { headers: { 'x-trace-id': 'trace-reminder-pref' }, body: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-123' } };

      await notificationController.getMyLearningReminderPreference(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: { enabled: true } }));
      expect(prismaMock.creatorLearningReminderPreference.findUnique).toHaveBeenCalledWith({
        where: { learnerId: 'user-123' },
        select: { enabled: true },
      });
    });

    it('stores an explicit opt-out for the authenticated learner only', async () => {
      const req: any = { headers: {}, body: { enabled: false } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-123' } };

      await notificationController.updateMyLearningReminderPreference(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: { enabled: false } }));
      expect(prismaMock.creatorLearningReminderPreference.upsert).toHaveBeenCalledWith(expect.objectContaining({
        where: { learnerId: 'user-123' },
        create: { learnerId: 'user-123', enabled: false },
        update: { enabled: false },
      }));
    });

    it('rejects malformed preferences and accounts that are not active learners', async () => {
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-123' } };
      await notificationController.updateMyLearningReminderPreference({ headers: {}, body: { enabled: false, learnerId: 'other-user' } } as any, res);
      expect(res.status).toHaveBeenLastCalledWith(400);
      expect(prismaMock.creatorLearningReminderPreference.upsert).not.toHaveBeenCalled();

      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'user-123', role: 'CREATOR', status: 'ACTIVE' });
      await notificationController.getMyLearningReminderPreference({ headers: {} } as any, res);
      expect(res.status).toHaveBeenLastCalledWith(403);
      expect(prismaMock.creatorLearningReminderPreference.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('internal creator learning reminder command', () => {
    it('accepts commands only from Learning and returns the persisted outcome', async () => {
      const reminderService = (notificationController as any).notifications;
      const createReminder = vi.spyOn(reminderService, 'createCreatorLearningReminder').mockResolvedValue({ outcome: 'SENT', notificationId: 'notification-1' });
      const body = {
        commandId: 'learning-reminder/command-1',
        creatorId: 'creator-1',
        learnerId: 'learner-1',
        courseId: 'course-1',
        title: 'Tiếp tục học nhé',
        body: 'Bạn có thể tiếp tục khóa học của mình.',
      };
      const req: any = { headers: {}, body, internalCaller: 'learning-service' };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.createCreatorLearningReminder(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: { outcome: 'SENT', notificationId: 'notification-1' } }));
      expect(createReminder).toHaveBeenCalledWith(body, 'learning-service', '');
    });

    it('rejects another internal caller and a mismatched idempotency header', async () => {
      const reminderService = (notificationController as any).notifications;
      const createReminder = vi.spyOn(reminderService, 'createCreatorLearningReminder');
      const body = {
        commandId: 'learning-reminder/command-1',
        creatorId: 'creator-1',
        learnerId: 'learner-1',
        courseId: 'course-1',
        title: 'Tiếp tục học nhé',
        body: 'Bạn có thể tiếp tục khóa học của mình.',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.createCreatorLearningReminder({ headers: {}, body, internalCaller: 'course-service' } as any, res);
      expect(res.status).toHaveBeenLastCalledWith(403);
      await notificationController.createCreatorLearningReminder({ headers: { 'idempotency-key': 'different-command' }, body, internalCaller: 'learning-service' } as any, res);
      expect(res.status).toHaveBeenLastCalledWith(400);
      expect(createReminder).not.toHaveBeenCalled();
    });

    it('returns a safe retry message and logs no raw database failure', async () => {
      const reminderService = (notificationController as any).notifications;
      vi.spyOn(reminderService, 'createCreatorLearningReminder').mockRejectedValue(new Error('private SQL and connection detail'));
      const body = {
        commandId: 'learning-reminder/command-1',
        creatorId: 'creator-1',
        learnerId: 'learner-1',
        courseId: 'course-1',
        title: 'Tiếp tục học nhé',
        body: 'Bạn có thể tiếp tục khóa học của mình.',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.createCreatorLearningReminder({ headers: {}, body, internalCaller: 'learning-service' } as any, res);

      const response = jsonMock.mock.calls[0][0];
      expect(res.status).toHaveBeenCalledWith(503);
      expect(response.message).toBe('Chưa gửi được lời nhắc học. Vui lòng thử lại.');
      expect(JSON.stringify(response)).not.toContain('private SQL and connection detail');
      expect(JSON.stringify(logger.error.mock.calls)).not.toContain('private SQL and connection detail');
    });
  });

  describe('markAsRead', () => {
    it('should update and return number of updated notifications', async () => {
      const req: any = { params: { id: 'notif-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      prismaMock.notification.updateMany.mockResolvedValue({ count: 1 });

      await notificationController.markAsRead(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: { updated: 1 },
        }),
      );
    });

    it('does not mutate notifications for a suspended account', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'user-123', role: 'STUDENT', status: 'SUSPENDED' });
      const req: any = { params: { id: 'notif-123' }, headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-123' } };

      await notificationController.markAsRead(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(prismaMock.notification.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('retryNotification', () => {
    it('denies a stale Admin role before retrying delivery', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'admin-123', role: 'STUDENT', status: 'ACTIVE' });
      const req: any = { headers: { 'x-trace-id': 'trace-stale-admin', 'x-user-role': 'ADMIN' }, userId: 'admin-123', userRole: 'ADMIN' };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: {} };

      await notificationController.retryNotification('notif-123', req, res);

      expect(userLib.getUserStatus).toHaveBeenCalledWith('admin-123', 'trace-stale-admin');
      expect(res.status).toHaveBeenCalledWith(403);
      expect(eventsMock.retryNotification).not.toHaveBeenCalled();
    });

    it('allows an active Admin to retry delivery', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'admin-123', role: 'ADMIN', status: 'ACTIVE' });
      const req: any = { headers: { 'x-trace-id': 'trace-active-admin', 'x-user-role': 'ADMIN' }, userId: 'admin-123', userRole: 'ADMIN' };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: {} };
      eventsMock.retryNotification.mockResolvedValue({ id: 'notif-123' });

      await notificationController.retryNotification('notif-123', req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(eventsMock.retryNotification).toHaveBeenCalledWith('notif-123');
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all unread notifications as read', async () => {
      const req: any = { headers: {} };
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
        locals: { userId: 'user-123' },
      };

      prismaMock.notification.updateMany.mockResolvedValue({ count: 3 });

      await notificationController.markAllAsRead(req, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          code: 200,
          data: { updated: 3 },
        }),
      );
    });

    it('does not mutate notifications for a suspended account', async () => {
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'user-123', role: 'STUDENT', status: 'BANNED' });
      const req: any = { headers: {} };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: { userId: 'user-123' } };

      await notificationController.markAllAsRead(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(prismaMock.notification.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('sendPasswordResetEmail', () => {
    it('sends only the fixed reset template and never returns the token', async () => {
      const token = 'a'.repeat(64);
      const req: any = {
        headers: { 'x-trace-id': 'trace-reset', 'idempotency-key': 'auth-password-reset/reset-1' },
        body: { email: 'USER@example.test', token, expiresInMinutes: 15 },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendPasswordResetEmail(req, res);

      expect(mailerMocks.getPasswordResetTemplate).toHaveBeenCalledWith(
        `http://localhost:3000/reset-password?token=${token}`,
        15,
        'PASSWORD_RESET',
      );
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledWith({
        to: 'user@example.test',
        subject: 'Thiết lập mật khẩu NexEdu',
        text: 'reset text',
        html: 'reset html',
        idempotencyKey: 'auth-password-reset/reset-1',
      });
      expect(res.status).toHaveBeenCalledWith(202);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: true,
        data: { simulated: false, messageId: '<delivery-123@resend.dev>' },
      }));
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain(token);
    });

    it('rejects malformed reset tokens before sending', async () => {
      const req: any = {
        headers: { 'idempotency-key': 'auth-password-reset/reset-1' },
        body: { email: 'user@example.test', token: 'bad', expiresInMinutes: 15 },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendPasswordResetEmail(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();
    });

    it('uses the setup label and rejects raw SMTP errors without exposing them', async () => {
      const smtpError = new Error('SMTP credential detail must stay private');
      mailerMocks.sendAuthEmail.mockRejectedValueOnce(smtpError);
      const token = 'b'.repeat(64);
      const req: any = {
        headers: { 'x-trace-id': 'trace-setup', 'idempotency-key': 'auth-password-reset/setup-1' },
        body: { email: 'user@example.test', token, expiresInMinutes: 15, purpose: 'PASSWORD_SETUP' },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendPasswordResetEmail(req, res);

      expect(mailerMocks.getPasswordResetTemplate).toHaveBeenCalledWith(
        `http://localhost:3000/reset-password?token=${token}`,
        15,
        'PASSWORD_SETUP',
      );
      expect(res.status).toHaveBeenCalledWith(503);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: false,
        data: { reason: 'AUTH_EMAIL_DELIVERY_UNCERTAIN' },
      }));
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain(smtpError.message);
      expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain(smtpError.message);
    });

    it('rejects a caller other than auth-service before sending', async () => {
      const req: any = {
        headers: { 'idempotency-key': 'auth-password-reset/reset-1' },
        body: { email: 'user@example.test', token: 'a'.repeat(64), expiresInMinutes: 15 },
        internalCaller: 'course-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendPasswordResetEmail(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();
    });

    it('marks explicit mock delivery as simulated', async () => {
      mailerMocks.sendAuthEmail.mockResolvedValueOnce({ simulated: true });
      const req: any = {
        headers: { 'idempotency-key': 'auth-password-reset/reset-1' },
        body: { email: 'user@example.test', token: 'a'.repeat(64), expiresInMinutes: 15 },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendPasswordResetEmail(req, res);

      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        message: 'Email simulated; no delivery occurred',
        data: { simulated: true },
      }));
    });

    it('does not build a password link from an invalid configured Web URL', async () => {
      vi.stubEnv('WEB_APP_URL', 'javascript:alert(1)');
      const req: any = {
        headers: { 'idempotency-key': 'auth-password-reset/reset-1' },
        body: { email: 'user@example.test', token: 'a'.repeat(64), expiresInMinutes: 15 },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendPasswordResetEmail(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('javascript:');
    });

    it('reports malformed Web URL configuration as unavailable', async () => {
      vi.stubEnv('WEB_APP_URL', 'not a URL');
      const req: any = {
        headers: { 'idempotency-key': 'auth-password-reset/reset-1' },
        body: { email: 'user@example.test', token: 'a'.repeat(64), expiresInMinutes: 15 },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendPasswordResetEmail(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: false,
        data: { reason: 'AUTH_EMAIL_UNAVAILABLE' },
      }));
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();
    });

  });

  describe('sendEmailVerification', () => {
    it('accepts only the fixed auth verification payload and returns no code', async () => {
      const req: any = {
        headers: { 'x-trace-id': 'trace-otp', 'idempotency-key': 'auth-email-verification/challenge-1/2' },
        body: { email: 'USER@example.test', code: '004207', expiresInMinutes: 10, purpose: 'REGISTER' },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendEmailVerification(req, res);

      expect(mailerMocks.getEmailVerificationTemplate).toHaveBeenCalledWith('004207', 10, 'REGISTER');
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledWith({
        to: 'user@example.test',
        subject: 'Mã xác minh NexEdu',
        text: 'code text',
        html: 'code html',
        idempotencyKey: 'auth-email-verification/challenge-1/2',
      });
      expect(res.status).toHaveBeenCalledWith(202);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        data: { simulated: false, messageId: '<delivery-123@resend.dev>' },
      }));
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('004207');
      const safeLog = JSON.stringify(vi.mocked(logger.info).mock.calls);
      expect(safeLog).toContain('<delivery-123@resend.dev>');
      expect(safeLog).not.toContain('user@example.test');
      expect(safeLog).not.toContain('004207');
    });

    it('rejects extra fields and untrusted internal callers', async () => {
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };
      const req: any = {
        headers: { 'idempotency-key': 'auth-email-verification/challenge-1/2' },
        body: { email: 'user@example.test', code: '004207', expiresInMinutes: 10, purpose: 'REGISTER', html: '<b>bad</b>' },
        internalCaller: 'payment-service',
      };

      await notificationController.sendEmailVerification(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();

      req.internalCaller = 'auth-service';
      await notificationController.sendEmailVerification(req, res);
      expect(res.status).toHaveBeenLastCalledWith(400);
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();
    });

    it('rejects a missing or malformed idempotency key before sending', async () => {
      const req: any = {
        headers: { 'idempotency-key': 'key with spaces' },
        body: { email: 'user@example.test', code: '004207', expiresInMinutes: 10, purpose: 'REGISTER' },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendEmailVerification(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();
    });

    it.each([
      ['AUTH_EMAIL_REJECTED', 'AUTH_EMAIL_REJECTED'],
      ['AUTH_EMAIL_DELIVERY_UNCERTAIN', 'AUTH_EMAIL_DELIVERY_UNCERTAIN'],
      ['AUTH_EMAIL_UNAVAILABLE', 'AUTH_EMAIL_UNAVAILABLE'],
    ])('returns a sanitized %s reason for auth delivery errors', async (internalCode, reason) => {
      const unsafe = new Error(internalCode);
      mailerMocks.sendAuthEmail.mockRejectedValueOnce(unsafe);
      const req: any = {
        headers: { 'x-trace-id': 'trace-otp-fail', 'idempotency-key': 'auth-email-verification/challenge-1/2' },
        body: { email: 'user@example.test', code: '004207', expiresInMinutes: 10, purpose: 'REGISTER' },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendEmailVerification(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: false,
        data: { reason },
      }));
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('user@example.test');
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('004207');
      expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain('user@example.test');
      expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain('004207');
    });

    it('maps raw SMTP errors to uncertain without logging provider details', async () => {
      const smtpError = new Error('smtp private response for user@example.test, code 004207');
      mailerMocks.sendAuthEmail.mockRejectedValueOnce(smtpError);
      const req: any = {
        headers: { 'idempotency-key': 'auth-email-verification/challenge-1/2' },
        body: { email: 'user@example.test', code: '004207', expiresInMinutes: 10, purpose: 'REGISTER' },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendEmailVerification(req, res);

      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({
        success: false,
        data: { reason: 'AUTH_EMAIL_DELIVERY_UNCERTAIN' },
      }));
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain(smtpError.message);
      expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain(smtpError.message);
    });
  });

  it('renders Creator Path submission copy inside Notification Service and returns stable recipient reasons', async () => {
    const rows = installNotificationStore(prismaMock);
    const getUserData = vi.spyOn(userLib, 'getUserData').mockResolvedValue({ id: 'admin-1', name: 'Admin', email: 'admin@example.test', role: 'ADMIN' } as never);
    const req: any = {
      headers: { 'x-trace-id': 'trace-creator-path' },
      body: { userId: 'admin-1', recipientRole: 'ADMIN', type: 'CREATOR_PATH_SUBMITTED', title: 'caller title', body: 'caller body',
        metadata: { route: '/admin/creator-learning-paths' }, eventId: 'path-submission-1:admin-1', sourceService: 'course-service',
        sourceResourceType: 'CREATOR_LEARNING_PATH_SUBMISSION', sourceResourceId: 'submission-1' },
      internalCaller: 'course-service',
    };
    const json = vi.fn();
    const res: any = { status: vi.fn().mockReturnValue({ json }) };

    await notificationController.createInternalNotification(req, res);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(rows.get('path-submission-1:admin-1')).toMatchObject({
      title: 'Có lộ trình Creator chờ duyệt',
      body: 'Một lộ trình mới đã được gửi để Admin xem xét.',
    });

    getUserData.mockResolvedValue(null);
    const unavailableJson = vi.fn();
    const unavailableRes: any = { status: vi.fn().mockReturnValue({ json: unavailableJson }) };
    await notificationController.createInternalNotification({ ...req, body: { ...req.body, eventId: 'path-submission-2:admin-1' } }, unavailableRes);
    expect(unavailableRes.status).toHaveBeenCalledWith(403);
    expect(unavailableJson).toHaveBeenCalledWith(expect.objectContaining({ data: { reason: 'RECIPIENT_UNVERIFIED' } }));
    getUserData.mockRestore();
  });

  it('rejects a malformed event id instead of creating a non-idempotent notification', async () => {
    const json = vi.fn();
    const res: any = { status: vi.fn().mockReturnValue({ json }) };
    await notificationController.createInternalNotification({
      headers: {},
      body: { userId: 'user-123', title: 'Notice', body: 'Content', eventId: 42 },
      internalCaller: 'course-service',
    } as any, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(prismaMock.notification.create).not.toHaveBeenCalled();
  });

  describe('createInternalNotification security alerts', () => {
    it('stores an in-app alert without the recipient snapshot and sends a separate idempotent email receipt', async () => {
      const rows = installNotificationStore(prismaMock);
      const req: any = {
        headers: { 'x-trace-id': 'trace-security' },
        body: authSecurityRequest,
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.createInternalNotification(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(rows.get('audit-event-123')).toMatchObject({
        userId: 'user-123',
        type: 'SYSTEM',
        channel: 'IN_APP',
        title: 'Mật khẩu đã được thay đổi',
        metadata: { securityEventType: 'PASSWORD_CHANGED' },
        eventId: 'audit-event-123',
      });
      expect(rows.get('audit-event-123')?.createdAt).toEqual(new Date(authSecurityRequest.occurredAt));
      expect(JSON.stringify(rows.get('audit-event-123')?.metadata)).not.toContain('user@example.test');
      expect(rows.get('audit-event-123:email')).toMatchObject({
        userId: 'user-123',
        type: 'SYSTEM',
        channel: 'EMAIL',
        status: 'SENT',
        metadata: {
          securityEventType: 'PASSWORD_CHANGED',
          recipientEmailSnapshot: 'user@example.test',
        },
        eventId: 'audit-event-123:email',
      });
      expect(rows.get('audit-event-123:email')?.createdAt).toEqual(new Date(authSecurityRequest.occurredAt));
      expect(mailerMocks.getAuthSecurityAlertTemplate).toHaveBeenCalledWith('PASSWORD_CHANGED');
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledWith({
        to: 'user@example.test',
        subject: 'NexEdu security alert',
        text: 'security text',
        html: 'security html',
        idempotencyKey: 'audit-event-123:email',
      });
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('user@example.test');

      await notificationController.createInternalNotification(req, res);
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledOnce();
    });

    it('persists and delivers a security alert for an Auth-approved 320-character email', async () => {
      expect(longOwnerEmail).toHaveLength(320);
      const rows = installNotificationStore(prismaMock);
      const req: any = {
        headers: {},
        body: { ...authSecurityRequest, recipientEmailSnapshot: longOwnerEmail },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.createInternalNotification(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(rows.get('audit-event-123:email')?.metadata).toMatchObject({
        recipientEmailSnapshot: longOwnerEmail,
      });
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledWith(expect.objectContaining({ to: longOwnerEmail }));
    });

    it('rejects an expired source event before creating either receipt', async () => {
      const req: any = {
        headers: {},
        body: { ...authSecurityRequest, occurredAt: new Date(Date.now() - 91 * 24 * 60 * 60 * 1000).toISOString() },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.createInternalNotification(req, res);

      expect(res.status).toHaveBeenCalledWith(410);
      expect(prismaMock.notification.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.notification.upsert).not.toHaveBeenCalled();
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();
    });

    it('rejects source times beyond the allowed future skew before creating receipts', async () => {
      const req: any = {
        headers: {},
        body: { ...authSecurityRequest, occurredAt: new Date(Date.now() + 6 * 60 * 1000).toISOString() },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.createInternalNotification(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(prismaMock.notification.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.notification.upsert).not.toHaveBeenCalled();
    });

    it.each([
      ['different account', { userId: 'user-456', sourceResourceId: 'user-456', recipientEmailSnapshot: 'other@example.test' }],
      ['different event type', { securityEventType: 'GOOGLE_LINKED', metadata: { securityEventType: 'GOOGLE_LINKED' } }],
      ['different recipient snapshot', { recipientEmailSnapshot: 'other@example.test' }],
    ])('rejects a duplicate eventId bound to a %s without mutating either receipt', async (_binding, changes) => {
      const rows = installNotificationStore(prismaMock);
      const jsonMock = vi.fn();
      const firstRes: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };
      const firstReq: any = { headers: {}, body: authSecurityRequest, internalCaller: 'auth-service' };
      await notificationController.createInternalNotification(firstReq, firstRes);
      const originalInApp = { ...rows.get('audit-event-123')! };
      const originalEmail = { ...rows.get('audit-event-123:email')! };

      const replayJson = vi.fn();
      const replayRes: any = { status: vi.fn().mockReturnValue({ json: replayJson }) };
      const replayReq: any = {
        headers: {},
        body: { ...authSecurityRequest, ...changes },
        internalCaller: 'auth-service',
      };
      await notificationController.createInternalNotification(replayReq, replayRes);

      expect(replayRes.status).toHaveBeenLastCalledWith(409);
      expect(rows.get('audit-event-123')).toMatchObject(originalInApp);
      expect(rows.get('audit-event-123:email')).toMatchObject(originalEmail);
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledOnce();
    });

    it('rejects non-auth callers and caller-supplied templates before writing', async () => {
      const req: any = {
        headers: {},
        body: { ...authSecurityRequest, html: '<script>caller content</script>' },
        internalCaller: 'course-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.createInternalNotification(req, res);
      expect(res.status).toHaveBeenLastCalledWith(403);

      req.internalCaller = 'auth-service';
      await notificationController.createInternalNotification(req, res);
      expect(res.status).toHaveBeenLastCalledWith(400);

      req.body = { ...authSecurityRequest, html: undefined };
      req.body.recipientEmailSnapshot = 'javascript:alert(1)';
      delete req.body.html;
      await notificationController.createInternalNotification(req, res);
      expect(res.status).toHaveBeenLastCalledWith(400);
      expect(prismaMock.notification.upsert).not.toHaveBeenCalled();
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();
    });

    it('keeps an uncertain SMTP result terminal across replay and controller recreation', async () => {
      const rows = installNotificationStore(prismaMock);
      const smtpError = new Error('private SMTP response for user@example.test');
      mailerMocks.sendAuthEmail.mockRejectedValueOnce(smtpError);
      const req: any = { headers: {}, body: authSecurityRequest, internalCaller: 'auth-service' };
      const firstJson = vi.fn();
      const firstRes: any = { status: vi.fn().mockReturnValue({ json: firstJson }) };

      await notificationController.createInternalNotification(req, firstRes);
      expect(firstRes.status).toHaveBeenCalledWith(201);
      expect(rows.get('audit-event-123:email')).toMatchObject({
        status: 'FAILED',
        lastError: 'AUTH_EMAIL_DELIVERY_UNCERTAIN',
        attemptCount: 1,
      });

      notificationController = createController(prismaMock, eventsMock);
      const replayJson = vi.fn();
      const replayRes: any = { status: vi.fn().mockReturnValue({ json: replayJson }) };
      await notificationController.createInternalNotification(req, replayRes);

      expect(replayRes.status).toHaveBeenCalledWith(201);
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledOnce();
      expect(prismaMock.notification.updateMany).toHaveBeenCalledOnce();
      expect(JSON.stringify(logger.error.mock.calls)).not.toContain(smtpError.message);
    });

    it('claims concurrent duplicate email delivery once with the persisted receipt', async () => {
      installNotificationStore(prismaMock);
      const requests = [0, 1].map(() => ({
        headers: {},
        body: authSecurityRequest,
        internalCaller: 'auth-service',
      }) as any);
      const responses = requests.map(() => {
        const jsonMock = vi.fn();
        return { status: vi.fn().mockReturnValue({ json: jsonMock }) } as any;
      });

      await Promise.all(requests.map((req, index) => notificationController.createInternalNotification(req, responses[index])));

      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledOnce();
      expect(prismaMock.notification.updateMany).toHaveBeenCalledTimes(2);
      expect(responses.every((res) => res.status.mock.calls[0][0] === 201)).toBe(true);
    });

    it('does not retry a permanent SMTP rejection', async () => {
      const rows = installNotificationStore(prismaMock);
      mailerMocks.sendAuthEmail.mockRejectedValueOnce(new Error('AUTH_EMAIL_REJECTED'));
      const req: any = { headers: {}, body: authSecurityRequest, internalCaller: 'auth-service' };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.createInternalNotification(req, res);
      await notificationController.createInternalNotification(req, res);

      expect(res.status).toHaveBeenLastCalledWith(201);
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledOnce();
      expect(rows.get('audit-event-123:email')).toMatchObject({
        status: 'FAILED',
        lastError: 'AUTH_EMAIL_REJECTED',
        attemptCount: 1,
      });
    });

    it('retries definite unavailable delivery at most three times', async () => {
      const rows = installNotificationStore(prismaMock);
      mailerMocks.sendAuthEmail.mockRejectedValue(new Error('AUTH_EMAIL_UNAVAILABLE'));
      const req: any = { headers: {}, body: authSecurityRequest, internalCaller: 'auth-service' };
      const statuses: number[] = [];

      for (let attempt = 0; attempt < 4; attempt += 1) {
        const jsonMock = vi.fn();
        const res: any = { status: vi.fn().mockImplementation((status: number) => {
          statuses.push(status);
          return { json: jsonMock };
        }) };
        await notificationController.createInternalNotification(req, res);
      }

      expect(statuses).toEqual([503, 503, 201, 201]);
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledTimes(3);
      expect(rows.get('audit-event-123:email')).toMatchObject({
        status: 'FAILED',
        lastError: 'AUTH_EMAIL_UNAVAILABLE',
        attemptCount: 3,
      });
    });
  });

  describe('cleanupAuthSecurityNotifications', () => {
    it('deletes only old Auth security receipts with a fixed retention cutoff', async () => {
      prismaMock.notification.deleteMany.mockResolvedValue({ count: 7 });
      const req: any = {
        headers: { 'x-trace-id': 'trace-retention' },
        body: {},
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.cleanupAuthSecurityNotifications(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ data: { deletedCount: 7 } }));
      const [{ where }] = prismaMock.notification.deleteMany.mock.calls[0];
      expect(where).toMatchObject({
        type: 'SYSTEM',
        channel: { in: ['IN_APP', 'EMAIL'] },
        sourceService: 'auth-service',
        sourceResourceType: 'USER',
      });
      const retentionMs = 90 * 24 * 60 * 60 * 1000;
      const cutoffAge = Date.now() - where.createdAt.lt.getTime();
      expect(cutoffAge).toBeGreaterThanOrEqual(retentionMs);
      expect(cutoffAge).toBeLessThan(retentionMs + 5_000);
      expect(where.OR).toEqual([
        { metadata: { path: ['securityEventType'], equals: 'PASSWORD_CHANGED' } },
        { metadata: { path: ['securityEventType'], equals: 'PASSWORD_SET' } },
        { metadata: { path: ['securityEventType'], equals: 'PASSWORD_RESET' } },
        { metadata: { path: ['securityEventType'], equals: 'GOOGLE_LINKED' } },
        { metadata: { path: ['securityEventType'], equals: 'REFRESH_REUSE' } },
      ]);
    });

    it('rejects non-auth callers and caller-selected retention filters', async () => {
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };
      const req: any = { headers: {}, body: {}, internalCaller: 'course-service' };

      await notificationController.cleanupAuthSecurityNotifications(req, res);
      expect(res.status).toHaveBeenLastCalledWith(403);
      expect(prismaMock.notification.deleteMany).not.toHaveBeenCalled();

      req.internalCaller = 'auth-service';
      req.body = { olderThanDays: 1 };
      await notificationController.cleanupAuthSecurityNotifications(req, res);
      expect(res.status).toHaveBeenLastCalledWith(400);
      expect(prismaMock.notification.deleteMany).not.toHaveBeenCalled();
    });
  });
  describe('sendCreatorInvitation', () => {
    it('accepts only Auth invitations and builds a same-origin activation link', async () => {
      const requestId = '8f74e73b-cfc4-47e1-a213-4c86c1d35ec2';
      const req: any = {
        headers: { 'x-trace-id': 'trace-invite', 'idempotency-key': `creator-invitation/${requestId}/2` },
        body: { email: 'Creator@example.test', requestId, code: 'a'.repeat(64), otp: '004207', expiresInDays: 7 },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendCreatorInvitation(req, res);

      expect(mailerMocks.getCreatorInvitationTemplate).toHaveBeenCalledWith(
        `http://localhost:3000/register/creator?requestId=${requestId}`, 'a'.repeat(64), '004207', 7,
      );
      expect(mailerMocks.sendCreatorInvitationEmail).toHaveBeenCalledWith(expect.objectContaining({
        to: 'creator@example.test', subject: 'invite subject', text: 'invite text', html: 'invite html',
        idempotencyKey: `creator-invitation/${requestId}/2`,
      }));
      expect(res.status).toHaveBeenCalledWith(202);
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('a'.repeat(64));
      expect(JSON.stringify(vi.mocked(logger.info).mock.calls)).not.toContain('a'.repeat(64));
    });

    it('rejects non-Auth senders and malformed invitation identifiers', async () => {
      const requestId = '8f74e73b-cfc4-47e1-a213-4c86c1d35ec2';
      const req: any = {
        headers: { 'idempotency-key': `creator-invitation/${requestId}/1` },
        body: { email: 'creator@example.test', requestId, code: 'a'.repeat(64), otp: '004207', expiresInDays: 7 },
        internalCaller: 'payment-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };
      await notificationController.sendCreatorInvitation(req, res);
      expect(res.status).toHaveBeenCalledWith(403);

      req.internalCaller = 'auth-service';
      req.body.requestId = '../../other';
      await notificationController.sendCreatorInvitation(req, res);
      expect(res.status).toHaveBeenLastCalledWith(400);
      expect(mailerMocks.sendCreatorInvitationEmail).not.toHaveBeenCalled();
    });

    it('requires public HTTPS outside development and returns a safe unavailable result before SMTP', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('WEB_APP_URL', 'http://localhost:3000');
      const requestId = '8f74e73b-cfc4-47e1-a213-4c86c1d35ec2';
      const req: any = {
        headers: { 'x-trace-id': 'trace-private-url', 'idempotency-key': `creator-invitation/${requestId}/2` },
        body: { email: 'creator@example.test', requestId, code: 'a'.repeat(64), otp: '004207', expiresInDays: 7 },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendCreatorInvitation(req, res);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(jsonMock.mock.calls[0][0]).toMatchObject({ data: { reason: 'AUTH_EMAIL_UNAVAILABLE' } });
      expect(mailerMocks.sendCreatorInvitationEmail).not.toHaveBeenCalled();
      expect(JSON.stringify(jsonMock.mock.calls)).not.toContain('localhost');
    });
  });

  describe('sendDirectAdminNotification', () => {
    const direct = {
      commandId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      recipientUserId: 'learner-1', title: 'Title', body: 'Body', channel: 'BOTH',
    } as const;

    beforeEach(() => {
      vi.spyOn(userLib, 'getUserData').mockResolvedValue({
        id: 'learner-1', name: 'Learner', email: 'learner@example.test', role: 'LEARNER', status: 'ACTIVE',
      });
      let unlock: Promise<unknown> = Promise.resolve();
      prismaMock.$transaction = (run: (tx: unknown) => Promise<unknown>) => {
        const previous = unlock;
        const result = run({ notification: prismaMock.notification, $executeRaw: () => previous });
        unlock = result.catch(() => {});
        return result;
      };
      prismaMock.notification.create.mockImplementation(({ data }: any) =>
        prismaMock.notification.upsert({ where: { eventId: data.eventId }, create: data, update: {} }));
    });

    it('dispatches once across concurrent calls and lost ACK, binding actor and payload', async () => {
      const rows = installNotificationStore(prismaMock);
      const service = new NotificationService(prismaMock);
      const send = (admin = 'admin', input = direct) =>
        service.sendDirectAdminNotification(input, admin, 'trace', mailerMocks.sendAdminNotificationEmail);
      await Promise.all([send(), send()]);
      await expect(send()).resolves.toMatchObject({ emailOutcome: 'DEV_SINK' });
      expect(rows.size).toBe(2);
      expect(mailerMocks.sendAdminNotificationEmail).toHaveBeenCalledTimes(1);
      await expect(send('other')).resolves.toMatchObject({ code: 409 });
      await expect(send('admin', { ...direct, body: 'Changed' } as any)).resolves.toMatchObject({ code: 409 });
    });

    it('does not confirm an old SENT row without provider proof', async () => {
      const rows = installNotificationStore(prismaMock);
      const send = () => new NotificationService(prismaMock).sendDirectAdminNotification(
        direct, 'admin', 'trace', mailerMocks.sendAdminNotificationEmail,
      );
      mailerMocks.sendAdminNotificationEmail.mockResolvedValueOnce({
        deliveryMode: 'RESEND', simulated: false, messageId: 'accepted',
      });
      await send();
      await expect(send()).resolves.toMatchObject({ emailOutcome: 'SENT' });
      delete rows.get(`admin-direct:${direct.commandId}:email`)!.metadata.messageId;
      await expect(send()).resolves.toMatchObject({ emailOutcome: 'UNCERTAIN' });
      expect(mailerMocks.sendAdminNotificationEmail).toHaveBeenCalledTimes(1);
    });

    it('never sends when the second channel cannot be persisted', async () => {
      installNotificationStore(prismaMock);
      prismaMock.notification.create.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('insert'));
      await expect(new NotificationService(prismaMock).sendDirectAdminNotification(
        direct, 'admin', 'trace', mailerMocks.sendAdminNotificationEmail,
      )).rejects.toThrow('insert');
      expect(mailerMocks.sendAdminNotificationEmail).not.toHaveBeenCalled();
    });

    it.each(['missing', 'malformed', 'write', 'timeout'])('keeps %s receipt uncertain on readback', async (fault) => {
      const rows = installNotificationStore(prismaMock);
      const sendMail = vi.fn(async () => {
        if (fault === 'timeout') throw new Error('timeout');
        if (fault === 'missing') return;
        if (fault === 'malformed') return { deliveryMode: 'RESEND', simulated: false, messageId: 'bad id' } as const;
        prismaMock.notification.update.mockRejectedValueOnce(new Error('write'));
        return { deliveryMode: 'RESEND', simulated: false, messageId: 'accepted' } as const;
      });
      const send = () => new NotificationService(prismaMock).sendDirectAdminNotification(direct, 'admin', 'trace', sendMail);
      await expect(send()).resolves.toMatchObject({ emailOutcome: 'UNCERTAIN' });
      await expect(send()).resolves.toMatchObject({ emailOutcome: 'UNCERTAIN' });
      expect(rows.get(`admin-direct:${direct.commandId}:email`)?.lastError).toBe('EMAIL_DELIVERY_UNCERTAIN');
      expect(sendMail).toHaveBeenCalledTimes(1);
    });

    it('creates ONLY an EMAIL row when channel is EMAIL and records DEV_SINK as MOCKED', async () => {
      const rows = installNotificationStore(prismaMock);
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'admin-123', role: 'ADMIN', status: 'ACTIVE' });
      vi.spyOn(userLib, 'getUserData').mockResolvedValue({
        id: 'learner-1',
        name: 'Learner One',
        email: 'learner@example.test',
        role: 'LEARNER',
        status: 'ACTIVE',
      });
      const commandId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
      const req: any = {
        headers: { 'x-trace-id': 'trace-direct-email', 'x-user-role': 'ADMIN' },
        userId: 'admin-123',
        userRole: 'ADMIN',
        body: {
          commandId,
          recipientUserId: 'learner-1',
          title: 'Thông báo riêng',
          body: 'Nội dung email trực tiếp',
          channel: 'EMAIL',
        },
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: {} };

      const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, data: { allowed: true } }), { status: 200 }));
      vi.stubGlobal('fetch', fetchSpy);

      await notificationController.sendDirectAdminNotification(req.body, req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(rows.has(`admin-direct:${commandId}`)).toBe(false);
      expect(rows.get(`admin-direct:${commandId}:email`)).toMatchObject({
        userId: 'learner-1',
        channel: 'EMAIL',
        status: 'MOCKED',
        sourceResourceType: 'ADMIN_DIRECT',
      });
      expect(jsonMock.mock.calls[0][0].data).toMatchObject({
        emailOutcome: 'DEV_SINK',
        notification: expect.objectContaining({ channel: 'EMAIL', status: 'MOCKED' }),
      });
      vi.unstubAllGlobals();
    });

    it('creates both IN_APP and EMAIL rows when channel is BOTH and marks EMAIL FAILED on delivery error', async () => {
      const rows = installNotificationStore(prismaMock);
      vi.mocked(userLib.getUserStatus).mockResolvedValue({ ok: true, id: 'admin-123', role: 'ADMIN', status: 'ACTIVE' });
      vi.spyOn(userLib, 'getUserData').mockResolvedValue({
        id: 'learner-1',
        name: 'Learner One',
        email: 'learner@example.test',
        role: 'LEARNER',
        status: 'ACTIVE',
      });
      mailerMocks.sendAdminNotificationEmail.mockRejectedValueOnce(new mailerMocks.EmailDeliveryError('EMAIL_DELIVERY_UNAVAILABLE'));
      const commandId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
      const req: any = {
        headers: { 'x-trace-id': 'trace-direct-both-fail', 'x-user-role': 'ADMIN' },
        userId: 'admin-123',
        userRole: 'ADMIN',
        body: {
          commandId,
          recipientUserId: 'learner-1',
          title: 'Thông báo song song',
          body: 'Nội dung test fail email',
          channel: 'BOTH',
        },
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }), locals: {} };
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, data: { allowed: true } }), { status: 200 })));

      await notificationController.sendDirectAdminNotification(req.body, req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(rows.get(`admin-direct:${commandId}`)).toMatchObject({
        channel: 'IN_APP',
        status: 'SENT',
      });
      expect(rows.get(`admin-direct:${commandId}:email`)).toMatchObject({
        channel: 'EMAIL',
        status: 'FAILED',
        lastError: 'EMAIL_DELIVERY_UNAVAILABLE',
      });
      expect(jsonMock.mock.calls[0][0].data).toMatchObject({
        emailOutcome: 'DELIVERY_FAILED',
      });
      vi.unstubAllGlobals();
    });
  });
});
