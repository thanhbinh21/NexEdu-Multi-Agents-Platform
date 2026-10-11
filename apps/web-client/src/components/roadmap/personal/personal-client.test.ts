import { afterEach, describe, expect, it, vi } from 'vitest';
import { personalApi } from './personal-client';

afterEach(() => vi.unstubAllGlobals());

describe('personal API response normalization', () => {
  it('marks malformed successful responses as uncertain so callers keep the command for an exact retry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>proxy error</html>', { status: 200 })));
    const result = await personalApi('/api/my-roadmaps', { method: 'POST', body: '{"commandId":"stable"}' }, 'actor-a');
    expect(result.success).toBe(false);
    expect(result.code).toBeGreaterThanOrEqual(500);
  });
});
