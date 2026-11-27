import { afterEach, describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import * as common from '@lms/nestjs-common';
import { CompanionAttachmentClient } from '../../../src/integrations/media/companion-attachment.client.js';

vi.mock('@lms/nestjs-common', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@lms/nestjs-common')>();
  return { ...actual, callDependency: vi.fn(actual.callDependency) };
});

describe('CompanionAttachmentClient JSON dependency policy', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('bounds internal media writes and classifies them as unsafe writes', async () => {
    vi.stubEnv('PLATFORM_SERVICE_URL', 'http://localhost:3004');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, data: { attachmentId: 'attachment-1' } }), { status: 200 })));

    await expect(new CompanionAttachmentClient().initialize('owner-1', 'conversation-1', 'request-1', 'hash-1',
      { filename: 'notes.png', mimeType: 'image/png', size: 10 }, 'trace-1')).resolves.toEqual({ attachmentId: 'attachment-1' });

    expect(common.callDependency).toHaveBeenCalledWith(expect.objectContaining({ dependency: 'media', capability: 'internal-json', operation: 'UNSAFE_WRITE' }));
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each(['upload', 'content'] as const)('rejects media %s redirects before forwarding internal credentials', async (operation) => {
    vi.stubEnv('PLATFORM_SERVICE_URL', 'http://localhost:3004');
    const fetchMock = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/private' } }));
    vi.stubGlobal('fetch', fetchMock);
    const client = new CompanionAttachmentClient();

    if (operation === 'upload') {
      await expect(client.upload('owner-1', 'conversation-1', 'attachment-1', Readable.from([Buffer.from('x')]),
        'trace-1', new AbortController().signal, 1)).rejects.toBeDefined();
    } else {
      await expect(client.content('owner-1', 'conversation-1', 'attachment-1', 'READ', 'trace-1')).rejects.toBeDefined();
    }

    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ redirect: 'error' }));
  });
});
