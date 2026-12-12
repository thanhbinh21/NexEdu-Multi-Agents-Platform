import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationBroadcastService } from '../../src/notification/notification-broadcast.service.js';
import { EmailDeliveryError } from '../../src/notification/resend.adapter.js';

const adminId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const learnerId = 'nexedu-learner-runtime';
const command = {
  commandId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  audience: 'LEARNERS' as const,
  title: 'Lịch bảo trì',
  body: 'Nền tảng sẽ bảo trì vào cuối tuần.',
};
const campaign = {
  id: command.commandId,
  commandId: command.commandId,
  audience: command.audience,
  channel: 'IN_APP' as const,
  title: command.title,
  body: command.body,
  status: 'QUEUED',
  recipientCount: 1,
  createdBy: adminId,
  traceId: 'trace-broadcast',
  createdAt: new Date('2026-11-05T10:00:00.000Z'),
  completedAt: null,
};

function makePrisma(seedCampaign = false) {
  let storedCampaign: typeof campaign | null = seedCampaign ? campaign : null;
  const tx = {
    notificationBroadcast: { create: vi.fn(async () => { storedCampaign = campaign; return campaign; }) },
    notificationBroadcastRecipient: { createMany: vi.fn().mockResolvedValue({ count: 1 }), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    notification: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
  const prisma: any = {
    $transaction: vi.fn(async (fn: (client: any) => unknown) => fn(tx)),
    notificationBroadcast: {
      findUnique: vi.fn(async ({ where }: any) => where.commandId || where.id ? storedCampaign : null),
      findMany: vi.fn().mockResolvedValue([campaign]),
      count: vi.fn().mockResolvedValue(1),
      update: vi.fn().mockResolvedValue(campaign),
    },
    notificationBroadcastRecipient: {
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      groupBy: vi.fn().mockResolvedValue([{ broadcastId: campaign.id, status: 'PENDING', _count: { _all: 1 } }]),
    },
    notification: {
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      groupBy: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    tx,
  };
  return prisma;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('NotificationBroadcastService', () => {
  it('stays not-ready without crashing if database recovery fails on startup', async () => {
    vi.useFakeTimers();
    const service = new NotificationBroadcastService(makePrisma());
    const recover = vi.spyOn(service as any, 'recoverStaleClaims').mockRejectedValue(new Error('DB_UNAVAILABLE'));

    await service.onModuleInit();

    expect(recover).toHaveBeenCalledOnce();
    expect(service.isReady()).toBe(false);
    await service.onModuleDestroy();
    vi.useRealTimers();
  });

  it('recovers broadcast claims automatically on startup and starts polling', async () => {
    vi.useFakeTimers();
    const service = new NotificationBroadcastService(makePrisma());
    const recover = vi.spyOn(service as any, 'recoverStaleClaims').mockResolvedValue(undefined);
    const process = vi.spyOn(service, 'processNextBatch').mockResolvedValue(undefined);

    await service.onModuleInit();

    expect(recover).toHaveBeenCalledOnce();
    expect(process).toHaveBeenCalledOnce();
    expect(service.isReady()).toBe(true);
    await service.onModuleDestroy();
    vi.useRealTimers();
  });

  it('snapshots Auth recipients and returns an exact retry without creating a second broadcast', async () => {
    const prisma = makePrisma();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, message: 'OK', data: { userIds: [learnerId, learnerId] }, trace_id: 'trace-broadcast',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new NotificationBroadcastService(prisma);

    const first = await service.create(command, adminId, 'trace-broadcast');
    const replay = await service.create(command, adminId, 'trace-broadcast');

    expect(first.recipientCount).toBe(1);
    expect(replay.id).toBe(first.id);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(prisma.tx.notificationBroadcast.create).toHaveBeenCalledTimes(1);
    expect(prisma.tx.notificationBroadcastRecipient.createMany).toHaveBeenCalledWith({
      data: [{ broadcastId: command.commandId, userId: learnerId, channel: 'IN_APP' }], skipDuplicates: true,
    });
  });

  it('writes each notification with a deterministic event ID and marks the claimed recipient sent atomically', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'recipient-1', broadcastId: campaign.id }])
      .mockResolvedValueOnce([{ id: 'recipient-1', broadcastId: campaign.id, userId: learnerId, attemptCount: 1 }]);
    prisma.notificationBroadcastRecipient.groupBy.mockResolvedValue([{ status: 'SENT', _count: { _all: 1 } }]);
    const service = new NotificationBroadcastService(prisma);

    await service.processNextBatch();

    expect(prisma.tx.notification.createMany).toHaveBeenCalledWith(expect.objectContaining({
      skipDuplicates: true,
      data: [expect.objectContaining({
        userId: learnerId,
        type: 'ADMIN_BROADCAST',
        eventId: `admin-broadcast:${campaign.id}:${learnerId}`,
      })],
    }));
    expect(prisma.tx.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'PROCESSING' }),
      data: expect.objectContaining({ status: 'SENT' }),
    }));
    expect(prisma.notificationBroadcast.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'COMPLETED' }),
    }));
  });

  it('records a safe error code and leaves failed delivery pending for bounded retry', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'recipient-1', broadcastId: campaign.id }])
      .mockResolvedValueOnce([{ id: 'recipient-1', broadcastId: campaign.id, userId: learnerId, attemptCount: 1 }]);
    prisma.$transaction.mockRejectedValueOnce(new Error('provider details must not be surfaced'));
    const service = new NotificationBroadcastService(prisma);

    await service.processNextBatch();

    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['recipient-1'] }, status: 'PROCESSING', claimToken: expect.any(String) },
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: 'BROADCAST_BATCH_DELIVERY_FAILED' }),
    }));
  });

  it('groups failed recipient recovery without changing attempt-based backoff', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T03:40:00.000Z'));
    const prisma = makePrisma(true);
    const claimed = [
      { id: 'recipient-1', broadcastId: campaign.id, userId: learnerId, attemptCount: 2 },
      { id: 'recipient-2', broadcastId: campaign.id, userId: 'learner-2', attemptCount: 2 },
      { id: 'recipient-3', broadcastId: campaign.id, userId: 'learner-3', attemptCount: 5 },
    ];
    prisma.notificationBroadcastRecipient.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(claimed.map(({ id, broadcastId }) => ({ id, broadcastId })))
      .mockResolvedValueOnce(claimed);
    prisma.$transaction.mockRejectedValueOnce(new Error('delivery failed'));
    const service = new NotificationBroadcastService(prisma);

    await service.processNextBatch();

    const failureUpdates = prisma.notificationBroadcastRecipient.updateMany.mock.calls
      .map(([args]: [any]) => args)
      .filter((args: any) => args.where.status === 'PROCESSING');
    expect(failureUpdates).toHaveLength(2);
    const retryGroup = failureUpdates.find(({ where }: any) => where.id.in.includes('recipient-1'));
    const exhaustedGroup = failureUpdates.find(({ where }: any) => where.id.in.includes('recipient-3'));
    expect(retryGroup?.where).toMatchObject({ id: { in: ['recipient-1', 'recipient-2'] }, status: 'PROCESSING', claimToken: expect.any(String) });
    expect(retryGroup?.data).toMatchObject({ status: 'PENDING', nextAttemptAt: new Date('2026-11-10T03:40:30.000Z') });
    expect(exhaustedGroup?.where).toMatchObject({ id: { in: ['recipient-3'] }, status: 'PROCESSING', claimToken: expect.any(String) });
    expect(exhaustedGroup?.data).toMatchObject({ status: 'FAILED', nextAttemptAt: new Date('2026-11-10T03:44:00.000Z') });
  });

  it('recovers a stale claim on a later worker cycle and resumes delivery after a restart', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.findMany.mockImplementation(async ({ where }: any) => {
      if (where.status === 'PROCESSING' && where.claimedAt) {
        return [{ id: 'recipient-1', broadcastId: campaign.id }];
      }
      if (where.status === 'PENDING') return [{ id: 'recipient-1', broadcastId: campaign.id }];
      if (where.claimToken) {
        return [{ id: 'recipient-1', broadcastId: campaign.id, userId: learnerId, attemptCount: 2 }];
      }
      return [];
    });
    prisma.notificationBroadcastRecipient.groupBy.mockResolvedValue([{ status: 'SENT', _count: { _all: 1 } }]);
    const service = new NotificationBroadcastService(prisma);

    await service.processNextBatch();

    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'PROCESSING', claimedAt: expect.objectContaining({ lt: expect.any(Date) }) }),
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: 'BROADCAST_CLAIM_RECOVERED' }),
    }));
    expect(prisma.tx.notification.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({
        userId: learnerId,
        eventId: `admin-broadcast:${campaign.id}:${learnerId}`,
      })],
      skipDuplicates: true,
    }));
  });

  it('reconciles a repeated retry after another request already requeued the failed recipients', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.notificationBroadcastRecipient.groupBy.mockResolvedValueOnce([
      { broadcastId: campaign.id, status: 'PENDING', _count: { _all: 1 } },
    ]);
    const service = new NotificationBroadcastService(prisma);

    const result = await service.retry(campaign.id);

    expect(result.status).toBe('QUEUED');
    expect(result.pendingCount).toBe(1);
    expect(prisma.notificationBroadcast.update).not.toHaveBeenCalled();
  });

  it('requeues only failed email recipients with evidence that the send did not happen', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.findMany.mockResolvedValue([
      { id: 'in-app-safe', userId: 'learner-1', channel: 'IN_APP', lastErrorCode: 'BROADCAST_BATCH_DELIVERY_FAILED' },
      { id: 'email-safe', userId: 'learner-2', channel: 'EMAIL', lastErrorCode: 'BROADCAST_EMAIL_DELIVERY_FAILED' },
      { id: 'email-uncertain', userId: 'learner-3', channel: 'EMAIL', lastErrorCode: 'EMAIL_DELIVERY_UNCERTAIN' },
      { id: 'email-legacy', userId: 'learner-4', channel: 'EMAIL', lastErrorCode: 'BROADCAST_EMAIL_DELIVERY_FAILED' },
    ] as never);
    prisma.notification.findMany.mockResolvedValueOnce([
      { eventId: `admin-broadcast-email:${campaign.id}:learner-2`, status: 'FAILED', lastError: 'EMAIL_DELIVERY_RETRYABLE' },
      { eventId: `admin-broadcast-email:${campaign.id}:learner-4`, status: 'SENT', lastError: null },
    ]);
    const service = new NotificationBroadcastService(prisma);
    vi.spyOn(service as any, 'refreshStatus').mockResolvedValue(undefined);
    vi.spyOn(service, 'get').mockResolvedValue({ id: campaign.id, failedCount: 2 } as never);

    await service.retry(campaign.id);

    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { broadcastId: campaign.id, id: { in: ['in-app-safe', 'email-safe'] }, status: 'FAILED' },
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: null }),
    }));
    expect(prisma.notification.findMany).toHaveBeenCalledOnce();
  });

  it('does not recover stale email claims after dispatch started or for legacy claims without proof', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.findMany.mockResolvedValueOnce([
      { id: 'in-app', broadcastId: campaign.id, channel: 'IN_APP', lastErrorCode: 'BROADCAST_CLAIMED' },
      { id: 'email-before-send', broadcastId: campaign.id, channel: 'EMAIL', lastErrorCode: 'BROADCAST_CLAIMED' },
      { id: 'email-dispatched', broadcastId: campaign.id, channel: 'EMAIL', lastErrorCode: 'BROADCAST_EMAIL_DISPATCH_STARTED' },
      { id: 'email-legacy', broadcastId: campaign.id, channel: 'EMAIL', lastErrorCode: null },
    ] as never);
    const service = new NotificationBroadcastService(prisma);
    vi.spyOn(service as any, 'refreshStatus').mockResolvedValue(undefined);

    await (service as any).recoverStaleClaims();

    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { in: ['in-app'] }, status: 'PROCESSING' }),
      data: expect.objectContaining({ status: 'PENDING' }),
    }));
    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { in: ['email-before-send'] }, status: 'PROCESSING', lastErrorCode: 'BROADCAST_CLAIMED' }),
      data: expect.objectContaining({ status: 'PENDING' }),
    }));
    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { in: ['email-dispatched', 'email-legacy'] }, status: 'PROCESSING' }),
      data: expect.objectContaining({ status: 'FAILED', lastErrorCode: 'EMAIL_DELIVERY_UNCERTAIN' }),
    }));
  });

  it('waits for the active delivery batch before module shutdown completes', async () => {
    const service = new NotificationBroadcastService(makePrisma(true));
    let resume!: () => void;
    const blocked = new Promise<void>((resolve) => { resume = resolve; });
    vi.spyOn(service as any, 'recoverStaleClaims').mockReturnValue(blocked);

    const batch = service.processNextBatch();
    let shutdownComplete = false;
    const shutdown = Promise.resolve(service.onModuleDestroy()).then(() => { shutdownComplete = true; });
    await Promise.resolve();
    const completedBeforeBatch = shutdownComplete;
    resume();
    await Promise.all([batch, shutdown]);

    expect(completedBeforeBatch).toBe(false);
    expect(shutdownComplete).toBe(true);
  });

  it('stops claiming new broadcasts immediately while allowing its active batch to finish', async () => {
    const service = new NotificationBroadcastService(makePrisma(true));
    let completeBatch!: () => void;
    const active = new Promise<void>((resolve) => { completeBatch = resolve; });
    const recovery = vi.spyOn(service as any, 'recoverStaleClaims').mockReturnValue(active);
    const batch = service.processNextBatch();
    service.stopAcceptingWork();
    await service.processNextBatch();
    expect(recovery).toHaveBeenCalledOnce();
    let finished = false;
    const draining = service.drain().then(() => { finished = true; });
    await Promise.resolve();
    expect(finished).toBe(false);
    completeBatch();
    await Promise.all([batch, draining]);
    expect(finished).toBe(true);
  });

  it.each(['stale', 'pending'])('does not claim a new batch if drain starts during %s discovery', async (stage) => {
    const prisma = makePrisma(true);
    const service = new NotificationBroadcastService(prisma);
    let resume!: (value: any) => void;
    const discovered = new Promise<any>((resolve) => { resume = resolve; });
    if (stage === 'stale') vi.spyOn(service as any, 'recoverStaleClaims').mockReturnValue(discovered);
    else {
      vi.spyOn(service as any, 'recoverStaleClaims').mockResolvedValue(undefined);
      prisma.notificationBroadcastRecipient.findMany.mockReturnValue(discovered);
    }
    const batch = service.processNextBatch();
    if (stage === 'pending') await vi.waitFor(() => expect(prisma.notificationBroadcastRecipient.findMany).toHaveBeenCalled());
    service.stopAcceptingWork();
    resume([{ id: 'new-recipient', broadcastId: campaign.id }]);
    await batch;
    if (stage === 'stale') expect(prisma.notificationBroadcastRecipient.findMany).not.toHaveBeenCalled();
    expect(prisma.notificationBroadcastRecipient.updateMany.mock.calls.filter(([input]: any[]) => input.data.status === 'PROCESSING')).toHaveLength(0);
    expect(prisma.tx.notification.createMany).not.toHaveBeenCalled();
  });

  it('creates both IN_APP and EMAIL recipient rows when channel is BOTH and rejects channel mismatch replay', async () => {
    const prisma = makePrisma();
    prisma.tx.notificationBroadcast.create.mockImplementation(async ({ data }: any) => {
      const created = { ...campaign, channel: data.channel };
      prisma.notificationBroadcast.findUnique.mockResolvedValue(created);
      return created;
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, message: 'OK', data: { userIds: [learnerId] }, trace_id: 'trace-broadcast',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new NotificationBroadcastService(prisma);

    const created = await service.create({ ...command, channel: 'BOTH' }, adminId, 'trace-broadcast');

    expect(created.channel).toBe('BOTH');
    expect(prisma.tx.notificationBroadcastRecipient.createMany).toHaveBeenCalledWith({
      data: [
        { broadcastId: command.commandId, userId: learnerId, channel: 'IN_APP' },
        { broadcastId: command.commandId, userId: learnerId, channel: 'EMAIL' },
      ],
      skipDuplicates: true,
    });
    await expect(service.create({ ...command, channel: 'IN_APP' }, adminId, 'trace-broadcast'))
      .rejects.toThrow('BROADCAST_COMMAND_CONFLICT');
  });

  it('delivers EMAIL broadcast recipients via DEV_SINK as MOCKED notifications without calling Resend', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcast.findUnique.mockResolvedValue({ ...campaign, channel: 'EMAIL' });
    prisma.notificationBroadcastRecipient.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'recipient-email-1', broadcastId: campaign.id }])
      .mockResolvedValueOnce([{
        id: 'recipient-email-1', broadcastId: campaign.id, userId: learnerId, channel: 'EMAIL', attemptCount: 1,
      }]);
    prisma.notificationBroadcastRecipient.groupBy.mockResolvedValue([
      { broadcastId: campaign.id, channel: 'EMAIL', status: 'SENT', _count: { _all: 1 } },
    ]);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      success: true,
      code: 200,
      message: 'OK',
      data: { users: { [learnerId]: { name: 'Learner One', email: 'learner@example.test', role: 'LEARNER' } } },
      trace_id: 'trace-broadcast',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const emailDelivery = {
      sendAdminNotificationEmail: vi.fn().mockResolvedValue({
        deliveryMode: 'DEV_SINK',
        sinkRecordedAt: '2026-12-05T10:00:00.000Z',
        simulated: true,
      }),
    };
    const service = new NotificationBroadcastService(prisma, emailDelivery as never);

    await service.processNextBatch();

    expect(emailDelivery.sendAdminNotificationEmail).toHaveBeenCalledWith(
      'learner@example.test',
      `[NexEdu] ${campaign.title}`,
      expect.stringContaining(campaign.body),
      `admin-broadcast-email:${campaign.id}:${learnerId}`,
    );
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: `admin-broadcast-email:${campaign.id}:${learnerId}`, status: 'PENDING' },
      data: expect.objectContaining({
        status: 'MOCKED',
        metadata: expect.objectContaining({
          broadcastId: campaign.id,
          audience: campaign.audience,
          deliveryMode: 'DEV_SINK',
          sinkRecordedAt: '2026-12-05T10:00:00.000Z',
        }),
      }),
    }));
    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'recipient-email-1', status: 'PROCESSING' }),
      data: expect.objectContaining({ status: 'SENT' }),
    }));
  });

  it('reports truthful persistedCount, emailSinkCount, and readCount on broadcast DTO', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcast.findUnique.mockResolvedValue({ ...campaign, channel: 'BOTH', recipientCount: 3 });
    prisma.notificationBroadcastRecipient.groupBy.mockResolvedValue([
      { broadcastId: campaign.id, channel: 'IN_APP', status: 'SENT', _count: { _all: 3 } },
      { broadcastId: campaign.id, channel: 'EMAIL', status: 'SENT', _count: { _all: 2 } },
      { broadcastId: campaign.id, channel: 'EMAIL', status: 'FAILED', _count: { _all: 1 } },
    ]);
    prisma.notification.groupBy
      .mockResolvedValueOnce([
        { sourceResourceId: campaign.id, channel: 'IN_APP', status: 'SENT', _count: { _all: 3 } },
        { sourceResourceId: campaign.id, channel: 'EMAIL', status: 'MOCKED', _count: { _all: 2 } },
      ])
      .mockResolvedValueOnce([
        { sourceResourceId: campaign.id, _count: { _all: 1 } },
      ]);
    const service = new NotificationBroadcastService(prisma);

    const dto = await service.get(campaign.id);

    expect(dto).toMatchObject({
      channel: 'BOTH',
      recipientCount: 3,
      persistedCount: 3,
      emailSinkCount: 2,
      emailSentCount: 0,
      readCount: 1,
      failedCount: 1,
    });
  });

  it('marks EMAIL Notification row FAILED when email delivery fails and schedules recipient retry', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcast.findUnique.mockResolvedValue({ ...campaign, channel: 'EMAIL' });
    prisma.notificationBroadcastRecipient.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'recipient-email-1', broadcastId: campaign.id }])
      .mockResolvedValueOnce([{
        id: 'recipient-email-1', broadcastId: campaign.id, userId: learnerId, channel: 'EMAIL', attemptCount: 1,
      }]);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      success: true,
      code: 200,
      message: 'OK',
      data: { users: { [learnerId]: { name: 'Learner One', email: 'learner@example.test', role: 'LEARNER' } } },
      trace_id: 'trace-broadcast',
    }), { status: 200, headers: { 'content-type': 'application/json' } })));
    const emailDelivery = {
      sendAdminNotificationEmail: vi.fn().mockRejectedValue(new EmailDeliveryError('EMAIL_DELIVERY_RETRYABLE')),
    };
    const service = new NotificationBroadcastService(prisma, emailDelivery as never);

    await service.processNextBatch();

    expect(prisma.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: `admin-broadcast-email:${campaign.id}:${learnerId}`, status: 'PENDING' },
      data: expect.objectContaining({
        status: 'FAILED',
      }),
    }));
    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { in: ['recipient-email-1'] }, status: 'PROCESSING' }),
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: 'BROADCAST_EMAIL_DELIVERY_FAILED' }),
    }));
  });

  it.each(['PENDING', 'SENT', 'MOCKED'])('honors the manual retry result %s without dispatching again', async status => {
    const prisma = makePrisma(true);
    prisma.notification.createMany.mockResolvedValue({ count: 0 });
    prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    prisma.notification.findUnique.mockResolvedValue({
      status, sentAt: status === 'SENT' ? new Date() : null,
      metadata: status === 'MOCKED' ? { deliveryMode: 'DEV_SINK', sinkRecordedAt: new Date().toISOString() }
        : { deliveryMode: 'RESEND', messageId: 'accepted' },
    });
    const email = { sendAdminNotificationEmail: vi.fn() };
    const service = new NotificationBroadcastService(prisma, email as never);
    vi.spyOn(service as any, 'fetchRecipientContacts').mockResolvedValue({
      ok: true, contacts: new Map([[learnerId, { email: 'fixture@example.test' }]]),
    });
    await (service as any).deliverEmailBatch(campaign, [{ id: 'recipient', userId: learnerId, attemptCount: 2 }], 'token');
    expect(email.sendAdminNotificationEmail).not.toHaveBeenCalled();
    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: status === 'PENDING' ? 'FAILED' : 'SENT' }),
    }));
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'FAILED', lastError: { in: expect.not.arrayContaining(['EMAIL_DELIVERY_UNCERTAIN']) } }),
    }));
  });

  it.each(['malformed receipt', 'receipt write failure'])('keeps broadcast recipient terminal after %s', async (failure) => {
    const prisma = makePrisma(true);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      success: true,
      code: 200,
      message: 'OK',
      data: { users: { [learnerId]: { name: 'Learner One', email: 'learner@example.test', role: 'LEARNER' } } },
      trace_id: 'trace-broadcast',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const emailDelivery = {
      sendAdminNotificationEmail: vi.fn().mockResolvedValue(failure === 'malformed receipt'
        ? { deliveryMode: 'RESEND', messageId: '', simulated: false }
        : { deliveryMode: 'RESEND', messageId: 'message-42', simulated: false }),
    };
    if (failure === 'receipt write failure') prisma.notification.updateMany.mockRejectedValueOnce(new Error('receipt write acknowledgement lost'));
    const service = new NotificationBroadcastService(prisma, emailDelivery as never);

    await (service as any).deliverEmailBatch(
      { ...campaign, channel: 'EMAIL' },
      [{ id: 'recipient-email-uncertain', userId: learnerId, attemptCount: 1 }],
      'claim-email-1',
    );

    const recipientUpdate = prisma.notificationBroadcastRecipient.updateMany.mock.calls.at(-1)?.[0] as any;
    expect(recipientUpdate).toMatchObject({
      where: { id: 'recipient-email-uncertain', status: 'PROCESSING', claimToken: 'claim-email-1' },
      data: { status: 'FAILED', lastErrorCode: 'EMAIL_DELIVERY_UNCERTAIN' },
    });
    expect(recipientUpdate.data.status).not.toBe('PENDING');
    expect(prisma.notification.updateMany).toHaveBeenCalledOnce();
  });
});
