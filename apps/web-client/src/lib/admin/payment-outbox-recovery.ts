import type { PaymentOutboxReasonCode } from '@/app/actions/admin/dlq';

export type DlqTabParam = 'events' | 'payment-outbox' | 'learning-outbox';

export function parseDlqTabParam(raw: string | null | undefined): DlqTabParam {
  const value = (raw ?? '').trim().toLowerCase();
  if (value === 'payment-outbox' || value === 'payment') return 'payment-outbox';
  if (value === 'learning-outbox' || value === 'learning') return 'learning-outbox';
  return 'events';
}

export function formatOutboxAge(seconds: number | undefined | null): string {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 60) return `${Math.floor(seconds)} giây`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} phút`;
  if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    return mins > 0 ? `${hours}g ${mins}p` : `${hours} giờ`;
  }
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  return hours > 0 ? `${days} ngày ${hours}g` : `${days} ngày`;
}

export function formatNextAttempt(nextAttemptAt: string, isTerminal?: boolean, status?: string): string {
  if (status === 'PUBLISHED') return 'Đã phát';
  if (isTerminal || status === 'FAILED' || nextAttemptAt.startsWith('9999-')) {
    return 'Đã dừng (terminal)';
  }
  const date = new Date(nextAttemptAt);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleString('vi-VN');
}

export function isOrderEntitlementTopic(topic: string): boolean {
  return topic === 'payment.order.completed' || topic === 'payment.creator-path.order.completed.v1';
}

export function describeRequeueDialogTitle(topic: string): string {
  if (topic === 'payment.order.completed') return 'Đưa lại sự kiện cấp quyền khóa học';
  if (topic === 'payment.creator-path.order.completed.v1') return 'Đưa lại sự kiện cấp quyền lộ trình Creator';
  if (topic === 'payment.earning.available.v1') return 'Đưa lại thông báo thu nhập khả dụng';
  if (topic === 'payment.payout.requested.v1') return 'Đưa lại thông báo yêu cầu rút tiền';
  if (topic === 'payment.payout.status-changed.v1') return 'Đưa lại thông báo thay đổi trạng thái rút tiền';
  return 'Đưa lại sự kiện Payment Outbox';
}

export const REASON_CODE_LABELS: Record<PaymentOutboxReasonCode, string> = {
  BROKER_RECOVERED: 'Kafka broker đã phục hồi',
  WORKER_RECOVERED: 'Worker phát sự kiện đã phục hồi',
  CONFIG_FIXED: 'Cấu hình kết nối đã được sửa',
  OWNER_DEPENDENCY_RECOVERED: 'Dịch vụ phụ thuộc đã hoạt động lại',
  OPS_VERIFIED_REQUEUE: 'Ops đã kiểm tra đầy đủ trước khi phát lại',
};

const INELIGIBLE_LABELS: Record<string, string> = {
  OUTBOX_NOT_FAILED: 'Sự kiện không ở trạng thái FAILED nên không cần phát lại.',
  OUTBOX_PAYLOAD_PRUNED: 'Nội dung sự kiện đã được thu gọn theo chính sách lưu trữ. Không thể phát lại tự động.',
  OUTBOX_PAYLOAD_INVALID: 'Nội dung sự kiện không hợp lệ. Cần kỹ thuật kiểm tra trước khi xử lý.',
  OUTBOX_IDENTITY_MISMATCH: 'Khóa định danh không khớp nội dung sự kiện. Đã khóa thao tác phát lại.',
  OUTBOX_DOMAIN_PRECONDITION_FAILED: 'Chưa đủ tiền điều kiện nghiệp vụ (đơn/biên nhận/thu nhập/rút tiền).',
  PENDING_RECONCILIATION_CONFLICT: 'Đơn hàng đang có ngoại lệ thanh toán chờ Finance đối soát.',
  PAYOUT_UNKNOWN_ATTEMPT_BLOCKED: 'Yêu cầu rút tiền đang có lượt chuyển bất định (UNKNOWN). Phát sự kiện không phải chuyển tiền lại.',
  POSTCONDITION_ALREADY_SATISFIED: 'Quyền học đã hoạt động hợp lệ trên Learning. Không cần phát lại.',
  ENTITLEMENT_REVOKED: 'Quyền học đang ở trạng thái thu hồi. Hãy chuyển bộ phận nghiệp vụ kiểm tra.',
  LEARNING_OWNER_UNAVAILABLE: 'Chưa xác minh được quyền học từ Learning. Tạm khóa phát lại.',
};

export function describeIneligibleReason(code: string | null | undefined): string | null {
  if (!code) return null;
  return INELIGIBLE_LABELS[code] ?? 'Sự kiện chưa đủ điều kiện khôi phục. Hãy kiểm tra lại trạng thái từng chặng.';
}

export function pendingCommandStorageKey(outboxId: string, failureVersion: number): string {
  return `nexedu:payment-outbox-cmd:${outboxId}:v${failureVersion}`;
}

export function readStoredPendingCommandId(outboxId: string, failureVersion: number): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(pendingCommandStorageKey(outboxId, failureVersion));
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export function storePendingCommandId(outboxId: string, failureVersion: number, commandId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(pendingCommandStorageKey(outboxId, failureVersion), commandId);
  } catch {
    // sessionStorage unavailable
  }
}

export function clearPendingCommandId(outboxId: string, failureVersion: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(pendingCommandStorageKey(outboxId, failureVersion));
  } catch {
    // sessionStorage unavailable
  }
}
