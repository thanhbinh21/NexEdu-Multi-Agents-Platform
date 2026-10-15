import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEMO_COURSES,
  assertLocalGatewayUrl,
  assertCourseCheckpoint,
  assertResumableDraft,
  assertLoginIdentity,
  assertRoadmapSnapshot,
  creatorProfileBody,
  compareRoadmapSnapshots,
  ensureBackendMyRoadmap,
  ensureFreeEnrollment,
  findOwnedDemoCourse,
  loadDemoReceipt,
  publishInput,
  responseData,
  resolveDemoCategory,
  saveDemoReceipt,
  seedPremiumDemoCourse,
  verifyDemoDevelopmentTargets,
} from '../../scripts/seed/development-demo.mjs';

describe('development demo seed contract', () => {
  it('keeps two substantial Vietnamese Article Course fixtures with distinct free and premium offers', () => {
    expect(DEMO_COURSES.every(({ article }) => article === article.trim())).toBe(true);
    expect(DEMO_COURSES.map(({ title, price, slugBase }) => ({ title, price, slugBase }))).toEqual([
      {
        title: 'HTTP và API: đọc một request từ trình duyệt',
        price: 0,
        slugBase: 'http-va-api-thuc-hanh',
      },
      {
        title: 'Thiết kế API có kiểm tra quyền và xử lý lỗi',
        price: 149000,
        slugBase: 'thiet-ke-api-an-toan',
      },
    ]);

    for (const course of DEMO_COURSES) {
      const words = course.article.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) ?? [];
      expect(words.length, `${course.title} should contain useful lesson text`).toBeGreaterThanOrEqual(600);
      expect(words.length, `${course.title} should fit the authored lesson`).toBeLessThanOrEqual(1000);
      expect(course.article.length, `${course.title} should fit the LessonReading API limit`).toBeLessThanOrEqual(5000);
      expect(course.article).toContain('https://developer.mozilla.org/');
      expect(course.article).toMatch(/^# /);
      expect(course.article).toContain('`GET`');
      expect(course.outcomes.length).toBeGreaterThanOrEqual(2);
      expect(course.thumbnailPath).toMatch(/^\/demo\/courses\/[a-z0-9-]+\.svg$/);
    }
  });

  it('uses the Creator-owned record and refuses ambiguous or cross-owner matches', () => {
    const fixture = DEMO_COURSES[0]!;
    const candidates = [
      { id: 'demo-course', title: fixture.title, slug: 'actual-course-slug', instructorId: 'creator-id' },
    ];

    expect(findOwnedDemoCourse(candidates, fixture, {
      fixtureKey: fixture.key, courseId: 'demo-course', creatorId: 'creator-id', slug: 'actual-course-slug',
    })?.id).toBe('demo-course');
    expect(() => findOwnedDemoCourse(candidates, fixture)).toThrow(/receipt|provenance/i);
    expect(() => findOwnedDemoCourse(candidates, fixture, {
      fixtureKey: fixture.key, courseId: 'demo-course', creatorId: 'different-creator', slug: 'actual-course-slug',
    })).toThrow(/owner|provenance/i);
    expect(() => findOwnedDemoCourse([
      ...candidates, { ...candidates[0], id: 'duplicate', slug: 'other-actual-slug' },
    ], fixture, { fixtureKey: fixture.key, courseId: 'demo-course', creatorId: 'creator-id', slug: 'actual-course-slug' }))
      .toThrow(/ambiguous/i);
  });

  it('uses a valid HTTP avatar and fills only development-placeholder Creator profile fields', () => {
    const creator = { name: 'Trần Hoàng Nam' };
    const profile = creatorProfileBody({
      displayName: 'NexEdu Creator',
      headline: 'Giảng viên phát triển nội dung NexEdu',
      bio: 'Hồ sơ development dùng để kiểm thử creator dashboard và publish workflow.',
      avatar: '/demo/avatars/creator.svg',
      slug: 'tran-hoang-nam-api',
      socialLinks: { github: 'https://github.com/example' },
    }, creator);

    expect(profile.displayName).toBe(creator.name);
    expect(profile.avatar).toBe('http://localhost:3000/demo/avatars/creator.svg');
    expect(profile.slug).toBe('tran-hoang-nam-api');
    expect(profile.socialLinks).toEqual({ github: 'https://github.com/example' });
    expect(profile.headline).toContain('HTTP');
    expect(profile.bio).toContain('request');
  });

  it('preserves a Creator’s existing profile content and valid remote avatar', () => {
    const existing = {
      displayName: 'Tên đã chọn', headline: 'Nội dung riêng', bio: 'Giới thiệu riêng',
      avatar: 'https://cdn.example.test/avatar.png', slug: 'my-creator', socialLinks: { website: 'https://example.test' },
    };

    expect(creatorProfileBody(existing, { name: 'Development name' })).toEqual(existing);
  });

  it('accepts only the normal local Kong HTTP endpoint', () => {
    expect(assertLocalGatewayUrl('http://localhost:8000')).toBe('http://localhost:8000');
    expect(assertLocalGatewayUrl('http://127.0.0.1:8000/')).toBe('http://127.0.0.1:8000');
    for (const unsafe of [
      'https://localhost:8000',
      'http://localhost:8001',
      'http://localhost:8000/course',
      'http://user:pass@localhost:8000',
      'http://localhost:8000/?redirect=other',
      'http://localhost:8000/#fragment',
      'http://example.test:8000',
    ]) {
      expect(() => assertLocalGatewayUrl(unsafe), unsafe).toThrow(/local Kong Gateway/i);
    }
  });

  it('uses login tokens only when the returned identity matches the expected development account', () => {
    const identity = { id: 'nexedu-canonical-creator', role: 'INSTRUCTOR' };
    expect(assertLoginIdentity({ user: { id: identity.id, role: 'INSTRUCTOR' }, accessToken: 'access-token' }, identity))
      .toBe('access-token');
    expect(() => assertLoginIdentity({ user: { id: 'unexpected-user', role: 'INSTRUCTOR' }, accessToken: 'token' }, identity))
      .toThrow(/identity/i);
    expect(() => assertLoginIdentity({ user: { id: identity.id, role: 'STUDENT' }, accessToken: 'token' }, identity))
      .toThrow(/role/i);
  });

  it('pins a free Course only when the Learner has no existing enrollment', async () => {
    const calls: Array<{ path: string; options?: Record<string, unknown> }> = [];
    const api = async (path: string, options?: Record<string, unknown>) => {
      calls.push({ path, options });
      const data = path.endsWith('/enrollment-status') && calls.length === 1
        ? { status: 'NOT_ENROLLED', enrolled: false, courseVersionId: null }
        : path.endsWith('/enrollment-status')
          ? { status: 'ACTIVE', enrolled: true, courseVersionId: 'course-version-1' }
          : null;
      return { status: path.endsWith('/enroll') ? 201 : 200, body: { success: true, code: path.endsWith('/enroll') ? 201 : 200, data } };
    };

    await expect(ensureFreeEnrollment(api, 'learner-token', { courseId: 'course-1', versionId: 'course-version-1', price: 0 }))
      .resolves.toMatchObject({ status: 'ACTIVE', courseVersionId: 'course-version-1' });
    expect(calls.map((call) => call.path)).toEqual([
      '/learning/api/courses/course-1/enrollment-status',
      '/learning/api/courses/course-1/enroll',
      '/learning/api/courses/course-1/enrollment-status',
    ]);
    expect(calls[1]?.options?.body).toEqual({ expectedCourseVersionId: 'course-version-1' });
  });

  it('persists validated task provenance and resumes only an exact draft revision', () => {
    const directory = mkdtempSync(join(tmpdir(), 'development-demo-receipt-'));
    const receiptPath = join(directory, 'receipt.json');
    const fixture = DEMO_COURSES[0]!;
    const receipt = {
      schemaVersion: 1,
      fixtureKey: fixture.key,
      creatorId: 'creator-id',
      courseId: 'course-id',
      slug: 'http-api-actual-slug',
      draftRevision: 2,
      phase: 'CHAPTER_CREATED',
      chapterId: 'chapter-id',
    };

    try {
      saveDemoReceipt(receipt, receiptPath);
      expect(loadDemoReceipt(receiptPath)).toEqual(receipt);
      saveDemoReceipt({ ...receipt, phase: 'LESSON_CREATED', lessonId: 'lesson-id', draftRevision: 3 }, receiptPath);
      expect(loadDemoReceipt(receiptPath)).toMatchObject({ phase: 'LESSON_CREATED', lessonId: 'lesson-id', draftRevision: 3 });
      expect(assertResumableDraft({
        id: 'course-id', title: fixture.title, slug: receipt.slug, instructorId: 'creator-id',
        status: 'DRAFT', price: fixture.price, description: fixture.description, level: fixture.level, draftRevision: 2,
      }, {
        id: 'course-id', title: fixture.title, slug: receipt.slug, instructorId: 'creator-id',
        status: 'DRAFT', price: fixture.price, description: fixture.description, level: fixture.level, draftRevision: 2,
        chapters: [{ id: 'chapter-id', title: 'Đọc và phân tích request', lessons: [] }],
      }, receipt, fixture, 'creator-id')).toBe(true);
      expect(() => assertResumableDraft({
        id: 'course-id', title: fixture.title, slug: receipt.slug, instructorId: 'creator-id',
        status: 'DRAFT', price: fixture.price, description: fixture.description, level: fixture.level, draftRevision: 3,
      }, {
        id: 'course-id', title: fixture.title, slug: receipt.slug, instructorId: 'creator-id',
        status: 'DRAFT', price: fixture.price, description: fixture.description, level: fixture.level, draftRevision: 3,
        chapters: [{ id: 'chapter-id', title: 'Đọc và phân tích request', lessons: [] }],
      }, receipt, fixture, 'creator-id')).toThrow(/revision|checkpoint/i);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('resolves the established Backend category from the live catalog without creating categories', async () => {
    const calls: string[] = [];
    const category = await resolveDemoCategory(async (path) => {
      calls.push(path);
      return { status: 200, body: { success: true, code: 200, data: [{ id: 'backend-id', name: 'Backend', slug: 'nexedu-backend' }] } };
    }, 'creator-token');

    expect(category).toEqual({ id: 'backend-id', slug: 'nexedu-backend' });
    expect(calls).toEqual(['/course/api/categories']);
    await expect(resolveDemoCategory(async () => ({
      status: 200, body: { success: true, code: 200, data: [] },
    }), 'creator-token')).rejects.toThrow(/existing Backend category/i);
  });

  it('creates Backend through the Admin API once, records its readback, and reuses it by read-only lookup', async () => {
    type ApiOptions = { method?: string; token?: string; body?: unknown };
    type EnsureBackendCategory = (
      api: (path: string, options?: ApiOptions) => Promise<{ status: number; body: unknown }>,
      creatorToken: string,
      adminToken: string,
      receipt: Record<string, unknown>,
      options?: { persist?: (receipt: Record<string, unknown>) => unknown },
    ) => Promise<{ id: string; slug: string }>;
    const module = await import('../../scripts/seed/development-demo.mjs') as unknown as {
      ensureDemoCategory?: EnsureBackendCategory;
    };
    const ensureDemoCategory = module.ensureDemoCategory;
    expect(ensureDemoCategory).toBeTypeOf('function');
    if (!ensureDemoCategory) return;

    const categoryRow = { id: 'backend-id', name: 'Backend', slug: 'backend', order: 0, courseCount: 0 };
    const createdCategory = {
      id: 'backend-id', name: 'Backend', slug: 'backend', order: 0,
      createdAt: '2026-10-13T00:00:00.000Z', updatedAt: '2026-10-13T00:00:00.000Z',
    };
    let categories: typeof categoryRow[] = [];
    const calls: Array<{ path: string; options?: ApiOptions }> = [];
    const api = async (path: string, options?: ApiOptions) => {
      calls.push({ path, options });
      if (path === '/course/api/categories') {
        return { status: 200, body: { success: true, code: 200, message: 'Categories fetched', data: categories, trace_id: 'category-read' } };
      }
      if (path === '/course/api/admin/categories' && options?.method === 'POST') {
        categories = [categoryRow];
        return { status: 201, body: { success: true, code: 201, message: 'Category created', data: createdCategory, trace_id: 'category-create' } };
      }
      throw new Error(`Unexpected category API call: ${path}`);
    };
    const receipt: Record<string, unknown> = { schemaVersion: 1, creatorId: 'creator-id' };
    const savedReceipts: Array<Record<string, unknown>> = [];
    const persist = (next: Record<string, unknown>) => { savedReceipts.push({ ...next }); return next; };

    await expect(ensureDemoCategory(api, 'creator-token', 'admin-token', receipt, { persist }))
      .resolves.toEqual({ id: 'backend-id', slug: 'backend' });
    expect(calls.map(({ path, options }) => ({ path, method: options?.method ?? 'GET', token: options?.token }))).toEqual([
      { path: '/course/api/categories', method: 'GET', token: 'creator-token' },
      { path: '/course/api/admin/categories', method: 'POST', token: 'admin-token' },
      { path: '/course/api/categories', method: 'GET', token: 'creator-token' },
    ]);
    expect(calls[1]?.options?.body).toEqual({ name: 'Backend', slug: 'backend', order: 0 });
    expect(receipt.backendCategory).toEqual({ id: 'backend-id', name: 'Backend', slug: 'backend' });
    expect(savedReceipts).toHaveLength(1);

    calls.length = 0;
    await expect(ensureDemoCategory(api, 'creator-token', 'admin-token', receipt, { persist }))
      .resolves.toEqual({ id: 'backend-id', slug: 'backend' });
    expect(calls.map(({ path, options }) => ({ path, method: options?.method ?? 'GET' }))).toEqual([
      { path: '/course/api/categories', method: 'GET' },
    ]);
    expect(savedReceipts).toHaveLength(1);

    const staleReceipt: Record<string, unknown> = {
      schemaVersion: 1, creatorId: 'creator-id',
      backendCategory: { id: 'previous-backend-id', name: 'Backend', slug: 'backend' },
    };
    let staleReceiptWrites = 0;
    await expect(ensureDemoCategory(async (path) => {
      if (path !== '/course/api/categories') throw new Error(`Unexpected stale category API call: ${path}`);
      return {
        status: 200,
        body: {
          success: true, code: 200, message: 'Categories fetched',
          data: [{ id: 'backend-id', name: 'Backend', slug: 'backend', order: 0, courseCount: 0 }],
          trace_id: 'category-read',
        },
      };
    }, 'creator-token', 'admin-token', staleReceipt, {
      persist: (next) => { staleReceiptWrites += 1; return next; },
    })).rejects.toThrow(/receipt|provenance|mismatch/i);
    expect(staleReceipt.backendCategory).toEqual({ id: 'previous-backend-id', name: 'Backend', slug: 'backend' });
    expect(staleReceiptWrites).toBe(0);
  });

  it('fails closed on a Backend slug collision and reconciles a create-time 409 only after exact readback', async () => {
    type ApiOptions = { method?: string; token?: string; body?: unknown };
    type EnsureBackendCategory = (
      api: (path: string, options?: ApiOptions) => Promise<{ status: number; body: unknown }>,
      creatorToken: string,
      adminToken: string,
      receipt: Record<string, unknown>,
      options?: { persist?: (receipt: Record<string, unknown>) => unknown },
    ) => Promise<{ id: string; slug: string }>;
    const module = await import('../../scripts/seed/development-demo.mjs') as unknown as {
      ensureDemoCategory?: EnsureBackendCategory;
    };
    const ensureDemoCategory = module.ensureDemoCategory;
    expect(ensureDemoCategory).toBeTypeOf('function');
    if (!ensureDemoCategory) return;

    const collisionCalls: string[] = [];
    await expect(ensureDemoCategory(async (path) => {
      collisionCalls.push(path);
      return {
        status: 200,
        body: {
          success: true, code: 200, message: 'Categories fetched',
          data: [{ id: 'occupied-id', name: 'Creator Tools', slug: 'backend', order: 1, courseCount: 0 }],
          trace_id: 'category-read',
        },
      };
    }, 'creator-token', 'admin-token', { schemaVersion: 1, creatorId: 'creator-id' }, { persist: (next) => next }))
      .rejects.toThrow(/collision|conflict|occupied/i);
    expect(collisionCalls).toEqual(['/course/api/categories']);

    const calls: Array<{ path: string; options?: ApiOptions }> = [];
    let categoryReads = 0;
    const receipt: Record<string, unknown> = { schemaVersion: 1, creatorId: 'creator-id' };
    const savedReceipts: Array<Record<string, unknown>> = [];
    const api = async (path: string, options?: ApiOptions) => {
      calls.push({ path, options });
      if (path === '/course/api/categories') {
        categoryReads += 1;
        const categories = categoryReads === 1 ? [] : [
          { id: 'racing-backend-id', name: 'Backend', slug: 'backend', order: 0, courseCount: 0 },
        ];
        return { status: 200, body: { success: true, code: 200, message: 'Categories fetched', data: categories, trace_id: 'category-read' } };
      }
      if (path === '/course/api/admin/categories' && options?.method === 'POST') {
        return { status: 409, body: { success: false, code: 409, message: 'Slug da ton tai', data: null, trace_id: 'category-conflict' } };
      }
      throw new Error(`Unexpected category API call: ${path}`);
    };

    await expect(ensureDemoCategory(api, 'creator-token', 'admin-token', receipt, {
      persist: (next) => { savedReceipts.push({ ...next }); return next; },
    })).resolves.toEqual({ id: 'racing-backend-id', slug: 'backend' });
    expect(calls.map(({ path, options }) => ({ path, method: options?.method ?? 'GET' }))).toEqual([
      { path: '/course/api/categories', method: 'GET' },
      { path: '/course/api/admin/categories', method: 'POST' },
      { path: '/course/api/categories', method: 'GET' },
    ]);
    expect(receipt.backendCategory).toEqual({ id: 'racing-backend-id', name: 'Backend', slug: 'backend' });
    expect(savedReceipts).toHaveLength(1);
  });

  it('wires Premium Course through distinct owner actors and persists each helper checkpoint', async () => {
    const receipt: Record<string, unknown> = {
      schemaVersion: 1,
      creatorId: 'creator-id',
      freeCourse: { courseId: 'free-course-id' },
      myRoadmap: { planId: 'my-roadmap-id' },
      backendCategory: { id: 'backend-id', name: 'Backend', slug: 'backend' },
    };
    const savedReceipts: Array<Record<string, unknown>> = [];
    const api = async () => ({ status: 200, body: { success: true, code: 200, data: null } });
    const snapshot = async () => ({ draftHash: 'draft-hash', publishedHash: 'published-hash' });
    const result = { courseId: 'premium-course-id', versionId: 'premium-version-id', outcomeMappings: [{ id: 'technical-mapping' }] };
    let received: Record<string, any> | undefined;
    const seedPremium = async (input: Record<string, any>) => {
      received = input;
      await input.course.onCheckpoint({
        fixtureKey: DEMO_COURSES[1]!.key,
        creatorId: 'creator-id',
        courseId: 'premium-course-id',
        phase: 'PUBLISHED',
        versionId: 'premium-version-id',
      });
      return result;
    };

    await expect(seedPremiumDemoCourse({
      creator: { identity: { id: 'creator-id' }, token: 'creator-token' },
      reviewer: { identity: { id: 'reviewer-id' }, token: 'reviewer-token' },
      admin: { identity: { id: 'admin-id' }, token: 'admin-token' },
      receipt,
      api,
      assertSnapshot: snapshot,
      seedPremium,
      persist: (next: Record<string, unknown>) => { savedReceipts.push(structuredClone(next)); return next; },
    })).resolves.toBe(result);

    expect(received).toMatchObject({
      creatorToken: 'creator-token', reviewerToken: 'reviewer-token', adminToken: 'admin-token', api,
      course: {
        actors: { creatorId: 'creator-id', reviewerId: 'reviewer-id', adminId: 'admin-id' },
        fixture: DEMO_COURSES[1], lessonType: 'ARTICLE',
      },
      assertSnapshot: snapshot,
    });
    expect(received.course.onCheckpoint).toBeTypeOf('function');
    expect(receipt).toMatchObject({
      freeCourse: { courseId: 'free-course-id' },
      myRoadmap: { planId: 'my-roadmap-id' },
      premiumCourse: { courseId: 'premium-course-id', phase: 'PUBLISHED', versionId: 'premium-version-id' },
    });
    expect(savedReceipts).toHaveLength(1);
    expect(savedReceipts[0]).toMatchObject({
      freeCourse: { courseId: 'free-course-id' },
      myRoadmap: { planId: 'my-roadmap-id' },
      premiumCourse: { courseId: 'premium-course-id', phase: 'PUBLISHED' },
    });
  });

  it('clones only the public backend Roadmap and persists the Learner command receipt', async () => {
    const receipt = { schemaVersion: 1, creatorId: 'creator-id' };
    const savedReceipts: Array<Record<string, unknown>> = [];
    const calls: Array<{ path: string; options?: Record<string, unknown> }> = [];
    let created = false;
    const api = async (path: string, options?: Record<string, unknown>) => {
      calls.push({ path, options });
      let status = 200;
      let data: unknown;
      if (path === '/course/api/public/roadmaps') {
        data = { roadmaps: [{ id: 'backend-id', slug: 'backend', status: 'PREVIEW' }] };
      } else if (path === '/learning/api/my-roadmaps?status=ACTIVE') {
        data = { entries: created ? [{ id: 'plan-id', title: 'Lộ trình học Backend của Minh Anh', status: 'ACTIVE', sourceRoadmapId: 'backend-id', revision: 1 }] : [] };
      } else if (path === '/learning/api/my-roadmaps/preview') {
        data = { mode: 'CLONE', sourceRoadmapId: 'backend-id', sourceFingerprint: 'source-fingerprint', document: { placements: [] } };
      } else if (path === '/learning/api/my-roadmaps' && options?.method === 'POST') {
        created = true;
        status = 201;
        data = { planId: 'plan-id', revision: 1, commandId: (options.body as { commandId: string }).commandId, replayed: false };
      } else if (path === '/learning/api/my-roadmaps/plan-id') {
        data = { id: 'plan-id', title: 'Lộ trình học Backend của Minh Anh', sourceRoadmapId: 'backend-id', status: 'ACTIVE', revision: 1 };
      }
      return { status, body: { success: true, code: status, data } };
    };

    await expect(ensureBackendMyRoadmap(api, { identity: { id: 'learner-id' }, token: 'learner-token' }, receipt, {
      persist: (next) => { savedReceipts.push(next); return next; },
      commandIdFactory: () => 'stable-command-id',
    })).resolves.toEqual({
      planId: 'plan-id', title: 'Lộ trình học Backend của Minh Anh', status: 'ACTIVE',
      sourceSlug: 'backend', sourceRoadmapId: 'backend-id', revision: 1, preservedExistingState: false,
    });
    expect(savedReceipts.map((saved) => (saved.myRoadmap as Record<string, unknown>).phase)).toEqual(['CREATE_PENDING', 'CREATED']);
    expect(receipt.myRoadmap).toMatchObject({ planId: 'plan-id', commandId: 'stable-command-id', phase: 'CREATED' });
    receipt.freeCourse = { courseId: 'free-course-id', versionId: 'free-version-id' };
    expect(calls.find((call) => call.path === '/learning/api/my-roadmaps' && call.options?.method === 'POST')?.options?.body)
      .toMatchObject({ commandId: 'stable-command-id', mode: 'CLONE', sourceRoadmapId: 'backend-id', title: 'Lộ trình học Backend của Minh Anh' });

    const repeatCalls: string[] = [];
    await expect(ensureBackendMyRoadmap(async (path) => {
      repeatCalls.push(path);
      return { status: 200, body: { success: true, code: 200, data: {
        id: 'plan-id', title: 'My edited Backend plan', sourceRoadmapId: 'backend-id', status: 'ARCHIVED', revision: 3,
      } } };
    }, { identity: { id: 'learner-id' }, token: 'learner-token' }, receipt))
      .resolves.toMatchObject({ title: 'My edited Backend plan', status: 'ARCHIVED', revision: 3, preservedExistingState: true });
    expect(repeatCalls).toEqual(['/learning/api/my-roadmaps/plan-id']);
    expect(receipt.freeCourse).toEqual({ courseId: 'free-course-id', versionId: 'free-version-id' });
  });

  it('never overwrites or revives an existing free Course pin', async () => {
    const activeCalls: string[] = [];
    const activeApi = async (path: string) => {
      activeCalls.push(path);
      const data = { status: 'ACTIVE', enrolled: true, courseVersionId: 'older-version' };
      return { status: 200, body: { success: true, code: 200, data } };
    };
    await expect(ensureFreeEnrollment(activeApi, 'learner-token', { courseId: 'course-1', versionId: 'course-version-1', price: 0 }))
      .rejects.toThrow(/already pinned/i);
    expect(activeCalls).toHaveLength(1);

    const revokedApi = async () => ({
      status: 200,
      body: { success: true, code: 200, data: { status: 'REVOKED', enrolled: false, courseVersionId: 'course-version-1' } },
    });
    await expect(ensureFreeEnrollment(revokedApi, 'learner-token', { courseId: 'course-1', versionId: 'course-version-1', price: 0 }))
      .rejects.toThrow(/revoked/i);
  });

  it('verifies only service-local development database configuration', async () => {
    const calls: unknown[][] = [];
    await verifyDemoDevelopmentTargets(async (...args: unknown[]) => {
      calls.push(args);
      return [];
    });

    expect(calls).toEqual([[['auth', 'course', 'learning'], {
      includeGenericOverrides: false,
      includeServiceOverride: false,
    }]]);
  });

  it('accepts only the exact published Course checkpoint and protects immutable versions', () => {
    const fixture = DEMO_COURSES[0]!;
    const checkpoint = {
      id: 'course-version-1',
      versionNumber: 1,
      status: 'PUBLISHED',
      price: fixture.price,
      title: fixture.title,
      slug: fixture.slugBase,
      lessonVersionId: 'lesson-version-1',
      lessonTitle: fixture.lessonTitle,
      lessonContent: fixture.article.trim(),
    };

    expect(() => assertCourseCheckpoint(checkpoint, fixture)).not.toThrow();
    expect(() => assertCourseCheckpoint({ ...checkpoint, lessonContent: 'different immutable content' }, fixture))
      .toThrow(/published|immutable|checkpoint/i);
    expect(() => assertCourseCheckpoint({ ...checkpoint, lessonVersionId: undefined }, fixture))
      .toThrow(/lesson version|checkpoint/i);
    expect(() => assertCourseCheckpoint({ ...checkpoint, price: 1 }, fixture)).toThrow(/price|checkpoint/i);
  });

  it('compares the visible draft projection with the live public Roadmap catalog', () => {
    const dataset = {
      id: 'nexedu-roadmaps',
      roadmaps: [{ id: 'roadmap.http', slug: 'http', status: 'PREVIEW', links: [] }],
      items: [{ id: 'http.request', title: 'HTTP request' }],
      sources: [],
      resources: [],
      itemResourceMappings: [],
    };
    const state = { revision: 42, status: 'DRAFT', dataset };

    expect(compareRoadmapSnapshots(state, { dataset: structuredClone(dataset) }))
      .toMatchObject({ matches: true, revision: 42 });
    expect(compareRoadmapSnapshots(state, { dataset: { ...dataset, items: [] } }).matches).toBe(false);
  });

  it('captures normal draft/public divergence and fails closed only on a before/after Roadmap change', async () => {
    const dataset = {
      id: 'nexedu-roadmaps',
      roadmaps: [{ id: 'roadmap.backend', slug: 'backend', status: 'PREVIEW' }],
      items: [{ id: 'backend.http', title: 'HTTP' }],
      sources: [], resources: [], itemResourceMappings: [],
    };
    const api = async (path: string) => ({
      status: 200,
      body: {
        success: true,
        code: 200,
        data: path.includes('/admin/') ? { status: 'DRAFT', revision: 12, dataset } : { dataset: structuredClone(dataset) },
      },
    });
    const snapshot = await assertRoadmapSnapshot(api, 'admin-token');
    expect(snapshot).toMatchObject({ matches: true, revision: 12, draftStatus: 'DRAFT' });
    expect(snapshot.draftHash).toMatch(/^[a-f0-9]{64}$/);
    expect(snapshot.publishedHash).toBe(snapshot.draftHash);
    expect(snapshot.diffCounts.roadmaps).toEqual({ draft: 1, published: 1 });

    const changedApi = async (path: string) => ({
      status: 200,
      body: {
        success: true,
        code: 200,
        data: path.includes('/admin/')
          ? { status: 'DRAFT', revision: 12, dataset }
          : { dataset: { ...dataset, resources: [{ id: 'unexpected' }] } },
      },
    });
    const initialDivergence = await assertRoadmapSnapshot(changedApi, 'admin-token');
    expect(initialDivergence.matches).toBe(false);
    await expect(assertRoadmapSnapshot(changedApi, 'admin-token', snapshot)).rejects.toThrow(/Roadmap catalog changed/);
  });

  it('publishes natural Vietnamese Course promises and a practical article conclusion', () => {
    const input = publishInput(DEMO_COURSES[0]!, 'lesson-1');
    expect(DEMO_COURSES.every((course) => course.outcomes.every((outcome) => /[à-ỹ]/i.test(outcome)))).toBe(true);
    expect(input.promise.targetLearners).toEqual(['Người mới học API, cần biết cách theo dõi request và xử lý response an toàn.']);
    expect(input.promise.workload).toContain('phút');
    expect(input.promise.completionSummary).toContain('Đọc bài');
    expect(input.promise.accessibilitySummary.toLowerCase()).toContain('tiếng việt');
    expect(DEMO_COURSES[1]!.article).not.toContain('technical evidence from development fixture');
    expect(DEMO_COURSES[1]!.article).toContain('Kết luận thực hành');
  });

  it('requires a valid owner API envelope before exposing response data', () => {
    expect(responseData({ status: 200, body: { success: true, code: 200, data: { id: 'course-1' } } }))
      .toEqual({ id: 'course-1' });
    expect(() => responseData({ status: 200, body: { success: false, code: 200, data: null } }))
      .toThrow(/ApiResponse/i);
    expect(() => responseData({ status: 503, body: null })).toThrow(/owner API/i);
  });

  it('ships original thumbnail SVGs for both Courses and four stable development identities', () => {
    const files = [
      ...DEMO_COURSES.map(({ thumbnailPath }) => `apps/web-client/public${thumbnailPath}`),
      'apps/web-client/public/demo/avatars/learner.svg',
      'apps/web-client/public/demo/avatars/creator.svg',
      'apps/web-client/public/demo/avatars/admin.svg',
      'apps/web-client/public/demo/avatars/independent-reviewer.svg',
    ];

    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      expect(source).toContain('<svg');
      expect(source).toContain('</svg>');
      expect(source).not.toMatch(/(?:href|src)=["'][^"']*https?:\/\//i);
    }
  });
});
