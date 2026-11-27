import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompanionAttachmentAuthorizationService } from '../../src/media/companion-attachment-authorization.service.js';
import { CompanionAttachmentError } from '../../src/media/companion-attachment.service.js';

describe('CompanionAttachmentAuthorizationService', () => {
  const oldUrl = process.env.LEARNING_SERVICE_URL;
  const oldSecret = process.env.INTERNAL_SERVICE_SECRET;
  const service = new CompanionAttachmentAuthorizationService();

  beforeEach(() => {
    process.env.LEARNING_SERVICE_URL = 'http://learning.test';
    process.env.INTERNAL_SERVICE_SECRET = 'local-test-secret';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    if (oldUrl === undefined) delete process.env.LEARNING_SERVICE_URL;
    else process.env.LEARNING_SERVICE_URL = oldUrl;
    if (oldSecret === undefined) delete process.env.INTERNAL_SERVICE_SECRET;
    else process.env.INTERNAL_SERVICE_SECRET = oldSecret;
  });

  it('forwards the exact owner binding to Learning with Media service identity', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: { allowed: true, expiresAt: '2026-10-27T00:00:00.000Z', policyVersion: 'image-v1' },
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await service.authorize({
      ownerId: 'owner-1', conversationId: '00000000-0000-4000-8000-000000000100', requestId: '00000000-0000-4000-8000-000000000101', operation: 'INIT',
    });
    expect(result.expiresAt?.toISOString()).toBe('2026-10-27T00:00:00.000Z');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://learning.test/internal/learning-companion/attachment-authorization');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({ ownerId: 'owner-1', operation: 'INIT' });
    expect(Object.fromEntries(new Headers(fetchMock.mock.calls[0]?.[1]?.headers))).toMatchObject({ 'x-internal-call': 'platform-media' });
  });

  it('fails closed when authorization headers arrive but the body stalls past the deadline', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({ start() {} }))));
    const pending = service.authorize({ ownerId: 'owner-1', conversationId: 'conversation-1', operation: 'READ' });
    const result = pending.catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(5_001);
    expect(await result).toMatchObject({ code: 'AUTHORIZATION_UNAVAILABLE', statusCode: 503 });
  });

  it('fails closed when Learning denies or cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, data: { allowed: false } }), { status: 200 }))
      .mockRejectedValueOnce(new Error('network unavailable')));
    const request = { ownerId: 'owner-1', conversationId: '00000000-0000-4000-8000-000000000100', attachmentId: '00000000-0000-4000-8000-000000000101', operation: 'READ' as const };
    await expect(service.authorize(request)).rejects.toMatchObject<Partial<CompanionAttachmentError>>({ code: 'NOT_AUTHORIZED', statusCode: 403 });
    await expect(service.authorize(request)).rejects.toMatchObject<Partial<CompanionAttachmentError>>({ code: 'AUTHORIZATION_UNAVAILABLE', statusCode: 503 });
  });
});
