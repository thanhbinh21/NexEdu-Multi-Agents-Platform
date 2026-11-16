import { describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import { CompanionAttachmentAuthorizationController, CompanionController } from '../../src/modules/agent-owner/companion/companion.controller.js';
import { CompanionAttachmentClient } from '../../src/modules/agent-owner/clients/companion-attachment.client.js';
import { PersonalRoadmapError } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';

function harness(userRole = 'learner') {
  const companion = {
    capabilities: vi.fn().mockResolvedValue({ enabled: false, mode: 'OFF' }),
    createConversation: vi.fn().mockResolvedValue({ conversationId: '00000000-0000-4000-8000-000000000001', revision: 1 }),
    listConversations: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
    prepareRoadmapAction: vi.fn().mockResolvedValue({
      conversationId: '00000000-0000-4000-8000-000000000001',
      turnId: '00000000-0000-4000-8000-000000000002',
      taskId: '00000000-0000-4000-8000-000000000003',
      revision: 2,
    }),
  } as never;
  const controller = new CompanionController(companion);
  const req = { user: { userId: 'student-1', userRole }, headers: { 'x-trace-id': 'trace-companion-test' } } as never;
  let status = 0;
  let body: unknown;
  const res = { status(code: number) { status = code; return this; }, json(value: unknown) { body = value; return value; } } as never;
  return { companion: companion as {
    capabilities: ReturnType<typeof vi.fn>;
    createConversation: ReturnType<typeof vi.fn>;
    listConversations: ReturnType<typeof vi.fn>;
    prepareRoadmapAction: ReturnType<typeof vi.fn>;
  }, controller, req, res, read: () => ({ status, body }) };
}

describe('Learning Companion controller contract', () => {
  it('returns the standard response envelope and forwards the gateway actor', async () => {
    const { companion, controller, req, res, read } = harness();
    const result = await controller.capabilities(req, res);

    expect(result).toMatchObject({ success: true, code: 200, trace_id: 'trace-companion-test', data: { enabled: false } });
    expect(read().status).toBe(200);
    expect(companion.capabilities).toHaveBeenCalledWith({ userId: 'student-1', userRole: 'learner', traceId: 'trace-companion-test' });
  });

  it('validates consent input before persistence and rejects oversized bodies', async () => {
    const first = harness();
    await first.controller.createConversation(first.req, first.res, {
      requestId: '00000000-0000-4000-8000-000000000002',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
    });
    expect(first.read().status).toBe(201);
    expect(first.companion.createConversation).toHaveBeenCalledOnce();

    const invalid = harness();
    await invalid.controller.createConversation(invalid.req, invalid.res, { requestId: 'invalid', consent: {} });
    expect(invalid.read()).toMatchObject({ status: 400, body: { success: false, data: { reason: 'INVALID_INPUT' } } });
    expect(invalid.companion.createConversation).not.toHaveBeenCalled();

    const oversized = harness();
    await oversized.controller.createConversation(oversized.req, oversized.res, { extra: 'x'.repeat(16 * 1024) });
    expect(oversized.read()).toMatchObject({ status: 413, body: { success: false, data: { reason: 'INVALID_INPUT' } } });
    expect(oversized.companion.createConversation).not.toHaveBeenCalled();
  });

  it('does not allow non-learners to call the learner API', async () => {
    const { companion, controller, req, res, read } = harness('instructor');
    await controller.capabilities(req, res);
    expect(read()).toMatchObject({ status: 403, body: { success: false, data: { reason: 'OUTSIDE_SCOPE' } } });
    expect(companion.capabilities).not.toHaveBeenCalled();
  });

  it('delegates listConversations with cursor and limit', async () => {
    const { companion, controller, req, res, read } = harness();
    await controller.listConversations('cursor-123', '10', req, res);

    expect(read().status).toBe(200);
    expect(companion.listConversations).toHaveBeenCalledWith(
      { userId: 'student-1', userRole: 'learner', traceId: 'trace-companion-test' },
      'cursor-123',
      '10',
    );
  });

  it('validates and executes prepareRoadmapAction returning 202 accepted', async () => {
    const { companion, controller, req, res, read } = harness();
    const conversationId = '00000000-0000-4000-8000-000000000001';
    await controller.prepareRoadmapAction(conversationId, req, res, {
      requestId: '00000000-0000-4000-8000-000000000002',
      expectedRevision: 1,
      goal: 'Lộ trình Backend Java',
      operatorConsent: {
        termsVersion: 'terms-v1',
        profileVersion: 'profile-v1',
        accepted: true,
      },
    });

    expect(read().status).toBe(202);
    expect(companion.prepareRoadmapAction).toHaveBeenCalledWith(
      { userId: 'student-1', userRole: 'learner', traceId: 'trace-companion-test' },
      conversationId,
      expect.objectContaining({
        requestId: '00000000-0000-4000-8000-000000000002',
        expectedRevision: 1,
        goal: 'Lộ trình Backend Java',
      }),
    );
  });
});

it('rejects client source text at the local context boundary', async () => {
  const {controller, req, res, read} = harness();
  await controller.resolveContexts(req, res, {refs: [{kind: 'ITEM', id: 'item.test'}], text: 'private'});
  expect(read().status).toBe(400);
});

it('preserves context resolver status and safe reason', async () => {
  const {CompanionContextError} = await import('../../src/modules/agent-owner/companion/companion-context.js');
  const {controller, req, res, read} = harness();
  (controller.companion as any).resolveContexts = vi.fn().mockRejectedValue(new CompanionContextError('INVALID_INPUT', 400));
  await controller.resolveContexts(req, res, {refs: [{kind: 'ITEM', id: 'item.test'}, {kind: 'ITEM', id: 'item.test'}]});
  expect(read().status).toBe(400);
  expect(read().body).toMatchObject({data: {reason: 'INVALID_INPUT'}});
});

it('authorizes only the trusted Media caller with a strict attachment operation', async () => {
  const companion = { authorizeAttachment: vi.fn().mockResolvedValue({ allowed: true, expiresAt: '2026-10-27T00:00:00.000Z' }) };
  const controller = new CompanionAttachmentAuthorizationController(companion as never);
  let status = 0;
  let body: any;
  const res = { status(code: number) { status = code; return this; }, json(value: unknown) { body = value; return value; } } as never;
  const req = { internalCaller: 'media-service', headers: { 'x-trace-id': 'trace-media-auth' } } as never;
  const input = { ownerId: '00000000-0000-4000-8000-000000000001', conversationId: '00000000-0000-4000-8000-000000000002', operation: 'READ', attachmentId: '00000000-0000-4000-8000-000000000003' };
  await controller.authorizeAttachment(req, res, input);
  expect(status).toBe(200);
  expect(body).toMatchObject({ success: true, data: { allowed: true }, trace_id: 'trace-media-auth' });
  expect(companion.authorizeAttachment).toHaveBeenCalledWith(input);

  (req as any).internalCaller = 'web-client';
  await controller.authorizeAttachment(req, res, input);
  expect(status).toBe(403);
  expect(companion.authorizeAttachment).toHaveBeenCalledOnce();
});

it('does not revoke an attachment when a concurrent upload reports UPLOAD_IN_PROGRESS', async () => {
  const { controller, req, res, companion } = harness();
  const attachmentId = '00000000-0000-4000-8000-000000000003';
  (companion as any).uploadAttachment = vi.fn().mockRejectedValue(new PersonalRoadmapError('UPLOAD_IN_PROGRESS', 409, 'UPLOAD_IN_PROGRESS'));
  (companion as any).revokeAttachment = vi.fn().mockResolvedValue(undefined);
  const request = Object.assign(Readable.from([]), {
    user: { userId: 'student-1', userRole: 'learner' },
    headers: { 'x-trace-id': 'trace-companion-test', 'content-type': 'application/octet-stream', 'content-length': '3' },
    aborted: false,
  });

  await controller.uploadAttachment('00000000-0000-4000-8000-000000000002', attachmentId, request as never, res);

  expect((companion as any).revokeAttachment).not.toHaveBeenCalled();
});

it('sends only the strict Media allocation contract when the caller supplies image consent', async () => {
  const previousFetch = globalThis.fetch;
  let forwarded: unknown;
  globalThis.fetch = vi.fn(async (_url, init) => {
    forwarded = JSON.parse(String(init?.body));
    return Response.json({ success: true, code: 201, data: {} }, { status: 201 });
  }) as typeof fetch;
  try {
    const request = { requestId: 'request', filename: 'code.png', mimeType: 'image/png' as const, size: 1024,
      consent: { accepted: true as const, termsVersion: 'image-terms', profileVersion: 'image-profile' } };
    await new CompanionAttachmentClient().initialize('owner', 'conversation', request.requestId, 'a'.repeat(64), request, 'trace');
    expect(forwarded).toEqual({ ownerId: 'owner', conversationId: 'conversation', requestId: 'request',
      requestHash: 'a'.repeat(64), filename: 'code.png', mimeType: 'image/png', size: 1024 });
  } finally { globalThis.fetch = previousFetch; }
});

it('forwards attachment streams with abort and the five MiB byte ceiling', async () => {
  const previousFetch = globalThis.fetch;
  let forwardedBytes = 0;
  let init: RequestInit | undefined;
  globalThis.fetch = vi.fn(async (_url: string | URL | Request, requestInit?: RequestInit) => {
    init = requestInit;
    for await (const chunk of requestInit!.body as any) forwardedBytes += chunk.length;
    return new Response(null, { status: 200 });
  }) as typeof fetch;
  const client = new CompanionAttachmentClient();
  const signal = new AbortController().signal;
  try {
    await client.upload('owner', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003',
      Readable.from([Buffer.from('image bytes')]), 'trace-upload', signal, Buffer.byteLength('image bytes'));
    expect(Buffer.isBuffer(init?.body)).toBe(false);
    expect(forwardedBytes).toBe(Buffer.byteLength('image bytes'));

    forwardedBytes = 0;
    await expect(client.upload('owner', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003',
      Readable.from([Buffer.alloc(5 * 1024 * 1024), Buffer.alloc(1)]), 'trace-upload', signal)).rejects.toBeDefined();
    expect(forwardedBytes).toBeLessThanOrEqual(5 * 1024 * 1024);

    await expect(client.upload('owner', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003',
      Readable.from([Buffer.from('short')]), 'trace-upload', signal, 6)).rejects.toBeDefined();

    const abortController = new AbortController();
    globalThis.fetch = vi.fn((_url: string | URL | Request, requestInit?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init = requestInit;
      requestInit!.signal!.addEventListener('abort', () => reject(requestInit!.signal!.reason), { once: true });
    })) as typeof fetch;
    const source = new Readable({ read() { this.push(Buffer.from('partial')); } });
    const destroySource = vi.spyOn(source, 'destroy');
    const abortedUpload = client.upload('owner', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003',
      source, 'trace-upload', abortController.signal);
    await new Promise(resolve => setTimeout(resolve, 0));
    abortController.abort(new Error('browser disconnected'));
    await expect(abortedUpload).rejects.toThrow('browser disconnected');
    expect(init?.signal?.aborted).toBe(true);
    expect(destroySource).toHaveBeenCalled();
  } finally { globalThis.fetch = previousFetch; }
});

it('preserves Media UPLOAD_IN_PROGRESS as a retryable Learning error', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ success: false, code: 409,
    message: 'UPLOAD_IN_PROGRESS', data: null }), { status: 409, headers: { 'content-type': 'application/json' } })) as typeof fetch;
  try {
    const client = new CompanionAttachmentClient();
    await expect(client.upload('owner', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003',
      Readable.from([Buffer.from('image')]), 'trace-upload', new AbortController().signal, 5))
      .rejects.toMatchObject({ code: 'UPLOAD_IN_PROGRESS', statusCode: 409 });
  } finally { globalThis.fetch = previousFetch; }
});

it('rejects Media content when its declared digest does not match the received bytes', async () => {
  const previousFetch = globalThis.fetch;
  const bytes = Buffer.from('image bytes');
  const headers = { 'content-length': '11', 'content-type': 'image/png', 'x-content-sha256': '0'.repeat(64) };
  globalThis.fetch = vi.fn(async () => new Response(bytes, { status: 200, headers })) as typeof fetch;
  try {
    const client = new CompanionAttachmentClient();
    const read = () => client.content('owner', '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003', 'READ', 'trace-read');
    await expect(read()).rejects.toBeDefined();

    headers['x-content-sha256'] = createHash('sha256').update(bytes).digest('hex');
    await expect(read()).resolves.toMatchObject({ bytes, mimeType: 'image/png' });

    headers['content-length'] = '10';
    await expect(read()).rejects.toBeDefined();
    headers['content-length'] = '11';
    headers['content-type'] = 'text/plain';
    await expect(read()).rejects.toBeDefined();
  } finally { globalThis.fetch = previousFetch; }
});
