import { describe, expect, it, vi } from 'vitest';
import { DEMO_COURSES } from '../../scripts/seed/development-demo.mjs';
import { seedPremiumArticleCourse } from '../../scripts/seed/development-demo-premium.mjs';

const actors = { creatorId: 'creator-id', reviewerId: 'reviewer-id', adminId: 'admin-id' };
const creatorToken = 'creator-token';
const reviewerToken = 'reviewer-token';
const adminToken = 'admin-token';
const fixture = DEMO_COURSES[1]!;

function ok(data: unknown, status = 200) {
  return { status, body: { success: true, code: status, data } };
}

function apiScenario(initialCourse?: Record<string, unknown>) {
  const calls: Array<{ path: string; options?: Record<string, unknown> }> = [];
  const course = {
    id: 'premium-course-id',
    title: fixture.title,
    slug: fixture.slugBase,
    instructorId: actors.creatorId,
    status: 'DRAFT',
    price: fixture.price,
    thumbnail: null as string | null,
    draftRevision: 0,
    activeVersionId: null as string | null,
    activeVersionNumber: null as number | null,
    completionPolicy: null as Record<string, unknown> | null,
    ...(initialCourse ?? {}),
  };
  let courseCreated = false;
  const chapters: Array<Record<string, unknown>> = [];
  const lessons: Array<Record<string, unknown>> = [];
  const submissions: Array<Record<string, unknown>> = [];
  let assessmentRecord: Record<string, any> | undefined;
  let dropSubmissionResponse = false;
  let dropReviewResponse = false;
  let dropPublishResponse = false;
  let guestPreviewStatus = 403;

  function instructorCourseSummary(source: Record<string, unknown>) {
    const { instructorId: _instructorId, categoryId: _categoryId, ...summary } = source;
    return summary;
  }

  const publishedVersionLessons = [{
    id: 'premium-version-lesson-id',
    stableLessonKey: 'lesson:premium-lesson-id',
    title: fixture.lessonTitle,
  }];

  const api = vi.fn(async (path: string, options: Record<string, unknown> = {}) => {
    calls.push({ path, options });
    const method = options.method ?? 'GET';
    const body = (options.body ?? {}) as Record<string, any>;
    if (path === '/course/api/instructor/courses' && method === 'GET') {
      return ok(course.status === 'PUBLISHED'
        ? [{ ...instructorCourseSummary(course), publishedVersionLessons }]
        : initialCourse || courseCreated ? [instructorCourseSummary(course)] : []);
    }
    if (path === '/course/api/categories' && method === 'GET') {
      return ok([{ id: 'backend-category', slug: 'nexedu-backend', name: 'Backend' }]);
    }
    if (path === '/course/api/courses' && method === 'POST') {
      courseCreated = true;
      Object.assign(course, { categoryId: body.categoryId, price: body.price, level: body.level, description: body.description });
      return ok(course, 201);
    }
    if (path === `/course/api/courses/${course.id}` && method === 'PUT') {
      Object.assign(course, { thumbnail: body.thumbnail, draftRevision: course.draftRevision + 1 });
      return ok(course);
    }
    if (path === `/course/api/courses/${course.id}/chapters` && method === 'POST') {
      const chapter = { id: 'premium-chapter-id', title: body.title, lessons: [] };
      chapters.push(chapter);
      course.draftRevision += 1;
      return ok(chapter, 201);
    }
    if (path === `/course/api/courses/${course.id}/chapters/premium-chapter-id/lessons` && method === 'POST') {
      const lesson = { id: 'premium-lesson-id', title: body.title, content: body.content, isFree: body.isFree, sourceType: body.sourceType };
      lessons.push(lesson);
      chapters[0]?.lessons?.push(lesson);
      course.draftRevision += 1;
      return ok(lesson, 201);
    }
    if (path.startsWith('/learning/api/assessments?courseId=') && method === 'GET') {
      const published = assessmentRecord?.versions[0]?.status === 'PUBLISHED'
        ? [{ ...assessmentRecord.versions[0], assessmentId: assessmentRecord.id, items: assessmentRecord.versions[0].items.map((item: Record<string, unknown>) => ({ itemKey: item.itemKey })) }]
        : [];
      return ok(published);
    }
    if (path.startsWith('/learning/api/assessments/authoring?courseId=') && method === 'GET') {
      const drafts = assessmentRecord?.versions[0]?.status === 'DRAFT' ? [assessmentRecord] : [];
      return ok(drafts);
    }
    if (path === '/learning/api/assessments' && method === 'POST') {
      assessmentRecord = {
        id: 'completion-assessment-id',
        courseId: body.courseId,
        scope: body.scope,
        versions: [{
          id: 'completion-assessment-version-id',
          versionNumber: 1,
          status: 'DRAFT',
          updatedAt: '2026-10-13T00:00:00.000Z',
          purpose: body.purpose,
          title: body.title,
          description: body.description,
          passScore: body.passScore,
          attemptLimit: body.attemptLimit,
          retryDelaySec: body.retryDelaySec,
          feedbackPolicy: body.feedbackPolicy,
          items: body.items,
        }],
      };
      return ok(assessmentRecord, 201);
    }
    if (path === '/learning/api/assessments/completion-assessment-id/publish' && method === 'POST') {
      assessmentRecord!.versions[0].status = 'PUBLISHED';
      return ok({ id: 'completion-assessment-version-id', status: 'PUBLISHED', updatedAt: body.expectedUpdatedAt }, 201);
    }
    if (path === `/course/api/instructor/courses/${course.id}/publish-preflight` && method === 'POST') return ok({ ready: true, sourceFingerprint: 'a'.repeat(64), blockers: [] });
    if (path === `/course/api/instructor/courses/${course.id}/submissions` && method === 'POST') {
      const existing = submissions.find((submission) => submission.commandId === body.commandId);
      if (existing) {
        return ok({
          submissionId: existing.id,
          courseId: existing.courseId,
          courseVersionId: existing.courseVersionId,
          status: existing.status,
          revision: existing.revision,
          sourceFingerprint: existing.sourceFingerprint,
          lessonCount: 1,
          replayed: true,
        }, 201);
      }
      const submission = {
        id: 'premium-submission-id',
        submissionId: 'premium-submission-id',
        commandId: body.commandId,
        courseId: course.id,
        courseVersionId: 'premium-course-version-id',
        status: 'SUBMITTED',
        revision: 1,
        sourceFingerprint: 'a'.repeat(64),
        publishInput: structuredClone(body.publishInput),
        frozenCompletionPolicy: {
          completionMode: body.publishInput.completionMode,
          requiredAssessmentKeys: structuredClone(body.publishInput.requiredAssessmentKeys),
          outcomeMappings: structuredClone(body.publishInput.outcomeMappings),
        },
        submittedBy: actors.creatorId,
      };
      submissions.push(submission);
      if (dropSubmissionResponse) {
        dropSubmissionResponse = false;
        throw new Error('simulated lost submission response');
      }
      return ok({
        submissionId: submission.id,
        courseId: submission.courseId,
        courseVersionId: submission.courseVersionId,
        status: submission.status,
        revision: submission.revision,
        sourceFingerprint: submission.sourceFingerprint,
        lessonCount: 1,
      }, 201);
    }
    if (path === '/course/api/admin/course-submissions?status=SUBMITTED' && method === 'GET') return ok({ submissions });
    if (path === '/course/api/admin/course-submissions/premium-submission-id/review' && method === 'POST') {
      submissions[0]!.status = 'APPROVED';
      submissions[0]!.reviewedBy = actors.reviewerId;
      submissions[0]!.revision = Number(body.expectedRevision) + 1;
      if (dropReviewResponse) {
        dropReviewResponse = false;
        throw new Error('simulated lost review response');
      }
      return ok(submissions[0]);
    }
    if (path.startsWith('/course/api/public/course-versions/') && path.includes('/free-preview?lessonVersionId=')) {
      return guestPreviewStatus === 403
        ? { status: 403, body: { success: false, code: 403, message: 'Free preview is not available', data: null, trace_id: 'trace-guest-preview' } }
        : { status: guestPreviewStatus, body: { success: true, code: guestPreviewStatus, message: 'unexpected premium content', data: { lesson: { content: fixture.article } }, trace_id: 'trace-guest-preview' } };
    }
    if (path === `/course/api/courses/${course.id}/publish` && method === 'POST') {
      const publishInput = submissions[0]?.publishInput as Record<string, any> | undefined;
      course.status = 'PUBLISHED';
      course.activeVersionId = 'premium-course-version-id';
      course.activeVersionNumber = 1;
      course.completionPolicy = publishInput?.completionMode === 'ASSESSED'
        ? { completionMode: 'ASSESSED', requiredAssessmentKeys: publishInput.requiredAssessmentKeys, outcomeMappings: publishInput.outcomeMappings }
        : { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [] };
      submissions[0]!.status = 'PUBLISHED';
      submissions[0]!.revision = Number(body.expectedRevision) + 1;
      const response = ok({ ...course, commandResult: { publishedVersionId: course.activeVersionId, versionNumber: 1 } });
      if (dropPublishResponse) {
        dropPublishResponse = false;
        throw new Error('simulated lost publish response');
      }
      return response;
    }
    if (path === `/course/api/instructor/courses/${course.id}` && method === 'GET') return ok(course);
    if (path === `/course/api/courses/${course.id}/curriculum` && method === 'GET') {
      return ok({ ...course, chapters, draftRevision: course.draftRevision });
    }
    if (path === `/course/api/instructor/courses/${course.id}/workflow` && method === 'GET') {
      return ok({
        courseId: course.id,
        status: course.status,
        draftRevision: course.draftRevision,
        publishedVersion: course.activeVersionId ? { id: course.activeVersionId, versionNumber: course.activeVersionNumber } : null,
        submissions: submissions.map((submission) => ({
          id: submission.id,
          courseVersionId: submission.courseVersionId,
          submittedBy: submission.submittedBy,
          editorIds: [actors.creatorId],
          draftRevision: course.draftRevision,
          revision: submission.revision,
          status: submission.status,
          reason: submission.reason ?? null,
          reviewedBy: submission.reviewedBy ?? null,
          reviewedAt: submission.reviewedAt ?? null,
          createdAt: '2026-10-13T00:00:00.000Z',
          updatedAt: '2026-10-13T00:00:00.000Z',
        })),
      });
    }
    if (path === '/course/api/admin/course-submissions/premium-submission-id' && method === 'GET') {
      const submission = submissions[0];
      return ok({
        submission: {
          ...submission,
          courseVersion: {
            id: submission?.courseVersionId,
            versionNumber: 1,
            price: fixture.price,
            sourceFingerprint: submission?.sourceFingerprint,
            completionPolicy: submission?.frozenCompletionPolicy,
            sections: [{
              lessons: [{
                stableLessonKey: 'lesson:premium-lesson-id',
                title: fixture.lessonTitle,
                type: 'ARTICLE',
                content: fixture.article,
              }],
            }],
          },
        },
        liveVersion: null,
        previousSubmissions: [],
      });
    }
    throw new Error(`Unexpected API request: ${String(method)} ${path}`);
  });
  return {
    api,
    calls,
    course,
    chapters,
    lessons,
    submissions,
    dropSubmissionResponseOnce: () => { dropSubmissionResponse = true; },
    dropReviewResponseOnce: () => { dropReviewResponse = true; },
    dropPublishResponseOnce: () => { dropPublishResponse = true; },
    setGuestPreviewStatus: (status: number) => { guestPreviewStatus = status; },
  };
}

function input(course: Record<string, unknown>, api: unknown, assertSnapshot = vi.fn(async () => ({ draftHash: 'draft', publishedHash: 'public' }))) {
  return {
    creatorToken,
    reviewerToken,
    adminToken,
    course: { actors, fixture, lessonType: 'ARTICLE', onCheckpoint: vi.fn(), ...course },
    api,
    assertSnapshot,
  };
}

describe('Premium Article development seed helper', () => {
  it('validates the Premium Article fixture and three distinct actors before using owner APIs', async () => {
    const scenario = apiScenario();
    const assertSnapshot = vi.fn();
    await expect(seedPremiumArticleCourse(input({ actors: { ...actors, reviewerId: actors.creatorId } }, scenario.api, assertSnapshot)))
      .rejects.toThrow(/distinct.*Creator.*reviewer.*Admin/i);
    expect(scenario.api).not.toHaveBeenCalled();
    expect(assertSnapshot).not.toHaveBeenCalled();
    await expect(seedPremiumArticleCourse(input({ fixture: { ...fixture, price: 0 } }, scenario.api, assertSnapshot)))
      .rejects.toThrow(/Premium fixture.*DEMO_COURSES\[1\]/i);
  });

  it('publishes a premium Article with Learning-owned completion evidence through independent review and Admin publication', async () => {
    const scenario = apiScenario();
    const checkpoints: Record<string, unknown>[] = [];
    const baseline = { draftHash: 'draft-r32', publishedHash: 'public-r31', revision: 32 };
    const afterSnapshot = { draftHash: 'draft-r32', publishedHash: 'public-r31', revision: 32 };
    const assertSnapshot = vi.fn(async (_api: unknown, token: string, before?: unknown) => {
      expect(token).toBe(adminToken);
      if (before) expect(before).toEqual(baseline);
      return before ? afterSnapshot : baseline;
    });

    const result = await seedPremiumArticleCourse({
      ...input({}, scenario.api, assertSnapshot),
      course: {
        actors,
        fixture,
        lessonType: 'ARTICLE',
        onCheckpoint: async (checkpoint: Record<string, unknown>) => { checkpoints.push(structuredClone(checkpoint)); },
      },
    });

    const assessmentCreate = scenario.calls.find(({ path }) => path === '/learning/api/assessments');
    expect(assessmentCreate?.options?.body).toMatchObject({ purpose: 'COURSE_COMPLETION', scope: 'FINAL_COURSE' });
    const assessmentPublish = scenario.calls.find(({ path }) => path.endsWith('/publish') && path.startsWith('/learning/'));
    expect(assessmentPublish?.options?.token).toBe(creatorToken);
    const preflight = scenario.calls.find(({ path }) => path.endsWith('/publish-preflight'));
    expect(preflight?.options?.body).toMatchObject({ completionMode: 'ASSESSED', requiredAssessmentKeys: ['completion-assessment-version-id'] });
    const publishInput = (preflight?.options?.body ?? {}) as Record<string, any>;
    expect(publishInput.outcomeMappings).toHaveLength(fixture.outcomes.length);
    expect(publishInput.outcomeMappings.every((mapping: any) => mapping.lessonKeys.includes('lesson:premium-lesson-id')
      && mapping.assessmentVersionIds.includes('completion-assessment-version-id')
      && mapping.assessmentEvidence.some((evidence: any) => evidence.assessmentVersionId === 'completion-assessment-version-id' && evidence.itemKeys.length > 0))).toBe(true);
    const submission = scenario.calls.find(({ path }) => path.endsWith('/submissions') && path.includes('/instructor/'));
    expect(submission?.options?.token).toBe(creatorToken);
    const review = scenario.calls.find(({ path }) => path.endsWith('/review'));
    expect(review?.options?.token).toBe(reviewerToken);
    const publish = scenario.calls.find(({ path }) => path.endsWith('/publish') && path.startsWith('/course/'));
    expect(publish?.options?.token).toBe(adminToken);
    expect(publish?.options?.body).toMatchObject({ expectedRevision: 2, expectedDraftRevision: 3 });
    expect(publish?.options?.body).not.toHaveProperty('publishInput');
    expect(scenario.course).toMatchObject({ status: 'PUBLISHED', price: 149000, activeVersionNumber: 1 });
    expect(result).toMatchObject({ courseId: 'premium-course-id', versionId: 'premium-course-version-id', price: 149000 });
    expect(result.outcomeMappings).toEqual(scenario.submissions[0]?.frozenCompletionPolicy.outcomeMappings);
    expect(result.accessStatus).toEqual({ guest: 'LOCKED', learnerEntitlement: 'NOT_CONFIGURED' });
    expect(scenario.calls.some(({ path, options }) => path.includes('/free-preview?lessonVersionId=') && !options?.token)).toBe(true);
    expect(checkpoints.map(({ phase }) => phase)).toContain('PUBLISHED');
    expect(assertSnapshot).toHaveBeenCalledTimes(2);
    expect(assertSnapshot.mock.calls[1]?.[2]).toEqual(baseline);
    expect(scenario.calls.some(({ path }) => /payment|enrollment|entitlement|\/enroll/i.test(path))).toBe(false);
  });

  it('replays a pending submission with the same receipt-bound command after a lost response', async () => {
    const scenario = apiScenario();
    scenario.dropSubmissionResponseOnce();
    let checkpoint: Record<string, unknown> | undefined;
    const run = (resumeCheckpoint?: Record<string, unknown>) => seedPremiumArticleCourse({
      ...input(resumeCheckpoint ? { checkpoint: resumeCheckpoint } : {}, scenario.api),
      course: {
        actors,
        fixture,
        lessonType: 'ARTICLE',
        ...(resumeCheckpoint ? { checkpoint: resumeCheckpoint } : {}),
        onCheckpoint: async (next: Record<string, unknown>) => { checkpoint = structuredClone(next); },
      },
    });

    await expect(run()).rejects.toThrow('simulated lost submission response');
    expect(checkpoint?.phase).toBe('SUBMISSION_PENDING');

    const result = await run(checkpoint);
    const submitCalls = scenario.calls.filter(({ path, options }) => path.endsWith('/submissions') && options?.method === 'POST');
    expect(submitCalls).toHaveLength(2);
    expect(submitCalls[1]?.options?.body).toEqual(submitCalls[0]?.options?.body);
    expect((submitCalls[0]?.options?.body as Record<string, unknown>).expectedSourceFingerprint).toBe('a'.repeat(64));
    expect(scenario.submissions).toHaveLength(1);
    expect(result).toMatchObject({ status: 'PUBLISHED', courseId: 'premium-course-id' });
  });

  it('recovers an approved workflow after the review response is lost', async () => {
    const scenario = apiScenario();
    scenario.dropReviewResponseOnce();
    let checkpoint: Record<string, unknown> | undefined;
    const run = (resumeCheckpoint?: Record<string, unknown>) => seedPremiumArticleCourse({
      ...input(resumeCheckpoint ? { checkpoint: resumeCheckpoint } : {}, scenario.api),
      course: {
        actors,
        fixture,
        lessonType: 'ARTICLE',
        ...(resumeCheckpoint ? { checkpoint: resumeCheckpoint } : {}),
        onCheckpoint: async (next: Record<string, unknown>) => { checkpoint = structuredClone(next); },
      },
    });

    await expect(run()).rejects.toThrow('simulated lost review response');
    expect(checkpoint?.phase).toBe('SUBMITTED');

    const result = await run(checkpoint);
    expect(scenario.calls.filter(({ path }) => path.endsWith('/review'))).toHaveLength(1);
    expect(result).toMatchObject({ status: 'PUBLISHED', courseId: 'premium-course-id' });
  });

  it('recovers published workflow state after the Admin publish response is lost', async () => {
    const scenario = apiScenario();
    scenario.dropPublishResponseOnce();
    let checkpoint: Record<string, unknown> | undefined;
    const run = (resumeCheckpoint?: Record<string, unknown>) => seedPremiumArticleCourse({
      ...input(resumeCheckpoint ? { checkpoint: resumeCheckpoint } : {}, scenario.api),
      course: {
        actors,
        fixture,
        lessonType: 'ARTICLE',
        ...(resumeCheckpoint ? { checkpoint: resumeCheckpoint } : {}),
        onCheckpoint: async (next: Record<string, unknown>) => { checkpoint = structuredClone(next); },
      },
    });

    await expect(run()).rejects.toThrow('simulated lost publish response');
    expect(checkpoint?.phase).toBe('PUBLISH_PENDING');

    const result = await run(checkpoint);
    expect(scenario.calls.filter(({ path, options }) => path.endsWith('/publish') && path.startsWith('/course/') && options?.method === 'POST'))
      .toHaveLength(1);
    expect(result).toMatchObject({ status: 'PUBLISHED', courseId: 'premium-course-id' });
  });

  it('does not report guest premium access as locked unless the exact preview probe returns 403', async () => {
    const scenario = apiScenario();
    scenario.setGuestPreviewStatus(200);
    await expect(seedPremiumArticleCourse(input({}, scenario.api)))
      .rejects.toThrow(/guest premium article preview must return HTTP 403/i);
    expect(scenario.calls.some(({ path }) => path.includes('/free-preview?lessonVersionId='))).toBe(true);
  });

  it('refuses a same-title Course without a task-owned checkpoint instead of adopting or duplicating it', async () => {
    const scenario = apiScenario();
    const listedCourse = { id: 'unreceipted-course', title: fixture.title, slug: fixture.slugBase, price: fixture.price, status: 'DRAFT' };
    scenario.api.mockImplementation(async (path, options = {}) => {
      scenario.calls.push({ path, options });
      if (path === '/course/api/instructor/courses' && options.method !== 'POST') return ok([listedCourse]);
      if (path === '/course/api/categories' && options.method !== 'POST') return ok([{ id: 'backend-category', slug: 'nexedu-backend', name: 'Backend' }]);
      throw new Error(`Unexpected mutation after matching history: ${path}`);
    });
    await expect(seedPremiumArticleCourse(input({}, scenario.api)))
      .rejects.toThrow(/exists without.*checkpoint|receipt|provenance/i);
    expect(scenario.calls.some(({ options }) => options?.method === 'POST' || options?.method === 'PUT')).toBe(false);
  });

  it('fails closed on a pending mutation checkpoint whose API outcome is unknown', async () => {
    const scenario = apiScenario();
    const pending = {
      fixtureKey: fixture.key,
      creatorId: actors.creatorId,
      courseId: 'premium-course-id',
      slug: fixture.slugBase,
      draftRevision: 0,
      phase: 'THUMBNAIL_PENDING',
      thumbnail: 'http://localhost:3000/demo/courses/api-co-kiem-soat.svg',
      categoryId: 'backend-category',
      categorySlug: 'nexedu-backend',
    };
    await expect(seedPremiumArticleCourse(input({ checkpoint: pending }, scenario.api)))
      .rejects.toThrow(/pending|outcome.*unknown|reconcile|provenance|receipt/i);
    expect(scenario.calls.some(({ options }) => options?.method === 'POST' || options?.method === 'PUT')).toBe(false);
  });
});
