import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from '../../src/health/health.controller.js';
import { NotificationController } from '../../src/notification/notification.controller.js';
import * as userLib from '../../src/lib/user.js';

const mailerMocks = vi.hoisted(() => ({
  sendEmail: vi.fn(),
  sendAuthEmail: vi.fn(),
  getEmailVerificationTemplate: vi.fn(),
  getCreatorInvitationTemplate: vi.fn(),
  getPasswordResetTemplate: vi.fn(),
}));
vi.mock('../../src/lib/mailer.js', () => ({
  sendEmail: mailerMocks.sendEmail,
  sendAuthEmail: mailerMocks.sendAuthEmail,
  getEmailVerificationTemplate: mailerMocks.getEmailVerificationTemplate,
  getCreatorInvitationTemplate: mailerMocks.getCreatorInvitationTemplate,
  getPasswordResetTemplate: mailerMocks.getPasswordResetTemplate,
}));
vi.mock('@lms/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn(), fatal: vi.fn() },
}));

import { logger } from '@lms/logger';

describe('NotificationController', () => {
  let notificationController: NotificationController;
  let prismaMock: any;
  let eventsMock: any;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('WEB_APP_URL', 'http://localhost:3000');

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
    mailerMocks.sendAuthEmail.mockResolvedValue({ simulated: false, messageId: '<delivery-123@resend.dev>' });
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

  describe('sendCreatorInvitation', () => {
    it('accepts only Auth invitations and builds a same-origin activation link', async () => {
      const requestId = '8f74e73b-cfc4-47e1-a213-4c86c1d35ec2';
      const req: any = {
        headers: { 'x-trace-id': 'trace-invite', 'idempotency-key': `creator-invitation/${requestId}/2` },
        body: { email: 'Creator@example.test', requestId, code: 'a'.repeat(64), expiresInDays: 7 },
        internalCaller: 'auth-service',
      };
      const jsonMock = vi.fn();
      const res: any = { status: vi.fn().mockReturnValue({ json: jsonMock }) };

      await notificationController.sendCreatorInvitation(req, res);

      expect(mailerMocks.getCreatorInvitationTemplate).toHaveBeenCalledWith(
        `http://localhost:3000/register/creator?requestId=${requestId}`, 'a'.repeat(64), 7,
      );
      expect(mailerMocks.sendAuthEmail).toHaveBeenCalledWith(expect.objectContaining({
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
        body: { email: 'creator@example.test', requestId, code: 'a'.repeat(64), expiresInDays: 7 },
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
      expect(mailerMocks.sendAuthEmail).not.toHaveBeenCalled();
    });
  });
});
