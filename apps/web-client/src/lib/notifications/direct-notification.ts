import type { AdminNotificationHistoryDto } from '@/app/actions/admin';
import { sendDirectAdminNotificationAction } from '@/app/actions/admin/ops';

type Input = Omit<Parameters<typeof sendDirectAdminNotificationAction>[0], 'commandId'>;

export async function sendDirectNotification(input: Input): Promise<{
  done: boolean; kind: 'success' | 'error'; text: string;
}> {
  const unknown = {
    done: false, kind: 'error' as const,
    text: 'Chưa xác nhận được kết quả. Hãy kiểm tra lịch sử thông báo trước khi gửi lại.',
  };
  try {
    // Keep only a digest and the pending command in this tab, including across reloads.
    const payload = JSON.stringify([input.recipientUserId, input.channel, input.title, input.body, input.reason]);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
    const key = 'admin-direct:' + new Uint8Array(digest).join('.');
    const commandId = sessionStorage.getItem(key) || crypto.randomUUID();
    sessionStorage.setItem(key, commandId);
    const res = await sendDirectAdminNotificationAction({ ...input, commandId });
    if (!res.success) {
      return res.code >= 400 && res.code < 500 ? { ...unknown, text: res.message } : unknown;
    }
    const outcome = res.data?.emailOutcome;
    const messages = {
      NOT_REQUESTED: 'Đã gửi thông báo trong ứng dụng.',
      DEV_SINK: 'Đã mô phỏng gửi email. Không có email thật được gửi.',
      SENT: 'Đã gửi email.',
      DISABLED_BY_CONFIG: 'Kênh email đang tắt.',
      DELIVERY_FAILED: 'Gửi email chưa thành công.',
    };
    if (!outcome || !Object.hasOwn(messages, outcome) || outcome === 'PENDING' || outcome === 'UNCERTAIN'
      || res.data?.notification?.userId !== input.recipientUserId
      || (input.channel === 'IN_APP') !== (outcome === 'NOT_REQUESTED')) return unknown;

    if (sessionStorage.getItem(key) === commandId) sessionStorage.removeItem(key);
    return {
      done: true,
      kind: outcome === 'DELIVERY_FAILED' || outcome === 'DISABLED_BY_CONFIG' ? 'error' : 'success',
      text: (input.channel === 'BOTH' ? 'Đã gửi thông báo trong ứng dụng. ' : '') + messages[outcome],
    };
  } catch {
    return unknown;
  }
}

export function canRetryNotification(item: AdminNotificationHistoryDto): boolean {
  if (item.status !== 'FAILED' || item.channel !== 'EMAIL') return false;
  if (item.type === 'EARNING_HELD') return false;
  if (item.sourceService === 'auth-service' || item.metadata?.securityEventType) return false;
  if (item.lastError === 'EMAIL_DELIVERY_UNCERTAIN') return false;
  if (item.sourceResourceType === 'DUAL_NOTIFICATION') {
    return item.lastError === 'EMAIL_DELIVERY_RETRYABLE' || item.lastError === 'EMAIL_DELIVERY_UNAVAILABLE';
  }
  return (
    item.type === 'PAYMENT_SUCCESS'
    || item.type === 'ENROLLMENT_CREATED'
    || item.type === 'ADMIN_BROADCAST'
    || (item.type === 'SYSTEM' && (item.sourceResourceType === 'ADMIN_DIRECT' || item.metadata?.directMessage === true))
  );
}
