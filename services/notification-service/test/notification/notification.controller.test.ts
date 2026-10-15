import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from '../../src/health/health.controller.js';
import { NotificationController } from '../../src/notification/notification.controller.js';
import * as userLib from '../../src/lib/user.js';

const mailerMocks = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock('../../src/lib/mailer.js', () => ({
  sendEmail: mailerMocks.sendEmail,
  getPasswordResetTemplate: (url: string, minutes: number) => `reset:${url}:${minutes}`,
}));

describe('NotificationController', () => {
  let notificationController: NotificationController;
  let prismaMock: any;
  let eventsMock: any;

  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock = {
      notification: {
        findMany: vi.fn(),
        count: vi.fn(),
        updateMany: vi.fn(),
        upsert: vi.fn(),
        create: vi.fn(),
      },
    };

    eventsMock = { retryNotification: vi.fn() };
    notificationController = new NotificationController(prismaMock, eventsMock);
    vi.spyOn(userLib, 'getUserStatus').mockResolvedValue({ ok: true, id: 'user-123', role: 'STUDENT', status: 'ACTIVE' });
    mailerMocks.sendEmail.mockResolvedValue(undefined);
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
      const req: any = { headers: { 'x-trace-id': 'trace-reset' }, body: { email: 'USER@example.test', token, expiresInMinutes: 15 } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendPasswordResetEmail(req, res);

      expect(mailerMocks.sendEmail).toHaveBeenCalledWith(
        'user@example.test',
        'Đặt lại mật khẩu LMS',
        `reset:http://localhost:3000/reset-password?token=${token}:15`,
      );
      expect(res.status).toHaveBeenCalledWith(202);
      expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: null }));
    });

    it('rejects malformed reset tokens before sending', async () => {
      const req: any = { headers: {}, body: { email: 'user@example.test', token: 'bad', expiresInMinutes: 15 } };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendPasswordResetEmail(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(mailerMocks.sendEmail).not.toHaveBeenCalled();
    });
  });
});
