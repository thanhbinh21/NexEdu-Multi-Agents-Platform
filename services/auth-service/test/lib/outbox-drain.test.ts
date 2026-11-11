import { afterEach, describe, expect, it, vi } from 'vitest';
import { startAuthNotificationOutboxWorker, stopAuthNotificationOutboxWorker } from '../../src/notification-outbox/notification-outbox';
import { startCreatorInvitationOutboxWorker, stopCreatorInvitationOutboxWorker } from '../../src/auth/creator-invitation-outbox';

afterEach(() => { vi.unstubAllEnvs(); });

describe.each([
  ['notificationOutbox', startAuthNotificationOutboxWorker, stopAuthNotificationOutboxWorker],
  ['creatorInvitationOutbox', startCreatorInvitationOutboxWorker, stopCreatorInvitationOutboxWorker],
] as const)('%s shutdown', (table, start, stop) => {
  it('waits for the active owner batch before allowing resource closure', async () => {
    vi.stubEnv('NOTIFICATION_OUTBOX_ENABLED', 'true');
    vi.stubEnv('CREATOR_INVITATION_OUTBOX_ENABLED', 'true');
    let release!: (rows: never[]) => void;
    let queried!: () => void;
    const entered = new Promise<void>((resolve) => { queried = resolve; });
    const pending = new Promise<never[]>((resolve) => { release = resolve; });
    start({ [table]: { updateMany: async () => ({ count: 0 }), findMany: () => { queried(); return pending; } } } as never);
    await entered;
    let drained = false;
    const stopping = Promise.resolve(stop()).then(() => { drained = true; });
    await Promise.resolve();
    expect(drained).toBe(false);
    release([]);
    await stopping;
    expect(drained).toBe(true);
  });
});
