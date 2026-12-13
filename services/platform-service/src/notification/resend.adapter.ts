import { logger } from '@lms/logger';
import { readRuntimeSystemConfig } from '@lms/nestjs-common';

export const RESEND_EMAILS_URL = 'https://api.resend.com/emails';
const RESEND_REQUEST_TIMEOUT_MS = 10_000;
const SINGLE_MAILBOX_REGEX = /^(?:[^<>\r\n]+<)?([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)>?$/;
const EMAIL_ADDRESS_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const MESSAGE_ID_REGEX = /^[A-Za-z0-9._@<>+-]{1,255}$/;

export const SAFE_EMAIL_FAILURES = ['EMAIL_DELIVERY_UNAVAILABLE', 'EMAIL_DELIVERY_RETRYABLE', 'EMAIL_RECIPIENT_MISSING', 'EMAIL_DISABLED_BY_CONFIG'];

export type EmailDeliveryErrorCode = 'EMAIL_DELIVERY_UNCERTAIN' | 'EMAIL_DELIVERY_UNAVAILABLE' | 'EMAIL_DELIVERY_RETRYABLE';

export class EmailDeliveryError extends Error {
  constructor(readonly code: EmailDeliveryErrorCode = 'EMAIL_DELIVERY_UNCERTAIN') {
    super(code);
    this.name = 'EmailDeliveryError';
  }
}

export type AdminEmailDeliveryReceipt =
  | { deliveryMode: 'DEV_SINK'; sinkRecordedAt: string; simulated: true }
  | { deliveryMode: 'RESEND'; messageId: string; simulated: false };
export type NotificationEmailDeliveryResult =
  | { skippedByConfig: true; reason: 'EMAIL_DISABLED_BY_CONFIG' | 'MOCKED' }
  | { skippedByConfig: false; messageId: string };

export function isResendMessageId(value: unknown): value is string {
  return typeof value === 'string' && MESSAGE_ID_REGEX.test(value);
}

export function isAdminEmailDeliveryReceipt(value: unknown): value is AdminEmailDeliveryReceipt {
  if (!value || typeof value !== 'object') return false;
  const receipt = value as Record<string, unknown>;
  if (receipt.deliveryMode === 'DEV_SINK') {
    return receipt.simulated === true
      && typeof receipt.sinkRecordedAt === 'string'
      && Number.isFinite(Date.parse(receipt.sinkRecordedAt));
  }
  return receipt.deliveryMode === 'RESEND' && receipt.simulated === false && isResendMessageId(receipt.messageId);
}

export type AuthEmailContent = { subject: string; text: string; html: string };
export type EmailVerificationPurpose = 'REGISTER' | 'EMAIL_VERIFY';
export type PasswordEmailPurpose = 'PASSWORD_RESET' | 'PASSWORD_SETUP';
export type AuthSecurityAlertEventType = 'PASSWORD_CHANGED' | 'PASSWORD_SET' | 'PASSWORD_RESET' | 'GOOGLE_LINKED' | 'REFRESH_REUSE';
export type AuthEmailFailureReason =
  | 'AUTH_EMAIL_REJECTED'
  | 'AUTH_EMAIL_DELIVERY_UNCERTAIN'
  | 'AUTH_EMAIL_UNAVAILABLE';

type ResendConfig = {
  apiKey: string;
  from: string;
  devRedirect?: string;
  isProduction: boolean;
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!);
}

function extractMailboxAddress(value: string): string | null {
  if (/[\r\n\0]/.test(value)) return null;
  const match = SINGLE_MAILBOX_REGEX.exec(value.trim());
  const address = match?.[1]?.trim();
  if (!address || !EMAIL_ADDRESS_REGEX.test(address)) return null;
  return address.toLowerCase();
}

function readResendConfig(): ResendConfig | null {
  const nodeEnv = process.env.NODE_ENV;
  const isProduction = nodeEnv === 'production';
  const isDevOrTest = nodeEnv === 'development' || nodeEnv === 'test';
  if (!isProduction && !isDevOrTest) return null;

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM?.trim();
  const fromAddress = from ? extractMailboxAddress(from) : null;
  if (!apiKey || /[\r\n\0]/.test(apiKey) || !from || !fromAddress) return null;

  const rawRedirect = process.env.EMAIL_DEV_REDIRECT?.trim() || process.env.AUTH_DEV_EMAIL_REDIRECT?.trim();
  if (isProduction) {
    // Production must never redirect mail or use Resend's sandbox sender domain.
    if (rawRedirect || fromAddress.endsWith('@resend.dev')) return null;
    return { apiKey, from, isProduction: true };
  }

  // Development/test must always redirect outbound emails to a single server-configured mailbox.
  if (!rawRedirect || /[\r\n\0]/.test(rawRedirect) || !EMAIL_ADDRESS_REGEX.test(rawRedirect)) {
    return null;
  }
  return { apiKey, from, devRedirect: rawRedirect, isProduction: false };
}

function applyDestinationPolicy(
  config: ResendConfig,
  input: { to: string; subject: string; text?: string; html: string },
): { to: string; subject: string; text?: string; html: string } {
  if (config.isProduction || !config.devRedirect) {
    return input;
  }
  const destinationTo = config.devRedirect;
  if (input.to.trim().toLowerCase() === destinationTo.toLowerCase()) {
    return { ...input, to: destinationTo };
  }
  const banner = `<div style="margin:0 0 16px;padding:10px 14px;background:#fef3c7;border:1px solid #fcd34d;border-radius:8px;font-size:13px;line-height:1.5;color:#92400e;">[Development Email Redirect] Email gốc dành cho: <strong>${escapeHtml(input.to)}</strong></div>`;
  const destinationHtml = input.html.includes('<table class="email-card"')
    ? input.html.replace('<table class="email-card"', `${banner}<table class="email-card"`)
    : `${banner}${input.html}`;
  return {
    to: destinationTo,
    subject: `[Dev Redirect: ${input.to}] ${input.subject}`,
    ...(input.text !== undefined
      ? { text: `[Development Email Redirect: intended for ${input.to}]\n\n${input.text}` }
      : {}),
    html: destinationHtml,
  };
}

async function dispatchResendEmail(
  config: ResendConfig,
  payload: { to: string; subject: string; text?: string; html: string; idempotencyKey?: string },
): Promise<{ status: number; messageId?: string }> {
  const prepared = applyDestinationPolicy(config, payload);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.apiKey}`,
    'Content-Type': 'application/json',
  };
  if (payload.idempotencyKey) {
    headers['Idempotency-Key'] = payload.idempotencyKey;
  }
  const response = await fetch(RESEND_EMAILS_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      from: config.from,
      to: [prepared.to],
      subject: prepared.subject,
      html: prepared.html,
      ...(prepared.text !== undefined ? { text: prepared.text } : {}),
    }),
    signal: AbortSignal.timeout(RESEND_REQUEST_TIMEOUT_MS),
  });

  let messageId: string | undefined;
  if (response.ok) {
    try {
      const body = (await response.json()) as { id?: unknown };
      if (typeof body?.id === 'string' && MESSAGE_ID_REGEX.test(body.id)) {
        messageId = body.id;
      }
    } catch {
      messageId = undefined;
    }
  }
  return { status: response.status, messageId };
}

async function deliverNotificationEmailViaResend(
  to: string,
  subject: string,
  html: string,
  idempotencyKey?: string,
): Promise<NotificationEmailDeliveryResult> {
  const emailFlag = await readRuntimeSystemConfig({
    caller: 'platform-notification',
    key: 'email_notifications_enabled',
    fallback: true,
    validate: (value): value is boolean => typeof value === 'boolean',
  });
  if (!emailFlag.value) {
    logger.info({ errorCode: 'EMAIL_DISABLED_BY_CONFIG', provenance: emailFlag.provenance }, 'Outbound notification email skipped by SystemConfig flag');
    return { skippedByConfig: true, reason: 'EMAIL_DISABLED_BY_CONFIG' };
  }

  const mode = process.env.AUTH_EMAIL_MODE;
  if (mode === 'mock') {
    if (process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test') {
      throw new EmailDeliveryError('EMAIL_DELIVERY_UNAVAILABLE');
    }
    return { skippedByConfig: true, reason: 'MOCKED' };
  }
  if (mode !== 'resend') {
    logger.warn({ errorCode: 'EMAIL_DELIVERY_UNAVAILABLE' }, 'Email delivery is unavailable because Resend email mode is not enabled.');
    throw new EmailDeliveryError('EMAIL_DELIVERY_UNAVAILABLE');
  }

  const config = readResendConfig();
  if (!config) {
    logger.warn({ errorCode: 'EMAIL_DELIVERY_UNAVAILABLE' }, 'Email delivery is unavailable because Resend configuration is incomplete.');
    throw new EmailDeliveryError('EMAIL_DELIVERY_UNAVAILABLE');
  }

  let outcome: { status: number; messageId?: string };
  try {
    outcome = await dispatchResendEmail(config, { to, subject, html, idempotencyKey });
  } catch {
    logger.error({ errorCode: 'EMAIL_DELIVERY_UNCERTAIN', deliveryMode: 'resend' }, 'Email delivery outcome could not be confirmed.');
    throw new EmailDeliveryError('EMAIL_DELIVERY_UNCERTAIN');
  }

  if (outcome.status >= 200 && outcome.status < 300) {
    if (!isResendMessageId(outcome.messageId)) {
      logger.error({ errorCode: 'EMAIL_DELIVERY_UNCERTAIN', deliveryMode: 'resend' }, 'Resend accepted request without a valid message id.');
      throw new EmailDeliveryError('EMAIL_DELIVERY_UNCERTAIN');
    }
    logger.info({ deliveryMode: 'resend', messageId: outcome.messageId }, 'Email sent successfully via Resend');
    return { skippedByConfig: false, messageId: outcome.messageId };
  }
  if (outcome.status === 429) {
    logger.warn({ errorCode: 'EMAIL_DELIVERY_RETRYABLE', deliveryMode: 'resend', status: outcome.status }, 'Resend rate limit reached.');
    throw new EmailDeliveryError('EMAIL_DELIVERY_RETRYABLE');
  }
  if (outcome.status === 401 || outcome.status === 403) {
    logger.error({ errorCode: 'EMAIL_DELIVERY_UNAVAILABLE', deliveryMode: 'resend', status: outcome.status }, 'Resend authentication failed.');
    throw new EmailDeliveryError('EMAIL_DELIVERY_UNAVAILABLE');
  }
  logger.error({ errorCode: 'EMAIL_DELIVERY_UNCERTAIN', deliveryMode: 'resend', status: outcome.status }, 'Email delivery outcome could not be confirmed.');
  throw new EmailDeliveryError('EMAIL_DELIVERY_UNCERTAIN');
}

export const sendEmail = async (
  to: string,
  subject: string,
  html: string,
  idempotencyKey?: string,
): Promise<NotificationEmailDeliveryResult> => {
  return deliverNotificationEmailViaResend(to, subject, html, idempotencyKey);
};

export const sendAdminNotificationEmail = async (
  to: string,
  subject: string,
  html: string,
  idempotencyKey?: string,
): Promise<AdminEmailDeliveryReceipt> => {
  const normalizedAddress = extractMailboxAddress(to);
  if (!normalizedAddress) {
    throw new EmailDeliveryError('EMAIL_DELIVERY_UNAVAILABLE');
  }
  if (process.env.NODE_ENV !== 'production') {
    const sinkRecordedAt = new Date().toISOString();
    logger.info(
      { deliveryMode: 'DEV_SINK', sinkRecordedAt },
      'Admin notification email recorded in non-delivering development sink',
    );
    return { deliveryMode: 'DEV_SINK', sinkRecordedAt, simulated: true };
  }
  const result = await deliverNotificationEmailViaResend(normalizedAddress, subject, html, idempotencyKey);
  if (result.skippedByConfig) {
    throw new EmailDeliveryError('EMAIL_DELIVERY_UNAVAILABLE');
  }
  return { deliveryMode: 'RESEND', messageId: result.messageId, simulated: false };
};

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
  if (mode !== 'resend') throw new Error('AUTH_EMAIL_UNAVAILABLE');

  const config = readResendConfig();
  if (!config) throw new Error('AUTH_EMAIL_UNAVAILABLE');

  let outcome: { status: number; messageId?: string };
  try {
    outcome = await dispatchResendEmail(config, {
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
      idempotencyKey: input.idempotencyKey,
    });
  } catch {
    throw new Error('AUTH_EMAIL_DELIVERY_UNCERTAIN');
  }

  if (outcome.status >= 200 && outcome.status < 300) {
    if (!isResendMessageId(outcome.messageId)) throw new Error('AUTH_EMAIL_DELIVERY_UNCERTAIN');
    return { simulated: false, messageId: outcome.messageId };
  }
  if (outcome.status === 400 || outcome.status === 422) {
    throw new Error('AUTH_EMAIL_REJECTED');
  }
  if (outcome.status === 401 || outcome.status === 403 || outcome.status === 429) {
    throw new Error('AUTH_EMAIL_UNAVAILABLE');
  }
  throw new Error('AUTH_EMAIL_DELIVERY_UNCERTAIN');
}

export async function sendCreatorInvitationEmail(input: AuthEmailContent & {
  to: string;
  idempotencyKey: string;
}): Promise<{ simulated: boolean; messageId?: string }> {
  return sendAuthEmail(input);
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

export function getNotificationTemplate(name: string, title: string, body: string): string {
  return `<h2>${escapeHtml(title)}</h2><p>Chào <strong>${escapeHtml(name)}</strong>,</p><p>${escapeHtml(body)}</p>`;
}

export const getEnrollmentCreatedTemplate = (name: string, courseName: string = 'khóa học mới') => [
  '<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">',
  '  <h2 style="color: #3b82f6;">Nội dung đã sẵn sàng để học</h2>',
  '  <p>Chào <strong>' + escapeHtml(name) + '</strong>,</p>',
  '  <p>Bạn đã được cấp quyền học ' + escapeHtml(courseName) + '.</p>',
  '  <p>Hãy mở Thư viện trên NexEdu để bắt đầu học tập.</p>',
  '</div>',
].join('');
