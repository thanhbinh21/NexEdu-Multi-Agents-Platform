import { describe, expect, it } from 'vitest';
import {
  describeIneligibleReason,
  describeRequeueDialogTitle,
  formatNextAttempt,
  formatOutboxAge,
  parseDlqTabParam,
  pendingCommandStorageKey,
} from './payment-outbox-recovery';

describe('payment-outbox-recovery helpers', () => {
  it('parses deep-link tab aliases safely', () => {
    expect(parseDlqTabParam('payment-outbox')).toBe('payment-outbox');
    expect(parseDlqTabParam('payment')).toBe('payment-outbox');
    expect(parseDlqTabParam('learning-outbox')).toBe('learning-outbox');
    expect(parseDlqTabParam('learning')).toBe('learning-outbox');
    expect(parseDlqTabParam('unknown')).toBe('events');
    expect(parseDlqTabParam(null)).toBe('events');
  });

  it('formats age and terminal retry timestamps without leaking raw sentinel dates', () => {
    expect(formatOutboxAge(42)).toBe('42 giây');
    expect(formatOutboxAge(185)).toBe('3 phút');
    expect(formatOutboxAge(7_500)).toBe('2g 5p');
    expect(formatNextAttempt('9999-12-31T00:00:00.000Z', true, 'FAILED')).toBe('Đã dừng (terminal)');
    expect(formatNextAttempt('2026-12-20T00:00:00.000Z', false, 'PUBLISHED')).toBe('Đã phát');
  });

  it('distinguishes entitlement vs notification dialogs and maps ineligible codes safely in Vietnamese', () => {
    expect(describeRequeueDialogTitle('payment.order.completed')).toContain('cấp quyền');
    expect(describeRequeueDialogTitle('payment.payout.requested.v1')).toContain('thông báo');
    expect(describeIneligibleReason('PAYOUT_UNKNOWN_ATTEMPT_BLOCKED')).toContain('không phải chuyển tiền lại');
    expect(pendingCommandStorageKey('abc', 2)).toBe('nexedu:payment-outbox-cmd:abc:v2');
  });
});
