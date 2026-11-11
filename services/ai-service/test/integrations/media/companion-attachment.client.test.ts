import { afterEach, describe, expect, it, vi } from 'vitest';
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
    vi.stubEnv('MEDIA_SERVICE_URL', 'http://localhost:3004');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, data: { attachmentId: 'attachment-1' } }), { status: 200 })));

    await expect(new CompanionAttachmentClient().initialize('owner-1', 'conversation-1', 'request-1', 'hash-1',
      { filename: 'notes.png', mimeType: 'image/png', size: 10 }, 'trace-1')).resolves.toEqual({ attachmentId: 'attachment-1' });

    expect(common.callDependency).toHaveBeenCalledWith(expect.objectContaining({ dependency: 'media', capability: 'internal-json', operation: 'UNSAFE_WRITE' }));
    expect(fetch).toHaveBeenCalledOnce();
  });
});
