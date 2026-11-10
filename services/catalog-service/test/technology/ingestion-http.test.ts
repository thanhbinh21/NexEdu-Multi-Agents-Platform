import { afterEach, describe, expect, it, vi } from 'vitest';
import { TechnologyIngestionService } from '../../src/modules/technology/technology-ingestion.service.js';

describe('Technology source HTTP fetch bounds and validators', () => {
  const service = new TechnologyIngestionService({} as never);

  afterEach(() => vi.unstubAllGlobals());

  it('sends stored conditional validators and returns validator headers from HTTP 304', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, {
      status: 304,
      headers: { etag: 'etag-2', 'last-modified': 'Wed, 07 Oct 2026 11:00:00 GMT' },
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await (service as any).fetchAllowed('https://api.github.com/repos/org/repo/releases', {
      _feedValidators: { etag: 'etag-1', lastModified: 'Tue, 06 Oct 2026 10:00:00 GMT' },
    });

    expect(fetchMock).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({
      headers: expect.objectContaining({
        'if-none-match': 'etag-1',
        'if-modified-since': 'Tue, 06 Oct 2026 10:00:00 GMT',
      }),
    }));
    expect(result).toMatchObject({
      body: '', notModified: true, etag: 'etag-2', lastModified: 'Wed, 07 Oct 2026 11:00:00 GMT',
    });
  });

  it('rejects response bodies over the source byte limit', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x'.repeat(2 * 1024 * 1024 + 1))));

    await expect((service as any).fetchAllowed('https://api.github.com/repos/org/repo/releases', {}))
      .rejects.toThrow('Source response exceeds 2097152 bytes');
  });
});
