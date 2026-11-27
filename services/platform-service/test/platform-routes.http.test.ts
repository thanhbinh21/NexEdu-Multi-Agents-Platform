import { AddressInfo } from 'node:net';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AdminGuard, AuthGuard, DrainTracker, InternalGuard, RolesGuard, internalHeaders } from '@lms/nestjs-common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HealthController, PlatformHealthController } from '../src/health/health.controller.js';
import { CompanionAttachmentAuthorizationService } from '../src/media/companion-attachment-authorization.service.js';
import { CompanionAttachmentController } from '../src/media/companion-attachment.controller.js';
import { CompanionAttachmentService } from '../src/media/companion-attachment.service.js';
import { CourseAttachmentAuthorizationService } from '../src/media/course-attachment-authorization.service.js';
import { MediaController } from '../src/media/media.controller.js';
import { MediaService } from '../src/media/media.service.js';
import { PrivateDeliveryService } from '../src/media/private-delivery.service.js';
import { StorageService } from '../src/storage/storage.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { AuthSecurityEmailService } from '../src/notification/auth-security-email.service.js';
import { EmailDeliveryService } from '../src/notification/email-delivery.service.js';
import { NotificationBroadcastService } from '../src/notification/notification-broadcast.service.js';
import { NotificationEventsService } from '../src/notification/notification-events.service.js';
import { NotificationController } from '../src/notification/notification.controller.js';
import { NotificationService } from '../src/notification/notification.service.js';

const ids = {
  media: '11111111-1111-4111-8111-111111111111',
  attachment: '22222222-2222-4222-8222-222222222222',
  conversation: '33333333-3333-4333-8333-333333333333',
};
const media = {
  getReadiness: vi.fn().mockResolvedValue([{ id: ids.media, ready: true }]),
  checkDatabase: vi.fn(),
};
const storage = { getProvider: vi.fn().mockReturnValue({}) };
const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]) };
const eventWorker = { verifyDeadLetter: vi.fn().mockResolvedValue({ verified: true }), isReady: vi.fn().mockReturnValue(true) };
const broadcastWorker = { isReady: vi.fn().mockReturnValue(true) };
const attachments = { getAttachmentView: vi.fn().mockResolvedValue({ id: ids.attachment, status: 'UPLOADED' }) };
const attachmentAuthorization = { authorize: vi.fn().mockResolvedValue({ expiresAt: new Date(Date.now() + 60_000) }) };

@Module({
  controllers: [HealthController, PlatformHealthController, MediaController, CompanionAttachmentController, NotificationController],
  providers: [
    { provide: PrismaService, useValue: prisma },
    { provide: StorageService, useValue: storage },
    { provide: CourseAttachmentAuthorizationService, useValue: {} },
    { provide: MediaService, useValue: media },
    { provide: PrivateDeliveryService, useValue: {} },
    { provide: CompanionAttachmentService, useValue: attachments },
    { provide: CompanionAttachmentAuthorizationService, useValue: attachmentAuthorization },
    { provide: NotificationService, useValue: {} },
    { provide: AuthSecurityEmailService, useValue: {} },
    { provide: EmailDeliveryService, useValue: {} },
    { provide: NotificationEventsService, useValue: eventWorker },
    { provide: NotificationBroadcastService, useValue: broadcastWorker },
    { provide: DrainTracker, useValue: new DrainTracker() },
    InternalGuard,
    { provide: AuthGuard, useValue: { canActivate: () => true } },
    { provide: AdminGuard, useValue: { canActivate: () => true } },
    { provide: RolesGuard, useValue: { canActivate: () => true } },
  ],
})
class PlatformRouteContractModule {}

describe('Platform HTTP route and InternalGuard contract (owner dependencies mocked)', () => {
  let app: Awaited<ReturnType<typeof NestFactory.create>>;
  let baseUrl: string;
  const previousEnv = new Map<string, string | undefined>();

  beforeAll(async () => {
    for (const [key, value] of Object.entries({
      INTERNAL_SERVICE_SECRET: 'platform-contract-test-secret',
      INTERNAL_SERVICE_CALLERS: 'auth-service,learning-service,payment-service',
      INTERNAL_REQUIRE_SCOPED_TOKEN: 'true',
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://contract:contract@localhost:5432/platform',
      AUTH_EMAIL_MODE: 'mock',
      PLATFORM_NOTIFICATION_EVENTS_ENABLED: 'false',
    })) {
      previousEnv.set(key, process.env[key]);
      process.env[key] = value;
    }
    previousEnv.set('INTERNAL_SERVICE_SCOPES', process.env.INTERNAL_SERVICE_SCOPES);
    delete process.env.INTERNAL_SERVICE_SCOPES;
    app = await NestFactory.create(PlatformRouteContractModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await app?.close();
    for (const [key, value] of previousEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('serves the preserved Media and Notification health paths under their namespaces', async () => {
    const [mediaResponse, notificationResponse, oldPathResponse] = await Promise.all([
      fetch(`${baseUrl}/media/health`),
      fetch(`${baseUrl}/notification/health`),
      fetch(`${baseUrl}/health`),
    ]);
    expect(mediaResponse.status).toBe(200);
    expect(await mediaResponse.json()).toMatchObject({ data: { service: 'media-service' } });
    expect(notificationResponse.status).toBe(200);
    expect(await notificationResponse.json()).toMatchObject({ data: { service: 'notification-service' } });
    expect(oldPathResponse.status).toBe(404);
  });

  it('exposes Compose readiness globally and keeps Media and Notification probes isolated', async () => {
    const [globalReady, mediaReady, notificationReady] = await Promise.all([
      fetch(`${baseUrl}/readyz`),
      fetch(`${baseUrl}/media/readyz`),
      fetch(`${baseUrl}/notification/readyz`),
    ]);
    expect(globalReady.status).toBe(200);
    expect(await globalReady.json()).toMatchObject({ data: { service: 'platform-service', ready: true } });
    expect(mediaReady.status).toBe(200);
    expect(notificationReady.status).toBe(200);

    storage.getProvider.mockImplementationOnce(() => { throw new Error('media adapter unavailable'); });
    expect((await fetch(`${baseUrl}/media/readyz`)).status).toBe(503);
    expect((await fetch(`${baseUrl}/notification/readyz`)).status).toBe(200);

    eventWorker.isReady.mockReturnValueOnce(false);
    expect((await fetch(`${baseUrl}/notification/readyz`)).status).toBe(503);
    expect((await fetch(`${baseUrl}/media/readyz`)).status).toBe(200);
  });

  it('accepts a scoped Auth caller on the namespaced Media readiness endpoint', async () => {
    const response = await fetch(`${baseUrl}/internal/media/media-assets/readiness`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...internalHeaders('auth-service', 'media-ready-test') },
      body: JSON.stringify({ mediaAssetIds: [ids.media] }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: [{ id: ids.media, ready: true }] });
    expect(media.getReadiness).toHaveBeenCalledWith([ids.media]);
  });

  it('requires the Notification recovery scope for the namespaced DLQ endpoint', async () => {
    const payload = { consumerId: 'notification-service.events.v1', topic: 'nexedu.enrollment.created.v1', eventId: 'event-1' };
    const allowed = await fetch(`${baseUrl}/internal/notification/dlq/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...internalHeaders('learning-service', 'dlq-verify-test') },
      body: JSON.stringify(payload),
    });
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toMatchObject({ data: { verified: true } });
    expect(eventWorker.verifyDeadLetter).toHaveBeenCalledWith(payload.topic, payload.eventId);

    const denied = await fetch(`${baseUrl}/internal/notification/dlq/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...internalHeaders('payment-service', 'dlq-verify-denied') },
      body: JSON.stringify(payload),
    });
    expect(denied.status).toBe(403);
    expect(eventWorker.verifyDeadLetter).toHaveBeenCalledOnce();
  });

  it('keeps companion attachment operations under the Media namespace and scope', async () => {
    const query = new URLSearchParams({ ownerId: 'owner-1', conversationId: ids.conversation });
    const response = await fetch(`${baseUrl}/internal/media/companion-attachments/${ids.attachment}?${query}`, {
      headers: internalHeaders('learning-service', 'companion-route-test'),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { id: ids.attachment } });
    expect(attachmentAuthorization.authorize).toHaveBeenCalledWith({
      ownerId: 'owner-1', conversationId: ids.conversation, attachmentId: ids.attachment, operation: 'READ',
    });
  });
});
