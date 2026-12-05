import { describe, expect, it, vi } from 'vitest';
import { proxyPersonalApi } from '@/lib/server/personal-roadmap-bff';
import { GET } from './route';

vi.mock('@/lib/server/personal-roadmap-bff', () => ({
  proxyPersonalApi: vi.fn(async () => new Response(null, { status: 200 })),
  readPersonalJson: vi.fn(),
  validatePersonalMutation: vi.fn(),
}));

describe('my roadmaps BFF list route', () => {
  it('forwards the CV/JD origin selector alongside existing pagination filters', async () => {
    const request = { nextUrl: new URL('https://nexedu.test/api/my-roadmaps?status=ACTIVE&origin=CV_JD&page=1&pageSize=5') } as Parameters<typeof GET>[0];

    await GET(request);

    expect(proxyPersonalApi).toHaveBeenCalledWith(request, '/learning/api/my-roadmaps?status=ACTIVE&origin=CV_JD&page=1&pageSize=5', 'GET');
  });
});
