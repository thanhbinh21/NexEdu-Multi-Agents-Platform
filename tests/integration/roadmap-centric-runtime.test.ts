import { beforeAll, describe, expect, it } from 'vitest';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';
import type { RoadmapDataset, RoadmapProgressView, RoadmapAdminState } from '@lms/types';
const tokens: Record<string, string> = {};
const actorIds: Record<string, string> = {};
async function request(path: string, method = 'GET', body?: unknown, actor?: string, extra: Record<string,string> = {}) {
  const response = await fetch(`http://localhost:8000${path}`, { method, headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: `Bearer ${tokens[actor]}` } : {}), ...extra }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(90_000) });
  return { status: response.status, body: await response.json() };
}
const state = async (): Promise<RoadmapAdminState> => { const r = await request('/course/api/admin/roadmaps/state', 'GET', undefined, 'editor'); expect(r.status).toBe(200); return r.body.data; };
const progress = async (id: string, revision: number): Promise<RoadmapProgressView> => { const r = await request(`/learning/api/roadmap-progress/${id}?catalogRevision=${revision}`, 'GET', undefined, 'learner'); expect(r.status).toBe(200); return r.body.data; };
describe.runIf(process.env.ROADMAP_RUNTIME_TEST === 'true')('Roadmap-centric through normal development Gateway', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'development'; loadDevelopmentIdentityEnv(); await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning']);
    const actors = resolveDevelopmentIdentities();
    for (const [name, actor] of [['learner', actors.find(a => a.role === 'STUDENT')!], ['creator', actors.find(a => a.role === 'INSTRUCTOR')!], ['editor', { email: 'knowledge-importer@nexedu.test', password: actors[0].password }], ['reviewer', { email: 'knowledge-reviewer@nexedu.test', password: actors[0].password }]] as const) {
      const login = await request('/auth/login', 'POST', { email: actor.email, password: actor.password }); expect(login.status).toBe(200); tokens[name] = login.body.data.accessToken; actorIds[name] = login.body.data.user.id;
    }
  }, 90_000);
  it('serves role and standalone skill structures with one reusable body and open direct resources', async () => {
    const catalog = await request('/course/api/public/roadmaps'); expect(catalog.status).toBe(200);
    const { dataset, catalogRevision } = catalog.body.data;
    expect(new Set(dataset.roadmaps.map((r: {kind:string}) => r.kind))).toEqual(new Set(['ROLE_BASED', 'SKILL_BASED']));
    const backend = await request(`/course/api/public/roadmaps/backend?catalogRevision=${catalogRevision}`);
    const java = await request(`/course/api/public/roadmaps/java?catalogRevision=${catalogRevision}`);
    expect(backend.status).toBe(200); expect(java.status).toBe(200);
    expect(backend.body.data.items.find((i: {id:string}) => i.id === 'sql')).toEqual(java.body.data.items.find((i: {id:string}) => i.id === 'sql'));
    expect(backend.body.data.roadmap.alternatives.length).toBeGreaterThan(0);
    expect(backend.body.data.roadmap.relations.map((r: {type:string}) => r.type)).toContain('PREREQUISITE');
    const item = await request(`/course/api/public/roadmap-items/sql?catalogRevision=${catalogRevision}`); expect(item.status).toBe(200);
    expect(item.body.data.item.content.coreIdeas.length).toBeGreaterThan(0);
    expect(item.body.data.resources.some((r: {tier:string}) => r.tier === 'FREE')).toBe(true);
    expect(item.body.data.sources.every((s: {url:string}) => s.url.startsWith('https://'))).toBe(true);
    expect((await request('/course/internal/roadmaps/snapshot')).status).not.toBe(200);
  });
  it('rejects unauthorized editor access and forged identity', async () => {
    expect((await request('/course/api/admin/roadmaps/state')).status).toBe(401);
    expect((await request('/course/api/admin/roadmaps/state', 'GET', undefined, 'learner', { 'x-user-role': 'ADMIN', 'x-user-id': 'forged-admin' })).status).toBe(403);
    expect((await request('/course/api/admin/roadmaps/state', 'GET', undefined, 'creator')).status).toBe(403);
  });
  it('shares progress with global CAS, selected branches and no mastery writes', async () => {
    const catalog = await request('/course/api/public/roadmaps'); const revision = catalog.body.data.catalogRevision;
    const before = await progress('roadmap.backend', revision);
    const staleJava = await progress('roadmap.java', revision);
    try {
      const r = await request('/learning/api/roadmap-progress/roadmap.backend', 'PUT', { catalogRevision: revision, expectedRevision: before.revision, itemId: 'sql', status: 'REVIEWED', cursorItemId: 'sql', choices: { ...before.choices, 'backend.implementation-track': 'backend.java' } }, 'learner');
      expect(r.status).toBe(200); expect(r.body.data).toMatchObject({ evidenceType: 'SELF_REPORTED', affectsMastery: false });
      expect((await progress('roadmap.java', revision)).statuses.sql).toBe('REVIEWED');
      expect((await request('/learning/api/roadmap-progress/roadmap.java', 'PUT', { catalogRevision: revision, expectedRevision: staleJava.revision, itemId: 'sql', status: 'COMPLETED' }, 'learner')).status).toBe(409);
      const current = await progress('roadmap.backend', revision);
      expect((await request('/learning/api/roadmap-progress/roadmap.backend', 'PUT', { catalogRevision: revision, expectedRevision: current.revision, cursorItemId: 'not-a-member' }, 'learner')).status).toBe(400);
    } finally {
      const current = await progress('roadmap.backend', revision);
      expect((await request('/learning/api/roadmap-progress/roadmap.backend', 'PUT', { catalogRevision: revision, expectedRevision: current.revision, itemId: 'sql', status: before.statuses.sql ?? 'NOT_STARTED', cursorItemId: before.cursorItemId, choices: before.choices }, 'learner')).status).toBe(200);
    }
  }, 90_000);
  it('edits structure/content/resources with separate review, immutable pins and safe exact-version Creator metadata', async () => {
    const baseline = await state(); const original = structuredClone(baseline.dataset);
    const pinned = await request(`/course/api/public/roadmaps/backend?catalogRevision=${baseline.publishedRevision}`); expect(pinned.status).toBe(200);
    let changed = false;
    try {
      const draft: RoadmapDataset = structuredClone(original);
      draft.roadmaps.find(r => r.slug === 'backend')!.description += ' Dữ liệu development để kiểm chứng khả năng biên tập.';
      draft.items.find(i => i.id === 'http-api-fundamentals')!.content.scope += ' Kiểm chứng sửa nội dung trong development.';
      // Reuse owned published development content; resource fixture tests lifecycle, not pedagogical endorsement.
      const courses = await request('/course/api/instructor/courses', 'GET', undefined, 'creator'); expect(courses.status).toBe(200);
      const course = courses.body.data.find((c: {status:string;activeVersionId:string}) => c.status === 'PUBLISHED' && c.activeVersionId);
      expect(course).toBeTruthy();
      const options = await request(`/course/api/creator/knowledge/resources?courseId=${course.id}&courseVersionId=${course.activeVersionId}`, 'GET', undefined, 'creator'); expect(options.status).toBe(200);
      const source = options.body.data.find((o: {source:{kind:string}}) => o.source.kind === 'COURSE').source;
      // Creator identity comes from an owned resource; no private body/URL is requested.
      const premium = { id: 'resource.development-premium', tier: 'PREMIUM' as const, title: 'Fixture Creator kỹ thuật', creatorId: actorIds.creator, source, supports: 'Kiểm chứng liên kết phiên bản chính xác trong development; không phải khuyến nghị học tập.' };
      draft.resources.push(premium); draft.items.find(i => i.id === 'http-api-fundamentals')!.resourceIds.push(premium.id);
      draft.items.find(i => i.id === 'sql')!.resourceIds.push(premium.id);
      const saved = await request('/course/api/admin/roadmaps/draft', 'PUT', { dataset: draft, expectedRevision: baseline.revision }, 'editor'); expect(saved.status).toBe(200); changed = true;
      const rev = saved.body.data.revision;
      expect((await request('/course/api/admin/roadmaps/draft', 'PUT', { dataset: draft, expectedRevision: baseline.revision }, 'editor')).status).toBe(409);
      expect((await request('/course/api/admin/roadmaps/publish', 'POST', { expectedRevision: rev }, 'editor')).status).toBe(409);
      expect((await request('/course/api/admin/roadmaps/review', 'POST', { expectedRevision: rev, note: 'Self review must be rejected' }, 'editor')).status).toBe(403);
      expect((await request('/course/api/admin/roadmaps/review', 'POST', { expectedRevision: rev, note: 'Independent technical fixture review, not human validation' }, 'reviewer')).status).toBe(200);
      expect((await request('/course/api/admin/roadmaps/publish', 'POST', { expectedRevision: rev }, 'editor')).status).toBe(200);
      const publicCatalog = await request('/course/api/public/roadmaps');
      expect(publicCatalog.body.data.dataset.resources.every((r: {tier:string}) => r.tier === 'FREE')).toBe(true);
      expect(JSON.stringify(publicCatalog.body.data)).not.toContain(source.courseVersionId);
      expect((await request(`/course/api/public/roadmaps/backend?catalogRevision=${baseline.publishedRevision}`)).body.data).toEqual(pinned.body.data);
      const item = await request(`/course/api/public/roadmap-items/http-api-fundamentals?catalogRevision=${rev}`); expect(item.status).toBe(200);
      expect(item.body.data.creatorResources.some((r: {source:{courseVersionId:string}}) => r.source.courseVersionId === source.courseVersionId)).toBe(true);
      const reusedResource = await request(`/course/api/public/roadmap-items/sql?catalogRevision=${rev}`);
      expect(reusedResource.status).toBe(200);
      expect(reusedResource.body.data.creatorResources.find((r: {id:string}) => r.id === premium.id)).toEqual(item.body.data.creatorResources.find((r: {id:string}) => r.id === premium.id));
      expect(JSON.stringify(item.body.data.creatorResources)).not.toMatch(/"(?:uri|body|content|mediaAssetId|videoUrl|entitlement|mastery)"/);
      expect(item.body.data.item.content.coreIdeas.length).toBeGreaterThan(0);
    } finally {
      if (changed) {
        const current = await state();
        const restored = await request('/course/api/admin/roadmaps/draft', 'PUT', { dataset: original, expectedRevision: current.revision }, 'editor'); expect(restored.status).toBe(200);
        const rev = restored.body.data.revision;
        expect((await request('/course/api/admin/roadmaps/review', 'POST', { expectedRevision: rev, note: 'Restore reviewed canonical corpus after bounded development fixture' }, 'reviewer')).status).toBe(200);
        expect((await request('/course/api/admin/roadmaps/publish', 'POST', { expectedRevision: rev }, 'editor')).status).toBe(200);
      }
    }
  }, 180_000);
});
