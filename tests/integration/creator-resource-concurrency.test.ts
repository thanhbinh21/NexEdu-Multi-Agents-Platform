import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';

type Envelope<T> = {
  success: boolean;
  code: number;
  message: string;
  data: T;
  trace_id: string;
};

type Submission = {
  submissionId: string;
  courseId: string;
  courseVersionId: string;
  revision: number;
  status: string;
  sourceFingerprint: string;
  replayed?: boolean;
};

type Mapping = {
  id: string;
  revision: number;
  status: string;
  catalogRevision: number;
  replayed: boolean;
};

const enabled = process.env.CREATOR_RESOURCE_CONCURRENCY_TEST === 'true';
const apiBase = process.env.KONG_BASE_URL || 'http://localhost:8000';
const tokens: Record<string, string> = {};
let courseId = '';
let submissionId = '';
let submissionRevision = 0;
let courseVersionId = '';
let mappingId = '';
let mappingRevision = 0;
let mappingCatalogRevision = 0;
let wasPublished = false;

async function request<T = unknown>(path: string, method = 'GET', data?: unknown, actor = 'instructor') {
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(tokens[actor] ? { Authorization: `Bearer ${tokens[actor]}` } : {}),
    },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json() as Envelope<T>;
  return { status: response.status, body };
}

function expectOk<T>(response: { status: number; body: Envelope<T> }, status = 200): T {
  expect(response.status, response.body.message).toBe(status);
  expect(response.body.success).toBe(true);
  expect(response.body.code).toBe(status);
  expect(response.body.trace_id).toBeTruthy();
  return response.body.data;
}

const publishInput = {
  completionMode: 'CONTENT_ONLY',
  requiredAssessmentKeys: [] as string[],
  promise: {
    outcomes: ['Explain the concurrency fixture concept'],
    targetLearners: ['Developers verifying command replay behavior'],
    prerequisites: [],
    workload: '20 minutes',
    guidedLearningMinutes: 20,
    optionalPracticeMinutes: 0,
    language: 'vi',
    completionSummary: 'Read the fixture lesson.',
    supportPromise: { hasDirectSupport: false },
  },
  outcomeMappings: [] as Array<{
    outcome: string;
    lessonKeys: string[];
    assessmentVersionIds: string[];
    assessmentEvidence: never[];
  }>,
};

describe.runIf(enabled)('Creator resource workflow concurrency through Kong', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'development';
    loadDevelopmentIdentityEnv();
    for (const identity of resolveDevelopmentIdentities()) {
      const response = await fetch(`${apiBase}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: identity.email, password: identity.password }),
        signal: AbortSignal.timeout(30_000),
      });
      expect(response.status, `Development ${identity.role} identity login`).toBe(200);
      const body = await response.json() as { data: { accessToken: string } };
      tokens[identity.role.toLowerCase()] ??= body.data.accessToken;
    }
  }, 60_000);

  afterAll(async () => {
    if (!courseId || !tokens.instructor) return;

    if (courseVersionId) {
      const ownedMappings = await request<{
        mappings: Array<{ id: string; revision: number; status: string }>;
      }>(`/course/api/creator/roadmap/mappings?courseVersionId=${courseVersionId}`);
      if (ownedMappings.status === 200) {
        const catalog = await request<{ revision: number }>('/course/api/admin/roadmaps/state', 'GET', undefined, 'admin');
        for (const mapping of ownedMappings.body.data.mappings) {
          if (['WITHDRAWN', 'REJECTED'].includes(mapping.status)) continue;
          const withdrawn = await request<Mapping>(`/course/api/creator/roadmap/mappings/${mapping.id}/withdraw`, 'POST', {
            commandId: randomUUID(),
            expectedRevision: mapping.revision,
            expectedCatalogRevision: catalog.body.data.revision,
            reason: 'Withdraw task-owned concurrency fixture mapping.',
          });
          expect(withdrawn.status, withdrawn.body.message).toBe(200);
          expect(withdrawn.body.data.status).toBe('WITHDRAWN');
        }
      }
    }

    const latestCourse = await request<{ status: string }>(`/course/api/courses/${courseId}`);
    if (wasPublished || latestCourse.body.data?.status === 'PUBLISHED') {
      const hidden = await request<{ status: string }>(`/course/api/admin/courses/${courseId}/status`, 'PATCH', {
        status: 'ARCHIVED',
        reason: 'Hide task-owned Creator concurrency fixture after technical verification.',
        commandId: randomUUID(),
      }, 'admin');
      expect(hidden.status, hidden.body.message).toBe(200);
      expect(hidden.body.data.status).toBe('ARCHIVED');
      return;
    }

    if (submissionId) {
      const withdrawn = await request(`/course/api/instructor/submissions/${submissionId}/withdraw`, 'POST', {
        commandId: randomUUID(),
        expectedRevision: submissionRevision,
        reason: 'Withdraw task-owned concurrency fixture after technical verification.',
      });
      expect(withdrawn.status, withdrawn.body.message).toBe(200);
    }

    const latest = await request<{ draftRevision: number }>(`/course/api/courses/${courseId}`);
    if (latest.status === 200) {
      const archived = await request(`/course/api/instructor/courses/${courseId}/draft-archive`, 'POST', {
        commandId: randomUUID(),
        expectedRevision: latest.body.data.draftRevision,
        reason: 'Archive task-owned concurrency fixture after technical verification.',
      });
      expect(archived.status, archived.body.message).toBe(200);
      expect(archived.body.data.status).toBe('ARCHIVED');
    }
  }, 90_000);

  it('serializes draft save, submit, publish, and mapping commands with exact replay receipts', async () => {
    expect(tokens.instructor).toBeDefined();
    expect(tokens.admin).toBeDefined();
    expect(tokens.student).toBeDefined();

    const created = expectOk(await request<{ id: string; draftRevision: number }>(
      '/course/api/courses',
      'POST',
      {
        title: `Creator Concurrency ${Date.now()}`,
        description: 'Task-owned development fixture for real Kong command concurrency.',
        price: 0,
        level: 'BEGINNER',
      },
    ), 201);
    courseId = created.id;

    const saveCommandId = randomUUID();
    const saveBody = {
      commandId: saveCommandId,
      expectedRevision: created.draftRevision,
      metadata: { description: 'Task-owned development fixture with a serialized draft save.' },
    };
    const concurrentSaves = await Promise.all([
      request<{ draftRevision: number; replayed: boolean }>(`/course/api/instructor/courses/${courseId}/draft-save`, 'POST', saveBody),
      request<{ draftRevision: number; replayed: boolean }>(`/course/api/instructor/courses/${courseId}/draft-save`, 'POST', saveBody),
    ]);
    const saveResults = concurrentSaves.map((response) => expectOk(response));
    expect(saveResults.map((result) => result.draftRevision)).toEqual([created.draftRevision + 1, created.draftRevision + 1]);
    expect(saveResults.map((result) => result.replayed).sort()).toEqual([false, true]);
    const saveReplay = expectOk(await request<{ draftRevision: number; replayed: boolean }>(
      `/course/api/instructor/courses/${courseId}/draft-save`, 'POST', saveBody,
    ));
    expect(saveReplay).toMatchObject({ draftRevision: created.draftRevision + 1, replayed: true });
    const saveConflict = await request(`/course/api/instructor/courses/${courseId}/draft-save`, 'POST', {
      ...saveBody,
      metadata: { description: 'Different parameters reusing the completed command ID.' },
    });
    expect(saveConflict.status).toBe(409);
    const wrongActorSave = await request(`/course/api/instructor/courses/${courseId}/draft-save`, 'POST', saveBody, 'student');
    expect([401, 403]).toContain(wrongActorSave.status);

    let draftRevision = created.draftRevision + 1;
    expectOk(await request(`/course/api/courses/${courseId}`, 'PUT', {
      thumbnail: 'https://example.com/creator-concurrency-fixture.png',
      expectedRevision: draftRevision,
    }));
    draftRevision += 1;
    const chapter = expectOk(await request<{ id: string }>(`/course/api/courses/${courseId}/chapters`, 'POST', {
      title: 'Concurrency fixture chapter', expectedRevision: draftRevision,
    }), 201);
    draftRevision += 1;
    const lesson = expectOk(await request<{ id: string }>(`/course/api/courses/${courseId}/chapters/${chapter.id}/lessons`, 'POST', {
      title: 'Concurrency fixture lesson',
      isFree: true,
      content: 'This ARTICLE exists only to verify exact workflow command replay through Kong.',
      expectedRevision: draftRevision,
    }), 201);
    draftRevision += 1;

    const outcome = 'Explain the concurrency fixture concept';
    publishInput.outcomeMappings = [{
      outcome,
      lessonKeys: [`lesson:${lesson.id}`],
      assessmentVersionIds: [],
      assessmentEvidence: [],
    }];
    const readiness = expectOk(await request<{ ready: boolean; blockers: unknown[]; sourceFingerprint: string; draftRevision: number }>(
      `/course/api/instructor/courses/${courseId}/publish-preflight`, 'POST', publishInput,
    ));
    expect(readiness.ready, JSON.stringify(readiness.blockers)).toBe(true);
    let sourceFingerprint = readiness.sourceFingerprint;

    const submitBody = () => ({
      commandId: randomUUID(),
      expectedRevision: draftRevision,
      expectedSourceFingerprint: sourceFingerprint,
      publishInput,
    });
    const firstSubmitBody = submitBody();
    const saveVsSubmit = await Promise.all([
      request<Submission>(`/course/api/instructor/courses/${courseId}/submissions`, 'POST', firstSubmitBody),
      request<{ draftRevision: number }>(`/course/api/instructor/courses/${courseId}/draft-save`, 'POST', {
        commandId: randomUUID(),
        expectedRevision: draftRevision,
        metadata: { description: 'Task-owned save racing the frozen review submission.' },
      }),
    ]);
    const submitVsSaveResponse = saveVsSubmit[0];
    const saveVsSubmitResponse = saveVsSubmit[1];
    const submitWon = submitVsSaveResponse.status === 201;
    const saveWon = saveVsSubmitResponse.status === 200;
    expect(Number(submitWon) + Number(saveWon)).toBe(1);
    expect(submitWon ? saveVsSubmitResponse.status : submitVsSaveResponse.status).toBe(409);

    let firstSubmission: Submission;
    if (submitWon) {
      firstSubmission = expectOk(submitVsSaveResponse, 201);
    } else {
      expectOk(saveVsSubmitResponse);
      draftRevision += 1;
      const refreshedReadiness = expectOk(await request<{ ready: boolean; blockers: unknown[]; sourceFingerprint: string }>(
        `/course/api/instructor/courses/${courseId}/publish-preflight`, 'POST', publishInput,
      ));
      expect(refreshedReadiness.ready, JSON.stringify(refreshedReadiness.blockers)).toBe(true);
      sourceFingerprint = refreshedReadiness.sourceFingerprint;
      firstSubmission = expectOk(await request<Submission>(
        `/course/api/instructor/courses/${courseId}/submissions`, 'POST', submitBody(),
      ), 201);
    }
    submissionId = firstSubmission.submissionId;
    submissionRevision = firstSubmission.revision;
    courseVersionId = firstSubmission.courseVersionId;
    expect(firstSubmission.status).toBe('SUBMITTED');

    const reviewVsEditBody = {
      commandId: randomUUID(),
      expectedRevision: submissionRevision,
      decision: 'REQUEST_CHANGES',
      reason: 'Task-owned race verifies edits unlock only after review commits.',
    } as const;
    const reviewVsEdit = await Promise.all([
      request<{ status: string; revision: number }>(
        `/course/api/admin/course-submissions/${submissionId}/review`, 'POST', reviewVsEditBody, 'admin',
      ),
      request<{ draftRevision: number }>(`/course/api/instructor/courses/${courseId}/draft-save`, 'POST', {
        commandId: randomUUID(),
        expectedRevision: draftRevision,
        metadata: { description: 'Task-owned author save racing Admin review.' },
      }),
    ]);
    const reviewVsEditResult = expectOk(reviewVsEdit[0]);
    expect(reviewVsEditResult.status).toBe('CHANGES_REQUESTED');
    expect([200, 409]).toContain(reviewVsEdit[1].status);
    if (reviewVsEdit[1].status === 200) {
      const savedEdit = expectOk(reviewVsEdit[1]);
      draftRevision = savedEdit.draftRevision;
    } else {
      expect(reviewVsEdit[1].body.message).toMatch(/SUBMISSION_LOCKED|revision|conflict/i);
    }
    const reviewedWorkflow = expectOk(await request<{
      draftRevision: number;
      status: string;
      activeSubmission: { submissionId: string; status: string; sourceFingerprint: string } | null;
      publishedVersion: { id: string; versionNumber: number } | null;
      submissions: Array<{ id: string; status: string; courseVersionId: string }>;
    }>(`/course/api/instructor/courses/${courseId}/workflow`));
    expect(reviewedWorkflow).toMatchObject({
      draftRevision,
      status: 'DRAFT',
      activeSubmission: null,
      publishedVersion: null,
    });
    expect(reviewedWorkflow.submissions).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: submissionId,
        status: 'CHANGES_REQUESTED',
        courseVersionId: firstSubmission.courseVersionId,
      }),
    ]));

    const revisionReadiness = expectOk(await request<{ ready: boolean; blockers: unknown[]; sourceFingerprint: string }>(
      `/course/api/instructor/courses/${courseId}/publish-preflight`, 'POST', publishInput,
    ));
    expect(revisionReadiness.ready, JSON.stringify(revisionReadiness.blockers)).toBe(true);
    const acceptedSubmitBody = {
      commandId: randomUUID(),
      expectedRevision: draftRevision,
      expectedSourceFingerprint: revisionReadiness.sourceFingerprint,
      publishInput,
    };
    const revisionSubmission = expectOk(await request<Submission>(
      `/course/api/instructor/courses/${courseId}/submissions`, 'POST', acceptedSubmitBody,
      'instructor',
    ), 201);
    expect(revisionSubmission.status).toBe('SUBMITTED');
    submissionId = revisionSubmission.submissionId;
    submissionRevision = revisionSubmission.revision;
    courseVersionId = revisionSubmission.courseVersionId;
    sourceFingerprint = revisionSubmission.sourceFingerprint;
    const submitReplay = expectOk(await request<Submission>(
      `/course/api/instructor/courses/${courseId}/submissions`, 'POST', acceptedSubmitBody,
    ), 201);
    expect(submitReplay).toMatchObject({ submissionId, replayed: true, status: 'SUBMITTED' });
    const submitConflict = await request(`/course/api/instructor/courses/${courseId}/submissions`, 'POST', {
      ...acceptedSubmitBody,
      publishInput: { ...publishInput, promise: { ...publishInput.promise, workload: '21 minutes' } },
    });
    expect(submitConflict.status).toBe(409);
    const wrongActorSubmit = await request(`/course/api/instructor/courses/${courseId}/submissions`, 'POST', acceptedSubmitBody, 'student');
    expect([401, 403]).toContain(wrongActorSubmit.status);
    const crossActorSubmit = await request(`/course/api/instructor/courses/${courseId}/submissions`, 'POST', acceptedSubmitBody, 'admin');
    expect(crossActorSubmit.status).toBe(409);

    const approved = expectOk(await request<{ status: string; revision: number }>(
      `/course/api/admin/course-submissions/${submissionId}/review`,
      'POST',
      {
        commandId: randomUUID(),
        expectedRevision: submissionRevision,
        decision: 'APPROVE',
        reason: 'Approve task-owned technical concurrency fixture.',
      },
      'admin',
    ));
    expect(approved.status).toBe('APPROVED');
    submissionRevision = approved.revision;

    const publishBody = {
      commandId: randomUUID(),
      submissionId,
      expectedRevision: submissionRevision,
      expectedDraftRevision: draftRevision,
      expectedSourceFingerprint: sourceFingerprint,
    };
    const concurrentPublishes = await Promise.all([
      request<{ status: string; activeVersionId: string; activeVersionNumber: number; commandResult: { replayed: boolean } }>(
        `/course/api/courses/${courseId}/publish`, 'POST', publishBody, 'admin',
      ),
      request<{ status: string; activeVersionId: string; activeVersionNumber: number; commandResult: { replayed: boolean } }>(
        `/course/api/courses/${courseId}/publish`, 'POST', publishBody, 'admin',
      ),
    ]);
    const publishResults = concurrentPublishes.map((response) => expectOk(response));
    expect(publishResults.map((result) => result.status)).toEqual(['PUBLISHED', 'PUBLISHED']);
    expect(publishResults[0].activeVersionId).toBeTruthy();
    expect(publishResults[0].activeVersionId).toBe(courseVersionId);
    const version1Number = publishResults[0].activeVersionNumber;
    expect(version1Number).toBeGreaterThan(0);
    expect(publishResults[0].activeVersionId).toBe(publishResults[1].activeVersionId);
    expect(publishResults.map((result) => result.commandResult.replayed).sort()).toEqual([false, true]);
    wasPublished = true;
    const publishReplay = expectOk(await request<{ status: string; activeVersionId: string; commandResult: { replayed: boolean } }>(
      `/course/api/courses/${courseId}/publish`, 'POST', publishBody, 'admin',
    ));
    expect(publishReplay.commandResult.replayed).toBe(true);
    const crossActorPublish = await request(`/course/api/courses/${courseId}/publish`, 'POST', publishBody, 'instructor');
    expect(crossActorPublish.status).toBe(409);
    const publishConflict = await request(`/course/api/courses/${courseId}/publish`, 'POST', {
      ...publishBody,
      expectedDraftRevision: draftRevision + 1,
    }, 'admin');
    expect(publishConflict.status).toBe(409);

    const version1Id = publishResults[0].activeVersionId;
    const enrollment = await request(`/learning/api/courses/${courseId}/enroll`, 'POST', {}, 'student');
    expect([200, 201]).toContain(enrollment.status);
    const pinnedV1 = expectOk(await request<{ courseVersionId: string; status: string }>(
      `/learning/api/courses/${courseId}/enrollment-status`, 'GET', undefined, 'student',
    ));
    expect(pinnedV1).toMatchObject({ courseVersionId: version1Id, status: 'ACTIVE' });

    const v1Manifest = expectOk(await request<{
      resources: Array<{ selector: { kind: string; courseVersionId: string; lessonVersionId?: string } }>;
    }>(`/course/api/creator/roadmap/resources?courseId=${courseId}&courseVersionId=${version1Id}`));
    const v1LessonSelector = v1Manifest.resources.find((resource) => resource.selector.kind === 'LESSON')?.selector;
    expect(v1LessonSelector?.lessonVersionId).toBeTruthy();
    const pinnedLearningV1 = expectOk(await request<{
      course: { courseVersionId: string; courseVersionNumber: number };
      progressPercent: number;
      chapters: Array<{ lessons: Array<{ content: string }> }>;
    }>(`/learning/api/learn/${courseId}`, 'GET', undefined, 'student'));
    expect(pinnedLearningV1.course).toMatchObject({ courseVersionId: version1Id, courseVersionNumber: version1Number });
    expect(pinnedLearningV1.progressPercent).toBe(0);
    expect(pinnedLearningV1.chapters.flatMap((section) => section.lessons.map((item) => item.content)))
      .toContain('This ARTICLE exists only to verify exact workflow command replay through Kong.');

    const revisedLesson = expectOk(await request(`/course/api/courses/${courseId}/chapters/${chapter.id}/lessons/${lesson.id}`, 'PUT', {
      content: 'This second-version ARTICLE exists only to verify a stable v1 learner pin and exact free v2 access.',
      expectedRevision: draftRevision,
    }));
    expect(revisedLesson).toBeTruthy();
    draftRevision += 1;
    const v2Readiness = expectOk(await request<{ ready: boolean; blockers: unknown[]; sourceFingerprint: string; draftRevision: number }>(
      `/course/api/instructor/courses/${courseId}/publish-preflight`, 'POST', publishInput,
    ));
    expect(v2Readiness.ready, JSON.stringify(v2Readiness.blockers)).toBe(true);
    const v2Submission = expectOk(await request<Submission>(
      `/course/api/instructor/courses/${courseId}/submissions`,
      'POST',
      {
        commandId: randomUUID(),
        expectedRevision: draftRevision,
        expectedSourceFingerprint: v2Readiness.sourceFingerprint,
        publishInput,
      },
      'instructor',
    ), 201);
    expect(v2Submission.status).toBe('SUBMITTED');
    const v2Approved = expectOk(await request<{ status: string; revision: number }>(
      `/course/api/admin/course-submissions/${v2Submission.submissionId}/review`,
      'POST',
      {
        commandId: randomUUID(),
        expectedRevision: v2Submission.revision,
        decision: 'APPROVE',
        reason: 'Approve task-owned second-version pin fixture.',
      },
      'admin',
    ));
    expect(v2Approved.status).toBe('APPROVED');
    const v2Published = expectOk(await request<{ status: string; activeVersionId: string; activeVersionNumber: number }>(
      `/course/api/courses/${courseId}/publish`,
      'POST',
      {
        commandId: randomUUID(),
        submissionId: v2Submission.submissionId,
        expectedRevision: v2Approved.revision,
        expectedDraftRevision: draftRevision,
        expectedSourceFingerprint: v2Readiness.sourceFingerprint,
      },
      'admin',
    ));
    expect(v2Published).toMatchObject({ status: 'PUBLISHED', activeVersionNumber: version1Number + 1 });
    expect(v2Published.activeVersionId).not.toBe(version1Id);
    const enrollmentAfterV2 = expectOk(await request<{ courseVersionId: string; status: string }>(
      `/learning/api/courses/${courseId}/enrollment-status`, 'GET', undefined, 'student',
    ));
    expect(enrollmentAfterV2).toMatchObject({ courseVersionId: version1Id, status: 'ACTIVE' });
    const pinnedLearningAfterV2 = expectOk(await request<{
      course: { courseVersionId: string; courseVersionNumber: number };
      progressPercent: number;
      chapters: Array<{ lessons: Array<{ content: string }> }>;
    }>(`/learning/api/learn/${courseId}`, 'GET', undefined, 'student'));
    expect(pinnedLearningAfterV2.course).toMatchObject({ courseVersionId: version1Id, courseVersionNumber: version1Number });
    expect(pinnedLearningAfterV2.progressPercent).toBe(0);
    expect(pinnedLearningAfterV2.chapters.flatMap((section) => section.lessons.map((item) => item.content)))
      .toContain('This ARTICLE exists only to verify exact workflow command replay through Kong.');

    const v2Manifest = expectOk(await request<{
      resources: Array<{ selector: { kind: string; courseVersionId: string; lessonVersionId?: string } }>;
    }>(`/course/api/creator/roadmap/resources?courseId=${courseId}&courseVersionId=${v2Published.activeVersionId}`));
    const v2LessonSelector = v2Manifest.resources.find((resource) => resource.selector.kind === 'LESSON')?.selector;
    expect(v2LessonSelector?.lessonVersionId).toBeTruthy();
    const accessViews = expectOk(await request<Array<{
      selector: { courseVersionId: string; lessonVersionId?: string };
      access: string;
      action: string;
      href: string | null;
      enrolledVersionId: string | null;
    }>>('/learning/api/resource-access/resolve', 'POST', {
      requests: [
        { courseId, selector: v1LessonSelector },
        { courseId, selector: v2LessonSelector },
      ],
    }, 'student'));
    expect(accessViews).toHaveLength(2);
    expect(accessViews[0]).toMatchObject({
      selector: { courseVersionId: version1Id },
      access: 'ACTIVE',
      action: 'OPEN',
      enrolledVersionId: version1Id,
    });
    expect(accessViews[0].href).toContain(`/learn/${courseId}`);
    expect(accessViews[1]).toMatchObject({
      selector: { courseVersionId: v2Published.activeVersionId },
      access: 'FREE',
      action: 'READ_FREE',
      enrolledVersionId: version1Id,
    });
    const currentCourse = expectOk(await request<{ slug: string }>(`/course/api/courses/${courseId}`));
    expect(accessViews[1].href).toBe(
      `/courses/${encodeURIComponent(currentCourse.slug)}/resources/${encodeURIComponent(v2Published.activeVersionId)}?lessonId=${encodeURIComponent(v2LessonSelector!.lessonVersionId!)}`,
    );
    const freeV2 = expectOk(await request<{
      courseVersionId: string;
      lesson: { id: string; type: string; content: string };
    }>(`/course/api/public/course-versions/${v2Published.activeVersionId}/free-preview?lessonVersionId=${v2LessonSelector!.lessonVersionId}`));
    expect(freeV2.courseVersionId).toBe(v2Published.activeVersionId);
    expect(freeV2.lesson).toMatchObject({
      id: v2LessonSelector!.lessonVersionId,
      type: 'ARTICLE',
    });
    expect(freeV2.lesson.content).toContain('second-version ARTICLE');
    courseVersionId = v2Published.activeVersionId;

    const v3LessonContent = 'This third-version ARTICLE exists to race approved publish against submission withdrawal.';
    expectOk(await request(`/course/api/courses/${courseId}/chapters/${chapter.id}/lessons/${lesson.id}`, 'PUT', {
      content: v3LessonContent,
      expectedRevision: draftRevision,
    }));
    draftRevision += 1;
    const v3Readiness = expectOk(await request<{ ready: boolean; blockers: unknown[]; sourceFingerprint: string }>(
      `/course/api/instructor/courses/${courseId}/publish-preflight`, 'POST', publishInput,
    ));
    expect(v3Readiness.ready, JSON.stringify(v3Readiness.blockers)).toBe(true);
    const v3Submission = expectOk(await request<Submission>(
      `/course/api/instructor/courses/${courseId}/submissions`, 'POST', {
        commandId: randomUUID(),
        expectedRevision: draftRevision,
        expectedSourceFingerprint: v3Readiness.sourceFingerprint,
        publishInput,
      },
      'instructor',
    ), 201);
    const v3Approved = expectOk(await request<{ status: string; revision: number }>(
      `/course/api/admin/course-submissions/${v3Submission.submissionId}/review`,
      'POST',
      {
        commandId: randomUUID(),
        expectedRevision: v3Submission.revision,
        decision: 'APPROVE',
        reason: 'Approve task-owned submission before withdrawal/publish race.',
      },
      'admin',
    ));
    expect(v3Approved.status).toBe('APPROVED');
    const v3PublishBody = {
      commandId: randomUUID(),
      submissionId: v3Submission.submissionId,
      expectedRevision: v3Approved.revision,
      expectedDraftRevision: draftRevision,
      expectedSourceFingerprint: v3Readiness.sourceFingerprint,
    };
    const withdrawVsPublish = await Promise.all([
      request<{ status: string }>(
        `/course/api/instructor/submissions/${v3Submission.submissionId}/withdraw`,
        'POST',
        { commandId: randomUUID(), expectedRevision: v3Approved.revision, reason: 'Task-owned concurrent withdrawal/publish race.' },
        'instructor',
      ),
      request<{ status: string; activeVersionId: string }>(
        `/course/api/courses/${courseId}/publish`, 'POST', v3PublishBody, 'admin',
      ),
    ]);
    const withdrawWon = withdrawVsPublish[0].status === 200;
    const publishWon = withdrawVsPublish[1].status === 200;
    expect(Number(withdrawWon) + Number(publishWon)).toBe(1);
    expect(withdrawWon ? withdrawVsPublish[1].status : withdrawVsPublish[0].status).toBe(409);
    const failedRaceResponse = withdrawWon ? withdrawVsPublish[1] : withdrawVsPublish[0];
    expect(failedRaceResponse.body.message).toMatch(/SUBMISSION_STATE_CONFLICT|INVALID_STATE/i);

    const v3Workflow = expectOk(await request<{
      publishedVersion: { id: string; versionNumber: number };
      submissions: Array<{ id: string; status: string; courseVersionId: string }>;
    }>(`/course/api/instructor/courses/${courseId}/workflow`));
    expect(v3Workflow.publishedVersion).toMatchObject({
      id: publishWon ? v3Submission.courseVersionId : v2Published.activeVersionId,
      versionNumber: publishWon ? version1Number + 2 : version1Number + 1,
    });
    expect(v3Workflow.submissions).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: v3Submission.submissionId,
        status: publishWon ? 'PUBLISHED' : 'WITHDRAWN',
        courseVersionId: v3Submission.courseVersionId,
      }),
    ]));
    if (publishWon) {
      const v3Manifest = expectOk(await request<{
        resources: Array<{ selector: { kind: string; courseVersionId: string; lessonVersionId?: string } }>;
      }>(`/course/api/creator/roadmap/resources?courseId=${courseId}&courseVersionId=${v3Submission.courseVersionId}`));
      const v3LessonSelector = v3Manifest.resources.find((resource) => resource.selector.kind === 'LESSON')?.selector;
      expect(v3LessonSelector?.lessonVersionId).toBeTruthy();
      const v3PublicPreview = await request<{
        courseVersionId: string;
        lesson: { id: string; content: string };
      }>(`/course/api/public/course-versions/${v3Submission.courseVersionId}/free-preview?lessonVersionId=${encodeURIComponent(v3LessonSelector!.lessonVersionId!)}`);
      const publishedV3 = expectOk(v3PublicPreview);
      expect(publishedV3).toMatchObject({ courseVersionId: v3Submission.courseVersionId });
      expect(publishedV3.lesson.content).toBe(v3LessonContent);
      courseVersionId = v3Submission.courseVersionId;
    } else {
      const v3PublicPreview = await request(
        `/course/api/public/course-versions/${v3Submission.courseVersionId}/free-preview?lessonVersionId=${encodeURIComponent(v2LessonSelector!.lessonVersionId!)}`,
      );
      expect(v3PublicPreview.status).toBe(404);
      expect(v3PublicPreview.body.data).toBeNull();
    }
    const pinnedAfterV3Race = expectOk(await request<{ courseVersionId: string; status: string }>(
      `/learning/api/courses/${courseId}/enrollment-status`, 'GET', undefined, 'student',
    ));
    expect(pinnedAfterV3Race).toMatchObject({ courseVersionId: version1Id, status: 'ACTIVE' });
    const learningAfterV3Race = expectOk(await request<{
      course: { courseVersionId: string; courseVersionNumber: number };
      progressPercent: number;
      chapters: Array<{ lessons: Array<{ content: string }> }>;
    }>(`/learning/api/learn/${courseId}`, 'GET', undefined, 'student'));
    expect(learningAfterV3Race.course).toMatchObject({ courseVersionId: version1Id, courseVersionNumber: version1Number });
    expect(learningAfterV3Race.progressPercent).toBe(0);
    expect(learningAfterV3Race.chapters.flatMap((section) => section.lessons.map((item) => item.content)))
      .toContain('This ARTICLE exists only to verify exact workflow command replay through Kong.');

    const catalog = expectOk(await request<{
      revision: number;
      dataset: { items: Array<{ id: string; content: { outcomes: Array<{ id: string }> } }> };
    }>('/course/api/admin/roadmaps/state', 'GET', undefined, 'admin'));
    const target = catalog.dataset.items.find((item) => item.content.outcomes.length > 0);
    expect(target, 'development roadmap must already contain a target item').toBeDefined();
    const manifest = expectOk(await request<{
      resources: Array<{ selector: { kind: string; courseVersionId: string; lessonVersionId?: string } }>;
    }>(`/course/api/creator/roadmap/resources?courseId=${courseId}&courseVersionId=${courseVersionId}`));
    const lessonSelector = manifest.resources.find((resource) => resource.selector.kind === 'LESSON')?.selector;
    expect(lessonSelector?.lessonVersionId).toBeTruthy();
    const mappingBody = {
      commandId: randomUUID(),
      source: { kind: 'LESSON', courseVersionId, lessonVersionId: lessonSelector!.lessonVersionId! },
      targetItemId: target!.id,
      outcomeIds: [target!.content.outcomes[0].id],
      context: 'A task-owned article provides context for the mapped outcome.',
      additionalValue: 'A short technical fixture tests exact proposal command replay.',
      rightsBasis: 'Original development fixture authored for this Course.',
      expectedCatalogRevision: catalog.revision,
    };
    const proposals = await Promise.all([
      request<Mapping>('/course/api/creator/roadmap/mappings', 'POST', mappingBody),
      request<Mapping>('/course/api/creator/roadmap/mappings', 'POST', mappingBody),
    ]);
    const proposalResults = proposals.map((response) => expectOk(response, 201));
    expect(proposalResults[0].id).toBe(proposalResults[1].id);
    expect(proposalResults.map((result) => result.replayed).sort()).toEqual([false, true]);
    mappingId = proposalResults[0].id;
    mappingRevision = proposalResults[0].revision;
    mappingCatalogRevision = proposalResults[0].catalogRevision;
    expect(proposalResults[0].status).toBe('PROPOSED');

    const mappingReplay = expectOk(await request<Mapping>('/course/api/creator/roadmap/mappings', 'POST', mappingBody), 201);
    expect(mappingReplay).toMatchObject({ id: mappingId, replayed: true, status: 'PROPOSED' });
    const mappingConflict = await request('/course/api/creator/roadmap/mappings', 'POST', {
      ...mappingBody,
      context: 'Different mapping payload reuses the same completed command ID.',
    });
    expect(mappingConflict.status).toBe(409);
    const wrongActorMapping = await request('/course/api/creator/roadmap/mappings', 'POST', mappingBody, 'student');
    expect([401, 403]).toContain(wrongActorMapping.status);
    const crossActorMapping = await request('/course/api/creator/roadmap/mappings', 'POST', mappingBody, 'admin');
    expect([401, 403]).toContain(crossActorMapping.status);

    const withdrawn = expectOk(await request<Mapping>(
      `/course/api/creator/roadmap/mappings/${mappingId}/withdraw`,
      'POST',
      {
        commandId: randomUUID(),
        expectedRevision: mappingRevision,
        expectedCatalogRevision: mappingCatalogRevision,
        reason: 'Withdraw task-owned concurrency fixture mapping.',
      },
    ));
    expect(withdrawn.status).toBe('WITHDRAWN');
    mappingId = '';
  }, 240_000);
});
