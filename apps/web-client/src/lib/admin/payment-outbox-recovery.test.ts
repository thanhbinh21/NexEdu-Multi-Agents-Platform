import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  describeExpectedConsumer,
  describeIneligibleReason,
  describeOutboxTopic,
  describeRequeueDialogTitle,
  fingerprintPendingPaymentOutboxCommand,
  formatNextAttempt,
  formatOutboxAge,
  hasInconsistentPaymentEntitlementReadback,
  paymentEntitlementOutcome,
  parseDlqTabParam,
  pendingCommandStorageKey,
  readStoredPendingCommand,
  storePendingCommand,
} from './payment-outbox-recovery';

describe('payment-outbox-recovery helpers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not infer active access from a Path manifest or a partial set of sources', () => {
    const readback = {
      orderId: 'order-1', observedAt: '2026-12-20T00:00:00Z', courseEntitlement: null,
      creatorPathManifest: { id: 'm', pathId: 'p', pathRevision: 1, sourceOrderId: 'order-1', entryCount: 2, createdAt: '' },
      entitlementSources: [], learningOutbox: [],
    };
    const source = {
      sourceType: 'PATH_ORDER', sourceLineId: 'a', grantedAt: '', revokedAt: null,
      enrollmentStatus: 'ACTIVE' as const, enrollmentCourseId: 'c', enrollmentCourseVersionId: 'v', courseVersionId: 'v',
    };
    const outcome = (rows: typeof source[]) => paymentEntitlementOutcome('CREATOR_PATH', 'order-1', { ...readback, entitlementSources: rows });
    expect(outcome([])).toBe('UNVERIFIED');
    expect(outcome([source])).toBe('UNVERIFIED');
    expect(outcome([source, { ...source, sourceLineId: 'b', enrollmentCourseId: 'd' }])).toBe('ACTIVE');
    expect(paymentEntitlementOutcome('CREATOR_PATH', 'order-1', {
      ...readback, entitlementSources: [{ ...source, revokedAt: '2026-12-20T00:00:00Z' }],
    })).toBe('REVOKED');
  });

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
    expect(describeOutboxTopic('payment.order.completed')).toBe('Hoàn tất đơn khóa học');
    expect(describeExpectedConsumer('learning-service.enrollment-creator')).toBe('Learning · ghi danh');
    expect(describeIneligibleReason('PAYOUT_UNKNOWN_ATTEMPT_BLOCKED')).toContain('không phải chuyển tiền lại');
    expect(pendingCommandStorageKey('actor-a', 'abc', 2)).toBe('nexedu:payment-outbox-cmd:actor-a:abc:v2');
    expect(pendingCommandStorageKey('actor-b', 'abc', 2)).not.toBe(pendingCommandStorageKey('actor-a', 'abc', 2));
  });

  it('stores only an actor-scoped command ID and reason fingerprint for exact retries', async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    });
    const command = {
      actorId: 'admin-1',
      outboxId: 'outbox-1',
      failureVersion: 3,
      reasonCode: 'BROKER_RECOVERED' as const,
      reason: 'Broker is healthy now',
    };
    const intentFingerprint = await fingerprintPendingPaymentOutboxCommand(command);

    expect(await fingerprintPendingPaymentOutboxCommand(command)).toBe(intentFingerprint);
    expect(await fingerprintPendingPaymentOutboxCommand({ ...command, reason: 'Different recovery reason' })).not.toBe(intentFingerprint);
    expect(storePendingCommand('admin-1', 'outbox-1', 3, { commandId: 'cmd-1', reasonCode: command.reasonCode, intentFingerprint })).toBe(true);
    expect(readStoredPendingCommand('admin-1', 'outbox-1', 3)).toEqual({ commandId: 'cmd-1', reasonCode: command.reasonCode, intentFingerprint });
    expect([...storage.values()].join(' ')).not.toContain(command.reason);
  });

  it('detects a source pin that disagrees with the current course enrollment', () => {
    expect(hasInconsistentPaymentEntitlementReadback('COURSE', 'order-1', {
      orderId: 'order-1',
      observedAt: '2026-12-20T12:00:00.000Z',
      courseEntitlement: {
        status: 'ACTIVE',
        enrollmentId: 'enrollment-1',
        courseId: 'course-1',
        courseVersionId: 'version-2',
        enrolledAt: '2026-12-20T12:00:00.000Z',
        revokedAt: null,
      },
      entitlementSources: [{
        sourceType: 'LEGACY_ORDER',
        sourceLineId: 'line-1',
        courseVersionId: 'version-1',
        grantedAt: '2026-12-20T12:00:00.000Z',
        revokedAt: null,
        enrollmentStatus: 'ACTIVE',
        enrollmentCourseId: 'course-1',
        enrollmentCourseVersionId: 'version-2',
      }],
      creatorPathManifest: null,
      learningOutbox: [],
    })).toBe(true);
  });
});
