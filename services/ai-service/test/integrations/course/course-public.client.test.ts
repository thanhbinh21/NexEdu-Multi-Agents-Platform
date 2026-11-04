import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyServiceAuthToken } from '../../../../../packages/nestjs-common/src/http/service-auth.js';
import { emptyRoadmapDataset, publicRoadmapDataset } from '../../../../../packages/types/src/roadmap.js';
import { ROADMAP_DATASET } from '../../../../../data/canonical/dataset.js';
import { CoursePublicClient } from '../../../src/integrations/course/course-public.client.js';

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

  it('filters public Skill roadmaps and rejects a page cursor after the Course fingerprint changes', async () => {
    const dataset = publicRoadmapDataset(ROADMAP_DATASET);
    const skills = dataset.roadmaps.filter(roadmap => roadmap.kind === 'SKILL_BASED' && roadmap.status === 'PREVIEW').slice(0, 2)
      .sort((left, right) => left.id.localeCompare(right.id));
    expect(skills).toHaveLength(2);
    const query = { version: 1 as const, kind: 'SKILL_BASED' as const, status: 'PREVIEW' as const, limit: 1 };
    vi.stubEnv('COURSE_SERVICE_URL', 'http://course.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    let calls = 0;
    vi.stubGlobal('fetch', vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [key], {
        method: 'GET', path: '/internal/roadmaps/agent-snapshot', requestId: headers.get('x-request-id') ?? '', purpose: 'course-agent-snapshot',
      })).not.toBeNull();
      calls += 1;
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: {
        dataset, fingerprint: calls === 1 ? 'b'.repeat(64) : 'c'.repeat(64),
      }, trace_id: 'trace-1' }), { status: 200 });
    }));

    const client = new CoursePublicClient();
    const first = await client.searchRoadmaps(query, 'trace-1');
    expect(first).toMatchObject({ status: 'OK', complete: false, data: [{ id: skills[0]!.id, type: 'PUBLIC_ROADMAP',
      scope: 'PUBLIC', kind: 'SKILL_BASED', status: 'PREVIEW' }] });
    expect(first.provenance.entityRefs).toContainEqual({ kind: 'SKILL_ROADMAP', id: skills[0]!.id });
    await expect(client.searchRoadmaps({ ...query, cursor: first.nextCursor }, 'trace-1'))
      .resolves.toEqual({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
  });

  it('paginates public placements and carries a cross-page edge without exposing Item body or relation reason', async () => {
    const dataset = publicRoadmapDataset(ROADMAP_DATASET);
    const roadmap = dataset.roadmaps.find(row => row.kind === 'SKILL_BASED' && row.relations.length > 0)!;
    expect(roadmap).toBeDefined();
    const orderedPlacements = [...roadmap.placements].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
    const crossPageRelation = roadmap.relations.find(relation => relation.fromPlacementId !== relation.toPlacementId
      && orderedPlacements.some(placement => placement.id === relation.fromPlacementId)
      && orderedPlacements.some(placement => placement.id === relation.toPlacementId))!;
    expect(crossPageRelation).toBeDefined();
    const from = orderedPlacements.find(placement => placement.id === crossPageRelation.fromPlacementId)!;
    const to = orderedPlacements.find(placement => placement.id === crossPageRelation.toPlacementId)!;
    vi.stubEnv('COURSE_SERVICE_URL', 'http://course.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    vi.stubGlobal('fetch', vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(verifyServiceAuthToken(headers.get('x-service-auth') ?? '', [key], {
        method: 'GET', path: '/internal/roadmaps/agent-snapshot', requestId: headers.get('x-request-id') ?? '', purpose: 'course-agent-snapshot',
      })).not.toBeNull();
      return new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: { dataset, fingerprint: 'b'.repeat(64) }, trace_id: 'trace-1' }), { status: 200 });
    }));

    const client = new CoursePublicClient();
    const first = await client.readRoadmapDetail(roadmap.id, { version: 1, limit: 1 }, 'trace-1');
    expect(first).toMatchObject({ status: 'OK', complete: false,
      data: [{ placementId: orderedPlacements[0]!.id, itemRef: { id: orderedPlacements[0]!.itemId }, group: { id: orderedPlacements[0]!.groupId } }] });
    if (first.status !== 'OK') throw new Error('Expected public detail page');
    let page = first;
    for (let index = 0; index < orderedPlacements.length && page.status === 'OK' && !page.data.some(item => item.placementId === to.id); index += 1) {
      if (!page.nextCursor) break;
      page = await client.readRoadmapDetail(roadmap.id, { version: 1, limit: 1, cursor: page.nextCursor }, 'trace-1');
    }
    expect(page).toMatchObject({ status: 'OK',
      data: [{ placementId: to.id, relations: [{ id: crossPageRelation.id, fromPlacementId: from.id, toPlacementId: to.id }] }] });
    expect(JSON.stringify(page)).not.toContain('reason');
    expect(JSON.stringify(page)).not.toContain('reviewQuestions');
  });
});
