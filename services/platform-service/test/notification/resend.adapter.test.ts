import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RESEND_EMAILS_URL,
  isAdminEmailDeliveryReceipt,
  getAuthSecurityAlertTemplate,
  getCreatorInvitationTemplate,
  getEmailVerificationTemplate,
  getEnrollmentCreatedTemplate,
  getPasswordResetTemplate,
  getPaymentSuccessTemplate,
  sendAdminNotificationEmail,
  sendAuthEmail,
  sendCreatorInvitationEmail,
  sendEmail,
} from '../../src/notification/resend.adapter.js';

const runtimeConfig = vi.hoisted(() => ({ emailEnabled: true }));
vi.mock('@lms/nestjs-common', () => ({
  readRuntimeSystemConfig: vi.fn(async () => ({ value: runtimeConfig.emailEnabled, provenance: 'test' })),
}));

describe('Resend unified email delivery', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.clearAllMocks();
    runtimeConfig.emailEnabled = true;
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('AUTH_EMAIL_MODE', 'resend');
    vi.stubEnv('RESEND_API_KEY', 're_test_placeholder_key');
    vi.stubEnv('RESEND_FROM', 'NexEdu <onboarding@resend.dev>');
    vi.stubEnv('EMAIL_DEV_REDIRECT', 'dev-mailbox@gmail.com');
    fetchMock.mockImplementation(async (input) => {
      if (String(input) === RESEND_EMAILS_URL) {
        return new Response(JSON.stringify({ id: 'email_12345' }), { status: 200 });
      }
      return new Response(null, { status: 503 });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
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
    const content = getAuthSecurityAlertTemplate('PASSWORD_CHANGED');

    expect(content.subject).toBe('Cảnh báo bảo mật NexEdu: mật khẩu đã thay đổi');
    expect(content.text).toContain('Mật khẩu NexEdu của bạn vừa được thay đổi.');
    expect(content.text).toContain('Nếu không phải bạn, hãy đặt lại mật khẩu.');
    expect(content.html).toContain('<table');
    expect(content.html).not.toContain('recipientEmailSnapshot');
    expect(() => getAuthSecurityAlertTemplate('PASSWORD_RESET_TOKEN' as never)).toThrow();
  });

  it('sends OTP emails via Resend REST API with Idempotency-Key and dev redirect', async () => {
    const content = getEmailVerificationTemplate('004207', 10, 'REGISTER');

    const result = await sendAuthEmail({
      to: 'learner@example.test',
      ...content,
      idempotencyKey: 'auth-email-verification/challenge-1/2',
    });

    expect(result).toEqual({ simulated: false, messageId: 'email_12345' });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(RESEND_EMAILS_URL);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: 'Bearer re_test_placeholder_key',
      'Content-Type': 'application/json',
      'Idempotency-Key': 'auth-email-verification/challenge-1/2',
    });
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({
      from: 'NexEdu <onboarding@resend.dev>',
      to: ['dev-mailbox@gmail.com'],
      subject: `[Dev Redirect: learner@example.test] ${content.subject}`,
    });
    expect(body.text).toContain('[Development Email Redirect: intended for learner@example.test]');
    expect(body.html).toContain('learner@example.test');
    expect(body.html).toContain('004207');
  });

  it('redirects ALL development emails regardless of recipient domain and never sends to real demo/user addresses', async () => {
    const content = getEmailVerificationTemplate('123456', 10, 'REGISTER');

    await sendAuthEmail({
      to: 'real-demo-user@gmail.com',
      ...content,
      idempotencyKey: 'auth-redirect-all-1',
    });

    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body));
    expect(body.to).toEqual(['dev-mailbox@gmail.com']);
    expect(body.subject).toContain('[Dev Redirect: real-demo-user@gmail.com]');
  });

  it('fails closed in development when EMAIL_DEV_REDIRECT is missing', async () => {
    vi.stubEnv('EMAIL_DEV_REDIRECT', '');
    vi.stubEnv('AUTH_DEV_EMAIL_REDIRECT', '');

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-no-redirect-1',
    })).rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends Creator invitations through the unified Resend API with dev redirect and idempotency', async () => {
    const content = getCreatorInvitationTemplate('http://localhost:3000/register/creator?requestId=request-1', 'a'.repeat(64), '004207', 7);

    const result = await sendCreatorInvitationEmail({
      to: 'applicant@example.test',
      ...content,
      idempotencyKey: 'creator-invitation/request-1/2',
    });

    expect(result).toEqual({ simulated: false, messageId: 'email_12345' });
    const [, init] = fetchMock.mock.calls[0]!;
    expect((init?.headers as Record<string, string>)['Idempotency-Key']).toBe('creator-invitation/request-1/2');
    const body = JSON.parse(String(init?.body));
    expect(body.to).toEqual(['dev-mailbox@gmail.com']);
    expect(body.html).toContain('Mở biểu mẫu đăng ký Creator');
  });

  it('delivers directly to the actual recipient in production when configured with a verified domain', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('EMAIL_DEV_REDIRECT', '');
    vi.stubEnv('AUTH_DEV_EMAIL_REDIRECT', '');
    vi.stubEnv('RESEND_FROM', 'NexEdu <no-reply@nexedu.vn>');

    const result = await sendAuthEmail({
      to: 'learner@nexedu.vn',
      ...getEmailVerificationTemplate('123456', 10, 'REGISTER'),
      idempotencyKey: 'prod-1',
    });

    expect(result).toEqual({ simulated: false, messageId: 'email_12345' });
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body));
    expect(body.to).toEqual(['learner@nexedu.vn']);
    expect(body.subject).toBe('Xác minh email NexEdu');
  });

  it('fails closed in production if EMAIL_DEV_REDIRECT or resend.dev sandbox sender is set', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_FROM', 'NexEdu <no-reply@nexedu.vn>');
    vi.stubEnv('EMAIL_DEV_REDIRECT', 'dev-mailbox@gmail.com');

    await expect(sendAuthEmail({
      to: 'learner@nexedu.vn',
      ...getEmailVerificationTemplate('123456', 10, 'REGISTER'),
      idempotencyKey: 'prod-redirect-deny',
    })).rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');

    vi.stubEnv('EMAIL_DEV_REDIRECT', '');
    vi.stubEnv('RESEND_FROM', 'NexEdu <onboarding@resend.dev>');

    await expect(sendAuthEmail({
      to: 'learner@nexedu.vn',
      ...getEmailVerificationTemplate('123456', 10, 'REGISTER'),
      idempotencyKey: 'prod-sandbox-deny',
    })).rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');
    expect(fetchMock).not.toHaveBeenCalled();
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
  });

  it('returns simulated status only in explicit non-production mock mode', async () => {
    vi.stubEnv('AUTH_EMAIL_MODE', 'mock');
    vi.stubEnv('RESEND_API_KEY', '');

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-mock-1',
    })).resolves.toEqual({ simulated: true });
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv('NODE_ENV', 'production');
    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'auth-mock-prod',
    })).rejects.toThrow('AUTH_EMAIL_UNAVAILABLE');
  });

  it.each([
    [400, 'AUTH_EMAIL_REJECTED'],
    [422, 'AUTH_EMAIL_REJECTED'],
    [401, 'AUTH_EMAIL_UNAVAILABLE'],
    [403, 'AUTH_EMAIL_UNAVAILABLE'],
    [429, 'AUTH_EMAIL_UNAVAILABLE'],
    [500, 'AUTH_EMAIL_DELIVERY_UNCERTAIN'],
    [503, 'AUTH_EMAIL_DELIVERY_UNCERTAIN'],
  ])('maps Resend HTTP %i responses to safe auth error %s', async (status, expectedError) => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ message: 'private provider detail' }), { status }));

    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: `http-${status}`,
    })).rejects.toThrow(expectedError);
  });

  it('treats missing Resend message id or network failure as uncertain', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'missing-id',
    })).rejects.toThrow('AUTH_EMAIL_DELIVERY_UNCERTAIN');

    fetchMock.mockRejectedValueOnce(new Error('network timeout'));
    await expect(sendAuthEmail({
      to: 'learner@example.test',
      ...getEmailVerificationTemplate('004207', 10, 'REGISTER'),
      idempotencyKey: 'net-fail',
    })).rejects.toThrow('AUTH_EMAIL_DELIVERY_UNCERTAIN');
  });

  it('fails closed for notification sendEmail when Resend config is missing and retries on 429', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    await expect(sendEmail('learner@example.test', 'Subject', '<p>Body</p>', 'notif-1'))
      .rejects.toMatchObject({ code: 'EMAIL_DELIVERY_UNAVAILABLE' });

    vi.stubEnv('RESEND_API_KEY', 're_test_placeholder_key');
    fetchMock.mockImplementation(async (input) => {
      if (String(input) === RESEND_EMAILS_URL) {
        return new Response('rate limited', { status: 429 });
      }
      return new Response(null, { status: 503 });
    });
    await expect(sendEmail('learner@example.test', 'Subject', '<p>Body</p>', 'notif-2'))
      .rejects.toMatchObject({ code: 'EMAIL_DELIVERY_RETRYABLE' });
  });

  it.each([
    { enabled: false, mode: 'resend', expected: { skippedByConfig: true, reason: 'EMAIL_DISABLED_BY_CONFIG' } },
    { enabled: true, mode: 'mock', expected: { skippedByConfig: true, reason: 'MOCKED' } },
  ])('returns the actual skipped outcome when email is disabled or mocked', async ({ enabled, mode, expected }) => {
    runtimeConfig.emailEnabled = enabled;
    vi.stubEnv('AUTH_EMAIL_MODE', mode);

    await expect(sendEmail('learner@example.test', 'Subject', '<p>Body</p>', 'notif-skip')).resolves.toEqual(expected);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('routes admin notification emails through non-delivering DEV_SINK outside production without calling Resend', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AUTH_EMAIL_MODE', 'resend');

    const receipt = await sendAdminNotificationEmail(
      'learner@example.test',
      '[NexEdu] Thông báo',
      '<p>Nội dung</p>',
      'admin-broadcast-email:1:user-1',
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(receipt).toEqual({
      deliveryMode: 'DEV_SINK',
      sinkRecordedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      simulated: true,
    });
  });

  it('rejects invalid recipient address in admin DEV_SINK before recording', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    await expect(sendAdminNotificationEmail('not-an-email', 'Subject', '<p>Body</p>'))
      .rejects.toMatchObject({ code: 'EMAIL_DELIVERY_UNAVAILABLE' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('delivers admin notification emails via Resend in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('EMAIL_DEV_REDIRECT', '');
    vi.stubEnv('AUTH_DEV_EMAIL_REDIRECT', '');
    vi.stubEnv('RESEND_FROM', 'NexEdu <no-reply@nexedu.vn>');

    const receipt = await sendAdminNotificationEmail(
      'learner@nexedu.vn',
      '[NexEdu] Thông báo',
      '<p>Nội dung</p>',
      'admin-direct:1:email',
    );

    const resendCalls = fetchMock.mock.calls.filter(([url]) => String(url) === RESEND_EMAILS_URL);
    expect(resendCalls).toHaveLength(1);
    expect(receipt).toEqual({
      deliveryMode: 'RESEND',
      messageId: 'email_12345',
      simulated: false,
    });
  });

  it('accepts only complete admin delivery receipts', () => {
    expect(isAdminEmailDeliveryReceipt({
      deliveryMode: 'DEV_SINK', sinkRecordedAt: '2026-12-05T10:00:00.000Z', simulated: true,
    })).toBe(true);
    expect(isAdminEmailDeliveryReceipt({ deliveryMode: 'RESEND', messageId: 'email_123', simulated: false })).toBe(true);
    expect(isAdminEmailDeliveryReceipt({ deliveryMode: 'RESEND', messageId: '', simulated: false })).toBe(false);
    expect(isAdminEmailDeliveryReceipt({ deliveryMode: 'DEV_SINK', sinkRecordedAt: 'unknown', simulated: true })).toBe(false);
    expect(isAdminEmailDeliveryReceipt({ deliveryMode: 'RESEND', messageId: 'email_123', simulated: true })).toBe(false);
  });
});
