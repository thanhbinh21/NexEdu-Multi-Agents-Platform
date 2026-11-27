import nodemailer from 'nodemailer';
import { logger } from '@lms/logger';
import { readRuntimeSystemConfig } from '@lms/nestjs-common';

// Notification email fails closed when SMTP credentials are unavailable.
const host = process.env.SMTP_HOST || 'smtp.ethereal.email';
const port = parseInt(process.env.SMTP_PORT || '587', 10);
const user = process.env.SMTP_USER;
const pass = process.env.SMTP_PASS;
const SMTP_TIMEOUTS = {
  connectionTimeout: 5_000,
  greetingTimeout: 5_000,
  socketTimeout: 10_000,
} as const;

export const transporter = nodemailer.createTransport({
  host,
  port,
  secure: port === 465, // true for 465, false for other ports
  auth: user && pass ? { user, pass } : undefined,
  ...SMTP_TIMEOUTS,
});

type AuthSmtpConfig = { host: string; port: number; user: string; pass: string; secure: boolean; requireTLS: boolean };
let authTransportCache: { config: AuthSmtpConfig; transport: ReturnType<typeof nodemailer.createTransport> } | null = null;

function sameAuthSmtpConfig(left: AuthSmtpConfig, right: AuthSmtpConfig): boolean {
  return left.host === right.host
    && left.port === right.port
    && left.user === right.user
    && left.pass === right.pass
    && left.secure === right.secure
    && left.requireTLS === right.requireTLS;
}

function getAuthTransport(config: AuthSmtpConfig): ReturnType<typeof nodemailer.createTransport> {
  if (authTransportCache && sameAuthSmtpConfig(authTransportCache.config, config)) return authTransportCache.transport;
  authTransportCache?.transport.close?.();
  authTransportCache = null;
  try {
    const transport = nodemailer.createTransport({ ...config, auth: { user: config.user, pass: config.pass }, ...SMTP_TIMEOUTS });
    authTransportCache = { config, transport };
    return transport;
  } catch {
    throw new Error('AUTH_EMAIL_UNAVAILABLE');
  }
}

export function closeMailTransports(): void {
  transporter?.close?.();
  authTransportCache?.transport.close?.();
  authTransportCache = null;
}

export type EmailDeliveryErrorCode = 'EMAIL_DELIVERY_UNCERTAIN' | 'EMAIL_DELIVERY_UNAVAILABLE' | 'EMAIL_DELIVERY_RETRYABLE';

export class EmailDeliveryError extends Error {
  constructor(readonly code: EmailDeliveryErrorCode = 'EMAIL_DELIVERY_UNCERTAIN') {
    super(code);
    this.name = 'EmailDeliveryError';
  }
}

export const sendEmail = async (to: string, subject: string, html: string) => {
  const emailFlag = await readRuntimeSystemConfig({
    caller: 'platform-notification',
    key: 'email_notifications_enabled',
    fallback: true,
    validate: (value): value is boolean => typeof value === 'boolean',
  });
  if (!emailFlag.value) {
    logger.info({ errorCode: 'EMAIL_DISABLED_BY_CONFIG', provenance: emailFlag.provenance }, 'Outbound notification email skipped by SystemConfig flag');
    return;
  }

  const from = process.env.SMTP_FROM || 'LMS Platform <noreply@lms.local>';
  
  if (!user || !pass) {
    logger.warn({ errorCode: 'EMAIL_DELIVERY_UNAVAILABLE' }, 'Email delivery is unavailable because SMTP credentials are not configured.');
    throw new EmailDeliveryError('EMAIL_DELIVERY_UNAVAILABLE');
  }

  try {
    await transporter.sendMail({
      from,
      to,
      subject,
      html,
    });
    logger.info({ deliveryMode: 'smtp' }, 'Email sent successfully via SMTP');
  } catch {
    logger.error({ errorCode: 'EMAIL_DELIVERY_UNCERTAIN', deliveryMode: 'smtp' }, 'Email delivery outcome could not be confirmed.');
    throw new EmailDeliveryError();
  }
};

export type AuthEmailContent = { subject: string; text: string; html: string };
export type EmailVerificationPurpose = 'REGISTER' | 'EMAIL_VERIFY';
export type PasswordEmailPurpose = 'PASSWORD_RESET' | 'PASSWORD_SETUP';
export type AuthSecurityAlertEventType = 'PASSWORD_CHANGED' | 'PASSWORD_SET' | 'PASSWORD_RESET' | 'GOOGLE_LINKED' | 'REFRESH_REUSE';
export type AuthEmailFailureReason =
  | 'AUTH_EMAIL_REJECTED'
  | 'AUTH_EMAIL_DELIVERY_UNCERTAIN'
  | 'AUTH_EMAIL_UNAVAILABLE';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!);
}

function renderAuthEmail(title: string, message: string, text: string): AuthEmailContent {
  const safeTitle = escapeHtml(title);
  return {
    subject: title,
    text: `NexEdu\n\n${title}\n\n${text}\n\nTrân trọng,\nĐội ngũ NexEdu`,
    html: `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
@media only screen and (max-width: 600px) {
  .email-card { width: 100% !important; }
  .email-content { padding: 28px 20px !important; }
}
</style></head>
<body style="margin:0;padding:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#172033;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safeTitle}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:#f3f6fb;">
    <tr><td align="center" style="padding:32px 12px;">
      <table class="email-card" role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e3eaf4;border-radius:16px;overflow:hidden;">
        <tr><td style="padding:24px 32px;background:#eff6ff;border-bottom:1px solid #dbeafe;">
          <span style="font-size:19px;font-weight:700;letter-spacing:.2px;color:#174ea6;">NexEdu</span>
          <span style="display:block;margin-top:5px;font-size:12px;letter-spacing:1.4px;text-transform:uppercase;color:#58708f;">Học tập công nghệ theo lộ trình</span>
        </td></tr>
        <tr><td class="email-content" style="padding:36px 40px;">
          <h1 style="margin:0 0 18px;font-size:24px;line-height:1.3;color:#14233b;">${safeTitle}</h1>
          ${message}
        </td></tr>
        <tr><td style="padding:20px 32px;border-top:1px solid #e8edf5;font-size:13px;line-height:1.6;color:#68768a;">
          Trân trọng,<br><strong style="color:#35445b;">Đội ngũ NexEdu</strong>
        </td></tr>
      </table>
      <div style="padding:18px 8px 0;font-size:12px;line-height:1.5;color:#7a8798;">Email tự động từ NexEdu. Vui lòng không trả lời email này.</div>
    </td></tr>
  </table>
</body>
</html>`,
  };
}

export function getEmailVerificationTemplate(
  code: string,
  expiresInMinutes: number,
  _purpose: EmailVerificationPurpose,
): AuthEmailContent {
  const message = `<p style="margin:0 0 20px;font-size:16px;line-height:1.65;color:#334155;">Dùng mã xác minh bên dưới để xác nhận địa chỉ email của bạn trên NexEdu.</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;"><tr><td align="center" style="padding:18px 12px;background:#f1f7ff;border:1px solid #d6e8ff;border-radius:12px;">
  <span style="font-family:Arial,Helvetica,sans-serif;font-size:34px;line-height:1.25;font-weight:700;letter-spacing:8px;color:#174ea6;">${escapeHtml(code)}</span>
</td></tr></table>
<p style="margin:0;font-size:14px;line-height:1.6;color:#58677c;">Mã có hiệu lực trong <strong>${expiresInMinutes} phút</strong> và chỉ sử dụng được một lần. Nếu bạn không yêu cầu mã này, hãy bỏ qua email.</p>`;
  return renderAuthEmail(
    'Xác minh email NexEdu',
    message,
    `Mã xác minh của bạn: ${code}\nMã có hiệu lực trong ${expiresInMinutes} phút và chỉ sử dụng được một lần. Nếu bạn không yêu cầu mã này, hãy bỏ qua email.`,
  );
}

export function getCreatorInvitationTemplate(invitationUrl: string, code: string, otp: string, expiresInDays: number): AuthEmailContent {
  const safeUrl = escapeHtml(invitationUrl);
  const safeCode = escapeHtml(code);
  const safeOtp = escapeHtml(otp);
  const message = `<p style="margin:0 0 20px;font-size:16px;line-height:1.65;color:#334155;">Admin NexEdu đã duyệt yêu cầu đăng ký tài khoản Creator cho email này.</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;"><tr><td align="center" bgcolor="#2563eb" style="border-radius:8px;">
  <a href="${safeUrl}" style="display:inline-block;padding:13px 22px;border:1px solid #2563eb;border-radius:8px;font-size:15px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;">Mở biểu mẫu đăng ký Creator</a>
</td></tr></table>
<p style="margin:0 0 8px;font-size:14px;line-height:1.6;font-weight:700;color:#334155;">Mã mời (64 ký tự)</p>
<p style="margin:0 0 18px;padding:15px;background:#f1f7ff;border:1px solid #d6e8ff;border-radius:12px;text-align:center;font-family:monospace;font-size:20px;letter-spacing:2px;color:#174ea6;">${safeCode}</p>
<p style="margin:0 0 8px;font-size:14px;line-height:1.6;font-weight:700;color:#334155;">Mã OTP (6 chữ số)</p>
<p style="margin:0 0 18px;padding:15px;background:#f1f7ff;border:1px solid #d6e8ff;border-radius:12px;text-align:center;font-family:monospace;font-size:24px;font-weight:700;letter-spacing:8px;color:#174ea6;">${safeOtp}</p>
<p style="margin:0;font-size:14px;line-height:1.6;color:#58677c;">Mã mời có hiệu lực trong <strong>${expiresInDays} ngày</strong>, chỉ dùng một lần và chỉ áp dụng cho email nhận thư này. Nếu bạn không gửi yêu cầu, hãy bỏ qua email.</p>`;
  return renderAuthEmail('Lời mời đăng ký Creator NexEdu', message,
    `Admin đã duyệt yêu cầu đăng ký Creator. Mở biểu mẫu: ${invitationUrl}\nMã mời (64 ký tự): ${code}\nMã OTP (6 chữ số): ${otp}\nMã mời có hiệu lực trong ${expiresInDays} ngày, chỉ dùng một lần và chỉ áp dụng cho email nhận thư này.`);
}

export function getPasswordResetTemplate(
  resetUrl: string,
  expiresInMinutes: number,
  purpose: PasswordEmailPurpose = 'PASSWORD_RESET',
): AuthEmailContent {
  const isSetup = purpose === 'PASSWORD_SETUP';
  const title = isSetup ? 'Thiết lập mật khẩu NexEdu' : 'Đặt lại mật khẩu NexEdu';
  const action = isSetup ? 'Thiết lập mật khẩu' : 'Đặt lại mật khẩu';
  const safeUrl = escapeHtml(resetUrl);
  const message = `<p style="margin:0 0 24px;font-size:16px;line-height:1.65;color:#334155;">${isSetup
    ? 'Bạn đã yêu cầu thiết lập mật khẩu cho tài khoản NexEdu của mình.'
    : 'Chúng tôi đã nhận được yêu cầu đặt lại mật khẩu cho tài khoản NexEdu của bạn.'}</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;"><tr><td align="center" bgcolor="#2563eb" style="border-radius:8px;">
  <a href="${safeUrl}" style="display:inline-block;padding:13px 22px;border:1px solid #2563eb;border-radius:8px;font-size:15px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;">${action}</a>
</td></tr></table>
<p style="margin:0;font-size:14px;line-height:1.6;color:#58677c;">Liên kết có hiệu lực trong <strong>${expiresInMinutes} phút</strong> và chỉ sử dụng được một lần. Nếu bạn không yêu cầu thao tác này, hãy bỏ qua email.</p>`;
  return renderAuthEmail(
    title,
    message,
    `${isSetup ? 'Thiết lập' : 'Đặt lại'} mật khẩu bằng liên kết sau:\n${resetUrl}\nLiên kết có hiệu lực trong ${expiresInMinutes} phút và chỉ sử dụng được một lần. Nếu bạn không yêu cầu thao tác này, hãy bỏ qua email.`,
  );
}

const AUTH_SECURITY_ALERTS: Record<AuthSecurityAlertEventType, { subject: string; summary: string; action: string }> = {
  PASSWORD_CHANGED: {
    subject: 'Cảnh báo bảo mật NexEdu: mật khẩu đã thay đổi',
    summary: 'Mật khẩu NexEdu của bạn vừa được thay đổi.',
    action: 'Nếu không phải bạn, hãy đặt lại mật khẩu.',
  },
  PASSWORD_SET: {
    subject: 'Cảnh báo bảo mật NexEdu: mật khẩu đã thiết lập',
    summary: 'Mật khẩu cho tài khoản NexEdu của bạn vừa được thiết lập.',
    action: 'Nếu không phải bạn, hãy bảo vệ tài khoản.',
  },
  PASSWORD_RESET: {
    subject: 'Cảnh báo bảo mật NexEdu: mật khẩu đã đặt lại',
    summary: 'Mật khẩu NexEdu của bạn vừa được đặt lại.',
    action: 'Nếu không phải bạn, hãy đặt lại mật khẩu lần nữa.',
  },
  GOOGLE_LINKED: {
    subject: 'Cảnh báo bảo mật NexEdu: đã liên kết tài khoản Google',
    summary: 'Một tài khoản Google vừa được liên kết với tài khoản NexEdu của bạn.',
    action: 'Nếu không phải bạn, hãy bảo vệ tài khoản.',
  },
  REFRESH_REUSE: {
    subject: 'Cảnh báo bảo mật NexEdu: phiên đã bị thu hồi',
    summary: 'NexEdu phát hiện mã phiên đăng nhập được sử dụng lại và đã thu hồi phiên liên quan.',
    action: 'Nếu không phải bạn, hãy bảo vệ tài khoản.',
  },
};

export function getAuthSecurityAlertTemplate(eventType: AuthSecurityAlertEventType): AuthEmailContent {
  const alert = AUTH_SECURITY_ALERTS[eventType];
  if (!alert) throw new Error('AUTH_SECURITY_ALERT_TYPE_INVALID');
  const message = `<p style="margin:0 0 16px;font-size:16px;line-height:1.65;color:#334155;">${alert.summary}</p>
<p style="margin:0;font-size:14px;line-height:1.6;color:#58677c;">${alert.action}</p>`;
  return renderAuthEmail(alert.subject, message, `${alert.summary}\n${alert.action}`);
}

export function isAllowedTestIdentity(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return (
    normalized.endsWith('@nexedu.test')
    || normalized.endsWith('.test')
    || normalized.endsWith('@example.com')
    || normalized.endsWith('@example.net')
    || normalized.endsWith('@example.org')
    || /^[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)*test$/.test(normalized)
  );
}

export async function sendAuthEmail(input: AuthEmailContent & {
  to: string;
  idempotencyKey: string;
}): Promise<{ simulated: boolean; messageId?: string }> {
  const mode = process.env.AUTH_EMAIL_MODE;
  if (mode === 'mock') {
    if (process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test') {
      throw new Error('AUTH_EMAIL_UNAVAILABLE');
    }
    return { simulated: true };
  }
  if (mode !== 'smtp') throw new Error('AUTH_EMAIL_UNAVAILABLE');

  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM?.trim();
  const fromAddress = from?.match(/<([^<>]+)>/)?.[1] ?? from;
  if (
    !host
    || !/^[A-Za-z0-9.-]+$/.test(host)
    || !Number.isInteger(port)
    || port < 1
    || port > 65_535
    || !user
    || !pass?.trim()
    || !from
    || /[\r\n\0]/.test(from)
    || !fromAddress
    || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(fromAddress)
  ) {
    throw new Error('AUTH_EMAIL_UNAVAILABLE');
  }

  const isDevOrTest = process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';
  const devRedirect = isDevOrTest
    ? (process.env.AUTH_DEV_EMAIL_REDIRECT || process.env.E2E_AUTH_EMAIL)?.trim()
    : undefined;

  let destinationTo = input.to;
  let destinationSubject = input.subject;
  let destinationText = input.text;
  let destinationHtml = input.html;

  // Development email redirection: allow testing multiple accounts with different emails
  // redirected to a single development mailbox (e.g. Resend sandbox).
  // Strictly forbidden in production and strictly limited to allowed test identities.
  if (devRedirect && isAllowedTestIdentity(input.to)) {
    destinationTo = devRedirect;
    if (input.to.trim().toLowerCase() !== devRedirect.toLowerCase()) {
      destinationSubject = `[Dev Redirect: ${input.to}] ${input.subject}`;
      destinationText = `[Development Email Redirect: intended for ${input.to}]\n\n${input.text}`;
      const banner = `<div style="margin:0 0 16px;padding:10px 14px;background:#fef3c7;border:1px solid #fcd34d;border-radius:8px;font-size:13px;line-height:1.5;color:#92400e;">[Development Email Redirect] Email gốc dành cho: <strong>${escapeHtml(input.to)}</strong></div>`;
      destinationHtml = input.html.replace('<table class="email-card"', `${banner}<table class="email-card"`);
    }
  }

  const secure = port === 465 || port === 2465;
  const isLocalDevSmtp = (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test')
    && ['localhost', '127.0.0.1', '::1'].includes(host.toLowerCase());
  const authTransport = getAuthTransport({ host, port, user, pass, secure, requireTLS: !secure && !isLocalDevSmtp });

  try {
    const info = await authTransport.sendMail({
      from,
      to: destinationTo,
      subject: destinationSubject,
      text: destinationText,
      html: destinationHtml,
      headers: { 'Resend-Idempotency-Key': input.idempotencyKey },
    });
    const accepted = Array.isArray(info.accepted) && info.accepted.some((recipient: unknown) => {
      const address = typeof recipient === 'string'
        ? recipient
        : typeof recipient === 'object' && recipient !== null && 'address' in recipient
          ? String((recipient as { address: unknown }).address)
          : '';
      return address.trim().toLowerCase() === destinationTo.trim().toLowerCase();
    });
    const messageId = typeof info.messageId === 'string' ? info.messageId : '';
    if (!accepted || !/^[A-Za-z0-9._@<>+-]{1,255}$/.test(messageId)) {
      throw new Error('AUTH_EMAIL_DELIVERY_UNCERTAIN');
    }
    return { simulated: false, messageId };
  } catch (error) {
    if (error instanceof Error && error.message === 'AUTH_EMAIL_DELIVERY_UNCERTAIN') throw error;

    const details = typeof error === 'object' && error !== null ? error as {
      permanent?: unknown;
      responseCode?: unknown;
    } : undefined;
    const responseCode = typeof details?.responseCode === 'number'
      ? details.responseCode
      : typeof details?.responseCode === 'string' && /^\d{3}$/.test(details.responseCode)
        ? Number(details.responseCode)
        : undefined;
    if (details?.permanent === true || (responseCode !== undefined && responseCode >= 500)) {
      throw new Error('AUTH_EMAIL_REJECTED');
    }
    throw new Error('AUTH_EMAIL_DELIVERY_UNCERTAIN');
  }
}

export async function sendCreatorInvitationEmail(input: AuthEmailContent & {
  to: string;
  idempotencyKey: string;
}): Promise<{ simulated: false; messageId: string }> {
  const user = process.env.CREATOR_GMAIL_USER?.trim();
  const pass = process.env.CREATOR_GMAIL_APP_PASSWORD?.replace(/\s/gu, '');
  if (!user || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(user) || !pass) {
    throw new Error('AUTH_EMAIL_UNAVAILABLE');
  }

  const transport = getAuthTransport({
    host: 'smtp.gmail.com', port: 465, user, pass, secure: true, requireTLS: false,
  });
  try {
    const info = await transport.sendMail({
      from: user,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    const accepted = Array.isArray(info.accepted) && info.accepted.some((recipient: unknown) => {
      const address = typeof recipient === 'string'
        ? recipient
        : typeof recipient === 'object' && recipient !== null && 'address' in recipient
          ? String((recipient as { address: unknown }).address)
          : '';
      return address.trim().toLowerCase() === input.to.trim().toLowerCase();
    });
    const messageId = typeof info.messageId === 'string' ? info.messageId : '';
    if (!accepted || !/^[A-Za-z0-9._@<>+-]{1,255}$/.test(messageId)) {
      throw new Error('AUTH_EMAIL_DELIVERY_UNCERTAIN');
    }
    return { simulated: false, messageId };
  } catch (error) {
    if (error instanceof Error && error.message === 'AUTH_EMAIL_DELIVERY_UNCERTAIN') throw error;
    const details = typeof error === 'object' && error !== null ? error as { permanent?: unknown; responseCode?: unknown } : undefined;
    const responseCode = typeof details?.responseCode === 'number'
      ? details.responseCode
      : typeof details?.responseCode === 'string' && /^\d{3}$/.test(details.responseCode)
        ? Number(details.responseCode)
        : undefined;
    if (details?.permanent === true || (responseCode !== undefined && responseCode >= 500)) {
      throw new Error('AUTH_EMAIL_REJECTED');
    }
    if (responseCode !== undefined && responseCode >= 400) throw new Error('AUTH_EMAIL_UNAVAILABLE');
    throw new Error('AUTH_EMAIL_DELIVERY_UNCERTAIN');
  }
}

export const getPaymentSuccessTemplate = (name: string, amount: number, currency: string, orderId: string) => [
  '<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">',
  '  <h2 style="color: #10b981;">Đã nhận thanh toán</h2>',
  '  <p>Chào <strong>' + escapeHtml(name) + '</strong>,</p>',
  '  <p>NexEdu đã ghi nhận khoản thanh toán của bạn. Hệ thống đang hoàn tất quyền học và sẽ gửi thông báo riêng khi nội dung sẵn sàng.</p>',
  '  <ul>',
  '    <li><strong>Mã đơn hàng:</strong> ' + escapeHtml(orderId) + '</li>',
  '    <li><strong>Số tiền:</strong> ' + amount.toLocaleString('vi-VN') + ' ' + escapeHtml(currency) + '</li>',
  '  </ul>',
  '  <p>Cảm ơn bạn đã tin tưởng NexEdu.</p>',
  '</div>',
].join('');
export const getEnrollmentCreatedTemplate = (name: string, courseName: string = 'khóa học mới') => [
  '<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">',
  '  <h2 style="color: #3b82f6;">Nội dung đã sẵn sàng để học</h2>',
  '  <p>Chào <strong>' + escapeHtml(name) + '</strong>,</p>',
  '  <p>Bạn đã được cấp quyền học ' + escapeHtml(courseName) + '.</p>',
  '  <p>Hãy mở Thư viện trên NexEdu để bắt đầu học tập.</p>',
  '</div>',
].join('');
