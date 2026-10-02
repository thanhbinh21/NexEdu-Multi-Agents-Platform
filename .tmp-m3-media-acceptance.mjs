import fs from 'node:fs/promises';
import crypto from 'node:crypto';

const root = process.cwd();
const secrets = JSON.parse(await fs.readFile(`${root}/.env.m3`, 'utf8'));
const statePath = `${root}/.tmp-m3-media-state.json`;
let state;
try { state = JSON.parse(await fs.readFile(statePath, 'utf8')); }
catch { state = { createdAt: new Date().toISOString(), events: [] }; }
const gateway = 'http://localhost:8000';

function out(name, values = {}) {
  const safe = Object.fromEntries(Object.entries(values).filter(([k]) => !/token|secret|password|url|key/i.test(k)));
  console.log(`${name} ${JSON.stringify(safe)}`);
}

async function save() {
  await fs.writeFile(statePath, JSON.stringify(state, null, 2), { mode: 0o600 });
}

async function login(email) {
  const password = secrets[email];
  if (typeof password !== 'string') throw new Error(`Missing local development credential for ${email}`);
  const response = await fetch(`${gateway}/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, rememberMe: true }),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.success !== true || !json?.data?.accessToken) {
    throw new Error(`Login failed for ${email}: HTTP ${response.status}`);
  }
  const session = { token: json.data.accessToken, refresh: json.data.refreshToken, user: json.data.user };
  out('login', { email, userId: session.user?.id, role: session.user?.role, http: response.status });
  return session;
}

async function api(session, method, path, body, expected = [200, 201]) {
  const headers = new Headers({ accept: 'application/json' });
  if (session?.token) headers.set('authorization', `Bearer ${session.token}`);
  if (body !== undefined) headers.set('content-type', 'application/json');
  const response = await fetch(`${gateway}${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const type = response.headers.get('content-type') || '';
  const payload = type.includes('application/json') ? await response.json().catch(() => null) : null;
  if (!expected.includes(response.status)) {
    const message = typeof payload?.message === 'string' ? `: ${payload.message.slice(0, 240)}` : '';
    throw new Error(`${method} ${path} returned HTTP ${response.status}${message}`);
  }
  return { status: response.status, headers: response.headers, payload, data: payload?.data };
}

async function providerUpload(uploadInfo, fileBytes, filename, mimeType) {
  const form = new FormData();
  for (const [key, value] of Object.entries(uploadInfo.uploadFields || {})) form.set(key, value);
  form.set('file', new Blob([fileBytes], { type: mimeType }), filename);
  const response = await fetch(uploadInfo.presignedUrl, { method: 'POST', body: form });
  if (!response.ok) throw new Error(`Configured provider upload returned HTTP ${response.status}`);
  const providerResponse = await response.json().catch(() => null);
  if (typeof providerResponse?.secure_url !== 'string') throw new Error('Configured provider upload response lacked secure_url');
  return providerResponse;
}

async function privateBytes(session, mediaId, range) {
  const headers = { authorization: `Bearer ${session.token}` };
  if (range) headers.range = range;
  const response = await fetch(`${gateway}/media/api/media/${encodeURIComponent(mediaId)}/content`, { headers, redirect: 'error' });
  const bytes = new Uint8Array(await response.arrayBuffer());
  return {
    status: response.status,
    bytes: bytes.byteLength,
    cacheControl: response.headers.get('cache-control'),
    vary: response.headers.get('vary'),
    contentType: response.headers.get('content-type'),
    contentRange: response.headers.get('content-range'),
    noStore: (response.headers.get('cache-control') || '').includes('no-store'),
  };
}

const creator = await login('m3.journey.20261001@nexedu.test');
const admin = await login('admin@nexedu.test');
const learner = await login('m3.resume.1790939082025@nexedu.test');
state.creatorId = creator.user?.id;
state.adminId = admin.user?.id;
state.learnerId = learner.user?.id;

const title = `M3 Media delivery acceptance ${Date.now()}`;
let course = state.courseId ? { id: state.courseId, slug: state.courseSlug } : null;
if (!course) {
  const courseResult = await api(creator, 'POST', '/course/api/courses', {
    title,
    description: 'Hidden technical acceptance fixture for authenticated Media delivery and access revocation.',
    price: 0,
    level: 'BEGINNER',
  });
  course = courseResult.data;
  state.courseId = course.id;
  state.courseSlug = course.slug;
  out('course-created', { http: courseResult.status, id: course.id, slug: course.slug });
  await save();
}

let chapter = state.chapterId ? { id: state.chapterId } : null;
if (!chapter) {
  const chapterResult = await api(creator, 'POST', `/course/api/courses/${course.id}/chapters`, { title: 'Private media access matrix' });
  chapter = chapterResult.data;
  state.chapterId = chapter.id;
  out('chapter-created', { http: chapterResult.status, id: chapter.id });
  await save();
}

let lesson = state.lessonId ? { id: state.lessonId } : null;
if (!lesson) {
  const lessonResult = await api(creator, 'POST', `/course/api/courses/${course.id}/chapters/${chapter.id}/lessons`, {
    title: 'One-second silent delivery fixture',
    isFree: true,
    sourceType: 'UPLOAD',
    content: 'Technical acceptance fixture: a one-second black H.264 frame with no audio or spoken dialogue. This text documents the clip; it is not instructional content.',
  });
  lesson = lessonResult.data;
  state.lessonId = lesson.id;
  out('lesson-created', { http: lessonResult.status, id: lesson.id });
  await save();
}

const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pN8AAAAASUVORK5CYII=', 'base64');
if (!state.thumbnailMediaId) {
  const imagePresign = await api(creator, 'POST', '/media/api/upload/presigned', {
    filename: 'm3-private-media-fixture-thumbnail.png', mimeType: 'image/png', size: pngBytes.length,
    type: 'IMAGE', accessClass: 'PUBLIC_CATALOG',
  });
  state.thumbnailMediaId = imagePresign.data.mediaId;
  await save();
  const imageObject = await providerUpload(imagePresign.data, pngBytes, 'm3-private-media-fixture-thumbnail.png', 'image/png');
  state.thumbnailUrl = imageObject.secure_url;
  const imageConfirm = await api(creator, 'POST', '/media/api/upload/complete', { mediaId: state.thumbnailMediaId });
  state.thumbnailUrl = imageConfirm.data.url || imageObject.secure_url;
  out('public-thumbnail-uploaded', { presignHttp: imagePresign.status, confirmHttp: imageConfirm.status, imageBytes: pngBytes.length, mediaId: state.thumbnailMediaId });
  await save();
}

const updateCourse = await api(creator, 'PUT', `/course/api/courses/${course.id}`, { thumbnail: state.thumbnailUrl });
out('course-thumbnail-set', { http: updateCourse.status });

const videoBytes = await fs.readFile(`${root}/.tmp-m3-media-acceptance.mp4`);
if (videoBytes.length !== 1902) throw new Error('Fixture video byte length changed from 1902');
if (!state.mediaId) {
  const videoPresign = await api(creator, 'POST', '/media/api/upload/presigned', {
    filename: 'm3-private-delivery-fixture.mp4', mimeType: 'video/mp4', size: videoBytes.length,
    type: 'VIDEO', courseId: course.id, lessonId: lesson.id,
  });
  state.mediaId = videoPresign.data.mediaId;
  state.storageKey = videoPresign.data.storageKey;
  await save();
  const videoObject = await providerUpload(videoPresign.data, videoBytes, 'm3-private-delivery-fixture.mp4', 'video/mp4');
  state.privateProviderUrl = videoObject.secure_url;
  const videoConfirm = await api(creator, 'POST', '/media/api/upload/complete', { mediaId: state.mediaId });
  out('private-video-uploaded', { presignHttp: videoPresign.status, confirmHttp: videoConfirm.status, byteLength: videoBytes.length, mediaId: state.mediaId });
  await save();
}

const attach = await api(creator, 'PUT', `/course/api/courses/${course.id}/chapters/${chapter.id}/lessons/${lesson.id}`, {
  mediaAssetId: state.mediaId, sourceType: 'UPLOAD', duration: 1,
});
out('media-attached', { http: attach.status });

const transcriptText = 'Technical acceptance fixture: one black frame is displayed for one second. There is no audio and no spoken dialogue.';
const transcript = await api(creator, 'POST', `/course/api/lessons/${lesson.id}/transcript/manual`, {
  fullText: transcriptText, language: 'en',
});
state.transcriptId = transcript.data.id;
const transcriptReview = await api(admin, 'POST', `/course/api/lessons/${lesson.id}/transcript/review`, {
  transcriptId: state.transcriptId, decision: 'APPROVED',
});
out('silent-clip-transcript-reviewed', { createdHttp: transcript.status, reviewHttp: transcriptReview.status, transcriptId: state.transcriptId });

const assessment = await api(creator, 'POST', '/learning/api/assessments', {
  courseId: course.id,
  scope: 'FINAL_COURSE',
  purpose: 'COURSE_COMPLETION',
  title: 'Private media delivery fixture check',
  description: 'Checks the accessibility note for the technical clip.',
  passScore: 100,
  attemptLimit: 1,
  feedbackPolicy: 'ON_SUBMIT',
  items: [{
    itemKey: 'clip-audio-state',
    prompt: 'Which statement matches the technical fixture transcript?',
    choices: [
      { key: 'A', text: 'One black frame appears for one second with no audio or spoken dialogue.' },
      { key: 'B', text: 'A narrator explains a lesson over music.' },
    ],
    correctKey: 'A',
    rationale: 'The approved transcript describes a one-second black frame and explicitly states that there is no audio or spoken dialogue.',
    points: 1,
  }],
});
const assessmentId = assessment.data.assessment?.id || assessment.data.id;
state.assessmentId = assessmentId;
const publishedAssessment = await api(creator, 'POST', `/learning/api/assessments/${assessmentId}/publish`);
const assessmentVersionId = publishedAssessment.data.id || publishedAssessment.data.version?.id;
if (!assessmentVersionId) throw new Error('Published assessment response has no version id');
state.assessmentVersionId = assessmentVersionId;
out('assessment-published', { createHttp: assessment.status, publishHttp: publishedAssessment.status, assessmentId, versionId: assessmentVersionId });

const promise = {
  outcomes: ['Identify whether the clip contains any audio or spoken dialogue.'],
  targetLearners: ['M3 Media delivery acceptance only.'],
  prerequisites: [],
  workload: 'One minute including the technical clip and check.',
  guidedLearningMinutes: 1,
  optionalPracticeMinutes: 0,
  language: 'en',
  completionSummary: 'Watch the one-second technical clip and answer the matching transcript check.',
  accessibilitySummary: 'Approved verbatim transcript describes the silent visual clip.',
};
const mapping = [{
  outcome: promise.outcomes[0],
  lessonKeys: [`lesson:${lesson.id}`],
  assessmentVersionIds: [assessmentVersionId],
  assessmentEvidence: [{ assessmentVersionId, itemKeys: ['clip-audio-state'] }],
}];
const preflight = await api(creator, 'POST', `/course/api/instructor/courses/${course.id}/publish-preflight`, {
  promise, requiredAssessmentKeys: [assessmentVersionId], outcomeMappings: mapping,
});
if (preflight.data?.ready !== true || typeof preflight.data?.sourceFingerprint !== 'string') {
  throw new Error('Course publish preflight did not become ready');
}
state.sourceFingerprint = preflight.data.sourceFingerprint;
const publishedCourse = await api(creator, 'POST', `/course/api/courses/${course.id}/publish`, {
  promise,
  requiredAssessmentKeys: [assessmentVersionId],
  outcomeMappings: mapping,
  expectedSourceFingerprint: state.sourceFingerprint,
});
state.courseVersionId = publishedCourse.data.activeVersionId;
out('course-published-hidden-fixture', { preflightHttp: preflight.status, publishHttp: publishedCourse.status, ready: preflight.data.ready, courseId: state.courseId, courseVersionId: state.courseVersionId });
await save();

const enroll = await api(learner, 'POST', `/learning/api/courses/${course.id}/enroll`, {});
const learnerAccess = await privateBytes(learner, state.mediaId, 'bytes=0-31');
state.learnerPreRevoke = learnerAccess;
out('learner-enrolled-and-range-read', { enrollHttp: enroll.status, mediaHttp: learnerAccess.status, bytes: learnerAccess.bytes, contentRange: learnerAccess.contentRange, noStore: learnerAccess.noStore });
await save();

const delivery = await api(learner, 'GET', `/media/api/media/${state.mediaId}/delivery`);
state.deliveryPolicy = delivery.data.deliveryPolicy;
state.deliveryUrl = delivery.data.deliveryUrl;
const copiedDeliveryUrlResponse = await fetch(`${gateway}/media${delivery.data.deliveryUrl}`, { headers: { range: 'bytes=0-31' }, redirect: 'error' });
const copiedDeliveryBytes = new Uint8Array(await copiedDeliveryUrlResponse.arrayBuffer());
state.copiedDelivery = { status: copiedDeliveryUrlResponse.status, bytes: copiedDeliveryBytes.byteLength };
out('delivery-metadata-and-bare-copy', { deliveryHttp: delivery.status, deliveryPolicy: delivery.data.deliveryPolicy, relativeUrl: delivery.data.deliveryUrl, bareCopyHttp: copiedDeliveryUrlResponse.status, bareCopyBytes: copiedDeliveryBytes.byteLength });
await save();

const unsigned = await fetch(state.privateProviderUrl, { headers: { range: 'bytes=0-31' }, redirect: 'manual' });
await unsigned.body?.cancel().catch(() => undefined);
state.unsignedProviderStatus = unsigned.status;
out('cloudinary-unsigned-private-fetch', { http: unsigned.status, contentType: unsigned.headers.get('content-type') });
await save();

state.accessTokenForFurtherChecks = creator.token;
state.learnerTokenForFurtherChecks = learner.token;
state.adminTokenForFurtherChecks = admin.token;
await save();
out('fixture-state-saved', { statePath: '.tmp-m3-media-state.json', mediaId: state.mediaId, courseId: state.courseId, courseVersionId: state.courseVersionId });
