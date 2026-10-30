import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyServiceAuthToken } from '../../../../packages/nestjs-common/src/http/service-auth.js';
import { emptyRoadmapDataset } from '../../../../packages/types/src/roadmap.js';
import { CoursePublicClient } from '../../src/owner/course-public.client.js';

const key = { keyId: 'ai-service', issuer: 'ai-service', audience: 'course-service', secret: 'service-auth-test-secret-with-at-least-32-bytes',
  scopes: ['course:agent-public:read'], purposes: ['course-agent-snapshot'] };
const requestId = '11111111-1111-4111-8111-111111111111';

describe('CoursePublicClient', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('loads only the bounded public Agent snapshot using the AI caller identity', async () => {
    vi.stubEnv('COURSE_SERVICE_URL', 'http://course.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [key], {
        method: 'GET', path: '/internal/roadmaps/agent-snapshot', requestId, purpose: 'course-agent-snapshot',
      })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: {
        dataset: emptyRoadmapDataset(), fingerprint: 'a'.repeat(64),
      }, trace_id: 'trace-1' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetcher);

    const result = await new CoursePublicClient().getAgentSnapshot(requestId, 'trace-1');

    expect(result).toEqual({ dataset: emptyRoadmapDataset(), fingerprint: 'a'.repeat(64) });
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
