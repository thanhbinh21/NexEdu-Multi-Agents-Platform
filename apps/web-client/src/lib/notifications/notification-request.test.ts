import { describe, expect, it } from 'vitest';
import {
  acquireNotificationMutation,
  isNotificationLoadErrorCurrent,
  reconcileNotificationSnapshot,
  releaseNotificationMutation,
  type NotificationMutationOwner,
} from './notification-request';

describe('notification mutation ownership', () => {
  it('shows load failure only in the scope that received it', () => {
    expect(isNotificationLoadErrorCurrent('student:unread', 'student:unread')).toBe(true);
    expect(isNotificationLoadErrorCurrent('student:unread', 'student:all')).toBe(false);
    expect(isNotificationLoadErrorCurrent(null, 'student:all')).toBe(false);
  });

  it('serializes mark-one and mark-all operations in the same request generation', () => {
    const owner: { current: NotificationMutationOwner | null } = { current: null };
    const request = { scope: '["student","all"]', generation: 7 };

    const markOne = acquireNotificationMutation(owner, request, 'one:notification-1');
    const markAll = acquireNotificationMutation(owner, request, 'all');

    expect(markOne).not.toBeNull();
    expect(markAll).toBeNull();
  });

  it('does not let a stale operation release a newer request owner', () => {
    const owner: { current: NotificationMutationOwner | null } = { current: null };
    const oldOperation = acquireNotificationMutation(owner, { scope: 'all', generation: 1 }, 'all');
    const newOperation = acquireNotificationMutation(owner, { scope: 'unread', generation: 2 }, 'all');

    expect(newOperation).not.toBeNull();
    releaseNotificationMutation(owner, oldOperation!);
    expect(owner.current).toBe(newOperation);

    releaseNotificationMutation(owner, newOperation!);
    expect(owner.current).toBeNull();
  });

  it('uses the readback count after mark-all because new unread items can arrive during the command', () => {
    const current = { items: [{ id: 'old', readAt: null }], unreadCount: 1 };
    const readback = { success: true, data: { items: [{ id: 'new', readAt: null }], unreadCount: 1 } };

    expect(reconcileNotificationSnapshot(current, readback)).toEqual({
      snapshot: readback.data,
      confirmed: true,
    });
  });

  it('keeps the prior snapshot when the mark-all readback fails', () => {
    const current = { items: [{ id: 'old', readAt: null }], unreadCount: 1 };

    expect(reconcileNotificationSnapshot(current, { success: false, data: null })).toEqual({
      snapshot: current,
      confirmed: false,
    });
  });
});
