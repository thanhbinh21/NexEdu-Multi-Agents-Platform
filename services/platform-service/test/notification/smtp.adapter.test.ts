import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mailerMocks = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock('nodemailer', () => ({
  default: { createTransport: mailerMocks.createTransport },
}));

import {
  closeMailTransports,
  getEnrollmentCreatedTemplate,
  getCreatorInvitationTemplate,
  getEmailVerificationTemplate,
  getPasswordResetTemplate,
  getPaymentSuccessTemplate,
  isAllowedTestIdentity,
  sendAuthEmail,
  sendCreatorInvitationEmail,
} from '../../src/notification/smtp.adapter.js';
import * as mailer from '../../src/notification/smtp.adapter.js';

const getSecurityAlertTemplate = (mailer as Record<string, unknown>)
  .getAuthSecurityAlertTemplate as (eventType: string) => { subject: string; text: string; html: string };

describe('authentication email delivery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('AUTH_EMAIL_MODE', 'smtp');
    vi.stubEnv('SMTP_HOST', 'smtp.resend.com');
    vi.stubEnv('SMTP_PORT', '465');
    vi.stubEnv('SMTP_USER', 'resend');
    vi.stubEnv('SMTP_PASS', 'test-only-placeholder');
    vi.stubEnv('SMTP_FROM', 'NexEdu <no-reply@example.test>');
    mailerMocks.sendMail.mockResolvedValue({ messageId: '<smtp-message-id@resend.dev>', accepted: ['learner@example.test'] });
    mailerMocks.createTransport.mockReturnValue({ sendMail: mailerMocks.sendMail });
  });

  afterEach(() => {
    closeMailTransports();
    vi.unstubAllEnvs();
  });

  it('keeps payment receipt separate from learning access and escapes user-provided HTML', () => {
    const payment = getPaymentSuccessTemplate('<Learner>', 500_000, 'VND', '<order-1>');
    const enrollment = getEnrollmentCreatedTemplate('<Learner>', '<Course>');

    expect(payment).toContain('Đã nhận thanh toán');
    expect(payment).toContain('Hệ thống đang hoàn tất quyền học');
    expect(payment).toContain('&lt;Learner&gt;');
    expect(payment).toContain('&lt;order-1&gt;');
    expect(payment).not.toContain('bắt đầu học tập ngay');
    expect(enrollment).toContain('Nội dung đã sẵn sàng để học');
    expect(enrollment).toContain('&lt;Course&gt;');
  });

  it('uses a fixed post-change security alert template and rejects unknown event types', () => {
    expect(getSecurityAlertTemplate).toBeTypeOf('function');
    const content = getSecurityAlertTemplate('PASSWORD_CHANGED');

    expect(content.subject).toBe('Cảnh báo bảo mật NexEdu: mật khẩu đã thay đổi');
    expect(content.text).toContain('Mật khẩu NexEdu của bạn vừa được thay đổi.');
    expect(content.text).toContain('Nếu không phải bạn, hãy đặt lại mật khẩu.');
    expect(content.html).toContain('<table');
    expect(content.html).not.toContain('recipientEmailSnapshot');
    expect(() => getSecurityAlertTemplate('PASSWORD_RESET_TOKEN')).toThrow();
  });

  it('sends a Vietnamese OTP as text and responsive table HTML with bounded SMTP and idempotency', async () => {
    const content = getEmailVerificationTemplate('004207', 10, 'REGISTER');

    const result = await sendAuthEmail({
      to: 'learner@example.test',
      ...content,
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    });

    expect(content.subject).toContain('NexEdu');
    expect(content.text).toContain('004207');
    expect(content.html).toContain('<table');
    expect(content.html).toContain('role="presentation"');
    expect(content.html).toContain('@media');
    expect(result).toEqual({ simulated: false, messageId: '<smtp-message-id@resend.dev>' });
    expect(mailerMocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'smtp.resend.com',
      port: 465,
      secure: true,
      auth: { user: 'resend', pass: 'test-only-placeholder' },
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
    }));
    expect(mailerMocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({
      from: 'NexEdu <no-reply@example.test>',
      to: 'learner@example.test',
      subject: content.subject,
      text: content.text,
      html: content.html,
      headers: { 'Resend-Idempotency-Key': 'auth-email-verification/challenge-1/2' },
    }));
  });

  it('reuses an Auth SMTP transport until its effective connection config changes', async () => {
    const firstTransport = { sendMail: mailerMocks.sendMail, close: vi.fn() };
    const secondTransport = { sendMail: mailerMocks.sendMail, close: vi.fn() };
    mailerMocks.createTransport.mockReturnValueOnce(firstTransport).mockReturnValueOnce(secondTransport);
    const email = getEmailVerificationTemplate('004207', 10, 'REGISTER');

    await sendAuthEmail({ to: 'learner@example.test', ...email, idempotencyKey: 'cache-1' });
    await sendAuthEmail({ to: 'learner@example.test', ...email, idempotencyKey: 'cache-2' });
    expect(mailerMocks.createTransport).toHaveBeenCalledOnce();

    vi.stubEnv('SMTP_USER', 'rotated-user');
    await sendAuthEmail({ to: 'learner@example.test', ...email, idempotencyKey: 'cache-3' });
    expect(mailerMocks.createTransport).toHaveBeenCalledTimes(2);
    expect(firstTransport.close).toHaveBeenCalledOnce();
  });

  it('allows plain SMTP auth only for a loopback development sink', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('SMTP_HOST', '127.0.0.1');
    vi.stubEnv('SMTP_PORT', '1025');

    await sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/local-sink/1',
    });

    expect(mailerMocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: '127.0.0.1', port: 1025, secure: false, requireTLS: false,
      auth: { user: 'resend', pass: 'test-only-placeholder' },
    }));
  });

  it('continues to require STARTTLS for non-loopback SMTP hosts in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('SMTP_HOST', 'mailpit');
    vi.stubEnv('SMTP_PORT', '1025');

    await sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/remote-smtp/1',
    });

    expect(mailerMocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'mailpit', port: 1025, secure: false, requireTLS: true,
    }));
  });

  it('renders the Creator invitation link, invitation code and OTP in both mail formats', () => {
    const template = getCreatorInvitationTemplate('http://localhost:3000/register/creator?requestId=request-1', 'a'.repeat(64), '004207', 7);
    expect(template.subject).toContain('Creator');
    expect(template.text).toContain('http://localhost:3000/register/creator?requestId=request-1');
    expect(template.text).toContain('a'.repeat(64));
    expect(template.text).toContain('004207');
    expect(template.text).toContain('Mã mời (64 ký tự)');
    expect(template.text).toContain('Mã OTP (6 chữ số)');
    expect(template.html).toContain('Mở biểu mẫu đăng ký Creator');
    expect(template.html).toContain('a'.repeat(64));
    expect(template.html).toContain('004207');
    expect(template.html).toContain('Mã mời (64 ký tự)');
    expect(template.html).toContain('Mã OTP (6 chữ số)');
    expect(template.html).toContain('7 ngày');
  });

  it('sends Creator invitations directly through Gmail TLS without SMTP fallback or dev redirect', async () => {
    vi.stubEnv('CREATOR_GMAIL_USER', 'creator-sender@gmail.com');
    vi.stubEnv('CREATOR_GMAIL_APP_PASSWORD', 'abcd efgh ijkl mnop');
    vi.stubEnv('AUTH_DEV_EMAIL_REDIRECT', 'dev-inbox@example.test');
    mailerMocks.sendMail.mockResolvedValueOnce({ messageId: '<gmail-message-id@gmail.com>', accepted: ['applicant@example.test'] });
    const content = getCreatorInvitationTemplate('http://localhost:3000/register/creator?requestId=request-1', 'a'.repeat(64), '004207', 7);

    await expect(sendCreatorInvitationEmail({
      to: 'applicant@example.test', ...content, idempotencyKey: 'creator-invitation/request-1/2',
    })).resolves.toEqual({ simulated: false, messageId: '<gmail-message-id@gmail.com>' });

    expect(mailerMocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'smtp.gmail.com', port: 465, secure: true,
      auth: { user: 'creator-sender@gmail.com', pass: 'abcdefghijklmnop' },
      connectionTimeout: 5_000, greetingTimeout: 5_000, socketTimeout: 10_000,
    }));
    expect(mailerMocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({
      from: 'creator-sender@gmail.com', to: 'applicant@example.test', subject: content.subject,
      text: content.text, html: content.html,
    }));
    expect(mailerMocks.sendMail.mock.calls[0]?.[0]).not.toHaveProperty('headers.Resend-Idempotency-Key');
  });

  it('classifies Gmail transport errors as uncertain and missing Gmail settings as pre-SMTP unavailable', async () => {
    vi.stubEnv('CREATOR_GMAIL_USER', 'creator-sender@gmail.com');
    vi.stubEnv('CREATOR_GMAIL_APP_PASSWORD', 'test-only-gmail-app-password');
    mailerMocks.sendMail.mockRejectedValueOnce(new Error('provider response must not escape'));
    const content = getCreatorInvitationTemplate('https://app.nexedu.com/register/creator?requestId=request-1', 'a'.repeat(64), '004207', 7);

    await expect(sendCreatorInvitationEmail({ to: 'applicant@example.test', ...content, idempotencyKey: 'creator-invitation/request-1/2' }))
      .rejects.toThrow('AUTH_EMAIL_DELIVERY_UNCERTAIN');
    expect(JSON.stringify(mailerMocks.sendMail.mock.calls)).not.toContain('provider response must not escape');

    vi.stubEnv('CREATOR_GMAIL_APP_PASSWORD', '');
    await expect(sendCreatorInvitationEmail({ to: 'applicant@example.test', ...content, idempotencyKey: 'creator-invitation/request-1/2' }))
      .rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');
  });

  it('uses a setup-specific label and escapes the reset link in HTML', () => {
    const content = getPasswordResetTemplate(
      `https://web.example.test/reset-password?token=abc&next="<script>`,
      15,
      'PASSWORD_SETUP',
    );

    expect(content.subject).toContain('Thiết lập mật khẩu');
    expect(content.text).toContain('https://web.example.test/reset-password');
    expect(content.html).toContain('&amp;next=&quot;&lt;script&gt;');
    expect(content.html).not.toContain('<script>');
    expect(content.html).toContain('<table');
  });

  it('returns simulated status only in explicit non-production mock mode', async () => {
    vi.stubEnv('AUTH_EMAIL_MODE', 'mock');
    vi.stubEnv('SMTP_HOST', '');
    vi.stubEnv('SMTP_PORT', '');
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASS', '');

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    })).resolves.toEqual({ simulated: true });
    expect(mailerMocks.createTransport).not.toHaveBeenCalled();
  });

  it('rejects missing SMTP credentials instead of reporting a mock send', async () => {
    vi.stubEnv('SMTP_PASS', '');

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    })).rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');
    expect(mailerMocks.createTransport).not.toHaveBeenCalled();
  });

  it('fails closed when email mode is not explicitly selected', async () => {
    vi.stubEnv('AUTH_EMAIL_MODE', '');

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    })).rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');
    expect(mailerMocks.createTransport).not.toHaveBeenCalled();
  });

  it.each([
    [{ responseCode: 550, response: 'private rejected recipient detail' }, 'AUTH_EMAIL_REJECTED'],
    [{ permanent: true, response: 'private permanent SMTP detail' }, 'AUTH_EMAIL_REJECTED'],
    [{ responseCode: 421, response: 'private temporary SMTP detail' }, 'AUTH_EMAIL_DELIVERY_UNCERTAIN'],
    [{ code: 'ETIMEDOUT', message: 'private socket detail' }, 'AUTH_EMAIL_DELIVERY_UNCERTAIN'],
  ])('maps SMTP failure metadata to a safe delivery outcome', async (smtpError, safeReason) => {
    mailerMocks.sendMail.mockRejectedValueOnce(smtpError);

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    })).rejects.toMatchObject({ message: safeReason });
  });

  it('requires SMTP to report the intended recipient accepted before claiming success', async () => {
    mailerMocks.sendMail.mockResolvedValueOnce({ messageId: '<smtp-message-id@resend.dev>', accepted: [] });

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    })).rejects.toThrow('AUTH_EMAIL_DELIVERY_UNCERTAIN');
  });

  it('does not expose malformed provider message IDs', async () => {
    mailerMocks.sendMail.mockResolvedValueOnce({
      messageId: '<accepted@resend.dev>\r\nX-Injected: value',
      accepted: ['learner@example.test'],
    });

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    })).rejects.toThrow('AUTH_EMAIL_DELIVERY_UNCERTAIN');
  });

  it('returns unavailable for missing or malformed SMTP configuration', async () => {
    vi.stubEnv('SMTP_PORT', 'not-a-port');

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    })).rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');
    expect(mailerMocks.createTransport).not.toHaveBeenCalled();
  });

  it('does not allow mock delivery outside development and test', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AUTH_EMAIL_MODE', 'mock');

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    })).rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');
    expect(mailerMocks.createTransport).not.toHaveBeenCalled();
  });

  it('fails closed instead of reporting a send when Notification SMTP credentials are missing', async () => {
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASS', '');
    vi.resetModules();
    mailerMocks.createTransport.mockReturnValue({ sendMail: mailerMocks.sendMail });
    const notificationMailer = await import('../../src/notification/smtp.adapter.js');

    await expect(notificationMailer.sendEmail('learner@example.test', 'Subject', '<p>Body</p>'))
      .rejects.toMatchObject({ code: 'EMAIL_DELIVERY_UNAVAILABLE' });
    expect(mailerMocks.sendMail).not.toHaveBeenCalled();
  });

  describe('development email redirection', () => {
    it('accurately identifies allowed test identities', () => {
      expect(isAllowedTestIdentity('learner@nexedu.test')).toBe(true);
      expect(isAllowedTestIdentity('user-1@anything.test')).toBe(true);
      expect(isAllowedTestIdentity('tester@example.com')).toBe(true);
      expect(isAllowedTestIdentity('tester@example.org')).toBe(true);
      expect(isAllowedTestIdentity('tester@example.net')).toBe(true);

      expect(isAllowedTestIdentity('ceo@company.com')).toBe(false);
      expect(isAllowedTestIdentity('victim@gmail.com')).toBe(false);
      expect(isAllowedTestIdentity('user@yahoo.com')).toBe(false);
    });

    it('redirects allowed test identity to configured dev mailbox and adapts subject and body', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('AUTH_DEV_EMAIL_REDIRECT', 'dev-inbox@resend.dev');
      mailerMocks.sendMail.mockResolvedValueOnce({
        messageId: '<redirected-id@resend.dev>',
        accepted: ['dev-inbox@resend.dev'],
      });

      const result = await sendAuthEmail({
        to: 'scenario-learner@nexedu.test',
        ...getEmailVerificationTemplate('123456', 10, 'REGISTER'),
        idempotencyKey: 'auth-redirect-1',
      });

      expect(result).toEqual({ simulated: false, messageId: '<redirected-id@resend.dev>' });
      expect(mailerMocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({
        to: 'dev-inbox@resend.dev',
        subject: expect.stringContaining('[Dev Redirect: scenario-learner@nexedu.test]'),
        text: expect.stringContaining('[Development Email Redirect: intended for scenario-learner@nexedu.test]'),
        html: expect.stringContaining('scenario-learner@nexedu.test'),
      }));
    });

    it('refuses to redirect non-test external identities even when dev redirect is configured', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('AUTH_DEV_EMAIL_REDIRECT', 'dev-inbox@resend.dev');
      mailerMocks.sendMail.mockResolvedValueOnce({
        messageId: '<direct-id@resend.dev>',
        accepted: ['real-user@gmail.com'],
      });

      await sendAuthEmail({
        to: 'real-user@gmail.com',
        ...getEmailVerificationTemplate('123456', 10, 'REGISTER'),
        idempotencyKey: 'auth-redirect-2',
      });

      expect(mailerMocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({
        to: 'real-user@gmail.com',
      }));
    });

    it('strictly refuses to redirect in production mode', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('AUTH_DEV_EMAIL_REDIRECT', 'dev-inbox@resend.dev');
      mailerMocks.sendMail.mockResolvedValueOnce({
        messageId: '<prod-id@resend.dev>',
        accepted: ['learner@nexedu.test'],
      });

      await sendAuthEmail({
        to: 'learner@nexedu.test',
        ...getEmailVerificationTemplate('123456', 10, 'REGISTER'),
        idempotencyKey: 'auth-redirect-3',
      });

      expect(mailerMocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({
        to: 'learner@nexedu.test',
      }));
    });
  });
});
