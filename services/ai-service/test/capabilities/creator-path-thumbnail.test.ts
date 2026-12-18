import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiGovernanceService } from '../../src/capabilities/ai-governance.service.js';
import { CreatorPathThumbnailService } from '../../src/capabilities/creator-path-thumbnail.service.js';

const transport = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('@lms/nestjs-common', async importOriginal => ({
  ...await importOriginal<typeof import('@lms/nestjs-common')>(), fetchBounded: transport.fetch,
}));

afterEach(() => { vi.unstubAllEnvs(); transport.fetch.mockReset(); });

describe('Creator Path thumbnail admission', () => {
  it.each(['development', 'production'])('uses confirmed Cloudflare without a Gemini image key in %s and reuses the settled image', async env => {
    vi.stubEnv('NODE_ENV', env);
    vi.stubEnv('AI_CREATOR_PATH_THUMBNAIL_ENABLED', 'true');
    vi.stubEnv('AI_CREATOR_PATH_CLOUDFLARE_FREE_TIER_CONFIRMED', 'true');
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'a'.repeat(32));
    vi.stubEnv('CLOUDFLARE_WORKERS_AI_API_TOKEN', 'synthetic-token');
    const imageBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ9kAAAAASUVORK5CYII=';
    transport.fetch.mockResolvedValue(new Response(JSON.stringify({ success: true, result: { image: imageBase64 } }), { status: 200 }));
    let row: Record<string, unknown> | undefined;
    const requests = {
      findUnique: vi.fn(async () => row ?? null),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { row = { id: 'thumbnail-request', ...data }; return row; }),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { row = { ...row, ...data }; return row; }),
      updateMany: vi.fn(),
    };
    const db = { aiGovernanceConfig: { findUnique: vi.fn(async () => null) }, aiProviderRequest: requests, $executeRaw: vi.fn(), $transaction: async (work: (tx: unknown) => unknown): Promise<unknown> => work(db) };
    const service = new CreatorPathThumbnailService(db as never, new AiGovernanceService(db as never));
    const input = { requestId: '11111111-1111-4111-8111-111111111111', pathId: '22222222-2222-4222-8222-222222222222', expectedRevision: 1, title: 'Nền tảng backend cơ bản' };
    await expect(service.generate(input, 'thumbnail-regression')).resolves.toEqual({ mimeType: 'image/png', imageBase64 });
    await expect(service.generate(input, 'thumbnail-regression')).resolves.toEqual({ mimeType: 'image/png', imageBase64 });
    await expect(service.generate({ ...input, title: 'Tiêu đề khác' }, 'thumbnail-regression')).rejects.toMatchObject({ status: 409 });
    expect(transport.fetch).toHaveBeenCalledTimes(1);
    expect(transport.fetch.mock.calls[0][0]).toBe('https://api.cloudflare.com/client/v4/accounts/' + 'a'.repeat(32) + '/ai/run/@cf/black-forest-labs/flux-2-klein-4b');
    const form = await new Response(transport.fetch.mock.calls[0][1].body).formData();
    expect(form.get('prompt')).toContain(input.title);
    expect(row?.provider).toBe('cloudflare');
    expect(row?.status).toBe('THUMBNAIL_SETTLED');
  });

  it.each(['true', 'false', undefined])('never falls back to Gemini on missing Cloudflare credentials or confirmation (%s)', async confirmed => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AI_CREATOR_PATH_THUMBNAIL_ENABLED', 'true');
    vi.stubEnv('AI_CREATOR_PATH_CLOUDFLARE_FREE_TIER_CONFIRMED', confirmed);
    vi.stubEnv('AI_CREATOR_PATH_THUMBNAIL_GEMINI_API_KEY', 'unused-test-key');
    vi.stubEnv('AI_CREATOR_PATH_THUMBNAIL_GEMINI_MODEL', 'gemini-3.1-flash-image');
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'a'.repeat(32));
    vi.stubEnv('CLOUDFLARE_WORKERS_AI_API_TOKEN', confirmed === 'true' ? '' : 'synthetic-token');
    const findUnique = vi.fn();
    const service = new CreatorPathThumbnailService({ aiProviderRequest: { findUnique } } as never);
    await expect(service.generate({ requestId: '11111111-1111-4111-8111-111111111111', pathId: '22222222-2222-4222-8222-222222222222', expectedRevision: 1, title: 'Backend' }, 'thumbnail-regression')).rejects.toMatchObject({ status: 503 });
    expect(findUnique).not.toHaveBeenCalled();
    expect(transport.fetch).not.toHaveBeenCalled();
  });
});
