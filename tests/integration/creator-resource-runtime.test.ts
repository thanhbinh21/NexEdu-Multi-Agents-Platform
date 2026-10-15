import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';

const tokens: Record<string, string> = {};
const apiBase = process.env.KONG_BASE_URL || 'http://localhost:8000';
const createdCourseIds: string[] = [];
const createdPlanIds: string[] = [];
const publishedFixtureIds = new Set<string>();
const createdSubmissionIds: Array<{ courseId: string; submissionId: string }> = [];
const createdMappingIds: Array<{ courseId: string; mappingId: string }> = [];
const keepPublishedFixture = process.env.R5_KEEP_PUBLISHED_FIXTURE === 'true';

type Envelope<T> = {
  code: number;
  success: boolean;
  message: string;
  data: T;
  trace_id: string;
};

type SubmissionResult = {
  submissionId: string;
  courseId: string;
  courseVersionId: string;
  revision: number;
  status: string;
};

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

async function requestBytes(path: string, method = 'GET', actor?: string, range?: string) {
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers: {
      ...(tokens[actor || ''] ? { Authorization: `Bearer ${tokens[actor!]}` } : {}),
      ...(range ? { Range: range } : {}),
    },
    signal: AbortSignal.timeout(30_000),
  });
  return { status: response.status, headers: response.headers, bytes: Buffer.from(await response.arrayBuffer()) };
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
  requiredAssessmentKeys: [],
  promise: {
    outcomes: ['Explain the core concept'],
    targetLearners: ['Developers learning through a short example'],
    prerequisites: [],
    workload: '20 minutes',
    guidedLearningMinutes: 20,
    optionalPracticeMinutes: 0,
    language: 'vi',
    completionSummary: 'Read all lessons in this course.',
    supportPromise: { hasDirectSupport: false },
  },
  outcomeMappings: [{
    outcome: 'Explain the core concept',
    lessonKeys: [],
    assessmentVersionIds: [],
    assessmentEvidence: [],
  }],
};

describe.runIf(process.env.R5_RUNTIME_TEST === 'true')(
  'R5 Creator Resources runtime workflow integration',
  () => {
    beforeAll(async () => {
      process.env.NODE_ENV = 'development';
      loadDevelopmentIdentityEnv();
      const identities = resolveDevelopmentIdentities();
      for (const identity of identities) {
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

      const reviewerLogin = await fetch(`${apiBase}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'knowledge-reviewer@nexedu.test', password: process.env.E2E_PASSWORD }),
        signal: AbortSignal.timeout(30_000),
      });
      expect(reviewerLogin.status, 'Reviewer identity login').toBe(200);
      const reviewerBody = await reviewerLogin.json() as { data: { accessToken: string } };
      tokens.reviewer = reviewerBody.data.accessToken;
    }, 60_000);

    afterAll(async () => {
      for (const planId of createdPlanIds) {
        try {
          await request(`/learning/api/my-roadmaps/${planId}/archive`, 'POST', {}, 'student');
        } catch {
          // best-effort cleanup
        }
      }
      for (const courseId of createdCourseIds) {
        if (keepPublishedFixture && publishedFixtureIds.has(courseId)) continue;

        for (const { mappingId } of createdMappingIds.filter((mapping) => mapping.courseId === courseId)) {
          const mappings = expectOk(await request<{
            mappings: Array<{ id: string; status: string; revision: number }>;
          }>('/course/api/creator/roadmap/mappings'));
          const mapping = mappings.mappings.find((item) => item.id === mappingId);
          expect(mapping, `task-owned mapping ${mappingId} must remain readable during cleanup`).toBeDefined();
          if (mapping!.status !== 'WITHDRAWN' && mapping!.status !== 'REJECTED') {
            const catalog = expectOk(await request<{ revision: number }>(
              '/course/api/admin/roadmaps/state', 'GET', undefined, 'admin',
            ));
            const withdrawn = expectOk(await request<{ id: string; status: string }>(
              `/course/api/creator/roadmap/mappings/${mappingId}/withdraw`, 'POST', {
                commandId: randomUUID(),
                expectedRevision: mapping!.revision,
                expectedCatalogRevision: catalog.revision,
                reason: 'Integration test fixture cleanup.',
              }, 'instructor',
            ));
            expect(withdrawn.status).toBe('WITHDRAWN');
          }
          const finalMappings = expectOk(await request<{
            mappings: Array<{ id: string; status: string }>;
          }>('/course/api/creator/roadmap/mappings'));
          expect(finalMappings.mappings.find((item) => item.id === mappingId)?.status)
            .toBe('WITHDRAWN');
        }

        const workflow = expectOk(await request<{
          status: string;
          draftRevision: number;
          submissions: Array<{ id: string; status: string; revision: number }>;
        }>(`/course/api/instructor/courses/${courseId}/workflow`, 'GET', undefined, 'instructor'));
        const published = publishedFixtureIds.has(courseId) || workflow.status === 'PUBLISHED';
        if (published) {
          const archived = expectOk(await request<{
            id: string; status: string; discoveryStatus: string; saleStatus: string;
          }>(
            `/course/api/admin/courses/${courseId}/status`, 'PATCH', {
              status: 'ARCHIVED',
              reason: 'Integration test fixture cleanup.',
              commandId: randomUUID(),
            }, 'admin',
          ));
          expect(archived.status).toBe('ARCHIVED');
          expect(archived.discoveryStatus).toBe('REMOVED');
          expect(archived.saleStatus).toBe('STOPPED');
        } else {
          const activeSubmission = workflow.submissions.find((submission) =>
            ['SUBMITTED', 'APPROVED'].includes(submission.status),
          );
          if (activeSubmission) {
            const withdrawn = expectOk(await request<{ status: string }>(
              `/course/api/instructor/submissions/${activeSubmission.id}/withdraw`, 'POST', {
                commandId: randomUUID(),
                expectedRevision: activeSubmission.revision,
                reason: 'Integration test fixture cleanup.',
              }, 'instructor',
            ));
            expect(withdrawn.status).toBe('WITHDRAWN');
          }

          const archived = expectOk(await request<{ courseId: string; status: string }>(
            `/course/api/instructor/courses/${courseId}/draft-archive`, 'POST', {
              commandId: randomUUID(),
              expectedRevision: workflow.draftRevision,
              reason: 'Integration test fixture cleanup.',
            }, 'instructor',
          ));
          expect(archived.status).toBe('ARCHIVED');
        }

        const finalWorkflow = expectOk(await request<{ status: string }>(
          `/course/api/instructor/courses/${courseId}/workflow`, 'GET', undefined, 'instructor',
        ));
        expect(finalWorkflow.status, `Course ${courseId} cleanup status`).toBe('ARCHIVED');

        for (const submission of createdSubmissionIds.filter((item) => item.courseId === courseId)) {
          const detail = expectOk(await request<{ submission: { status: string } }>(
            `/course/api/admin/course-submissions/${submission.submissionId}`, 'GET', undefined, 'admin',
          ));
          expect(['WITHDRAWN', 'PUBLISHED', 'REJECTED', 'CHANGES_REQUESTED'])
            .toContain(detail.submission.status);
        }
      }
    }, 60_000);

    it('runs the real Kong review, revision, publish, and exact free ARTICLE preview flow', async () => {
      expect(tokens.instructor).toBeDefined();
      expect(tokens.admin).toBeDefined();

      const title = `R5 Article Workflow ${Date.now()}`;
      const created = expectOk(await request<{ id: string; draftRevision: number }>(
        '/course/api/courses',
        'POST',
        { title, description: 'Development-only exact-version preview fixture.', price: 0, level: 'BEGINNER' },
      ), 201);
      createdCourseIds.push(created.id);

      let draftRevision = created.draftRevision;
      expectOk(await request(`/course/api/courses/${created.id}`, 'PUT', {
        thumbnail: 'https://example.com/r5-development-course.png',
        expectedRevision: draftRevision,
      }));
      draftRevision += 1;

      const chapter = expectOk(await request<{ id: string }>(
        `/course/api/courses/${created.id}/chapters`,
        'POST',
        { title: 'Article chapter', expectedRevision: draftRevision },
      ), 201);
      draftRevision += 1;

      const lesson = expectOk(await request<{ id: string }>(
        `/course/api/courses/${created.id}/chapters/${chapter.id}/lessons`,
        'POST',
        {
          title: 'Free ARTICLE lesson',
          isFree: true,
          content: 'A version-bound article body for the R5 development journey.',
          expectedRevision: draftRevision,
        },
      ), 201);
      draftRevision += 1;

      const preflight = expectOk(await request<{ ready: boolean; blockers: unknown[] }>(
        `/course/api/instructor/courses/${created.id}/publish-preflight`,
        'POST',
        {
          completionMode: 'CONTENT_ONLY',
          requiredAssessmentKeys: [],
          promise: publishInput.promise,
          outcomeMappings: [{
            outcome: 'Explain the core concept',
            lessonKeys: [`lesson:${lesson.id}`],
            assessmentVersionIds: [],
            assessmentEvidence: [],
          }],
        },
      ));
      expect(preflight.ready, JSON.stringify(preflight.blockers)).toBe(true);

      const submissionBody = () => ({
        commandId: randomUUID(),
        expectedRevision: draftRevision,
        publishInput: {
          ...publishInput,
          outcomeMappings: [{
            outcome: 'Explain the core concept',
            lessonKeys: [`lesson:${lesson.id}`],
            assessmentVersionIds: [],
            assessmentEvidence: [],
          }],
        },
      });
      const firstSubmission = expectOk(await request<SubmissionResult>(
        `/course/api/instructor/courses/${created.id}/submissions`, 'POST', submissionBody(),
      ), 201);
      createdSubmissionIds.push({ courseId: created.id, submissionId: firstSubmission.submissionId });
      expect(firstSubmission.status).toBe('SUBMITTED');

      const queue = expectOk(await request<{ submissions: CourseReviewSubmissionDto[] }>(
        '/course/api/admin/course-submissions?status=SUBMITTED', 'GET', undefined, 'admin',
      ));
      expect(
        queue.submissions.some((submission) => submission.id === firstSubmission.submissionId),
        `queue ids=${queue.submissions.map((submission) => submission.id).join(',')} expected=${firstSubmission.submissionId}`,
      ).toBe(true);

      const changes = expectOk(await request<CourseReviewSubmissionDto>(
        `/course/api/admin/course-submissions/${firstSubmission.submissionId}/review`,
        'POST',
        {
          commandId: randomUUID(),
          decision: 'REQUEST_CHANGES',
          reason: 'Clarify the article example before publication.',
          expectedRevision: firstSubmission.revision,
        },
        'admin',
      ));
      expect(changes.status).toBe('CHANGES_REQUESTED');

      const revised = await request(
        `/course/api/courses/${created.id}/chapters/${chapter.id}/lessons/${lesson.id}`,
        'PUT',
        {
          content: 'A clarified, version-bound article body for the R5 development journey.',
          expectedRevision: draftRevision,
        },
      );
      expectOk(revised, 200);
      draftRevision += 1;

      const secondSubmission = expectOk(await request<SubmissionResult>(
        `/course/api/instructor/courses/${created.id}/submissions`, 'POST', submissionBody(),
      ), 201);
      createdSubmissionIds.push({ courseId: created.id, submissionId: secondSubmission.submissionId });
      expect(secondSubmission.status).toBe('SUBMITTED');
      expect(secondSubmission.submissionId).not.toBe(firstSubmission.submissionId);

      const approved = expectOk(await request<{
        submissionId: string;
        status: string;
        revision: number;
      }>(
        `/course/api/admin/course-submissions/${secondSubmission.submissionId}/review`,
        'POST',
        {
          commandId: randomUUID(),
          decision: 'APPROVE',
          reason: 'Technical development workflow acceptance.',
          expectedRevision: secondSubmission.revision,
        },
        'admin',
      ));
      expect(approved.status).toBe('APPROVED');

      const published = expectOk(await request<{ status: string; activeVersionId?: string }>(
        `/course/api/courses/${created.id}/publish`,
        'POST',
        { commandId: randomUUID(), submissionId: secondSubmission.submissionId },
        'admin',
      ));
      expect(published.status).toBe('PUBLISHED');
      publishedFixtureIds.add(created.id);

      const workflow = expectOk(await request<{ publishedVersion: { id: string } }>(
        `/course/api/instructor/courses/${created.id}/workflow`, 'GET', undefined, 'instructor',
      ));
      const versionId = workflow.publishedVersion.id;
      const versionManifest = expectOk(await request<{
        courseVersion: { id: string };
        resources: Array<{ selector: { kind: string; lessonVersionId?: string }; key: string }>;
      }>(`/course/api/creator/roadmap/resources?courseId=${created.id}&courseVersionId=${versionId}`));
      expect(versionManifest.courseVersion.id).toBe(versionId);
      const lessonResource = versionManifest.resources.find((item) => item.selector.kind === 'LESSON');
      expect(lessonResource?.selector.lessonVersionId).toBeTruthy();
      const lessonVersionId = lessonResource!.selector.lessonVersionId!;

      const preview = expectOk(await request<{ courseVersionId: string; lesson: { id: string; type: string; content: string } }>(
        `/course/api/public/course-versions/${versionId}/free-preview?lessonVersionId=${lessonVersionId}`,
      ));
      expect(preview.courseVersionId).toBe(versionId);
      expect(preview.lesson.id).toBe(lessonVersionId);
      expect(preview.lesson.type).toBe('ARTICLE');
      expect(preview.lesson.content).toContain('clarified');

      const catalog = expectOk(await request<{
        revision: number;
        dataset: {
          roadmaps: Array<{ id: string; status: string; placements: Array<{ itemId: string }> }>;
          items: Array<{ id: string; content: { outcomes: Array<{ id: string }> } }>;
        };
      }>('/course/api/admin/roadmaps/state', 'GET', undefined, 'admin'));
      const publicRoadmaps = catalog.dataset.roadmaps.filter(
        (r) => r.status === 'PREVIEW' || r.status === 'SUPPORTED',
      );
      const publicItemIds = new Set(publicRoadmaps.flatMap((r) => r.placements.map((p) => p.itemId)));
      const target = catalog.dataset.items.find(
        (item) => publicItemIds.has(item.id) && item.content.outcomes.length > 0,
      );
      expect(target, 'development roadmap catalog must contain a public target item').toBeDefined();
      const parentRoadmap = publicRoadmaps.find((r) => r.placements.some((p) => p.itemId === target!.id))!;
      const mapping = expectOk(await request<{
        id: string; revision: number; status: string; catalogRevision: number;
      }>('/course/api/creator/roadmap/mappings', 'POST', {
        commandId: randomUUID(),
        source: { kind: 'LESSON', courseVersionId: versionId, lessonVersionId },
        targetItemId: target!.id,
        outcomeIds: [target!.content.outcomes[0].id],
        context: 'This article gives a concrete context for the mapped outcome.',
        additionalValue: 'A concise worked explanation.',
        rightsBasis: 'Original development fixture authored for this course.',
        expectedCatalogRevision: catalog.revision,
      }, 'instructor'), 201);
      createdMappingIds.push({ courseId: created.id, mappingId: mapping.id });
      expect(mapping.status).toBe('PROPOSED');

      const mappingChanges = expectOk(await request<{
        status: string; revision: number; catalogRevision: number;
      }>(`/course/api/admin/roadmap-mappings/${mapping.id}/review`, 'POST', {
        commandId: randomUUID(),
        expectedRevision: mapping.revision,
        expectedCatalogRevision: mapping.catalogRevision,
        decision: 'REQUEST_CHANGES',
        reason: 'Clarify how the article supports this outcome.',
      }, 'admin'));
      expect(mappingChanges.status).toBe('CHANGES_REQUESTED');

      const currentCatalog = expectOk(await request<{ revision: number }>(
        '/course/api/admin/roadmaps/state', 'GET', undefined, 'admin',
      ));
      const mappingRevision = expectOk(await request<{
        status: string; revision: number; catalogRevision: number;
      }>(`/course/api/creator/roadmap/mappings/${mapping.id}`, 'PUT', {
        commandId: randomUUID(),
        expectedRevision: mappingChanges.revision,
        expectedCatalogRevision: currentCatalog.revision,
        context: 'The revised article directly explains the selected outcome.',
        additionalValue: 'A concise worked example accompanies the explanation.',
        outcomeIds: [target!.content.outcomes[0].id],
        rightsBasis: 'Original development fixture authored for this course.',
      }));
      expect(mappingRevision.status).toBe('PROPOSED');

      const latestCatalog = expectOk(await request<{ revision: number }>(
        '/course/api/admin/roadmaps/state', 'GET', undefined, 'admin',
      ));
      const approvedMapping = expectOk(await request<{ status: string; catalogRevision: number; revision: number }>(
        `/course/api/admin/roadmap-mappings/${mapping.id}/review`, 'POST', {
          commandId: randomUUID(),
          expectedRevision: mappingRevision.revision,
          expectedCatalogRevision: latestCatalog.revision,
          decision: 'APPROVE',
          reason: 'Technical mapping workflow acceptance.',
        }, 'admin',
      ));
      expect(approvedMapping.status).toBe('APPROVED');

      // C14 Creator Resource public handoff: Independent review & publish
      const reviewedCatalog = expectOk(await request<{ revision: number; status: string }>(
        '/course/api/admin/roadmaps/review',
        'POST',
        { expectedRevision: approvedMapping.catalogRevision, note: 'Independent technical review for C14 public handoff.' },
        'reviewer',
      ));
      expect(reviewedCatalog.status).toBe('REVIEW');

      const publishedCatalog = expectOk(await request<{ revision: number; status: string }>(
        '/course/api/admin/roadmaps/publish',
        'POST',
        { expectedRevision: reviewedCatalog.revision },
        'admin',
      ));
      expect(publishedCatalog.status).toBe('PUBLISHED');

      // Verify public item reader exposes the materialized creator resource
      const publicItem = expectOk(await request<{
        item: { id: string };
        resources: Array<{ id: string; origin: string; courseSelector?: { kind: string; lessonVersionId?: string } }>;
      }>(`/course/api/public/roadmap-items/${target!.id}`));
      expect(publicItem.item.id).toBe(target!.id);
      const publishedCreatorResource = publicItem.resources.find(
        (r) => r.origin === 'CREATOR' && r.courseSelector?.lessonVersionId === lessonVersionId,
      );
      expect(publishedCreatorResource, 'Materialized creator resource must be visible on public item reader').toBeDefined();

      // Learner clones roadmap and saves resource selection (G08/G09)
      const previewPlan = expectOk(await request<{ sourceFingerprint: string }>(
        '/learning/api/my-roadmaps/preview',
        'POST',
        { mode: 'CLONE', sourceRoadmapId: parentRoadmap.id },
        'student',
      ));
      const planAck = expectOk(await request<{ planId: string; revision: number }>(
        '/learning/api/my-roadmaps',
        'POST',
        {
          mode: 'CLONE',
          title: 'C14 Personal Roadmap Selection',
          sourceRoadmapId: parentRoadmap.id,
          sourceFingerprint: previewPlan.sourceFingerprint,
          commandId: randomUUID(),
        },
        'student',
      ), 201);
      createdPlanIds.push(planAck.planId);

      const planView = expectOk(await request<{
        id: string;
        revision: number;
        document: {
          placements: Array<{ id: string; ref: { kind: string; itemId?: string } }>;
          resourceSelections?: Array<any>;
        };
      }>(`/learning/api/my-roadmaps/${planAck.planId}`, 'GET', undefined, 'student'));

      const placement = planView.document.placements.find(
        (p) => p.ref.kind === 'CANONICAL' && p.ref.itemId === target!.id,
      );
      expect(placement, 'Target placement must exist in cloned personal roadmap').toBeDefined();

      const selectionId = randomUUID();
      const planDocWithSelection = structuredClone(planView.document);
      planDocWithSelection.resourceSelections = [
        {
          id: selectionId,
          placementId: placement!.id,
          resourceId: publishedCreatorResource!.id,
          courseId: created.id,
          selector: { kind: 'LESSON', courseVersionId: versionId, lessonVersionId },
        },
      ];

      const savedPlan = expectOk(await request<{ revision: number }>(
        `/learning/api/my-roadmaps/${planView.id}`,
        'PUT',
        {
          commandId: randomUUID(),
          expectedRevision: planView.revision,
          title: 'C14 Personal Roadmap Selection',
          document: planDocWithSelection,
        },
        'student',
      ));
      expect(savedPlan.revision).toBe(planView.revision + 1);

      const verifiedPlan = expectOk(await request<{
        document: { resourceSelections?: Array<{ id: string; resourceId: string }> };
      }>(`/learning/api/my-roadmaps/${planView.id}`, 'GET', undefined, 'student'));
      expect(verifiedPlan.document.resourceSelections).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: selectionId, resourceId: publishedCreatorResource!.id }),
        ]),
      );

      // Creator withdraws mapping -> unmaterialization from draft dataset
      const catalogBeforeWithdraw = expectOk(await request<{ revision: number }>(
        '/course/api/admin/roadmaps/state', 'GET', undefined, 'admin',
      ));
      const withdrawn = expectOk(await request<{ id: string; status: string; catalogRevision: number }>(
        `/course/api/creator/roadmap/mappings/${mapping.id}/withdraw`,
        'POST',
        {
          commandId: randomUUID(),
          expectedRevision: approvedMapping.revision,
          expectedCatalogRevision: catalogBeforeWithdraw.revision,
          reason: 'C14 verification withdrawal.',
        },
        'instructor',
      ));
      expect(withdrawn.status).toBe('WITHDRAWN');

      const reviewedClean = expectOk(await request<{ revision: number; status: string }>(
        '/course/api/admin/roadmaps/review',
        'POST',
        { expectedRevision: withdrawn.catalogRevision, note: 'Independent review after C14 withdrawal.' },
        'reviewer',
      ));
      const publishedClean = expectOk(await request<{ revision: number; status: string }>(
        '/course/api/admin/roadmaps/publish',
        'POST',
        { expectedRevision: reviewedClean.revision },
        'admin',
      ));
      expect(publishedClean.status).toBe('PUBLISHED');

      const publicItemAfterWithdraw = expectOk(await request<{
        resources: Array<{ id: string }>;
      }>(`/course/api/public/roadmap-items/${target!.id}`));
      expect(publicItemAfterWithdraw.resources.some((r) => r.id === publishedCreatorResource!.id)).toBe(false);

      // Verify learner can clean up tombstoned selection cleanly
      const cleanDoc = structuredClone(verifiedPlan.document);
      cleanDoc.resourceSelections = [];
      const cleanedPlan = expectOk(await request<{ revision: number }>(
        `/learning/api/my-roadmaps/${planView.id}`,
        'PUT',
        {
          commandId: randomUUID(),
          expectedRevision: savedPlan.revision,
          title: 'C14 Cleaned Personal Roadmap',
          document: cleanDoc,
        },
        'student',
      ));
      expect(cleanedPlan.revision).toBe(savedPlan.revision + 1);

      if (keepPublishedFixture) {
        console.info(`R5_BROWSER_FIXTURE courseId=${created.id} courseVersionId=${versionId} lessonVersionId=${lessonVersionId} mappingId=${mapping.id}`);
      }
    }, 180_000);

    it('uploads real VIDEO bytes, approves captions, enforces Premium denial, and serves exact free-version media', async () => {
      expect(tokens.instructor).toBeDefined();
      expect(tokens.admin).toBeDefined();

      const video = execFileSync('ffmpeg', [
        '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:d=2',
        '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1',
      ], { maxBuffer: 2 * 1024 * 1024 });
      expect(video.length).toBeGreaterThan(128);
      const title = `R5 Video Workflow ${Date.now()}`;
      const created = expectOk(await request<{ id: string; draftRevision: number }>(
        '/course/api/courses',
        'POST',
        { title, description: 'Development-only exact-version VIDEO fixture.', price: 0, level: 'BEGINNER' },
      ), 201);
      createdCourseIds.push(created.id);

      let draftRevision = created.draftRevision;
      expectOk(await request(`/course/api/courses/${created.id}`, 'PUT', {
        thumbnail: 'https://example.com/r5-development-video.png', expectedRevision: draftRevision,
      }));
      draftRevision += 1;
      const chapter = expectOk(await request<{ id: string }>(
        `/course/api/courses/${created.id}/chapters`, 'POST',
        { title: 'Video chapter', expectedRevision: draftRevision },
      ), 201);
      draftRevision += 1;
      const lesson = expectOk(await request<{ id: string }>(
        `/course/api/courses/${created.id}/chapters/${chapter.id}/lessons`, 'POST',
        { title: 'Free VIDEO lesson', isFree: true, expectedRevision: draftRevision },
      ), 201);
      draftRevision += 1;

      const upload = expectOk(await request<{ mediaId: string; presignedUrl: string }>(
        '/media/api/upload/presigned', 'POST', {
          filename: 'r5-video-fixture.mp4', mimeType: 'video/mp4', size: video.length, type: 'VIDEO',
          courseId: created.id, lessonId: lesson.id,
        },
      ), 201);
      const put = await fetch(`${apiBase}/media/api/upload/private/${upload.mediaId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${tokens.instructor}`, 'Content-Type': 'video/mp4' },
        body: video,
        signal: AbortSignal.timeout(60_000),
      });
      expect(put.status).toBe(200);
      const putBody = await put.json() as Envelope<{ mediaId: string; size: number }>;
      expect(putBody.success).toBe(true);
      expect(putBody.data).toEqual({ mediaId: upload.mediaId, size: video.length });
      expectOk(await request('/media/api/upload/complete', 'POST', { mediaId: upload.mediaId }));

      expectOk(await request(
        `/course/api/courses/${created.id}/chapters/${chapter.id}/lessons/${lesson.id}`, 'PUT',
        { mediaAssetId: upload.mediaId, sourceType: 'UPLOAD', expectedRevision: draftRevision },
      ));
      draftRevision += 1;
      const transcript = expectOk(await request<{ id: string; reviewStatus: string; contentHash: string }>(
        `/course/api/lessons/${lesson.id}/transcript/subtitle`, 'POST', {
          language: 'vi', fileName: 'r5-video-fixture.vtt',
          subtitleText: 'WEBVTT\n\n1\n00:00:00.000 --> 00:00:01.000\nNội dung video fixture đã được duyệt.\n',
        },
      ), 201);
      expect(transcript.reviewStatus).toBe('PENDING');
      expect(transcript.contentHash).toBe(createHash('sha256').update('Nội dung video fixture đã được duyệt.').digest('hex'));
      const approvedCaption = expectOk(await request<{ reviewStatus: string }>(
        `/course/api/lessons/${lesson.id}/transcript/review`, 'POST',
        { transcriptId: transcript.id, decision: 'APPROVED' }, 'admin',
      ));
      expect(approvedCaption.reviewStatus).toBe('APPROVED');

      const mapping = [{
        outcome: 'Explain the core concept', lessonKeys: [`lesson:${lesson.id}`],
        assessmentVersionIds: [], assessmentEvidence: [],
      }];
      const preflight = expectOk(await request<{ ready: boolean; blockers: unknown[] }>(
        `/course/api/instructor/courses/${created.id}/publish-preflight`, 'POST', {
          completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], promise: publishInput.promise,
          outcomeMappings: mapping,
        },
      ));
      expect(preflight.ready, JSON.stringify(preflight.blockers)).toBe(true);
      const submitted = expectOk(await request<SubmissionResult>(
        `/course/api/instructor/courses/${created.id}/submissions`, 'POST', {
          commandId: randomUUID(), expectedRevision: draftRevision,
          publishInput: { ...publishInput, outcomeMappings: mapping },
        },
      ), 201);
      createdSubmissionIds.push({ courseId: created.id, submissionId: submitted.submissionId });
      const approvedSubmission = expectOk(await request<{ status: string }>(
        `/course/api/admin/course-submissions/${submitted.submissionId}/review`, 'POST', {
          commandId: randomUUID(), decision: 'APPROVE', reason: 'Technical VIDEO delivery acceptance.',
          expectedRevision: submitted.revision,
        }, 'admin',
      ));
      expect(approvedSubmission.status).toBe('APPROVED');
      expectOk(await request(`/course/api/courses/${created.id}/publish`, 'POST', {
        commandId: randomUUID(), submissionId: submitted.submissionId,
      }, 'admin'));
      publishedFixtureIds.add(created.id);

      const workflow = expectOk(await request<{ publishedVersion: { id: string } }>(
        `/course/api/instructor/courses/${created.id}/workflow`, 'GET', undefined, 'instructor',
      ));
      const versionId = workflow.publishedVersion.id;
      const manifest = expectOk(await request<{
        resources: Array<{ selector: { kind: string; lessonVersionId?: string } }>;
      }>(`/course/api/creator/roadmap/resources?courseId=${created.id}&courseVersionId=${versionId}`));
      const lessonVersionId = manifest.resources.find((item) => item.selector.kind === 'LESSON')?.selector.lessonVersionId;
      expect(lessonVersionId).toBeTruthy();
      console.info(`R5_VIDEO_TASK_FIXTURE prefix=R5 Video Workflow owner=development-instructor courseId=${created.id} courseVersionId=${versionId} lessonVersionId=${lessonVersionId} mediaAssetId=${upload.mediaId} submissionId=${submitted.submissionId}`);
      const preview = expectOk(await request<{
        courseVersionId: string;
        lesson: { id: string; type: string; captions: Array<{ language: string; src: string }> };
        media: { mediaAssetId: string; href: string };
        captions: Array<{ language: string; src: string }>;
      }>(`/course/api/public/course-versions/${versionId}/free-preview?lessonVersionId=${lessonVersionId}`));
      expect(preview.courseVersionId).toBe(versionId);
      expect(preview.lesson).toMatchObject({ id: lessonVersionId, type: 'VIDEO' });
      expect(preview.media.mediaAssetId).toBe(upload.mediaId);
      const videoPath = preview.media.href;
      const full = await requestBytes(videoPath);
      expect(full.status).toBe(200);
      expect(full.bytes.equals(video)).toBe(true);
      expect(createHash('sha256').update(full.bytes).digest('hex'))
        .toBe(createHash('sha256').update(video).digest('hex'));
      const expectedRange = video.subarray(0, Math.min(63, video.length - 1));
      const range = await requestBytes(videoPath, 'GET', undefined, `bytes=0-${expectedRange.length - 1}`);
      expect(range.status).toBe(206);
      expect(range.bytes.equals(expectedRange)).toBe(true);
      expect(range.headers.get('content-range')).toBe(`bytes 0-${expectedRange.length - 1}/${video.length}`);
      const head = await requestBytes(videoPath, 'HEAD');
      expect(head.status).toBe(200);
      expect(head.bytes.length).toBe(0);
      expect(head.headers.get('content-length')).toBe(String(video.length));

      const caption = preview.lesson.captions.find((item) => item.language === 'vi');
      expect(caption).toBeDefined();
      const captionResponse = await requestBytes(caption!.src);
      expect(captionResponse.status).toBe(200);
      expect(captionResponse.bytes.toString('utf8')).toContain('Nội dung video fixture đã được duyệt.');
      expect((await requestBytes(caption!.src, 'HEAD')).status).toBe(200);
      const wrongSelector = await request(`/course/api/public/course-versions/${versionId}/free-preview?lessonVersionId=${created.id}`);
      expect([400, 403, 404]).toContain(wrongSelector.status);

      const privateDraft = expectOk(await request<{ mediaId: string }>(
        '/media/api/upload/presigned', 'POST', {
          filename: 'r5-unattached-private-fixture.mp4', mimeType: 'video/mp4', size: video.length, type: 'VIDEO',
        },
      ), 201);
      const privateDraftPut = await fetch(`${apiBase}/media/api/upload/private/${privateDraft.mediaId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${tokens.instructor}`, 'Content-Type': 'video/mp4' },
        body: video,
        signal: AbortSignal.timeout(60_000),
      });
      expect(privateDraftPut.status).toBe(200);
      expectOk(await request('/media/api/upload/complete', 'POST', { mediaId: privateDraft.mediaId }));
      const protectedContentPath = `/media/api/media/${privateDraft.mediaId}/content`;
      expect((await requestBytes(protectedContentPath)).status).toBe(401);
      expect((await requestBytes(protectedContentPath, 'HEAD')).status).toBe(401);
      expect((await requestBytes(protectedContentPath, 'GET', undefined, 'bytes=0-15')).status).toBe(401);
      const privateGet = await requestBytes(protectedContentPath, 'GET', 'student');
      expect(privateGet.status).toBe(403);
      const privateHead = await requestBytes(protectedContentPath, 'HEAD', 'student');
      expect([401, 403]).toContain(privateHead.status);
      expect(privateHead.bytes.length).toBe(0);
      const privateRange = await requestBytes(protectedContentPath, 'GET', 'student', 'bytes=0-15');
      expect(privateRange.status).toBe(403);
      const privateOwnerGet = await requestBytes(protectedContentPath, 'GET', 'instructor');
      expect(privateOwnerGet.status).toBe(200);
      expect(privateOwnerGet.bytes.equals(video)).toBe(true);
      const assetAsLessonSelector = await request(`/course/api/public/course-versions/${versionId}/free-preview?lessonVersionId=${privateDraft.mediaId}`);
      expect(assetAsLessonSelector.status).toBe(403);
      expectOk(await request(`/media/api/media/${privateDraft.mediaId}`, 'DELETE'));

      const premiumTitle = `R5 Video Premium ${Date.now()}`;
      const premiumIdempotencyKey = randomUUID();
      const premiumCourse = expectOk(await request<{ id: string; draftRevision: number }>(
        '/course/api/courses', 'POST', {
          title: premiumTitle,
          description: 'Development-only Premium selector denial fixture.',
          price: 1000,
          level: 'BEGINNER',
          format: 'SINGLE_VIDEO',
          idempotencyKey: premiumIdempotencyKey,
        },
      ), 201);
      createdCourseIds.push(premiumCourse.id);
      expect(premiumCourse.id).toBe(premiumIdempotencyKey);
      let premiumRevision = premiumCourse.draftRevision;
      expectOk(await request(`/course/api/courses/${premiumCourse.id}`, 'PUT', {
        thumbnail: 'https://example.com/r5-development-premium-video.png',
        expectedRevision: premiumRevision,
      }));
      premiumRevision += 1;
      const premiumCurriculum = expectOk(await request<{
        chapters: Array<{ id: string; lessons: Array<{ id: string }> }>;
      }>(`/course/api/courses/${premiumCourse.id}/curriculum`));
      const premiumChapter = premiumCurriculum.chapters[0];
      const premiumLessonId = premiumChapter?.lessons[0]?.id;
      expect(premiumLessonId).toBeTruthy();
      const premiumUpload = expectOk(await request<{ mediaId: string }>(
        '/media/api/upload/presigned', 'POST', {
          filename: 'r5-video-premium-fixture.mp4', mimeType: 'video/mp4', size: video.length, type: 'VIDEO',
          courseId: premiumCourse.id, lessonId: premiumLessonId,
        },
      ), 201);
      const premiumPut = await fetch(`${apiBase}/media/api/upload/private/${premiumUpload.mediaId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${tokens.instructor}`, 'Content-Type': 'video/mp4' },
        body: video,
        signal: AbortSignal.timeout(60_000),
      });
      expect(premiumPut.status).toBe(200);
      expectOk(await request('/media/api/upload/complete', 'POST', { mediaId: premiumUpload.mediaId }));
      expectOk(await request(
        `/course/api/courses/${premiumCourse.id}/chapters/${premiumChapter.id}/lessons/${premiumLessonId}`,
        'PUT', { mediaAssetId: premiumUpload.mediaId, sourceType: 'UPLOAD', expectedRevision: premiumRevision },
      ));
      premiumRevision += 1;
      const premiumTranscript = expectOk(await request<{ id: string }>(
        `/course/api/lessons/${premiumLessonId}/transcript/subtitle`, 'POST', {
          language: 'vi', fileName: 'r5-video-premium-fixture.vtt',
          subtitleText: 'WEBVTT\n\n1\n00:00:00.000 --> 00:00:01.000\nNội dung Premium không được preview miễn phí.\n',
        },
      ), 201);
      expectOk(await request(`/course/api/lessons/${premiumLessonId}/transcript/review`, 'POST', {
        transcriptId: premiumTranscript.id, decision: 'APPROVED',
      }, 'admin'));
      const premiumPublishInput = {
        ...publishInput,
        promise: { ...publishInput.promise, outcomes: [] },
        outcomeMappings: [],
      };
      const premiumPreflight = expectOk(await request<{ ready: boolean; blockers: unknown[] }>(
        `/course/api/instructor/courses/${premiumCourse.id}/publish-preflight`, 'POST', {
          completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], promise: premiumPublishInput.promise,
          outcomeMappings: premiumPublishInput.outcomeMappings,
        },
      ));
      expect(premiumPreflight.ready, JSON.stringify(premiumPreflight.blockers)).toBe(true);
      const premiumSubmission = expectOk(await request<SubmissionResult>(
        `/course/api/instructor/courses/${premiumCourse.id}/submissions`, 'POST', {
          commandId: randomUUID(), expectedRevision: premiumRevision,
          publishInput: { ...premiumPublishInput, outcomeMappings: premiumPublishInput.outcomeMappings },
        },
      ), 201);
      createdSubmissionIds.push({ courseId: premiumCourse.id, submissionId: premiumSubmission.submissionId });
      const premiumApproved = expectOk(await request<{ status: string }>(
        `/course/api/admin/course-submissions/${premiumSubmission.submissionId}/review`, 'POST', {
          commandId: randomUUID(), decision: 'APPROVE', reason: 'Technical Premium denial acceptance.',
          expectedRevision: premiumSubmission.revision,
        }, 'admin',
      ));
      expect(premiumApproved.status).toBe('APPROVED');
      expectOk(await request(`/course/api/courses/${premiumCourse.id}/publish`, 'POST', {
        commandId: randomUUID(), submissionId: premiumSubmission.submissionId,
      }, 'admin'));
      publishedFixtureIds.add(premiumCourse.id);
      const premiumWorkflow = expectOk(await request<{ publishedVersion: { id: string } }>(
        `/course/api/instructor/courses/${premiumCourse.id}/workflow`, 'GET', undefined, 'instructor',
      ));
      const premiumVersionId = premiumWorkflow.publishedVersion.id;
      const premiumManifest = expectOk(await request<{
        resources: Array<{ selector: { kind: string; lessonVersionId?: string } }>;
      }>(`/course/api/creator/roadmap/resources?courseId=${premiumCourse.id}&courseVersionId=${premiumVersionId}`));
      const premiumLessonVersionId = premiumManifest.resources.find((item) => item.selector.kind === 'LESSON')?.selector.lessonVersionId;
      expect(premiumLessonVersionId).toBeTruthy();
      const premiumSelector = await request(`/course/api/public/course-versions/${premiumVersionId}/free-preview?lessonVersionId=${premiumLessonVersionId}`);
      expect(premiumSelector.status).toBe(403);
      const deniedMediaPath = `/media/api/public/preview/course-versions/${premiumVersionId}/lessons/${premiumLessonVersionId}`;
      const premiumGet = await requestBytes(deniedMediaPath);
      expect(premiumGet.status).toBe(403);
      expect(premiumGet.bytes.equals(video)).toBe(false);
      const premiumHead = await requestBytes(deniedMediaPath, 'HEAD');
      expect(premiumHead.status).toBe(403);
      expect(premiumHead.bytes.length).toBe(0);
      const premiumRange = await requestBytes(deniedMediaPath, 'GET', undefined, 'bytes=0-15');
      expect(premiumRange.status).toBe(403);
      expect(premiumRange.bytes.equals(video.subarray(0, 16))).toBe(false);
      const deniedCaptionPath = `${deniedMediaPath}/captions/vi`;
      const premiumCaption = await requestBytes(deniedCaptionPath);
      expect(premiumCaption.status).toBe(403);
      expect(premiumCaption.bytes.toString('utf8')).not.toContain('Nội dung Premium không được preview miễn phí.');
      const premiumCaptionHead = await requestBytes(deniedCaptionPath, 'HEAD');
      expect(premiumCaptionHead.status).toBe(403);
      expect(premiumCaptionHead.bytes.length).toBe(0);
      const unselectedCaption = await requestBytes(`${caption!.src.slice(0, caption!.src.lastIndexOf('/'))}/en`);
      expect([403, 404]).toContain(unselectedCaption.status);
      expect(unselectedCaption.bytes.toString('utf8')).not.toContain('Nội dung video fixture đã được duyệt.');
      const wrongVersionMedia = await requestBytes(`/media/api/public/preview/course-versions/${premiumVersionId}/lessons/${lessonVersionId}`);
      expect([403, 404]).toContain(wrongVersionMedia.status);
      expect(wrongVersionMedia.bytes.equals(video)).toBe(false);
      const wrongVersionCaption = await requestBytes(`/media/api/public/preview/course-versions/${premiumVersionId}/lessons/${lessonVersionId}/captions/vi`);
      expect([403, 404]).toContain(wrongVersionCaption.status);
      expect(wrongVersionCaption.bytes.toString('utf8')).not.toContain('Nội dung video fixture đã được duyệt.');

      console.info(`R5_VIDEO_TASK_FIXTURE prefix=R5 Video Premium owner=development-instructor courseId=${premiumCourse.id} courseVersionId=${premiumVersionId} lessonVersionId=${premiumLessonVersionId} mediaAssetId=${premiumUpload.mediaId} submissionId=${premiumSubmission.submissionId}`);

      if (keepPublishedFixture) {
        console.info(`R5_VIDEO_BROWSER_FIXTURE courseId=${created.id} courseVersionId=${versionId} lessonVersionId=${lessonVersionId} mediaAssetId=${upload.mediaId}`);
      }
    }, 240_000);

    it('rejects invalid expected prices without accepting unrelated failures (WP07)', async () => {
      const response = await request('/payment/api/orders', 'POST', {
        courseId: randomUUID(),
        expectedCourseVersionId: randomUUID(),
        expectedPriceVnd: -100,
      }, 'student');
      expect(response.status, response.body.message).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe(400);
    });

    it.runIf(process.env.R5_MAPPING_WORKFLOW_TEST === 'true')(
      'resumes a task-owned proposed mapping through request-changes, creator revision, and Admin approval',
      async () => {
        const mappingId = process.env.R5_EXISTING_MAPPING_ID;
        const courseVersionId = process.env.R5_EXISTING_COURSE_VERSION_ID;
        expect(mappingId).toBeTruthy();
        expect(courseVersionId).toBeTruthy();

        const creatorList = expectOk(await request<{
          catalogRevision: number;
          mappings: Array<{
            id: string;
            revision: number;
            status: string;
            context: string;
            outcomeIds: string[];
            rightsBasis: string | null;
            additionalValue?: string | null;
          }>;
        }>(`/course/api/creator/roadmap/mappings?courseVersionId=${courseVersionId}`));
        const mapping = creatorList.mappings.find((item) => item.id === mappingId);
        expect(mapping).toBeDefined();
        expect(mapping!.status).toBe('PROPOSED');

        const catalog = expectOk(await request<{ revision: number }>(
          '/course/api/admin/roadmaps/state', 'GET', undefined, 'admin',
        ));
        const changes = expectOk(await request<{
          status: string;
          revision: number;
          catalogRevision: number;
        }>(`/course/api/admin/roadmap-mappings/${mappingId}/review`, 'POST', {
          commandId: randomUUID(),
          expectedRevision: mapping!.revision,
          expectedCatalogRevision: catalog.revision,
          decision: 'REQUEST_CHANGES',
          reason: 'Clarify how the resource supports its mapped outcome.',
        }, 'admin'));
        expect(changes.status).toBe('CHANGES_REQUESTED');

        const currentCatalog = expectOk(await request<{ revision: number }>(
          '/course/api/admin/roadmaps/state', 'GET', undefined, 'admin',
        ));
        const revised = expectOk(await request<{
          status: string;
          revision: number;
        }>(`/course/api/creator/roadmap/mappings/${mappingId}`, 'PUT', {
          commandId: randomUUID(),
          expectedRevision: changes.revision,
          expectedCatalogRevision: currentCatalog.revision,
          context: 'The revised article directly explains the selected roadmap outcome.',
          additionalValue: 'A concise worked example accompanies the explanation.',
          outcomeIds: mapping!.outcomeIds,
          rightsBasis: mapping!.rightsBasis,
        }));
        expect(revised.status).toBe('PROPOSED');

        const latestCatalog = expectOk(await request<{ revision: number }>(
          '/course/api/admin/roadmaps/state', 'GET', undefined, 'admin',
        ));
        const approved = expectOk(await request<{ status: string; catalogRevision: number }>(
          `/course/api/admin/roadmap-mappings/${mappingId}/review`, 'POST', {
            commandId: randomUUID(),
            expectedRevision: revised.revision,
            expectedCatalogRevision: latestCatalog.revision,
            decision: 'APPROVE',
            reason: 'Technical mapping workflow acceptance.',
          }, 'admin',
        ));
        expect(approved.status).toBe('APPROVED');
      },
      180_000,
    );
  },
);
