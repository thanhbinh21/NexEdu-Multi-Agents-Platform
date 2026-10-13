#!/usr/bin/env node

/**
 * Create and publish the task-owned premium Article demo through the Course and
 * Learning owner APIs. The caller owns apply authority and durable receipts.
 */
import { createHash } from 'node:crypto';
import { DEMO_COURSES, resolveDemoCategory, responseData } from './development-demo.mjs';

const PREMIUM_FIXTURE = DEMO_COURSES[1];
const ARTICLE_THUMBNAIL = `http://localhost:3000${PREMIUM_FIXTURE.thumbnailPath}`;
const CHAPTER_TITLE = 'Đọc và phân tích quyền truy cập';
const ASSESSMENT_TITLE = `${PREMIUM_FIXTURE.title} — Kiểm tra hoàn thành`;
const ASSESSMENT_ITEMS = Object.freeze([
  Object.freeze({
    itemKey: 'AUTHZ_RESOURCE_OWNER',
    prompt: 'Một JWT hợp lệ chứa đúng user ID. Trước khi cho phép sửa Course có ID lấy từ URL, service cần làm gì?',
    choices: [
      Object.freeze({ key: 'A', text: 'Kiểm tra vai trò và quyền sở hữu Course theo danh tính đã xác thực.' }),
      Object.freeze({ key: 'B', text: 'Tin Course ID vì request đã qua giao diện chính thức.' }),
    ],
    correctKey: 'A',
    rationale: 'Authentication xác định actor; owner service phải kiểm tra actor có quyền trên đúng resource.',
    points: 1,
  }),
  Object.freeze({
    itemKey: 'RETRY_AFTER_TIMEOUT',
    prompt: 'POST timeout sau khi server có thể đã commit nhưng client chưa nhận receipt. Hành động an toàn tiếp theo là gì?',
    choices: [
      Object.freeze({ key: 'A', text: 'Gửi lại mutation ngay với command ID mới.' }),
      Object.freeze({ key: 'B', text: 'Đối soát trạng thái và receipt; chỉ replay cùng ý định bằng cơ chế idempotency đã định nghĩa.' }),
    ],
    correctKey: 'B',
    rationale: 'Timeout không chứng minh mutation đã rollback; replay mù có thể tạo side effect lặp.',
    points: 1,
  }),
]);

const VALID_PHASES = new Set([
  'COURSE_CREATED', 'THUMBNAIL_UPDATED', 'CHAPTER_CREATED', 'LESSON_CREATED',
  'ASSESSMENT_CREATE_PENDING', 'ASSESSMENT_CREATED', 'ASSESSMENT_PUBLISHED',
  'SUBMISSION_PENDING', 'SUBMITTED', 'APPROVED', 'PUBLISH_PENDING', 'PUBLISHED',
]);

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function fingerprint(value) {
  return createHash('sha256').update(stableJson(value)).digest('hex');
}

function assertInput({ creatorToken, reviewerToken, adminToken, course, api, assertSnapshot }) {
  const actorIds = [course?.actors?.creatorId, course?.actors?.reviewerId, course?.actors?.adminId];
  if (actorIds.some((id) => typeof id !== 'string' || !id.trim())
    || new Set(actorIds).size !== 3) {
    throw new Error('Premium Article requires distinct expected Creator, reviewer, and Admin IDs.');
  }
  if (course.fixture !== PREMIUM_FIXTURE || course.lessonType !== 'ARTICLE' || Number(course.fixture.price) !== 149000) {
    throw new Error('Premium fixture must be DEMO_COURSES[1], an ARTICLE priced at 149000.');
  }
  if ([creatorToken, reviewerToken, adminToken].some((token) => typeof token !== 'string' || !token.trim())) {
    throw new Error('Premium Article requires Creator, reviewer, and Admin access tokens.');
  }
  if (typeof api !== 'function' || typeof assertSnapshot !== 'function') {
    throw new Error('Premium Article requires the owner API and Roadmap snapshot callbacks.');
  }
  if (typeof course.onCheckpoint !== 'function') {
    throw new Error('Premium Article requires the UAT orchestrator checkpoint callback before apply.');
  }
  return { creatorId: actorIds[0], reviewerId: actorIds[1], adminId: actorIds[2] };
}

function assertCheckpoint(checkpoint, { creatorId, fixture, category }) {
  if (!checkpoint || typeof checkpoint !== 'object' || Array.isArray(checkpoint)) {
    throw new Error('Premium Course receipt is missing; refusing to adopt existing history.');
  }
  if (checkpoint.fixtureKey !== fixture.key || checkpoint.creatorId !== creatorId
    || typeof checkpoint.courseId !== 'string' || !checkpoint.courseId
    || typeof checkpoint.slug !== 'string' || !checkpoint.slug
    || !Number.isInteger(checkpoint.draftRevision)
    || checkpoint.thumbnail !== ARTICLE_THUMBNAIL
    || checkpoint.categoryId !== category.id || checkpoint.categorySlug !== category.slug
    || !VALID_PHASES.has(checkpoint.phase)) {
    throw new Error('Premium Course receipt has incomplete or mismatched Creator, fixture, category, or revision provenance.');
  }
  if (checkpoint.phase === 'ASSESSMENT_CREATE_PENDING' && !/^[a-f0-9]{64}$/.test(checkpoint.assessmentFingerprint ?? '')) {
    throw new Error('Pending Premium assessment receipt is missing its exact content fingerprint.');
  }
  if (['ASSESSMENT_CREATED', 'ASSESSMENT_PUBLISHED', 'SUBMISSION_PENDING', 'SUBMITTED', 'APPROVED', 'PUBLISH_PENDING', 'PUBLISHED'].includes(checkpoint.phase)
    && (!checkpoint.chapterId || !checkpoint.lessonId || !checkpoint.assessmentId || !checkpoint.assessmentVersionId)) {
    throw new Error(`Premium ${checkpoint.phase} receipt is missing its assessment or lesson IDs.`);
  }
  if (['SUBMITTED', 'APPROVED', 'PUBLISH_PENDING', 'PUBLISHED'].includes(checkpoint.phase)
    && (!checkpoint.submissionId || !Number.isInteger(checkpoint.submissionRevision))) {
    throw new Error(`Premium ${checkpoint.phase} receipt is missing its submission checkpoint.`);
  }
  if (['SUBMITTED', 'APPROVED', 'PUBLISH_PENDING', 'PUBLISHED'].includes(checkpoint.phase)
    && (typeof checkpoint.courseVersionId !== 'string' || !checkpoint.courseVersionId)) {
    throw new Error(`Premium ${checkpoint.phase} receipt is missing its immutable CourseVersion ID.`);
  }
  if (['SUBMISSION_PENDING', 'SUBMITTED', 'APPROVED', 'PUBLISH_PENDING', 'PUBLISHED'].includes(checkpoint.phase)
    && !/^[a-f0-9]{64}$/.test(checkpoint.sourceFingerprint ?? '')) {
    throw new Error(`Premium ${checkpoint.phase} receipt is missing its exact Course source fingerprint.`);
  }
  if (checkpoint.phase === 'PUBLISHED' && !checkpoint.versionId) {
    throw new Error('Published Premium receipt is missing the immutable CourseVersion ID.');
  }
  if (checkpoint.phase === 'PUBLISHED' && checkpoint.versionId !== checkpoint.courseVersionId) {
    throw new Error('Published Premium receipt does not match its submitted immutable CourseVersion ID.');
  }
  return checkpoint;
}

function baseCheckpoint({ creatorId, fixture, category, course, phase, draftRevision }) {
  return {
    fixtureKey: fixture.key,
    creatorId,
    courseId: course.id,
    slug: course.slug,
    draftRevision,
    phase,
    thumbnail: ARTICLE_THUMBNAIL,
    categoryId: category.id,
    categorySlug: category.slug,
  };
}

function assertCourseIdentity(actual, checkpoint, fixture, creatorId) {
  if (actual?.id !== checkpoint.courseId || actual?.slug !== checkpoint.slug
    || actual?.title !== fixture.title || actual?.instructorId !== creatorId
    || Number(actual?.price) !== fixture.price || actual?.categoryId !== checkpoint.categoryId) {
    throw new Error('Premium Course does not match its task-owned ID, slug, owner, category, title, or price receipt.');
  }
}

function lessonMatches(lesson, fixture) {
  return lesson?.title === fixture.lessonTitle && lesson?.content === fixture.article
    && lesson?.isFree === false && lesson?.sourceType === 'UPLOAD';
}

function assessmentPayload(courseId, fixture) {
  return {
    courseId,
    scope: 'FINAL_COURSE',
    purpose: 'COURSE_COMPLETION',
    title: ASSESSMENT_TITLE,
    description: `Kiểm tra kiến thức về quyền sở hữu resource và xử lý retry sau timeout cho ${fixture.title}.`,
    passScore: 80,
    attemptLimit: 3,
    retryDelaySec: 0,
    feedbackPolicy: 'ON_SUBMIT',
    items: ASSESSMENT_ITEMS,
  };
}

function assessmentVersionMatches(assessment, version, expected) {
  if (!assessment || !version || assessment.courseId !== expected.courseId
    || assessment.scope !== expected.scope || version.purpose !== expected.purpose
    || version.title !== expected.title || version.description !== expected.description
    || version.passScore !== expected.passScore || version.attemptLimit !== expected.attemptLimit
    || version.retryDelaySec !== expected.retryDelaySec || version.feedbackPolicy !== expected.feedbackPolicy
    || !Array.isArray(version.items) || version.items.length !== expected.items.length) return false;
  return expected.items.every((item, index) => {
    const actual = version.items[index];
    return actual?.itemKey === item.itemKey && actual.prompt === item.prompt
      && actual.correctKey === item.correctKey && actual.rationale === item.rationale
      && actual.points === item.points && stableJson(actual.choices) === stableJson(item.choices);
  });
}

function assessmentDraftCandidates(drafts, title) {
  return (Array.isArray(drafts) ? drafts : []).flatMap((assessment) => (assessment.versions ?? [])
    .filter((version) => version.title === title)
    .map((version) => ({ assessment, version })));
}

function publishedAssessmentCandidates(published, title) {
  return (Array.isArray(published) ? published : []).filter((version) => version.title === title);
}

function sameSet(actual, expected) {
  return Array.isArray(actual) && actual.length === expected.length
    && [...actual].sort().every((entry, index) => entry === [...expected].sort()[index]);
}

function uuidFor(courseId, operation) {
  const hex = createHash('sha256').update(`nexedu-premium-demo:${courseId}:${operation}`).digest('hex').slice(0, 32).split('');
  hex[12] = '5';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

async function loadDraft(api, courseId, creatorToken) {
  const encodedId = encodeURIComponent(courseId);
  const [courseResponse, curriculumResponse] = await Promise.all([
    api(`/course/api/instructor/courses/${encodedId}`, { token: creatorToken }),
    api(`/course/api/courses/${encodedId}/curriculum`, { token: creatorToken }),
  ]);
  return { course: responseData(courseResponse), curriculum: responseData(curriculumResponse) };
}

async function loadAssessments(api, courseId, creatorToken) {
  const encodedId = encodeURIComponent(courseId);
  const [publishedResponse, draftResponse] = await Promise.all([
    api(`/learning/api/assessments?courseId=${encodedId}`, { token: creatorToken }),
    api(`/learning/api/assessments/authoring?courseId=${encodedId}`, { token: creatorToken }),
  ]);
  return { published: responseData(publishedResponse), drafts: responseData(draftResponse) };
}

async function verifyAssessment(api, checkpoint, creatorToken, expected) {
  const { published, drafts } = await loadAssessments(api, checkpoint.courseId, creatorToken);
  const draftsForTitle = assessmentDraftCandidates(drafts, expected.title);
  const publishedForTitle = publishedAssessmentCandidates(published, expected.title);
  if (draftsForTitle.length + publishedForTitle.length !== 1) {
    throw new Error('Premium completion assessment history is missing or ambiguous for its receipt.');
  }
  if (draftsForTitle.length) {
    const { assessment, version } = draftsForTitle[0];
    if (assessment.id !== checkpoint.assessmentId || version.id !== checkpoint.assessmentVersionId
      || !assessmentVersionMatches(assessment, version, expected)) {
      throw new Error('Premium completion assessment draft no longer matches its task receipt or exact content.');
    }
    return { assessment, version, status: 'DRAFT' };
  }
  const version = publishedForTitle[0];
  if (version.assessmentId !== checkpoint.assessmentId || version.id !== checkpoint.assessmentVersionId
    || version.status !== 'PUBLISHED' || version.purpose !== 'COURSE_COMPLETION'
    || !sameSet(version.items?.map((item) => item.itemKey), expected.items.map((item) => item.itemKey))) {
    throw new Error('Published Premium completion assessment no longer matches its immutable receipt.');
  }
  return { assessment: { id: version.assessmentId, courseId: checkpoint.courseId, scope: expected.scope }, version, status: 'PUBLISHED' };
}

function assertCompletionPolicy(course, checkpoint, fixture) {
  const policy = course?.completionPolicy;
  if (course?.status !== 'PUBLISHED' || Number(course.price) !== fixture.price
    || course.activeVersionId !== checkpoint.versionId || course.activeVersionNumber !== 1
    || policy?.completionMode !== 'ASSESSED'
    || !sameSet(policy.requiredAssessmentKeys, [checkpoint.assessmentVersionId])) {
    throw new Error('Published Premium Course does not preserve its exact assessed completion policy or immutable version.');
  }
  const mappings = policy.outcomeMappings;
  if (!Array.isArray(mappings) || mappings.length !== fixture.outcomes.length
    || fixture.outcomes.some((outcome) => {
      const mapping = mappings.find((item) => item.outcome === outcome);
      return !mapping || !sameSet(mapping.lessonKeys, [`lesson:${checkpoint.lessonId}`])
        || !sameSet(mapping.assessmentVersionIds, [checkpoint.assessmentVersionId])
        || !mapping.assessmentEvidence?.some((evidence) => evidence.assessmentVersionId === checkpoint.assessmentVersionId
          && sameSet(evidence.itemKeys, ASSESSMENT_ITEMS.map((item) => item.itemKey)));
    })) {
    throw new Error('Published Premium Course outcome mappings do not bind the exact lesson and completion evidence.');
  }
}

function publishedWorkflowVersion(workflow, submission, checkpoint, reviewerId) {
  const publishedVersion = workflow?.publishedVersion;
  if (workflow?.courseId !== checkpoint.courseId || workflow?.status !== 'PUBLISHED' || submission?.status !== 'PUBLISHED'
    || submission.reviewedBy !== reviewerId || submission.submittedBy !== checkpoint.creatorId
    || submission.courseVersionId !== checkpoint.courseVersionId || submission.courseVersionId !== publishedVersion?.id
    || publishedVersion?.versionNumber !== 1 || !publishedVersion.id) {
    throw new Error('Premium Course publication history does not show the exact Creator, Reviewer, and version receipt.');
  }
  return publishedVersion;
}

async function loadSubmissionDetail(api, checkpoint, adminToken, expected = {}) {
  const detail = responseData(await api(
    `/course/api/admin/course-submissions/${encodeURIComponent(checkpoint.submissionId)}`,
    { token: adminToken },
  ));
  const submission = detail?.submission;
  if (submission?.id !== checkpoint.submissionId || submission.courseId !== checkpoint.courseId
    || submission.courseVersionId !== checkpoint.courseVersionId
    || submission.submittedBy !== checkpoint.creatorId
    || submission.sourceFingerprint !== checkpoint.sourceFingerprint
    || submission.courseVersion?.id !== checkpoint.courseVersionId
    || submission.courseVersion?.sourceFingerprint !== checkpoint.sourceFingerprint
    || (expected.status && submission.status !== expected.status)
    || (expected.reviewerId && submission.reviewedBy !== expected.reviewerId)
    || (Number.isInteger(expected.revision) && submission.revision !== expected.revision)) {
    throw new Error('Admin submission detail does not match the exact Creator, Course, fingerprint, Reviewer, and immutable version receipt.');
  }
  return detail;
}

async function assertGuestPremiumLessonLocked(api, versionId, lessonVersionId) {
  const response = await api(
    `/course/api/public/course-versions/${encodeURIComponent(versionId)}/free-preview?lessonVersionId=${encodeURIComponent(lessonVersionId)}`,
  );
  if (response?.status !== 403 || response?.body?.success !== false || response?.body?.code !== 403
    || response.body.data !== null || typeof response.body.trace_id !== 'string'
    || !/free preview is not available/i.test(response.body.message ?? '')) {
    throw new Error(`Guest Premium Article preview must return HTTP 403; received ${response?.status ?? 'unknown'}.`);
  }
  return { guest: 'LOCKED', learnerEntitlement: 'NOT_CONFIGURED' };
}

async function assertFinalPublished({ api, checkpoint, creatorToken, reviewerToken, reviewerId, adminToken, fixture, expectedAssessment }) {
  const [draft, workflowResponse, instructorCoursesResponse] = await Promise.all([
    loadDraft(api, checkpoint.courseId, creatorToken),
    api(`/course/api/instructor/courses/${encodeURIComponent(checkpoint.courseId)}/workflow`, { token: creatorToken }),
    api('/course/api/instructor/courses', { token: creatorToken }),
  ]);
  const workflow = responseData(workflowResponse);
  const instructorCourses = responseData(instructorCoursesResponse);
  const publishedCourse = Array.isArray(instructorCourses)
    ? instructorCourses.find((item) => item.id === checkpoint.courseId)
    : undefined;
  assertCourseIdentity(draft.course, checkpoint, fixture, checkpoint.creatorId);
  if (workflow.status !== 'PUBLISHED' || workflow.publishedVersion?.id !== checkpoint.versionId
    || workflow.publishedVersion.versionNumber !== 1) {
    throw new Error('Premium Course workflow did not retain the receipt-bound published CourseVersion.');
  }
  if (publishedCourse?.id !== checkpoint.courseId || publishedCourse?.slug !== checkpoint.slug
    || publishedCourse?.title !== fixture.title || Number(publishedCourse?.price) !== fixture.price
    || publishedCourse?.status !== 'PUBLISHED') {
    throw new Error('Premium Course summary does not match its task-owned ID, slug, title, price, or published status receipt.');
  }
  assertCompletionPolicy(publishedCourse, checkpoint, fixture);
  const publishedLessons = Array.isArray(publishedCourse.publishedVersionLessons) ? publishedCourse.publishedVersionLessons : [];
  const publishedLesson = publishedLessons.find((lesson) => lesson.title === fixture.lessonTitle
    && lesson.stableLessonKey === `lesson:${checkpoint.lessonId}`);
  if (!publishedLesson) {
    throw new Error('Published Premium Course does not expose the receipt-bound Article lesson.');
  }
  const submissions = workflow.submissions?.filter((item) => item.id === checkpoint.submissionId) ?? [];
  const submission = submissions[0];
  if (!submission || submission.status !== 'PUBLISHED' || submission.submittedBy !== checkpoint.creatorId
    || workflow.courseId !== checkpoint.courseId || submissions.length !== 1
    || submission.reviewedBy !== reviewerId || submission.courseVersionId !== checkpoint.versionId) {
    throw new Error('Premium Course publication history does not show Creator submission, independent review, and expected version.');
  }
  const assessment = await verifyAssessment(api, checkpoint, creatorToken, expectedAssessment);
  if (assessment.status !== 'PUBLISHED') throw new Error('Premium completion assessment is not published.');
  const submissionDetail = await loadSubmissionDetail(api, checkpoint, adminToken, {
    status: 'PUBLISHED', reviewerId, revision: checkpoint.submissionRevision + 1,
  });
  const publishedSubmission = submissionDetail?.submission;
  const snapshotVersion = publishedSubmission?.courseVersion;
  const articleLesson = snapshotVersion?.sections?.flatMap((section) => section.lessons ?? [])
    .find((lesson) => lesson.stableLessonKey === `lesson:${checkpoint.lessonId}`);
  if (publishedSubmission?.id !== checkpoint.submissionId || publishedSubmission.status !== 'PUBLISHED'
    || snapshotVersion?.id !== checkpoint.versionId || snapshotVersion?.sourceFingerprint !== checkpoint.sourceFingerprint
    || !articleLesson || articleLesson.type !== 'ARTICLE'
    || articleLesson.title !== fixture.lessonTitle || articleLesson.content !== fixture.article
    || Number(snapshotVersion.price) !== fixture.price) {
    throw new Error('Premium immutable CourseVersion does not match the exact task-owned Article and offer checkpoint.');
  }
  assertCompletionPolicy({
    status: 'PUBLISHED',
    price: snapshotVersion.price,
    activeVersionId: snapshotVersion.id,
    activeVersionNumber: snapshotVersion.versionNumber,
    completionPolicy: snapshotVersion.completionPolicy,
  }, checkpoint, fixture);
  const accessStatus = await assertGuestPremiumLessonLocked(api, checkpoint.versionId, publishedLesson.id);
  return {
    courseId: checkpoint.courseId,
    slug: checkpoint.slug,
    versionId: checkpoint.versionId,
    versionNumber: 1,
    assessmentVersionId: checkpoint.assessmentVersionId,
    price: fixture.price,
    status: 'PUBLISHED',
    outcomeMappings: structuredClone(snapshotVersion.completionPolicy.outcomeMappings),
    accessStatus,
    technicalDevelopmentEvidence: true,
  };
}

/**
 * @param {{ creatorToken: string, reviewerToken: string, adminToken: string,
 *   course: { actors: { creatorId: string, reviewerId: string, adminId: string },
 *     fixture: typeof DEMO_COURSES[number], lessonType: 'ARTICLE', checkpoint?: object,
 *     onCheckpoint: (checkpoint: object) => void | Promise<void> },
 *   api: (path: string, options?: object) => Promise<object>,
 *   assertSnapshot: (api: Function, adminToken: string, baseline?: object) => Promise<object> }} input
 */
export async function seedPremiumArticleCourse(input) {
  const actors = assertInput(input);
  const { creatorToken, reviewerToken, adminToken, course, api, assertSnapshot } = input;
  const fixture = course.fixture;
  const expectedAssessment = assessmentPayload('', fixture);
  const assessmentFingerprint = fingerprint(expectedAssessment);
  const baseline = await assertSnapshot(api, adminToken);
  let result;
  let primaryError;

  try {
    const category = await resolveDemoCategory(api, creatorToken);
    const listed = responseData(await api('/course/api/instructor/courses', { token: creatorToken }));
    if (!Array.isArray(listed)) throw new Error('Creator Course listing did not return an array.');
    let checkpoint = course.checkpoint
      ? assertCheckpoint(course.checkpoint, { ...actors, fixture, category })
      : undefined;
    const titleMatches = listed.filter((item) => item?.title === fixture.title || item?.slug === fixture.slugBase);

    if (!checkpoint && titleMatches.length) {
      throw new Error('Matching Premium Course history exists without a task-owned receipt; refusing adoption or duplicate creation.');
    }
    if (checkpoint) {
      const owned = listed.filter((item) => item.id === checkpoint.courseId);
      if (owned.length !== 1 || titleMatches.some((item) => item.id !== checkpoint.courseId)) {
        throw new Error('Premium Course receipt is missing from the Creator-owned list or its title/slug history is ambiguous.');
      }
      const state = await loadDraft(api, checkpoint.courseId, creatorToken);
      assertCourseIdentity(state.course, checkpoint, fixture, actors.creatorId);
      if (state.course.thumbnail === ARTICLE_THUMBNAIL && state.course.draftRevision === checkpoint.draftRevision + 1
        && checkpoint.phase === 'COURSE_CREATED') {
        checkpoint = { ...checkpoint, phase: 'THUMBNAIL_UPDATED', draftRevision: state.course.draftRevision };
        await course.onCheckpoint(checkpoint);
      }
      if (checkpoint.phase === 'PUBLISHED') {
        result = await assertFinalPublished({ api, checkpoint, creatorToken, reviewerToken, reviewerId: actors.reviewerId, adminToken, fixture, expectedAssessment: assessmentPayload(checkpoint.courseId, fixture) });
      } else if (state.course.status !== 'DRAFT'
        && !(checkpoint.phase === 'PUBLISH_PENDING' && state.course.status === 'PUBLISHED')) {
        throw new Error(`Premium Course receipt is at ${checkpoint.phase}, but live Course status is ${state.course.status}.`);
      }
    }

    if (!checkpoint) {
      const created = responseData(await api('/course/api/courses', {
        method: 'POST', token: creatorToken,
        body: {
          title: fixture.title,
          description: fixture.description,
          price: fixture.price,
          level: fixture.level,
          categoryId: category.id,
        },
      }));
      if (!created?.id || !created?.slug || !Number.isInteger(created.draftRevision)) {
        throw new Error('Premium Course create response omitted exact ID, slug, or draft revision.');
      }
      assertCourseIdentity({ ...created, categoryId: created.categoryId ?? category.id }, {
        courseId: created.id, slug: created.slug, categoryId: category.id,
      }, fixture, actors.creatorId);
      checkpoint = baseCheckpoint({ creatorId: actors.creatorId, fixture, category, course: created, phase: 'COURSE_CREATED', draftRevision: created.draftRevision });
      await course.onCheckpoint(checkpoint);
    }

    if (checkpoint.phase !== 'PUBLISHED' && !result) {
      let state = await loadDraft(api, checkpoint.courseId, creatorToken);
      assertCourseIdentity(state.course, checkpoint, fixture, actors.creatorId);
      if (checkpoint.phase === 'COURSE_CREATED') {
        if (state.course.thumbnail === ARTICLE_THUMBNAIL && state.course.draftRevision === checkpoint.draftRevision + 1) {
          checkpoint = { ...checkpoint, phase: 'THUMBNAIL_UPDATED', draftRevision: state.course.draftRevision };
          await course.onCheckpoint(checkpoint);
        } else {
          if (state.course.draftRevision !== checkpoint.draftRevision || state.course.thumbnail === ARTICLE_THUMBNAIL) {
            throw new Error('Premium thumbnail update is at an ambiguous draft revision; refusing to mutate.');
          }
          const updated = responseData(await api(`/course/api/courses/${encodeURIComponent(checkpoint.courseId)}`, {
            method: 'PUT', token: creatorToken,
            body: { thumbnail: ARTICLE_THUMBNAIL, expectedRevision: checkpoint.draftRevision },
          }));
          if (updated.draftRevision !== checkpoint.draftRevision + 1 || updated.thumbnail !== ARTICLE_THUMBNAIL) {
            throw new Error('Premium thumbnail mutation did not advance the exact draft revision.');
          }
          checkpoint = { ...checkpoint, phase: 'THUMBNAIL_UPDATED', draftRevision: updated.draftRevision };
          await course.onCheckpoint(checkpoint);
        }
      }

      state = await loadDraft(api, checkpoint.courseId, creatorToken);
      assertCourseIdentity(state.course, checkpoint, fixture, actors.creatorId);
      if (state.course.draftRevision !== checkpoint.draftRevision || state.curriculum.draftRevision !== checkpoint.draftRevision) {
        const revisionAdvancedOnce = state.course.draftRevision === checkpoint.draftRevision + 1
          && state.curriculum.draftRevision === state.course.draftRevision;
        if (checkpoint.phase === 'THUMBNAIL_UPDATED' && revisionAdvancedOnce) {
          const recovered = state.curriculum.chapters?.filter((chapter) => chapter.title === CHAPTER_TITLE) ?? [];
          if (state.curriculum.chapters?.length !== 1 || recovered.length !== 1 || recovered[0].lessons?.length) {
            throw new Error('Premium chapter create outcome is ambiguous; refusing to adopt draft history.');
          }
          checkpoint = { ...checkpoint, phase: 'CHAPTER_CREATED', chapterId: recovered[0].id, draftRevision: state.course.draftRevision };
          await course.onCheckpoint(checkpoint);
        } else if (checkpoint.phase === 'CHAPTER_CREATED' && revisionAdvancedOnce) {
          const currentChapter = state.curriculum.chapters?.find((chapter) => chapter.id === checkpoint.chapterId);
          const recovered = currentChapter?.lessons?.filter((lesson) => lessonMatches(lesson, fixture)) ?? [];
          if (state.curriculum.chapters?.length !== 1 || currentChapter?.title !== CHAPTER_TITLE
            || currentChapter.lessons?.length !== 1 || recovered.length !== 1) {
            throw new Error('Premium Article create outcome is ambiguous; refusing to adopt draft history.');
          }
          checkpoint = { ...checkpoint, phase: 'LESSON_CREATED', lessonId: recovered[0].id, draftRevision: state.course.draftRevision };
          await course.onCheckpoint(checkpoint);
        } else {
          throw new Error('Premium Course changed outside its checkpointed workflow; refusing to continue.');
        }
      }
      const chapters = Array.isArray(state.curriculum.chapters) ? state.curriculum.chapters : [];

      if (checkpoint.phase === 'THUMBNAIL_UPDATED') {
        if (chapters.length) throw new Error('Unreceipted chapter history exists in the Premium Course draft.');
        const chapter = responseData(await api(`/course/api/courses/${encodeURIComponent(checkpoint.courseId)}/chapters`, {
          method: 'POST', token: creatorToken,
          body: { title: CHAPTER_TITLE, expectedRevision: checkpoint.draftRevision },
        }));
        if (!chapter?.id) throw new Error('Premium Article chapter creation omitted its ID.');
        checkpoint = { ...checkpoint, phase: 'CHAPTER_CREATED', chapterId: chapter.id, draftRevision: checkpoint.draftRevision + 1 };
        await course.onCheckpoint(checkpoint);
      }

      state = await loadDraft(api, checkpoint.courseId, creatorToken);
      assertCourseIdentity(state.course, checkpoint, fixture, actors.creatorId);
      if (state.course.draftRevision !== checkpoint.draftRevision || state.curriculum.draftRevision !== checkpoint.draftRevision) {
        if (checkpoint.phase === 'THUMBNAIL_UPDATED' && state.course.draftRevision === checkpoint.draftRevision + 1) {
          const recovered = state.curriculum.chapters?.filter((chapter) => chapter.title === CHAPTER_TITLE) ?? [];
          if (state.curriculum.chapters?.length !== 1 || recovered.length !== 1 || recovered[0].lessons?.length) {
            throw new Error('Premium chapter create outcome is ambiguous; refusing to adopt draft history.');
          }
          checkpoint = { ...checkpoint, phase: 'CHAPTER_CREATED', chapterId: recovered[0].id, draftRevision: state.course.draftRevision };
          await course.onCheckpoint(checkpoint);
        } else {
          throw new Error('Premium Course revision differs from its chapter/lesson receipt; refusing unsafe resume.');
        }
      }

      let chapter = state.curriculum.chapters?.find((item) => item.id === checkpoint.chapterId);
      if (checkpoint.phase === 'CHAPTER_CREATED') {
        if (!chapter || chapter.title !== CHAPTER_TITLE || (chapter.lessons?.length ?? 0) > 1) {
          throw new Error('Premium chapter ID or lesson history does not match its provenance checkpoint.');
        }
        const lessons = chapter.lessons ?? [];
        if (lessons.length === 1 && lessonMatches(lessons[0], fixture)) {
          checkpoint = { ...checkpoint, phase: 'LESSON_CREATED', lessonId: lessons[0].id, draftRevision: state.course.draftRevision };
          await course.onCheckpoint(checkpoint);
        } else if (lessons.length === 0) {
          const lesson = responseData(await api(`/course/api/courses/${encodeURIComponent(checkpoint.courseId)}/chapters/${encodeURIComponent(checkpoint.chapterId)}/lessons`, {
            method: 'POST', token: creatorToken,
            body: {
              title: fixture.lessonTitle,
              isFree: false,
              sourceType: 'UPLOAD',
              content: fixture.article,
              expectedRevision: checkpoint.draftRevision,
            },
          }));
          if (!lesson?.id) throw new Error('Premium Article lesson creation omitted its ID.');
          checkpoint = { ...checkpoint, phase: 'LESSON_CREATED', lessonId: lesson.id, draftRevision: checkpoint.draftRevision + 1 };
          await course.onCheckpoint(checkpoint);
        } else {
          throw new Error('Premium Article chapter has unexpected lesson content; refusing to overwrite it.');
        }
      }

      state = await loadDraft(api, checkpoint.courseId, creatorToken);
      assertCourseIdentity(state.course, checkpoint, fixture, actors.creatorId);
      if (state.course.draftRevision !== checkpoint.draftRevision || state.curriculum.draftRevision !== checkpoint.draftRevision) {
        if (checkpoint.phase === 'CHAPTER_CREATED' && state.course.draftRevision === checkpoint.draftRevision + 1) {
          const currentChapter = state.curriculum.chapters?.find((item) => item.id === checkpoint.chapterId);
          const recovered = currentChapter?.lessons?.filter((lesson) => lessonMatches(lesson, fixture)) ?? [];
          if (state.curriculum.chapters?.length !== 1 || currentChapter?.lessons?.length !== 1 || recovered.length !== 1) {
            throw new Error('Premium Article create outcome is ambiguous; refusing to adopt draft history.');
          }
          checkpoint = { ...checkpoint, phase: 'LESSON_CREATED', lessonId: recovered[0].id, draftRevision: state.course.draftRevision };
          await course.onCheckpoint(checkpoint);
        } else {
          throw new Error('Premium Course revision differs from its lesson receipt; refusing unsafe resume.');
        }
      }

      chapter = state.curriculum.chapters?.find((item) => item.id === checkpoint.chapterId);
      const lesson = chapter?.lessons?.find((item) => item.id === checkpoint.lessonId);
      if (state.curriculum.chapters?.length !== 1 || chapter?.title !== CHAPTER_TITLE
        || chapter.lessons?.length !== 1 || !lessonMatches(lesson, fixture)) {
        throw new Error('Premium Article lesson does not match its exact Creator checkpoint.');
      }

      const payload = assessmentPayload(checkpoint.courseId, fixture);
      const expectedFingerprint = fingerprint(payload);
      let assessmentCreated;
      if (checkpoint.phase === 'ASSESSMENT_CREATE_PENDING') {
        if (checkpoint.assessmentFingerprint !== expectedFingerprint) {
          throw new Error('Pending Premium assessment fingerprint differs from the expected immutable task content.');
        }
      } else if (checkpoint.phase === 'LESSON_CREATED') {
        const existing = await loadAssessments(api, checkpoint.courseId, creatorToken);
        if (assessmentDraftCandidates(existing.drafts, payload.title).length || publishedAssessmentCandidates(existing.published, payload.title).length) {
          throw new Error('Matching Premium assessment history exists without a pending task receipt; refusing adoption.');
        }
        checkpoint = { ...checkpoint, phase: 'ASSESSMENT_CREATE_PENDING', assessmentFingerprint: expectedFingerprint };
        await course.onCheckpoint(checkpoint);
      }

      if (checkpoint.phase === 'ASSESSMENT_CREATE_PENDING' || checkpoint.phase === 'ASSESSMENT_CREATED') {
        const current = await loadAssessments(api, checkpoint.courseId, creatorToken);
        const draftMatches = assessmentDraftCandidates(current.drafts, payload.title);
        const publishedMatches = publishedAssessmentCandidates(current.published, payload.title);
        if (draftMatches.length + publishedMatches.length > 1) {
          throw new Error('Multiple Premium assessment revisions match the pending receipt; refusing ambiguous selection.');
        }
        if (checkpoint.phase === 'ASSESSMENT_CREATE_PENDING') {
          if (publishedMatches.length) throw new Error('Published Premium assessment exists without a task-owned assessment ID; refusing adoption.');
          if (draftMatches.length === 1) {
            const { assessment, version } = draftMatches[0];
            if (!assessmentVersionMatches(assessment, version, payload)) {
              throw new Error('Pending Premium assessment draft differs from the exact task payload; refusing adoption.');
            }
            checkpoint = {
              ...checkpoint,
              phase: 'ASSESSMENT_CREATED',
              assessmentId: assessment.id,
              assessmentVersionId: version.id,
              assessmentUpdatedAt: version.updatedAt,
            };
            await course.onCheckpoint(checkpoint);
            assessmentCreated = { assessment, version, status: 'DRAFT' };
          } else {
            const assessment = responseData(await api('/learning/api/assessments', {
              method: 'POST', token: creatorToken, body: payload,
            }));
            const version = assessment?.versions?.find((item) => item.status === 'DRAFT') ?? assessment?.versions?.[0];
            const assessmentId = assessment?.assessmentId ?? assessment?.id;
            if (!assessmentId || !version?.id || !version?.updatedAt
              || !assessmentVersionMatches({ ...assessment, id: assessmentId }, version, payload)) {
              throw new Error('Learning did not return the exact Premium completion assessment draft and revision.');
            }
            checkpoint = {
              ...checkpoint,
              phase: 'ASSESSMENT_CREATED',
              assessmentId,
              assessmentVersionId: version.id,
              assessmentUpdatedAt: version.updatedAt,
            };
            await course.onCheckpoint(checkpoint);
            assessmentCreated = { assessment: { ...assessment, id: assessmentId }, version, status: 'DRAFT' };
          }
        } else {
          assessmentCreated = await verifyAssessment(api, checkpoint, creatorToken, payload);
        }
      }

      if (checkpoint.phase === 'ASSESSMENT_CREATED') {
        if (!assessmentCreated || assessmentCreated.status !== 'DRAFT') {
          assessmentCreated = await verifyAssessment(api, checkpoint, creatorToken, payload);
        }
        if (assessmentCreated.status !== 'DRAFT') {
          checkpoint = { ...checkpoint, phase: 'ASSESSMENT_PUBLISHED' };
          await course.onCheckpoint(checkpoint);
        } else {
          const published = responseData(await api(`/learning/api/assessments/${encodeURIComponent(checkpoint.assessmentId)}/publish`, {
            method: 'POST', token: creatorToken,
            body: { expectedUpdatedAt: checkpoint.assessmentUpdatedAt },
          }));
          if (published?.id !== checkpoint.assessmentVersionId || published.status !== 'PUBLISHED') {
            throw new Error('Learning did not publish the exact Premium COURSE_COMPLETION assessment version.');
          }
          checkpoint = { ...checkpoint, phase: 'ASSESSMENT_PUBLISHED' };
          await course.onCheckpoint(checkpoint);
        }
      }

      if (['ASSESSMENT_PUBLISHED', 'SUBMISSION_PENDING'].includes(checkpoint.phase)) {
        const assessment = await verifyAssessment(api, checkpoint, creatorToken, payload);
        if (assessment.status !== 'PUBLISHED') throw new Error('Premium completion assessment publication is not visible in Learning.');
        const publishInput = {
          completionMode: 'ASSESSED',
          requiredAssessmentKeys: [checkpoint.assessmentVersionId],
          promise: {
            outcomes: fixture.outcomes,
            targetLearners: ['Người học đã nắm JavaScript, TypeScript hoặc API backend và muốn áp dụng authorization an toàn.'],
            prerequisites: [],
            workload: 'Khoảng 20 phút đọc có hướng dẫn, thêm 10 phút tự kiểm tra.',
            guidedLearningMinutes: 20,
            optionalPracticeMinutes: 10,
            language: 'vi',
            completionSummary: 'Đọc bài và đạt ít nhất 80% ở bài đánh giá hoàn thành khóa học.',
            accessibilitySummary: 'Bài đọc và câu hỏi trắc nghiệm tiếng Việt, thao tác được bằng bàn phím.',
            supportPromise: { hasDirectSupport: false },
          },
          outcomeMappings: fixture.outcomes.map((outcome) => ({
            outcome,
            lessonKeys: [`lesson:${checkpoint.lessonId}`],
            assessmentVersionIds: [checkpoint.assessmentVersionId],
            assessmentEvidence: [{ assessmentVersionId: checkpoint.assessmentVersionId, itemKeys: ASSESSMENT_ITEMS.map((item) => item.itemKey) }],
          })),
        };
        if (checkpoint.phase === 'ASSESSMENT_PUBLISHED') {
          const preflight = responseData(await api(`/course/api/instructor/courses/${encodeURIComponent(checkpoint.courseId)}/publish-preflight`, {
            method: 'POST', token: creatorToken, body: publishInput,
          }));
          if (!preflight?.ready) throw new Error(`Premium Article preflight is blocked: ${JSON.stringify(preflight?.blockers ?? [])}`);
          if (!/^[a-f0-9]{64}$/.test(preflight.sourceFingerprint ?? '')) {
            throw new Error('Premium Article preflight did not return its exact source fingerprint.');
          }
          checkpoint = { ...checkpoint, phase: 'SUBMISSION_PENDING', sourceFingerprint: preflight.sourceFingerprint };
          await course.onCheckpoint(checkpoint);
        }
        if (!/^[a-f0-9]{64}$/.test(checkpoint.sourceFingerprint ?? '')) {
          throw new Error('Pending Premium submission receipt is missing its exact source fingerprint.');
        }
        const submission = responseData(await api(`/course/api/instructor/courses/${encodeURIComponent(checkpoint.courseId)}/submissions`, {
          method: 'POST', token: creatorToken,
          body: {
            commandId: uuidFor(checkpoint.courseId, 'submit'),
            expectedRevision: checkpoint.draftRevision,
            expectedSourceFingerprint: checkpoint.sourceFingerprint,
            publishInput: { ...publishInput, expectedSourceFingerprint: checkpoint.sourceFingerprint },
          },
        }));
        if (!submission?.submissionId || submission.status !== 'SUBMITTED'
          || submission.courseId !== checkpoint.courseId || !submission.courseVersionId
          || !Number.isInteger(submission.revision) || submission.sourceFingerprint !== checkpoint.sourceFingerprint) {
          throw new Error('Premium Course submission did not return its exact Course, immutable snapshot, and revision checkpoint.');
        }
        checkpoint = {
          ...checkpoint,
          phase: 'SUBMITTED',
          submissionId: submission.submissionId,
          submissionRevision: submission.revision,
          courseVersionId: submission.courseVersionId,
        };
        await course.onCheckpoint(checkpoint);
      }

      if (checkpoint.phase === 'SUBMITTED') {
        const workflow = responseData(await api(`/course/api/instructor/courses/${encodeURIComponent(checkpoint.courseId)}/workflow`, { token: creatorToken }));
        const matches = workflow.submissions?.filter((item) => item.id === checkpoint.submissionId) ?? [];
        const submitted = matches[0];
        const expectedRevision = submitted?.status === 'APPROVED'
          ? checkpoint.submissionRevision + 1
          : checkpoint.submissionRevision;
        if (workflow.courseId !== checkpoint.courseId || matches.length !== 1
          || !['SUBMITTED', 'APPROVED'].includes(submitted.status)
          || submitted.submittedBy !== actors.creatorId || submitted.courseVersionId !== checkpoint.courseVersionId
          || submitted.revision !== expectedRevision
          || (submitted.status === 'APPROVED' && submitted.reviewedBy !== actors.reviewerId)) {
          throw new Error('Premium Course workflow does not show the exact Creator submission receipt.');
        }
        await loadSubmissionDetail(api, checkpoint, adminToken, {
          status: submitted.status,
          reviewerId: submitted.reviewedBy ?? undefined,
          revision: submitted.revision,
        });
        if (submitted.status === 'APPROVED' && submitted.reviewedBy === actors.reviewerId
          && Number.isInteger(submitted.revision) && submitted.revision === checkpoint.submissionRevision + 1) {
          checkpoint = { ...checkpoint, phase: 'APPROVED', submissionRevision: submitted.revision };
          await course.onCheckpoint(checkpoint);
        } else if (submitted.status === 'SUBMITTED') {
          const queue = responseData(await api('/course/api/admin/course-submissions?status=SUBMITTED', { token: reviewerToken }));
          const found = queue?.submissions?.filter((item) => item.id === checkpoint.submissionId && item.courseId === checkpoint.courseId) ?? [];
          if (found.length !== 1 || found[0].submittedBy !== actors.creatorId || found[0].status !== 'SUBMITTED') {
            throw new Error('Independent reviewer queue did not show the exact Creator-submitted Premium Course.');
          }
          const reviewed = responseData(await api(`/course/api/admin/course-submissions/${encodeURIComponent(checkpoint.submissionId)}/review`, {
            method: 'POST', token: reviewerToken,
            body: {
              commandId: uuidFor(checkpoint.courseId, 'review'),
              decision: 'APPROVE',
              reason: 'Technical development evidence: exact Article, published completion assessment, and completion mapping checked.',
              expectedRevision: checkpoint.submissionRevision,
              sourceFingerprint: checkpoint.sourceFingerprint,
            },
          }));
          if (reviewed.status !== 'APPROVED' || reviewed.reviewedBy !== actors.reviewerId
            || !Number.isInteger(reviewed.revision) || reviewed.revision !== checkpoint.submissionRevision + 1) {
            throw new Error('Independent reviewer did not approve the exact Premium Course submission.');
          }
          checkpoint = { ...checkpoint, phase: 'APPROVED', submissionRevision: reviewed.revision };
          await course.onCheckpoint(checkpoint);
        } else {
          throw new Error(`Receipt-bound Premium submission has unexpected status ${submitted.status}.`);
        }
      }

      if (checkpoint.phase === 'APPROVED') {
        checkpoint = { ...checkpoint, phase: 'PUBLISH_PENDING' };
        await course.onCheckpoint(checkpoint);
      }
      if (checkpoint.phase === 'PUBLISH_PENDING') {
        const workflow = responseData(await api(`/course/api/instructor/courses/${encodeURIComponent(checkpoint.courseId)}/workflow`, { token: creatorToken }));
        const matches = workflow.submissions?.filter((item) => item.id === checkpoint.submissionId) ?? [];
        const approved = matches[0];
        if (workflow.status === 'PUBLISHED' && approved?.status === 'PUBLISHED') {
          if (workflow.courseId !== checkpoint.courseId || matches.length !== 1
            || approved.submittedBy !== actors.creatorId || approved.reviewedBy !== actors.reviewerId
            || approved.courseVersionId !== checkpoint.courseVersionId
            || approved.revision !== checkpoint.submissionRevision + 1) {
            throw new Error('Published Premium workflow row does not match the Creator, Reviewer, version, and revision receipt.');
          }
          const version = publishedWorkflowVersion(workflow, approved, checkpoint, actors.reviewerId);
          await loadSubmissionDetail(api, checkpoint, adminToken, {
            status: 'PUBLISHED', reviewerId: actors.reviewerId, revision: checkpoint.submissionRevision + 1,
          });
          checkpoint = { ...checkpoint, phase: 'PUBLISHED', versionId: version.id };
          await course.onCheckpoint(checkpoint);
        } else if (workflow.courseId !== checkpoint.courseId || matches.length !== 1
          || !approved || approved.status !== 'APPROVED' || approved.reviewedBy !== actors.reviewerId
          || approved.submittedBy !== actors.creatorId || approved.courseVersionId !== checkpoint.courseVersionId
          || approved.revision !== checkpoint.submissionRevision) {
          throw new Error('Premium Admin publication checkpoint requires the exact independently approved submission.');
        } else {
          await loadSubmissionDetail(api, checkpoint, adminToken, {
            status: 'APPROVED', reviewerId: actors.reviewerId, revision: checkpoint.submissionRevision,
          });
          const published = responseData(await api(`/course/api/courses/${encodeURIComponent(checkpoint.courseId)}/publish`, {
            method: 'POST', token: adminToken,
            body: {
              commandId: uuidFor(checkpoint.courseId, 'publish'),
              submissionId: checkpoint.submissionId,
              expectedRevision: checkpoint.submissionRevision,
              expectedDraftRevision: checkpoint.draftRevision,
              expectedSourceFingerprint: checkpoint.sourceFingerprint,
            },
          }));
          const versionId = published.activeVersionId ?? published.commandResult?.publishedVersionId;
          const versionNumber = published.activeVersionNumber ?? published.commandResult?.versionNumber;
          if (published.status !== 'PUBLISHED' || !versionId || versionNumber !== 1) {
            throw new Error('Canonical Admin publish command did not publish Premium Course version 1.');
          }
          checkpoint = { ...checkpoint, phase: 'PUBLISHED', versionId };
          await course.onCheckpoint(checkpoint);
        }
      }

      if (checkpoint.phase === 'PUBLISHED') {
        result = await assertFinalPublished({ api, checkpoint, creatorToken, reviewerToken, reviewerId: actors.reviewerId, adminToken, fixture, expectedAssessment: payloadForCourse(checkpoint.courseId, fixture) });
      } else if (!result) {
        throw new Error(`Premium Article workflow stopped at unsupported checkpoint phase ${checkpoint.phase}.`);
      }
    }
  } catch (error) {
    primaryError = error;
  }

  try {
    await assertSnapshot(api, adminToken, baseline);
  } catch (snapshotError) {
    if (primaryError) throw new AggregateError([primaryError, snapshotError], 'Premium Course workflow and Roadmap preservation checks both failed.');
    throw snapshotError;
  }
  if (primaryError) throw primaryError;
  return result;
}

function payloadForCourse(courseId, fixture) {
  return assessmentPayload(courseId, fixture);
}
