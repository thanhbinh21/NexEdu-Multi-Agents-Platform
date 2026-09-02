import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from '../../src/health/health.controller.js';
import { NotificationController } from '../../src/notification/notification.controller.js';

const mailerMocks = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock('../../src/lib/mailer.js', () => ({
  sendEmail: mailerMocks.sendEmail,
  getPasswordResetTemplate: (url: string, minutes: number) => `reset:${url}:${minutes}`,
}));

describe('NotificationController', () => {
  let notificationController: NotificationController;
  let prismaMock: any;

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

    notificationController = new NotificationController(prismaMock);
    mailerMocks.sendEmail.mockResolvedValue(undefined);
  });

  describe('health', () => {
    it('should return 200 with service info', () => {
      const jsonMock = vi.fn();
      const res: any = {
        status: vi.fn().mockReturnValue({ json: jsonMock }),
      };

      new HealthController().health(res);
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
