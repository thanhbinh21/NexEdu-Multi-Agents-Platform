import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@lms/db-prisma', () => ({ withRetry: (operation: () => unknown) => operation() }));
vi.mock('../../src/lib/user.js', () => ({ getUserStatus: vi.fn() }));

import { getUserStatus } from '../../src/lib/user.js';
import { NotificationService } from '../../src/notification/notification.service.js';

const input = {
  commandId: 'learning-reminder/command-1',
  creatorId: 'creator-1',
  learnerId: 'learner-1',
  courseId: 'course-1',
  title: 'Tiếp tục học nhé',
  body: 'Bạn có thể tiếp tục khóa học của mình.',
};

function createPrismaStore() {
  const preferences = new Map<string, { learnerId: string; enabled: boolean }>();
  const commands = new Map<string, Record<string, unknown>>();
  const cooldowns = new Map<string, { creatorId: string; learnerId: string; lastSentAt: Date | null }>();
  const notifications: Record<string, unknown>[] = [];
  let nextNotificationId = 0;

  const store: any = {
    creatorLearningReminderPreference: {
      findUnique: vi.fn(async ({ where }: any) => preferences.get(where.learnerId) ?? null),
      createMany: vi.fn(async ({ data }: any) => {
        for (const item of data) {
          if (!preferences.has(item.learnerId)) preferences.set(item.learnerId, { ...item });
        }
        return { count: data.length };
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const row = preferences.get(where.learnerId) ?? { ...create };
        Object.assign(row, update);
        preferences.set(where.learnerId, row);
        return row;
      }),
    },
    creatorLearningReminderCommand: {
      findUnique: vi.fn(async ({ where }: any) => commands.get(where.commandId) ?? null),
      create: vi.fn(async ({ data }: any) => {
        if (commands.has(data.commandId)) {
          const error = Object.assign(new Error('duplicate command'), { code: 'P2002' });
          throw error;
        }
        commands.set(data.commandId, { ...data });
        return data;
      }),
    },
    creatorLearningReminderCooldown: {
      createMany: vi.fn(async ({ data }: any) => {
        for (const item of data) {
          const key = `${item.creatorId}:${item.learnerId}`;
          if (!cooldowns.has(key)) cooldowns.set(key, { ...item, lastSentAt: null });
        }
        return { count: data.length };
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const key = `${where.creatorId}:${where.learnerId}`;
        const row = cooldowns.get(key);
        const available = row && (
          row.lastSentAt === null
          || (where.OR?.some((condition: any) => condition.lastSentAt?.lte && row.lastSentAt!.getTime() <= condition.lastSentAt.lte.getTime()) ?? false)
        );
        if (!available) return { count: 0 };
        row.lastSentAt = data.lastSentAt;
        return { count: 1 };
      }),
    },
    notification: {
      create: vi.fn(async ({ data }: any) => {
        const notification = { id: `notification-${++nextNotificationId}`, ...data };
        notifications.push(notification);
        return notification;
      }),
    },
  };
  store.$queryRaw = vi.fn(async (_query: TemplateStringsArray, learnerId: string) => {
    const preference = preferences.get(learnerId);
    return preference ? [{ enabled: preference.enabled }] : [];
  });
  let transactionTail = Promise.resolve();
  store.$transaction = vi.fn((operation: (tx: any) => unknown) => {
    const result = transactionTail.then(() => operation(store));
    transactionTail = result.then(() => undefined, () => undefined);
    return result;
  });
  return { store, preferences, commands, cooldowns, notifications };
}

describe('NotificationService creator learning reminders', () => {
  let service: NotificationService;
  let prisma: ReturnType<typeof createPrismaStore>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUserStatus).mockImplementation(async (userId: string) => ({
      ok: true,
      id: userId,
      role: userId === input.creatorId ? 'CREATOR' : 'STUDENT',
      status: 'ACTIVE',
    }));
    prisma = createPrismaStore();
    service = new NotificationService(prisma.store);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates one in-app reminder and replays the original command result', async () => {
    const createReminder = (service as any).createCreatorLearningReminder.bind(service);

    const first = await createReminder(input, 'learning-service', 'trace-1');
    const replay = await createReminder(input, 'learning-service', 'trace-2');

    expect(first).toMatchObject({ outcome: 'SENT', notificationId: 'notification-1' });
    expect(replay).toEqual(first);
    expect(prisma.notifications).toHaveLength(1);
    expect(prisma.notifications[0]).toMatchObject({
      userId: input.learnerId,
      type: 'CREATOR_LEARNING_REMINDER',
      channel: 'IN_APP',
      status: 'SENT',
      sourceService: 'learning-service',
      sourceResourceType: 'COURSE',
      sourceResourceId: input.courseId,
      metadata: { courseId: input.courseId, route: `/learn/${input.courseId}` },
    });
  });

  it('applies a seven-day cooldown per creator and learner', async () => {
    const createReminder = (service as any).createCreatorLearningReminder.bind(service);
    await createReminder(input, 'learning-service', 'trace-1');

    const next = await createReminder({ ...input, commandId: 'learning-reminder/command-2' }, 'learning-service', 'trace-2');

    expect(next).toEqual({ outcome: 'COOLDOWN' });
    expect(prisma.notifications).toHaveLength(1);
    expect(prisma.commands.get('learning-reminder/command-2')).toMatchObject({ outcome: 'COOLDOWN' });
  });

  it('allows only one of two concurrent commands for the same creator and learner', async () => {
    const createReminder = (service as any).createCreatorLearningReminder.bind(service);
    const results = await Promise.all([
      createReminder(input, 'learning-service', 'trace-1'),
      createReminder({ ...input, commandId: 'learning-reminder/command-2' }, 'learning-service', 'trace-2'),
    ]);

    expect(results.map((result: any) => result.outcome).sort()).toEqual(['COOLDOWN', 'SENT']);
    expect(prisma.notifications).toHaveLength(1);
  });

  it('allows a new reminder once the seven-day cooldown has elapsed', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-17T12:00:00.000Z'));
    prisma.cooldowns.set(`${input.creatorId}:${input.learnerId}`, {
      creatorId: input.creatorId,
      learnerId: input.learnerId,
      lastSentAt: new Date('2026-11-10T12:00:00.000Z'),
    });
    const createReminder = (service as any).createCreatorLearningReminder.bind(service);

    const result = await createReminder(input, 'learning-service', 'trace-1');

    expect(result.outcome).toBe('SENT');
    expect(prisma.notifications).toHaveLength(1);
  });

  it('records an opt-out outcome without creating a notification or consuming cooldown', async () => {
    prisma.preferences.set(input.learnerId, { learnerId: input.learnerId, enabled: false });
    const createReminder = (service as any).createCreatorLearningReminder.bind(service);

    const result = await createReminder(input, 'learning-service', 'trace-1');

    expect(result).toEqual({ outcome: 'OPTED_OUT' });
    expect(prisma.notifications).toHaveLength(0);
    expect(prisma.cooldowns.size).toBe(0);
  });

  it('rejects reuse of a command id for a different reminder payload', async () => {
    const createReminder = (service as any).createCreatorLearningReminder.bind(service);
    await createReminder(input, 'learning-service', 'trace-1');

    await expect(createReminder({ ...input, body: 'Different reminder' }, 'learning-service', 'trace-2'))
      .rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    expect(prisma.notifications).toHaveLength(1);
  });
});
