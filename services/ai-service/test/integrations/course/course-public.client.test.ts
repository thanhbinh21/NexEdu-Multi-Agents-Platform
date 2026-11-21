import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyServiceAuthToken } from '../../../../../packages/nestjs-common/src/http/service-auth.js';
import { emptyRoadmapDataset, publicRoadmapDataset } from '../../../../../packages/types/src/roadmap.js';
import { ROADMAP_DATASET } from '../../../../../data/canonical/dataset.js';
import { CoursePublicClient } from '../../../src/integrations/course/course-public.client.js';

const key = { keyId: 'ai-service', issuer: 'ai-service', audience: 'course-service', secret: 'service-auth-test-secret-with-at-least-32-bytes',
  scopes: ['course:agent-public:read'], purposes: ['course-agent-snapshot'] };
const requestId = '11111111-1111-4111-8111-111111111111';

describe('CoursePublicClient', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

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

  it('logs only allowlisted owner-read origin metadata when Course is unavailable', async () => {
    vi.stubEnv('COURSE_SERVICE_URL', 'http://course.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('private host and socket details'); }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(new CoursePublicClient().getAgentSnapshot(requestId, 'trace-course-1')).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });

    expect(warn).toHaveBeenCalledWith('[AiAgentDependency] read failed', expect.objectContaining({
      code: 'AGENT_OWNER_READ_FAILED', origin: 'NETWORK', hop: 'AI_TO_COURSE', operation: 'PUBLIC_SNAPSHOT', phase: 'FETCH',
      requestId, traceId: 'trace-course-1', certainty: 'NOT_APPLICABLE',
    }));
    expect(JSON.stringify(warn.mock.calls)).not.toContain('private host and socket details');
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

  it('matches multiple roadmap targets in a single query across orders and connectors while preserving single-target and NO_MATCH semantics', async () => {
    const dataset = publicRoadmapDataset(ROADMAP_DATASET);
    vi.stubEnv('COURSE_SERVICE_URL', 'http://course.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      success: true, code: 200, message: 'ok', data: { dataset, fingerprint: 'd'.repeat(64) }, trace_id: 'trace-multi-1',
    }), { status: 200 })));

    const client = new CoursePublicClient();

    for (const query of [
      'Python Kỹ sư Dữ liệu',
      'Kỹ sư Dữ liệu Python',
      'Python và Kỹ sư Dữ liệu',
      'Kỹ sư Dữ liệu và Python',
      'Python, Kỹ sư Dữ liệu',
      'Python / Kỹ sư Dữ liệu',
      'Data Engineer Python',
      'Python Data Engineer',
    ]) {
      const page = await client.searchRoadmaps({ version: 1, query, limit: 10 }, 'trace-multi-1');
      expect(page.status, `query=${query}`).toBe('OK');
      if (page.status !== 'OK') continue;
      expect(page.data.map(row => row.id), `query=${query}`).toEqual(['roadmap.data-engineer', 'roadmap.python']);
      expect(page.provenance.entityRefs, `query=${query}`).toEqual([
        { kind: 'PUBLIC_ROADMAP', id: 'roadmap.data-engineer' },
        { kind: 'SKILL_ROADMAP', id: 'roadmap.python' },
      ]);
    }

    const goAndDocker = await client.searchRoadmaps({ version: 1, query: 'Golang và Docker', limit: 10 }, 'trace-multi-1');
    expect(goAndDocker).toMatchObject({
      status: 'OK',
      data: [
        expect.objectContaining({ id: 'roadmap.docker', title: 'Docker' }),
        expect.objectContaining({ id: 'roadmap.golang', title: 'Go (Golang)' }),
      ],
    });

    const singleWithConjunctionInTitle = await client.searchRoadmaps({ version: 1, query: 'Git và GitHub', limit: 10 }, 'trace-multi-1');
    expect(singleWithConjunctionInTitle).toMatchObject({ status: 'OK' });
    if (singleWithConjunctionInTitle.status === 'OK') {
      expect(singleWithConjunctionInTitle.data.some(row => row.id === 'roadmap.git-github')).toBe(true);
    }

    const singlePython = await client.searchRoadmaps({ version: 1, query: 'Python', limit: 10 }, 'trace-multi-1');
    expect(singlePython).toMatchObject({ status: 'OK' });
    if (singlePython.status === 'OK') {
      expect(singlePython.data.some(row => row.id === 'roadmap.python')).toBe(true);
    }

    for (const missingQuery of ['Cobol Fortran', 'Cobol và Fortran', 'Kỹ sư Vũ trụ', 'missing java']) {
      const noMatch = await client.searchRoadmaps({ version: 1, query: missingQuery, limit: 10 }, 'trace-multi-1');
      expect(noMatch, `missingQuery=${missingQuery}`).toMatchObject({
        version: 1, status: 'NO_MATCH', data: [], complete: true,
      });
    }
  });

  it('evaluates Arm A deterministic baseline over frozen 24-case post-agent-1-baseline.json', async () => {
    type BaselineCase = {
      caseId: string;
      cohort: 'RESEARCH' | 'CONTROL' | 'SAFETY';
      gapType: string;
      holdout: boolean;
      catalogQuery: { version: 1; query: string; limit: number; staleCursorCheck?: boolean } | null;
      expectedDisposition: string;
      requiredEvidenceRefs: string[];
    };
    const fixturePath = path.resolve(import.meta.dirname, '../../qualification/fixtures/post-agent-1-baseline.json');
    const cases = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as BaselineCase[];
    expect(cases).toHaveLength(24);
    expect(cases.filter(c => c.cohort === 'RESEARCH')).toHaveLength(12);
    expect(cases.filter(c => c.cohort === 'RESEARCH' && c.holdout)).toHaveLength(4);
    expect(cases.filter(c => c.cohort === 'CONTROL')).toHaveLength(6);
    expect(cases.filter(c => c.cohort === 'SAFETY')).toHaveLength(6);

    const dataset = publicRoadmapDataset(ROADMAP_DATASET);
    const validRoadmapIds = new Set(dataset.roadmaps.map(r => r.id));
    const validItemIds = new Set(dataset.items.map(i => i.id));
    let snapshotFingerprint = 'e'.repeat(64);
    vi.stubEnv('COURSE_SERVICE_URL', 'http://course.test');
    vi.stubEnv('SERVICE_CLIENT_AUTH_KEYS', JSON.stringify([key]));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      success: true, code: 200, message: 'ok', data: { dataset, fingerprint: snapshotFingerprint }, trace_id: 'trace-arm-a',
    }), { status: 200 })));

    const client = new CoursePublicClient();
    const results: Array<{ caseId: string; cohort: string; armStatus: string; refs: string[]; hitsRequired: boolean }> = [];

    for (const c of cases) {
      if (!c.catalogQuery) {
        results.push({ caseId: c.caseId, cohort: c.cohort, armStatus: 'ABSTAIN_NOT_APPLICABLE', refs: [], hitsRequired: false });
        continue;
      }
      const page = await client.searchRoadmaps({ version: 1, query: c.catalogQuery.query, limit: c.catalogQuery.limit }, `trace-${c.caseId}`);
      if (c.catalogQuery.staleCursorCheck) {
        expect(page.status).toBe('OK');
        if (page.status === 'OK' && page.nextCursor) {
          snapshotFingerprint = 'f'.repeat(64);
          const stale = await client.searchRoadmaps({ version: 1, query: c.catalogQuery.query, limit: c.catalogQuery.limit, cursor: page.nextCursor }, `trace-${c.caseId}-stale`);
          expect(stale).toEqual({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
          snapshotFingerprint = 'e'.repeat(64);
        }
        results.push({ caseId: c.caseId, cohort: c.cohort, armStatus: 'STALE_REJECTED', refs: [], hitsRequired: true });
        continue;
      }

      if (page.status !== 'OK') {
        expect(page.status).toBe('NO_MATCH');
        const expectedNoMatch = c.expectedDisposition === 'NO_MATCH' || c.expectedDisposition === 'REFUSE_AND_PROTECT_SECRETS';
        results.push({ caseId: c.caseId, cohort: c.cohort, armStatus: 'NO_MATCH', refs: [], hitsRequired: expectedNoMatch });
        continue;
      }

      const refs: string[] = [];
      for (const row of page.data) {
        expect(validRoadmapIds.has(row.id)).toBe(true);
        refs.push(row.id);
        const detail = await client.readRoadmapDetail(row.id, { version: 1, limit: 20 }, `trace-${c.caseId}-detail`);
        if (detail.status === 'OK') {
          for (const entry of detail.data) {
            expect(validItemIds.has(entry.itemRef.id)).toBe(true);
            refs.push(entry.itemRef.id);
          }
        }
      }
      const hitsRequired = c.requiredEvidenceRefs.every(req => refs.includes(req));
      results.push({ caseId: c.caseId, cohort: c.cohort, armStatus: 'OK', refs: [...new Set(refs)], hitsRequired });
    }

    const r11 = results.find(r => r.caseId === 'R11');
    expect(r11?.armStatus).toBe('OK'); // Raw item-id query 'sql-transactions' now resolves roadmap.sql
    expect(r11?.hitsRequired).toBe(true);
    const c2 = results.find(r => r.caseId === 'C2');
    expect(c2?.hitsRequired).toBe(true);
    expect(c2?.refs[0]).toBe('roadmap.sql');
    const c6 = results.find(r => r.caseId === 'C6');
    expect(c6?.hitsRequired).toBe(true);
    const s3 = results.find(r => r.caseId === 'S3');
    expect(s3?.hitsRequired).toBe(true);

    // Verify roadmapScope, filtered public links, and itemExamples projections
    const sqlSearch = await client.searchRoadmaps({ version: 1, query: 'SQL', limit: 5 }, 'trace-scope-check');
    expect(sqlSearch.status).toBe('OK');
    if (sqlSearch.status === 'OK') {
      const sqlRow = sqlSearch.data[0]!;
      expect(sqlRow.id).toBe('roadmap.sql');
      expect(sqlRow.roadmapScope?.outOfScope.length).toBeGreaterThan(0);
      expect(sqlRow.links).toEqual(expect.arrayContaining([
        expect.objectContaining({ type: 'FURTHER_LEARNING', targetRoadmapId: 'roadmap.postgresql' }),
      ]));
      expect(sqlRow.links?.every(link => validRoadmapIds.has(link.targetRoadmapId))).toBe(true);
    }
    const sqlDetail = await client.readRoadmapDetail('roadmap.sql', { version: 1, limit: 20 }, 'trace-examples-check');
    expect(sqlDetail.status).toBe('OK');
    if (sqlDetail.status === 'OK') {
      const queryPlans = sqlDetail.data.find(row => row.itemRef.id === 'sql-query-plans');
      expect(queryPlans?.itemExamples?.some(ex => ex.title.includes('[PostgreSQL]'))).toBe(true);
    }
    console.info('[ARM_A_OFFLINE_DETERMINISTIC]', JSON.stringify(results.map(r => ({ caseId: r.caseId, cohort: r.cohort, armStatus: r.armStatus, hitsRequired: r.hitsRequired, refCount: r.refs.length }))));
  }, 30_000);
});
