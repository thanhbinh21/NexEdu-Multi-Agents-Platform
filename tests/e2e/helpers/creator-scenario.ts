import { expect, request, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { createDevelopmentSession, resolveDevelopmentIdentities } from '../../../scripts/lib/development-identities.cjs';

export function creatorAdminIdentity() {
  const identities = resolveDevelopmentIdentities();
  const fallback = identities.find(({ id }) => id === 'nexedu-knowledge-reviewer')
    ?? identities.find(({ id }) => id === 'nexedu-canonical-admin');
  if (!fallback) throw new Error('No reusable development Admin identity is configured.');
  return {
    email: process.env.E2E_CREATOR_ADMIN_EMAIL?.trim() || fallback.email,
    password: fallback.password,
  };
}

/** Normal development owners; only scenario-owned resources are archived/disabled. */
export async function creatorScenario() {
  const client = await request.newContext({ timeout: 30_000 });
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const marker = `Creator regression ${randomUUID().slice(0, 8)}`;
  const sessions: string[] = [];
  const users: string[] = [];
  const courses: string[] = [];
  const paths: string[] = [];

  async function call(token: string | undefined, path: string, method = 'GET', data?: unknown) {
    for (let attempt = 0; ; attempt++) {
      const response = await client.fetch(`${gateway}${path}`, {
        method, headers: token ? { Authorization: `Bearer ${token}` } : {},
        ...(data === undefined ? {} : { data }),
      });
      if (response.status() !== 429 || attempt >= 2) return { response, body: await response.json() };
      // Kong rejected this request before forwarding it. Respect its existing budget.
      const reset = Number(response.headers()['retry-after'] || response.headers()['ratelimit-reset'] || 60);
      await new Promise(resolve => setTimeout(resolve, (Math.min(60, Math.max(1, reset)) + 1) * 1000));
    }
  }
  async function ok(token: string | undefined, path: string, method = 'GET', data?: unknown, status = 200) {
    const result = await call(token, path, method, data);
    expect(result.response.status(), `${method} ${path}: ${result.body.message}`).toBe(status);
    expect(result.body.success).toBe(true);
    expect(result.body.trace_id).toBeTruthy();
    return result.body.data;
  }
  const adminIdentity = creatorAdminIdentity();
  const adminLogin = await ok(undefined, '/auth/login', 'POST', adminIdentity);
  const admin = adminLogin.accessToken as string;
  sessions.push(admin);

  async function actor(role: 'CREATOR' | 'LEARNER', approved = true) {
    const email = `creator-regression-${randomUUID()}@nexedu.test`;
    const registered = await createDevelopmentSession({
      accountType: role, email, password: process.env.E2E_PASSWORD, name: marker,
    }, gateway);
    const token = registered.accessToken as string;
    sessions.push(token); users.push(registered.user.id);
    if (role === 'CREATOR' && approved) {
      const application = await ok(token, '/auth/creator/application', 'POST', {
        fullName: marker, phone: '0900000000', expertise: 'Web engineering', experienceYears: 2,
        bio: 'Synthetic development scenario for technical UI acceptance, not human validation.',
        professionalEvidence: [{ kind: 'PROJECT', url: 'https://example.test/creator-ui-regression', description: 'Technical scenario reference.' }],
      }, 201);
      await ok(admin, `/auth/admin/creator/applications/${application.id || application.request?.id}/approve`, 'PUT', {});
    }
    return { email, token, refreshToken: registered.refreshToken as string, id: registered.user.id as string };
  }
  const creator = await actor('CREATOR');

  async function signIn(page: Page, email: string, destination: string) {
    await page.goto(`/login?returnTo=${encodeURIComponent(destination)}`);
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 30_000 });
    await page.goto(destination);
  }
  async function openLearnerPage(page: Page, learner: { token: string; refreshToken: string }, destination: string) {
    const url = process.env.E2E_BASE_URL || 'http://localhost:3000';
    // Reuse the real session issued to the fixture by Auth.
    await page.context().addCookies([
      { name: 'accessToken', value: learner.token, url, httpOnly: true, sameSite: 'Lax' },
      { name: 'refreshToken', value: learner.refreshToken, url, httpOnly: true, sameSite: 'Lax' },
    ]);
    await page.goto(destination);
    await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
  }
  const readCourse = (id: string) => ok(creator.token, `/course/api/instructor/courses/${id}`);
  async function courseBudget(reserve = 40) {
    const { response } = await call(creator.token, '/course/api/categories');
    const remaining = Number(response.headers()['x-ratelimit-remaining-minute'] || response.headers()['ratelimit-remaining'] || 0);
    if (remaining < reserve) {
      const reset = Number(response.headers()['retry-after'] || response.headers()['ratelimit-reset'] || 60);
      await new Promise(resolve => setTimeout(resolve, (Math.min(60, Math.max(1, reset)) + 1) * 1000));
    }
  }

  async function article(kind: 'COURSE' | 'SKILL' | 'CONTENT', publish = true, titleSuffix = '') {
    const categories = await ok(creator.token, '/course/api/categories');
    const title = `${marker} ${kind}${titleSuffix ? ` ${titleSuffix}` : ''}`;
    if (kind === 'CONTENT') {
      const description = 'Technical fixture explaining bounded retries and idempotency.';
      const course = await ok(creator.token, '/course/api/courses', 'POST', {
        title, description, price: 0, categoryId: categories[0].id,
        creatorResourceKind: 'CONTENT', contentFormat: 'ARTICLE', idempotencyKey: randomUUID(),
      }, 201);
      courses.push(course.id);
      const curriculum = await ok(creator.token, `/course/api/courses/${course.id}/curriculum`);
      const chapter = curriculum.chapters[0];
      const lesson = chapter.lessons[0];
      const promise = {
        outcomes: [], targetLearners: ['Development learners'], prerequisites: [],
        workload: 'Five minutes reading', guidedLearningMinutes: 5, optionalPracticeMinutes: null,
        language: 'en', completionSummary: 'Explain bounded retries.', accessibilitySummary: 'Readable text article.',
      };
      const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;
      const current = await readCourse(course.id);
      await ok(creator.token, `/course/api/instructor/courses/${course.id}/draft-save`, 'POST', {
        commandId: randomUUID(), expectedRevision: current.draftRevision,
        metadata: { title, description, thumbnail, price: 0, level: 'BEGINNER', categoryId: categories[0].id },
        authoringDraft: {
          creatorContentFormat: 'ARTICLE',
          creatorContentDocument: { title, description, priceVnd: 0,
            lesson: { stableLessonKey: `lesson:${lesson.id}`, title: 'Safe retries', format: 'ARTICLE',
              source: { kind: 'TEXT', body: 'When an HTTP write times out, its outcome is uncertain. Keep the original request identifier, query its status, and reuse an idempotency key. Bound retries to avoid duplicate effects.' } }, practice: [] },
          promise, completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
        },
      });
      if (publish) {
        const input = { thumbnail, promise, completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] };
        const preflight = await ok(creator.token, `/course/api/instructor/courses/${course.id}/publish-preflight`, 'POST', input);
        expect(preflight.ready).toBe(true);
        expect(preflight.blockers).toEqual([]);
        await ok(creator.token, `/course/api/courses/${course.id}/publish`, 'POST', { ...input, expectedSourceFingerprint: preflight.sourceFingerprint });
      }
      return { ...(await readCourse(course.id)), chapterId: chapter.id, lessonId: lesson.id };
    }
    let course = await ok(creator.token, '/course/api/courses', 'POST', {
      title, description: 'A complete development article explaining safe HTTP retry behavior.',
      price: 0, creatorResourceKind: kind, categoryId: categories[0].id,
      idempotencyKey: randomUUID(),
    }, 201);
    courses.push(course.id);
    const chapter = await ok(creator.token, `/course/api/courses/${course.id}/chapters`, 'POST', {
      title: 'HTTP retry fundamentals', expectedRevision: course.draftRevision,
    }, 201);
    course = await readCourse(course.id);
    const lesson = await ok(creator.token, `/course/api/courses/${course.id}/chapters/${chapter.id}/lessons`, 'POST', {
      title: 'Retry the same operation safely', isFree: true, sourceType: 'UPLOAD', expectedRevision: course.draftRevision,
      content: 'When an HTTP write times out, its outcome is uncertain. Keep the original input and request identifier. Query the operation status before retrying. Reuse an idempotency key so a retry cannot create a second logical write. Bound the retry count and explain the result to the user.',
    }, 201);
    course = await readCourse(course.id);
    const promise = {
      outcomes: ['Explain bounded retries with an idempotency key.'], targetLearners: ['Beginning web developers'],
      prerequisites: ['Basic HTTP'], workload: 'Ten minutes reading and practice.', language: 'en',
      guidedLearningMinutes: 10, optionalPracticeMinutes: null,
      completionSummary: 'Read the lesson and identify the safe retry boundary.', accessibilitySummary: 'Readable text, no media required.',
      supportPromise: { hasDirectSupport: false, supportTermsSummary: 'Self-paced technical fixture.' },
    };
    const policy = { requiredAssessmentKeys: [], outcomeMappings: [{ outcome: promise.outcomes[0], lessonKeys: [`lesson:${lesson.id}`], assessmentVersionIds: [], assessmentEvidence: [] }] };
    const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;
    await ok(creator.token, `/course/api/courses/${course.id}`, 'PUT', {
      expectedRevision: course.draftRevision, thumbnail, authoringDraft: { promise, completionPolicy: policy },
    });
    if (publish) {
      const input = { thumbnail, promise, ...policy, completionMode: 'CONTENT_ONLY' };
      const preflight = await ok(creator.token, `/course/api/instructor/courses/${course.id}/publish-preflight`, 'POST', input);
      expect(preflight.blockers, 'complete fixture must pass real owner readiness').toEqual([]);
      expect(preflight.ready).toBe(true);
      await ok(creator.token, `/course/api/courses/${course.id}/publish`, 'POST', { ...input, expectedSourceFingerprint: preflight.sourceFingerprint });
    }
    return { ...(await readCourse(course.id)), chapterId: chapter.id, lessonId: lesson.id };
  }

  async function cleanup() {
    for (const id of paths) {
      const current = await call(creator.token, `/course/api/creator/learning-paths/${id}`);
      if (current.body.data && current.body.data.status !== 'ARCHIVED') {
        await ok(creator.token, `/course/api/creator/learning-paths/${id}/archive`, 'POST', {
          commandId: randomUUID(), expectedRevision: current.body.data.draftRevision, reason: 'Archive scenario-owned UI acceptance path.',
        });
      }
    }
    for (const id of courses) {
      const result = await call(admin, `/course/api/admin/courses/${id}/status`, 'PATCH', {
        status: 'ARCHIVED', reason: 'Archive scenario-owned UI acceptance course.', commandId: randomUUID(),
      });
      expect.soft(result.response.status(), 'scenario Course cleanup').toBe(200);
    }
    for (const id of users) {
      const result = await call(admin, `/auth/admin/users/${id}/status`, 'PATCH', {
        status: 'SUSPENDED', reason: 'Disable scenario-owned technical acceptance identity.', commandId: randomUUID(), idempotencyKey: randomUUID(),
      });
      expect.soft(result.response.status(), 'scenario identity cleanup').toBe(200);
    }
    for (const token of sessions) await call(token, '/auth/logout', 'POST');
    await client.dispose();
  }
  return { marker, creator, admin, actor, signIn, openLearnerPage, call, ok, article, readCourse, courseBudget, courses, paths, cleanup };
}
