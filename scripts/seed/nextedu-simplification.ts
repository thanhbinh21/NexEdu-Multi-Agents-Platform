import { createRequire } from 'node:module';
import { existsSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { resolveNextPublication } from './nextedu-simplification-publication.js';
import { buildSingleVideoAuthoringSave } from './nextedu-simplification-course.js';
import { populateKnowledge } from './nextedu-simplification-knowledge.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } = require('../lib/development-identities.cjs') as {
  loadDevelopmentIdentityEnv: () => void;
  resolveDevelopmentIdentities: () => Array<{ id: string; email: string; role: string }>;
};

loadDevelopmentIdentityEnv();

const gateway = (process.env.GATEWAY_URL || 'http://localhost:8000').replace(/\/$/, '');
const fixturePath = path.join(root, 'scripts', 'fixtures', 'nextedu-simplification-input-local.json');
const manifestPath = path.join(root, 'scripts', 'fixtures', 'nextedu-simplification-local.json');
const targetCatalogKeys = ['java-foundations', 'java-backend-with-spring'] as const;

type ApiEnvelope<T> = { success: boolean; code: number; message: string; data: T; trace_id: string };
type ApiResult<T> = { status: number; envelope: ApiEnvelope<T> | null };
type Identity = { id: string; email: string; role: string; token: string };
type Client = {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
};
type PublicationSummary = { id: string; version: number; status: string };
type Manifest = Record<string, any> & { schemaVersion: 1; technicalEvidenceOnly: true };
type CourseVersionCheckpoint = {
  id: string;
  version: number;
  status: string;
  price: number;
  creatorContent: Record<string, any> | null;
  lessonId: string | null;
  videoAssetId: string | null;
};
type CourseCheckpoint = {
  id: string;
  slug: string;
  versionId: string;
  lessonId: string;
  mediaAssetId: string;
  resourceAssetId: string;
  legacy?: { learnerId: string; enrollmentId: string; versionId: string; lessonId: string; resourceAssetId: string };
};
type CourseSeed = { idempotencyKey: string; title: string; description: string; price: number; resourceKeyV1: string; resourceKeyV2?: string };
type SimplificationFixture = {
  schemaVersion: number;
  technicalEvidenceOnly: boolean;
  media: Record<string, string>;
  learner: { idempotentEmail: string; name: string };
  courses: { free: CourseSeed & { resourceKeyV2: string }; paid: CourseSeed };
};

function fail(message: string): never {
  throw new Error(message);
}

function assertDevelopmentScope(): void {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
    fail('NexEdu simplification population only runs in development.');
  }
  process.env.NODE_ENV = 'development';

  const url = new URL(gateway);
  if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname.replace(/^\[|\]$/g, ''))) {
    fail('Refusing NexEdu simplification population unless GATEWAY_URL points to localhost.');
  }
  if (!process.env.E2E_PASSWORD || process.env.E2E_PASSWORD.length < 12 || process.env.E2E_PASSWORD.startsWith('replace-')) {
    fail('A development E2E_PASSWORD is required.');
  }
}

function readFixture(): SimplificationFixture {
  const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as SimplificationFixture;
  if (fixture.schemaVersion !== 1 || fixture.technicalEvidenceOnly !== true
    || !fixture.learner?.idempotentEmail || !fixture.learner?.name
    || !fixture.courses?.free?.idempotencyKey || !fixture.courses?.paid?.idempotencyKey
    || !fixture.media?.videoPath || !fixture.media?.transcriptPath
    || !fixture.media?.freeResourceV1Path || !fixture.media?.freeResourceV2Path) {
    fail(`The local simplification fixture has an unsupported shape: ${fixturePath}`);
  }
  return fixture;
}

function fileUnderRoot(relativePath: string): { absolutePath: string; bytes: number } {
  const absolutePath = path.resolve(root, relativePath);
  const relative = path.relative(root, absolutePath);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    fail('A local media fixture path resolves outside the repository root.');
  }
  const realPath = realpathSync(absolutePath);
  const realRelative = path.relative(root, realPath);
  if (realRelative === '..' || realRelative.startsWith(`..${path.sep}`) || path.isAbsolute(realRelative)) {
    fail('A local media fixture resolves through a link outside the repository root.');
  }
  const details = statSync(realPath);
  if (!details.isFile() || details.size < 1) fail(`Required local media fixture is empty or not a file: ${relativePath}`);
  if (details.size > 100 * 1024 * 1024) fail(`Private media fixture exceeds the 100 MB upload limit: ${relativePath}`);
  return { absolutePath: realPath, bytes: details.size };
}

function validateMediaFixtures(fixture: SimplificationFixture) {
  const video = fileUnderRoot(fixture.media.videoPath);
  const transcript = fileUnderRoot(fixture.media.transcriptPath);
  const freeResourceV1 = fileUnderRoot(fixture.media.freeResourceV1Path);
  const freeResourceV2 = fileUnderRoot(fixture.media.freeResourceV2Path);
  const paidResource = fixture.media.paidResourcePath ? fileUnderRoot(fixture.media.paidResourcePath) : null;
  const videoHeader = readFileSync(video.absolutePath).subarray(4, 8).toString('ascii');
  if (videoHeader !== 'ftyp') fail('The local video fixture is not an MP4 container.');
  if (readFileSync(freeResourceV1.absolutePath).subarray(0, 5).toString('ascii') !== '%PDF-'
    || readFileSync(freeResourceV2.absolutePath).subarray(0, 5).toString('ascii') !== '%PDF-'
    || (paidResource && readFileSync(paidResource.absolutePath).subarray(0, 5).toString('ascii') !== '%PDF-')) {
    fail('A local document fixture is not a PDF.');
  }
  const transcriptText = readFileSync(transcript.absolutePath, 'utf8').trim();
  if (transcriptText.length < 40) fail('The local transcript fixture is too short to publish.');

  return {
    videoBytes: video.bytes,
    transcriptBytes: transcript.bytes,
    freeResourceV1Bytes: freeResourceV1.bytes,
    freeResourceV2Bytes: freeResourceV2.bytes,
    paidResourceBytes: paidResource?.bytes ?? null,
    transcriptCharacters: transcriptText.length,
  };
}

let nextGatewayRequestAt = 0;

async function callApi<T>(method: string, route: string, token?: string, body?: unknown, allowStatuses: number[] = []): Promise<ApiResult<T>> {
  if (/^\/(?:payment(?:\/|$)|api\/orders(?:\/|$))/.test(route)) {
    fail('Simplification population must not create orders or call payment/checkout APIs.');
  }
  const delay = nextGatewayRequestAt - Date.now();
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  nextGatewayRequestAt = Date.now() + 300;

  const response = await fetch(`${gateway}${route}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      'x-trace-id': `nextedu-simplification-${randomUUID()}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(45_000),
  });
  let envelope: ApiEnvelope<T> | null = null;
  try {
    envelope = await response.json() as ApiEnvelope<T>;
  } catch {
    // Keep infrastructure response bodies out of console output.
  }
  if ((!response.ok || envelope?.success !== true) && !allowStatuses.includes(response.status)) {
    fail(`${method} ${route} failed (${response.status}); response body omitted.`);
  }
  return { status: response.status, envelope };
}

async function callBinary(method: string, route: string, token: string, mimeType: string, bytes: Buffer): Promise<void> {
  const delay = nextGatewayRequestAt - Date.now();
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  nextGatewayRequestAt = Date.now() + 300;
  const response = await fetch(`${gateway}${route}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': mimeType,
      'content-length': String(bytes.length),
      'x-trace-id': `nextedu-simplification-${randomUUID()}`,
    },
    body: new Uint8Array(bytes),
    signal: AbortSignal.timeout(120_000),
  });
  let envelope: ApiEnvelope<unknown> | null = null;
  try { envelope = await response.json() as ApiEnvelope<unknown>; } catch { /* Do not print provider responses. */ }
  if (!response.ok || envelope?.success !== true || envelope.code !== response.status) {
    fail(`${method} ${route} failed (${response.status}); response body omitted.`);
  }
}

function apiData<T>(result: ApiResult<T>): T {
  if (result.envelope?.success !== true || result.envelope.code !== result.status) {
    fail('Owner API returned an invalid ApiResponse envelope.');
  }
  return result.envelope.data;
}

async function login(email: string): Promise<Identity> {
  const result = await callApi<{ accessToken: string; user: { id: string; email: string; role: string } }>(
    'POST', '/auth/login', undefined, { email, password: process.env.E2E_PASSWORD },
  );
  const value = apiData(result);
  if (!value?.accessToken || !value.user?.id || !value.user?.role) fail(`Development identity ${email} could not authenticate.`);
  return { id: value.user.id, email: value.user.email, role: value.user.role.toUpperCase(), token: value.accessToken };
}

async function checkTaskLearner(email: string): Promise<{ exists: boolean; id?: string; role?: string }> {
  const result = await callApi<{ accessToken: string; user: { id: string; role: string } }>(
    'POST', '/auth/login', undefined, { email, password: process.env.E2E_PASSWORD }, [401],
  );
  if (result.status === 401) return { exists: false };
  const value = apiData(result);
  return { exists: true, id: value.user.id, role: value.user.role.toUpperCase() };
}

async function ensureTaskLearner(fixture: SimplificationFixture): Promise<Identity> {
  const existing = await callApi<{ accessToken: string; user: { id: string; email: string; role: string } }>(
    'POST', '/auth/login', undefined, { email: fixture.learner.idempotentEmail, password: process.env.E2E_PASSWORD }, [401],
  );
  if (existing.status !== 401) {
    const value = apiData(existing);
    const identity = { id: value.user.id, email: value.user.email, role: value.user.role.toUpperCase(), token: value.accessToken };
    if (identity.role !== 'LEARNER') fail('The task-owned development learner email belongs to a non-learner identity.');
    return identity;
  }

  const registered = await callApi<{ accessToken?: string; user?: { id?: string; email?: string; role?: string } }>(
    'POST', '/auth/register', undefined,
    { accountType: 'LEARNER', email: fixture.learner.idempotentEmail, password: process.env.E2E_PASSWORD, name: fixture.learner.name },
    [409],
  );
  if (registered.status === 409) {
    const replay = await login(fixture.learner.idempotentEmail);
    if (replay.role !== 'LEARNER') fail('The task-owned development learner email belongs to a non-learner identity.');
    return replay;
  }
  const value = apiData(registered);
  if (!value.user?.id || !value.user.email || value.user.role?.toUpperCase() !== 'LEARNER' || !value.accessToken) {
    fail('Task learner registration returned an incomplete development identity.');
  }
  return { id: value.user.id, email: value.user.email, role: 'LEARNER', token: value.accessToken };
}

async function getOwnerDb(service: 'auth' | 'course' | 'learning') {
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await import('../lib/development-targets.mjs');
  const target = resolveDevelopmentTarget(service, { includeGenericOverrides: false });
  await verifyDevelopmentTarget(target);
  const pg = require('pg') as { Client: new (options: { connectionString: string; connectionTimeoutMillis: number }) => Client };
  const db = new pg.Client({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
  await db.connect();
  await db.query('BEGIN READ ONLY');
  return db as unknown as Client;
}

async function readOwnerDatabaseSnapshot(db: Client, fixture: SimplificationFixture) {
  const packVersions = await db.query<{ id: string; version: number; status: string }>(
    `SELECT v.id, v.version, v.status
       FROM goal_learning_pack_versions v
       JOIN goal_learning_packs p ON p.id = v.pack_id
      WHERE p.key = $1
      ORDER BY v.version`,
    ['JAVA_BACKEND_FOUNDATION'],
  );
  const catalogVersions = await db.query<{ key: string; id: string; version: number; status: string }>(
    `SELECT p.key, v.id, v.version, v.status
       FROM platform_learning_paths p
       JOIN platform_learning_path_versions v ON v.path_id = p.id
      WHERE p.key = ANY($1::text[])
      ORDER BY p.key, v.version`,
    [[...targetCatalogKeys]],
  );
  const courseVersions = await db.query<{
    id: string; title: string; status: string; version_number: number; version_id: string;
    creator_content: Record<string, unknown> | null; stable_lesson_key: string | null; media_asset_id: string | null;
  }>(
    `SELECT c.id, c.title, c.status, v.version_number, v.id AS version_id,
            v.creator_content, l.stable_lesson_key, l.media_asset_id
       FROM courses c
       LEFT JOIN course_versions v ON v.course_id = c.id
       LEFT JOIN section_versions s ON s.course_version_id = v.id
       LEFT JOIN lesson_versions l ON l.section_version_id = s.id
      WHERE c.id = ANY($1::text[])
      ORDER BY c.id, v.version_number, s."order", l."order"`,
    [[fixture.courses.free.idempotencyKey, fixture.courses.paid.idempotencyKey]],
  );

  const groupedCatalogVersions = Object.fromEntries(targetCatalogKeys.map((key) => [key,
    catalogVersions.rows.filter((row) => row.key === key).map(({ id, version, status }) => ({ id, version, status })),
  ]));
  return {
    javaFoundation: packVersions.rows.map(({ id, version, status }) => ({ id, version, status })),
    catalogs: groupedCatalogVersions,
    courses: courseVersions.rows.map(({ id, title, status, version_number, version_id, creator_content, stable_lesson_key, media_asset_id }) => ({
      id, title, status, version: version_number, versionId: version_id, creatorContent: creator_content,
      lessonId: stable_lesson_key?.startsWith('lesson:') ? stable_lesson_key.slice('lesson:'.length) : null,
      videoAssetId: media_asset_id,
    })),
  };
}

function readManifest(): Manifest {
  if (!existsSync(manifestPath)) return { schemaVersion: 1, technicalEvidenceOnly: true };
  const value = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, any>;
  if (value.schemaVersion !== 1 || value.technicalEvidenceOnly !== true) {
    fail(`The existing simplification acceptance manifest has an unsupported shape: ${manifestPath}`);
  }
  return value as Manifest;
}

function checkpointManifest(patch: Record<string, unknown>): Manifest {
  const next = { ...readManifest(), ...patch, updatedAt: new Date().toISOString() } as Manifest;
  const temporaryPath = `${manifestPath}.${randomUUID()}.tmp`;
  writeFileSync(temporaryPath, `${JSON.stringify(next, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  renameSync(temporaryPath, manifestPath);
  return next;
}

async function readCourseState(courseId: string): Promise<{
  course: { id: string; title: string; slug: string; status: string; instructorId: string } | null;
  versions: CourseVersionCheckpoint[];
}> {
  const db = await getOwnerDb('course');
  try {
    const result = await db.query<{
      id: string; title: string; slug: string; status: string; instructor_id: string;
      version_id: string | null; version_number: number | null; version_status: string | null; version_price: string | number | null;
      creator_content: Record<string, any> | null; stable_lesson_key: string | null; media_asset_id: string | null;
    }>(
      `SELECT c.id, c.title, c.slug, c.status, c.instructor_id,
              v.id AS version_id, v.version_number, v.status AS version_status, v.price AS version_price,
              v.creator_content, l.stable_lesson_key, l.media_asset_id
         FROM courses c
         LEFT JOIN course_versions v ON v.course_id = c.id
         LEFT JOIN section_versions s ON s.course_version_id = v.id
         LEFT JOIN lesson_versions l ON l.section_version_id = s.id
        WHERE c.id = $1
        ORDER BY v.version_number, s."order", l."order"`,
      [courseId],
    );
    if (!result.rows.length) return { course: null, versions: [] };
    const courseRow = result.rows[0]!;
    const byId = new Map<string, CourseVersionCheckpoint>();
    for (const row of result.rows) {
      if (!row.version_id || row.version_number === null || !row.version_status) continue;
      const version = byId.get(row.version_id) ?? {
        id: row.version_id,
        version: row.version_number,
        status: row.version_status,
        price: Number(row.version_price),
        creatorContent: row.creator_content,
        lessonId: null,
        videoAssetId: null,
      };
      if (row.stable_lesson_key?.startsWith('lesson:')) version.lessonId = row.stable_lesson_key.slice('lesson:'.length);
      if (row.media_asset_id) version.videoAssetId = row.media_asset_id;
      byId.set(row.version_id, version);
    }
    return {
      course: { id: courseRow.id, title: courseRow.title, slug: courseRow.slug, status: courseRow.status, instructorId: courseRow.instructor_id },
      versions: [...byId.values()].sort((left, right) => left.version - right.version),
    };
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
}

const courseThumbnail = 'http://localhost:3000/nexedu-logo.svg';
const publishPromise = {
  outcomes: [],
  targetLearners: ['Backend developers validating retry behavior.'],
  prerequisites: [],
  workload: 'One short video and a private checklist resource.',
  guidedLearningMinutes: 1,
  optionalPracticeMinutes: 0,
  language: 'vi',
  completionSummary: 'Watch the video and review the checklist.',
  accessibilitySummary: 'A reviewed Vietnamese transcript is available.',
  supportPromise: { hasDirectSupport: false, exclusions: ['No individual Creator support is included.'] },
  instructorRelevanceStatement: 'Development-only technical scenario; no human validation is claimed.',
};

function publicationPayload(sourceFingerprint?: string) {
  return {
    completionMode: 'CONTENT_ONLY',
    promise: publishPromise,
    requiredAssessmentKeys: [],
    outcomeMappings: [],
    thumbnail: courseThumbnail,
    ...(sourceFingerprint ? { expectedSourceFingerprint: sourceFingerprint } : {}),
  };
}

async function courseDetail(courseId: string, token: string): Promise<Record<string, any> | null> {
  const response = await callApi<Record<string, any>>('GET', `/course/api/instructor/courses/${encodeURIComponent(courseId)}`, token, undefined, [404]);
  return response.status === 404 ? null : apiData(response);
}

async function courseCurriculum(courseId: string, token: string): Promise<Record<string, any>> {
  return apiData(await callApi<Record<string, any>>('GET', `/course/api/courses/${encodeURIComponent(courseId)}/curriculum`, token));
}

async function ensureCourseDraft(
  config: SimplificationFixture['courses']['free'] | SimplificationFixture['courses']['paid'],
  author: Identity,
): Promise<{ course: Record<string, any>; lesson: Record<string, any> }> {
  let course = await courseDetail(config.idempotencyKey, author.token);
  if (!course) {
    apiData(await callApi('POST', '/course/api/courses', author.token, {
      title: config.title,
      description: config.description,
      price: config.price,
      level: 'BEGINNER',
      format: 'SINGLE_VIDEO',
      idempotencyKey: config.idempotencyKey,
    }));
    course = await courseDetail(config.idempotencyKey, author.token);
  }
  if (!course || course.id !== config.idempotencyKey || course.instructorId !== author.id
    || course.title !== config.title || course.description !== config.description
    || Number(course.draftPrice ?? course.price) !== config.price) {
    fail(`Task-owned ${config.price === 0 ? 'Free' : 'Paid'} Course checkpoint conflicts with an existing Course.`);
  }

  if (course.status !== 'PUBLISHED' && course.thumbnail !== courseThumbnail) {
    course = apiData(await callApi<Record<string, any>>('PUT', `/course/api/courses/${course.id}`, author.token, { thumbnail: courseThumbnail }));
  }
  const curriculum = await courseCurriculum(course.id, author.token);
  const lessons = (curriculum.chapters ?? []).flatMap((chapter: Record<string, any>) => (chapter.lessons ?? []).map((lesson: Record<string, any>) => ({ ...lesson, chapterId: chapter.id })));
  if (lessons.length !== 1 || !lessons[0]?.id || !lessons[0]?.chapterId) {
    fail('Task-owned single-video Course must contain exactly one primary lesson.');
  }
  const creatorContent = course.authoringDraft?.creatorContent;
  if (!creatorContent || creatorContent.format !== 'SINGLE_VIDEO' || creatorContent.primaryLessonKey !== `lesson:${lessons[0].id}`) {
    fail('Task-owned Course authoring metadata does not match its primary lesson.');
  }
  return { course, lesson: lessons[0] };
}

async function ensurePrivateMedia(input: {
  courseId: string;
  lessonId?: string;
  token: string;
  localPath: string;
  filename: string;
  mimeType: string;
  mediaType: 'VIDEO' | 'DOCUMENT';
  checkpointKey: string;
}): Promise<string> {
  const file = fileUnderRoot(input.localPath);
  const currentManifest = readManifest();
  const assets = { ...(currentManifest.mediaAssets ?? {}) } as Record<string, any>;
  let assetId = assets[input.checkpointKey]?.id as string | undefined;
  const listed = apiData(await callApi<Array<Record<string, any>>>(
    'GET', `/media/api/media/course/${encodeURIComponent(input.courseId)}`, input.token,
  ));
  if (!assetId) {
    const matches = listed.filter((asset) => asset.filename === input.filename);
    if (matches.length > 1) fail(`Multiple Media assets match task checkpoint ${input.checkpointKey}; refusing ambiguous recovery.`);
    const existing = matches[0];
    if (existing) {
      if (existing.mimeType !== input.mimeType || existing.size !== file.bytes || existing.type !== input.mediaType
        || (input.lessonId ? existing.lessonId !== input.lessonId : existing.lessonId !== null)) {
        fail(`Existing Media asset conflicts with task checkpoint ${input.checkpointKey}.`);
      }
      assetId = existing.id;
    }
  }
  if (!assetId) {
    const created = apiData(await callApi<{ mediaId: string }>('POST', '/media/api/upload/presigned', input.token, {
      filename: input.filename,
      mimeType: input.mimeType,
      size: file.bytes,
      type: input.mediaType,
      courseId: input.courseId,
      ...(input.lessonId ? { lessonId: input.lessonId } : {}),
    }));
    assetId = created.mediaId;
    if (!assetId) fail(`Media upload did not return an asset ID for ${input.checkpointKey}.`);
    assets[input.checkpointKey] = { id: assetId, courseId: input.courseId, filename: input.filename, mimeType: input.mimeType, size: file.bytes, type: input.mediaType };
    checkpointManifest({ mediaAssets: assets });
  }
  if (assets[input.checkpointKey]?.id !== assetId) {
    assets[input.checkpointKey] = { id: assetId, courseId: input.courseId, filename: input.filename, mimeType: input.mimeType, size: file.bytes, type: input.mediaType };
    checkpointManifest({ mediaAssets: assets });
  }

  let current = listed.find((asset) => asset.id === assetId);
  if (!current) {
    current = apiData(await callApi<Array<Record<string, any>>>(
      'GET', `/media/api/media/course/${encodeURIComponent(input.courseId)}`, input.token,
    )).find((asset) => asset.id === assetId);
  }
  if (!current) fail(`Media asset ${input.checkpointKey} disappeared before upload recovery.`);
  if (current.status === 'PENDING') {
    await callBinary('PUT', `/media/api/upload/private/${encodeURIComponent(assetId)}`, input.token, input.mimeType, readFileSync(file.absolutePath));
    apiData(await callApi('POST', '/media/api/upload/complete', input.token, { mediaId: assetId }));
  } else if (!['UPLOADED', 'PROCESSED'].includes(String(current.status))) {
    fail(`Media asset ${input.checkpointKey} has unsupported state ${String(current.status)}.`);
  }
  const verified = apiData(await callApi<Array<Record<string, any>>>(
    'GET', `/media/api/media/course/${encodeURIComponent(input.courseId)}`, input.token,
  )).find((asset) => asset.id === assetId);
  if (!verified || !['UPLOADED', 'PROCESSED'].includes(String(verified.status))
    || verified.mimeType !== input.mimeType || verified.size !== file.bytes) {
    fail(`Media asset ${input.checkpointKey} did not reach its verified uploaded checkpoint.`);
  }
  assets[input.checkpointKey] = { id: assetId, courseId: input.courseId, filename: input.filename, mimeType: input.mimeType, size: file.bytes, type: input.mediaType, status: verified.status };
  checkpointManifest({ mediaAssets: assets });
  return assetId;
}

async function ensureCourseVideo(
  course: Record<string, any>, lesson: Record<string, any>, config: SimplificationFixture['courses']['free'] | SimplificationFixture['courses']['paid'], author: Identity,
): Promise<string> {
  const videoId = await ensurePrivateMedia({
    courseId: course.id,
    lessonId: lesson.id,
    token: author.token,
    localPath: 'tmp/nextedu-simplification/media/http-retry.mp4',
    filename: `nextedu-simplification-${config.price === 0 ? 'free' : 'paid'}-primary-video.mp4`,
    mimeType: 'video/mp4',
    mediaType: 'VIDEO',
    checkpointKey: `${config.price === 0 ? 'free' : 'paid'}Video`,
  });
  if (lesson.mediaAssetId !== videoId || lesson.sourceType !== 'UPLOAD' || lesson.isFree !== (config.price === 0)) {
    apiData(await callApi('PUT', `/course/api/courses/${course.id}/chapters/${lesson.chapterId}/lessons/${lesson.id}`, author.token, {
      sourceType: 'UPLOAD', mediaAssetId: videoId, isFree: config.price === 0, duration: 34,
    }));
  }
  return videoId;
}

async function ensureApprovedTranscript(lessonId: string, token: string): Promise<void> {
  const transcriptText = readFileSync(fileUnderRoot('tmp/nextedu-simplification/media/transcript.txt').absolutePath, 'utf8').trim();
  const current = await callApi<Record<string, any>>('GET', `/course/api/lessons/${encodeURIComponent(lessonId)}/transcript`, token, undefined, [404]);
  let transcript = current.status === 404 ? null : apiData(current);
  if (!transcript || transcript.fullText !== transcriptText || transcript.sourceType !== 'MANUAL') {
    transcript = apiData(await callApi<Record<string, any>>('POST', `/course/api/lessons/${encodeURIComponent(lessonId)}/transcript/manual`, token, {
      fullText: transcriptText,
      language: 'vi',
    }));
  }
  if (transcript.status !== 'READY') fail('The development transcript is not READY for approval.');
  if (transcript.reviewStatus !== 'APPROVED') {
    transcript = apiData(await callApi<Record<string, any>>('POST', `/course/api/lessons/${encodeURIComponent(lessonId)}/transcript/review`, token, {
      transcriptId: transcript.id,
      decision: 'APPROVED',
    }));
  }
  if (transcript.reviewStatus !== 'APPROVED') fail('The task-owned development transcript was not approved.');
}

async function ensureResourceDraft(
  courseId: string,
  lessonId: string,
  resource: { key: string; title: string; mediaAssetId: string },
  token: string,
): Promise<void> {
  const course = await courseDetail(courseId, token);
  if (!course) fail('Task-owned Course draft disappeared while saving Creator resources.');
  const current = course.authoringDraft?.creatorContent?.resources;
  if (Array.isArray(current) && current.length === 1 && current[0].key === resource.key && current[0].mediaAssetId === resource.mediaAssetId) return;
  const update = buildSingleVideoAuthoringSave(course, { lessonId, resource });
  apiData(await callApi('PUT', `/course/api/courses/${courseId}`, token, update));
}

async function publishCourseVersion(
  courseId: string,
  targetVersion: number,
  expected: { lessonId: string; videoAssetId: string; resource: { key: string; title: string; mediaAssetId: string } },
  token: string,
): Promise<CourseVersionCheckpoint> {
  let state = await readCourseState(courseId);
  if (!state.course) fail('Task-owned Course disappeared before publication.');
  const existing = state.versions.find((version) => version.version === targetVersion);
  if (existing && existing.status === 'PUBLISHED') {
    assertPublishedCourseCheckpoint(existing, expected);
    return existing;
  }
  const plan = resolveNextPublication(state.versions.map(({ id, version, status }) => ({ id, version, status })), targetVersion);
  if (plan.kind === 'published') fail('Publication planner returned a published version without a matching Course checkpoint.');

  const preflight = apiData(await callApi<{ ready: boolean; blockers: Array<{ code: string; message: string }>; sourceFingerprint?: string }>(
    'POST', `/course/api/instructor/courses/${courseId}/publish-preflight`, token, publicationPayload(),
  ));
  if (!preflight.ready || !preflight.sourceFingerprint) {
    const blockers = (preflight.blockers ?? []).map((blocker) => `${blocker.code}: ${blocker.message}`).filter(Boolean);
    fail(`Course v${targetVersion} preflight is not ready${blockers.length ? ` (${blockers.join(', ')})` : ''}.`);
  }
  apiData(await callApi('POST', `/course/api/courses/${courseId}/publish`, token, publicationPayload(preflight.sourceFingerprint)));
  state = await readCourseState(courseId);
  const published = state.versions.find((version) => version.version === targetVersion);
  if (!published || published.status !== 'PUBLISHED') fail(`Course v${targetVersion} did not reach the published owner checkpoint.`);
  assertPublishedCourseCheckpoint(published, expected);
  return published;
}

function assertPublishedCourseCheckpoint(
  version: CourseVersionCheckpoint,
  expected: { lessonId: string; videoAssetId: string; resource: { key: string; title: string; mediaAssetId: string } },
): void {
  const content = version.creatorContent;
  const resource = Array.isArray(content?.resources) ? content.resources.find((item: Record<string, any>) => item.key === expected.resource.key) : null;
  if (version.lessonId !== expected.lessonId || version.videoAssetId !== expected.videoAssetId
    || content?.format !== 'SINGLE_VIDEO' || content.primaryLessonKey !== `lesson:${expected.lessonId}`
    || !resource || resource.title !== expected.resource.title || resource.mediaAssetId !== expected.resource.mediaAssetId || resource.uri) {
    fail(`Published Course v${version.version} does not match the task-owned immutable content checkpoint.`);
  }
}

async function enrollmentCheckpoint(learner: Identity, courseId: string): Promise<{ id: string; courseVersionId: string; orderId: string } | null> {
  const db = await getOwnerDb('learning');
  try {
    const result = await db.query<{ id: string; course_version_id: string | null; order_id: string }>(
      'SELECT id, course_version_id, order_id FROM enrollments WHERE user_id = $1 AND course_id = $2',
      [learner.id, courseId],
    );
    const row = result.rows[0];
    return row && row.course_version_id ? { id: row.id, courseVersionId: row.course_version_id, orderId: row.order_id } : null;
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
}

async function ensureFreeV1Enrollment(learner: Identity, courseId: string, v1: CourseVersionCheckpoint) {
  let enrollment = await enrollmentCheckpoint(learner, courseId);
  if (!enrollment) {
    const state = await readCourseState(courseId);
    if (state.versions.some((version) => version.version > 1) || state.versions.find((version) => version.version === 1)?.status !== 'PUBLISHED') {
      fail('Cannot create the task learner enrollment after the Free Course has moved beyond its v1 pin.');
    }
    apiData(await callApi('POST', `/learning/api/courses/${courseId}/enroll`, learner.token));
    const status = apiData(await callApi<{ enrolled: boolean; status: string; courseVersionId: string | null }>(
      'GET', `/learning/api/courses/${courseId}/enrollment-status`, learner.token,
    ));
    if (!status.enrolled || status.courseVersionId !== v1.id) fail('Task learner did not pin Free Course v1.');
    enrollment = await enrollmentCheckpoint(learner, courseId);
  }
  if (!enrollment || enrollment.courseVersionId !== v1.id || !enrollment.orderId.startsWith('FREE-')) {
    fail('Task learner enrollment checkpoint is not pinned to the Free Course v1 publication.');
  }
  const status = apiData(await callApi<{ enrolled: boolean; status: string; courseVersionId: string | null }>(
    'GET', `/learning/api/courses/${courseId}/enrollment-status`, learner.token,
  ));
  if (!status.enrolled || status.courseVersionId !== v1.id) fail('Task learner lost the immutable Free Course v1 enrollment pin.');
  return enrollment;
}

async function populateCourse(
  config: SimplificationFixture['courses']['free'] | SimplificationFixture['courses']['paid'],
  learner: Identity | null,
  author: Identity,
  reviewer: Identity,
  resourceSpec: { version: 1 | 2; key: string; title: string; fixturePath: string },
): Promise<CourseCheckpoint | null> {
  const existingState = await readCourseState(config.idempotencyKey);
  const { course, lesson } = existingState.course
    ? await (async () => {
      const detail = await courseDetail(config.idempotencyKey, author.token);
      if (!detail || detail.instructorId !== author.id || detail.title !== config.title
        || detail.description !== config.description || Number(detail.draftPrice ?? detail.price) !== config.price
        || existingState.versions.some((version) => version.price !== config.price)) {
        fail('Existing task Course ownership, content or Free/Paid price conflicts with the fixture.');
      }
      const curriculum = await courseCurriculum(config.idempotencyKey, author.token);
      const allLessons = (curriculum.chapters ?? []).flatMap((chapter: Record<string, any>) => (chapter.lessons ?? []).map((row: Record<string, any>) => ({ ...row, chapterId: chapter.id })));
      const knownLesson = existingState.versions.find((version) => version.version === 1)?.lessonId
        ?? existingState.versions.find((version) => version.version === 2)?.lessonId;
      const resolved = allLessons.find((row: Record<string, any>) => row.id === knownLesson) ?? allLessons[0];
      if (allLessons.length !== 1 || !resolved || resolved.id !== knownLesson && knownLesson) fail('Existing task Course lesson checkpoint is ambiguous.');
      return { course: detail, lesson: resolved };
    })()
    : await ensureCourseDraft(config, author);

  if (course.status !== 'PUBLISHED' || !existingState.versions.length) {
    const thumb = course.thumbnail === courseThumbnail ? course : apiData(await callApi<Record<string, any>>(
      'PUT', `/course/api/courses/${config.idempotencyKey}`, author.token, { thumbnail: courseThumbnail },
    ));
    const videoId = await ensureCourseVideo(thumb, lesson, config, author);
    await ensureApprovedTranscript(lesson.id, reviewer.token);
    const resourceId = await ensurePrivateMedia({
      courseId: config.idempotencyKey,
      token: author.token,
      localPath: resourceSpec.fixturePath,
      filename: `nextedu-simplification-${config.price === 0 ? 'free' : 'paid'}-resource-v${resourceSpec.version}.pdf`,
      mimeType: 'application/pdf',
      mediaType: 'DOCUMENT',
      checkpointKey: `${config.price === 0 ? 'free' : 'paid'}ResourceV${resourceSpec.version}`,
    });
    const resource = { key: resourceSpec.key, title: resourceSpec.title, mediaAssetId: resourceId };
    await ensureResourceDraft(config.idempotencyKey, lesson.id, resource, author.token);
    const v1 = await publishCourseVersion(config.idempotencyKey, resourceSpec.version, { lessonId: lesson.id, videoAssetId: videoId, resource }, author.token);
    if (resourceSpec.version === 1 && learner) {
      const enrollment = await ensureFreeV1Enrollment(learner, config.idempotencyKey, v1);
      checkpointManifest({
        learner: { id: learner.id, email: learner.email },
        courses: { ...readManifest().courses, free: { id: course.id, slug: course.slug, versionId: v1.id, lessonId: lesson.id, mediaAssetId: videoId, resourceAssetId: resourceId, legacy: { learnerId: learner.id, enrollmentId: enrollment.id, versionId: v1.id, lessonId: lesson.id, resourceAssetId: resourceId } } },
      });
      return { id: course.id, slug: course.slug, versionId: v1.id, lessonId: lesson.id, mediaAssetId: videoId, resourceAssetId: resourceId };
    }
    const checkpoint: CourseCheckpoint = { id: course.id, slug: course.slug, versionId: v1.id, lessonId: lesson.id, mediaAssetId: videoId, resourceAssetId: resourceId };
    checkpointManifest({ courses: { ...readManifest().courses, [config.price === 0 ? 'free' : 'paid']: checkpoint } });
    return checkpoint;
  }

  const history = await readCourseState(config.idempotencyKey);
  const target = history.versions.find((version) => version.version === resourceSpec.version);
  if (target && (target.status === 'PUBLISHED' || (resourceSpec.version === 1 && target.status === 'RETIRED'))) {
    const resource = target.creatorContent?.resources?.find((item: Record<string, any>) => item.key === resourceSpec.key);
    if (!resource?.mediaAssetId || resource.title !== resourceSpec.title || target.lessonId !== lesson.id
      || !target.videoAssetId || lesson.mediaAssetId !== target.videoAssetId) {
      fail(`Published Course v${resourceSpec.version} is missing its immutable task resource checkpoint.`);
    }
    if (target.status === 'RETIRED' && !history.versions.some((version) => version.version > target.version && version.status === 'PUBLISHED')) {
      fail('A retired Course v1 checkpoint needs its published successor to be verified.');
    }
    assertPublishedCourseCheckpoint(target, {
      lessonId: lesson.id,
      videoAssetId: target.videoAssetId,
      resource: { key: resourceSpec.key, title: resourceSpec.title, mediaAssetId: resource.mediaAssetId },
    });
    const checkpoint: CourseCheckpoint = { id: course.id, slug: course.slug, versionId: target.id, lessonId: lesson.id, mediaAssetId: target.videoAssetId, resourceAssetId: resource.mediaAssetId };
    if (resourceSpec.version === 1 && learner) {
      const enrollment = await ensureFreeV1Enrollment(learner, course.id, target);
      checkpoint.legacy = { learnerId: learner.id, enrollmentId: enrollment.id, versionId: target.id, lessonId: lesson.id, resourceAssetId: resource.mediaAssetId };
    } else if (resourceSpec.version === 2 && learner) {
      const v1 = history.versions.find((version) => version.version === 1);
      if (!v1) fail('Published Free Course v2 has no preserved v1 predecessor.');
      const oldResource = v1.creatorContent?.resources?.find((item: Record<string, any>) => item.key === 'http-retry-decision-v1');
      if (!oldResource?.mediaAssetId) fail('Published Free Course v1 private resource checkpoint is missing.');
      const learnerEnrollment = await ensureFreeV1Enrollment(learner, course.id, v1);
      checkpoint.legacy = { learnerId: learner.id, enrollmentId: learnerEnrollment.id, versionId: v1.id, lessonId: lesson.id, resourceAssetId: oldResource.mediaAssetId };
    }
    checkpointManifest({
      ...(learner ? { learner: { id: learner.id, email: learner.email } } : {}),
      courses: { ...readManifest().courses, [config.price === 0 ? 'free' : 'paid']: checkpoint },
    });
    return checkpoint;
  }

  const videoId = history.versions.find((version) => version.version === 1)?.videoAssetId
    ?? (await ensureCourseVideo(course, lesson, config, author));
  await ensureApprovedTranscript(lesson.id, reviewer.token);
  const resourceId = await ensurePrivateMedia({
    courseId: config.idempotencyKey,
    token: author.token,
    localPath: resourceSpec.fixturePath,
    filename: `nextedu-simplification-${config.price === 0 ? 'free' : 'paid'}-resource-v${resourceSpec.version}.pdf`,
    mimeType: 'application/pdf',
    mediaType: 'DOCUMENT',
    checkpointKey: `${config.price === 0 ? 'free' : 'paid'}ResourceV${resourceSpec.version}`,
  });
  const resource = { key: resourceSpec.key, title: resourceSpec.title, mediaAssetId: resourceId };
  await ensureResourceDraft(config.idempotencyKey, lesson.id, resource, author.token);
  const v1 = history.versions.find((version) => version.version === 1);
  if (resourceSpec.version === 2 && learner && !v1) fail('Free Course v2 requires a published Free Course v1 predecessor.');
  if (resourceSpec.version === 2 && learner) {
    const oldResource = v1?.creatorContent?.resources?.find((item: Record<string, any>) => item.key === 'http-retry-decision-v1');
    if (!oldResource?.mediaAssetId) fail('Free Course v1 private resource checkpoint is missing.');
    const enrollment = await ensureFreeV1Enrollment(learner, config.idempotencyKey, v1!);
    const v2 = await publishCourseVersion(config.idempotencyKey, 2, { lessonId: lesson.id, videoAssetId: videoId, resource }, author.token);
    const checkpoint: CourseCheckpoint = { id: course.id, slug: course.slug, versionId: v2.id, lessonId: lesson.id, mediaAssetId: videoId, resourceAssetId: resourceId, legacy: { learnerId: learner.id, enrollmentId: enrollment.id, versionId: v1!.id, lessonId: lesson.id, resourceAssetId: oldResource.mediaAssetId } };
    checkpointManifest({ learner: { id: learner.id, email: learner.email }, courses: { ...readManifest().courses, free: checkpoint } });
    return checkpoint;
  }

  const version = await publishCourseVersion(config.idempotencyKey, resourceSpec.version, { lessonId: lesson.id, videoAssetId: videoId, resource }, author.token);
  const checkpoint: CourseCheckpoint = { id: course.id, slug: course.slug, versionId: version.id, lessonId: lesson.id, mediaAssetId: videoId, resourceAssetId: resourceId };
  checkpointManifest({ courses: { ...readManifest().courses, [config.price === 0 ? 'free' : 'paid']: checkpoint } });
  return checkpoint;
}

async function readCreatorEligibility(db: Client, identity: Identity) {
  const result = await db.query<{
    id: string;
    role: string;
    account_status: string;
    credential_status: string | null;
    latest_application_status: string | null;
    approved_application: boolean;
  }>(
    `SELECT u.id, u.role, u.status AS account_status,
            credential.status AS credential_status,
            (SELECT application.status
               FROM instructor_requests application
              WHERE application.user_id = u.id
              ORDER BY application.created_at DESC
              LIMIT 1) AS latest_application_status,
            EXISTS (
              SELECT 1 FROM instructor_requests approved
               WHERE approved.user_id = u.id
                 AND approved.status = 'approved'
                 AND approved.request_type = 'APPLICATION'
            ) AS approved_application
       FROM users u
       LEFT JOIN creator_credentials credential ON credential.user_id = u.id
      WHERE u.id = $1`,
    [identity.id],
  );
  const row = result.rows[0];
  if (!row) fail('The configured Course owner is absent from the verified Auth owner database.');
  const credentialStatus = row.credential_status ?? (row.approved_application ? 'ACTIVE' : 'REVOKED');
  const eligible = ['CREATOR', 'INSTRUCTOR'].includes(row.role)
    && row.account_status === 'ACTIVE'
    && credentialStatus === 'ACTIVE'
    && (row.latest_application_status === 'approved' || row.approved_application);
  return {
    eligible,
    role: row.role,
    accountStatus: row.account_status,
    credentialStatus,
    applicationStatus: row.latest_application_status ?? 'not_submitted',
  };
}

async function runDryRun(): Promise<void> {
  assertDevelopmentScope();
  const fixture = readFixture();
  const media = validateMediaFixtures(fixture);
  const stableIdentities = resolveDevelopmentIdentities();
  const adminConfig = stableIdentities.find((identity) => identity.role === 'ADMIN');
  const instructorConfig = stableIdentities.find((identity) => identity.role === 'INSTRUCTOR' || identity.role === 'CREATOR');
  if (!adminConfig || !instructorConfig) fail('Reusable development Admin and Instructor identities are required.');

  const [admin, instructor] = await Promise.all([login(adminConfig.email), login(instructorConfig.email)]);
  if (admin.role !== 'ADMIN') fail('Configured Admin email did not authenticate as ADMIN.');
  if (!['INSTRUCTOR', 'CREATOR'].includes(instructor.role)) fail('Configured Instructor email did not authenticate as an eligible authoring role.');

  const taskLearner = await checkTaskLearner(fixture.learner.idempotentEmail);
  const packList = apiData(await callApi<Array<{ key: string; isFoundation: boolean; versions: PublicationSummary[] }>>(
    'GET', '/course/api/admin/goal-packs', admin.token,
  ));
  const javaPack = packList.find((pack) => pack.key === 'JAVA_BACKEND_FOUNDATION');
  if (!javaPack?.isFoundation) fail('JAVA_BACKEND_FOUNDATION is missing or no longer a NexEdu Foundation pack.');
  const nextJavaVersion = resolveNextPublication(javaPack.versions, 2);

  const authDb = await getOwnerDb('auth');
  let creatorEligibility: Awaited<ReturnType<typeof readCreatorEligibility>>;
  try {
    creatorEligibility = await readCreatorEligibility(authDb, instructor);
  } finally {
    try { await authDb.query('ROLLBACK'); } catch { /* Preserve the read-only eligibility result. */ }
    await authDb.end();
  }

  const db = await getOwnerDb('course');
  let ownerSnapshot: Awaited<ReturnType<typeof readOwnerDatabaseSnapshot>>;
  try {
    ownerSnapshot = await readOwnerDatabaseSnapshot(db, fixture);
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
  const nextCatalogVersions = Object.fromEntries(targetCatalogKeys.map((key) => [
    key,
    resolveNextPublication(ownerSnapshot.catalogs[key], 2),
  ]));

  console.log(JSON.stringify({
    mode: 'DRY_RUN',
    populationMutations: 'NOT_RUN',
    target: { gateway, environment: 'development' },
    media,
    identities: {
      admin: { id: admin.id, role: admin.role },
      courseOwner: { id: instructor.id, role: instructor.role, eligibility: creatorEligibility },
      taskLearner: { exists: taskLearner.exists, ...(taskLearner.id ? { id: taskLearner.id, role: taskLearner.role } : {}) },
    },
    publicationPlan: {
      javaFoundationV2: nextJavaVersion,
      catalogsV2: nextCatalogVersions,
    },
    existingCourses: ownerSnapshot.courses,
    futureWrites: [
      'Create/resume exact Java Foundation v2 through the Foundation owner APIs.',
      'Create/resume exact KNOWLEDGE and INTERVIEW catalog v2 through the Catalog owner APIs.',
      'Create and publish the Free single-video Course, attach private resource v1, enroll the task learner, then publish v2 with resource v2.',
      'Add the Paid single-video fixture only if readiness succeeds; do not create orders or invoke checkout/payment.',
    ],
    humanValidation: 'PENDING',
  }, null, 2));
}

async function runApply(): Promise<void> {
  assertDevelopmentScope();
  const fixture = readFixture();
  validateMediaFixtures(fixture);
  const identities = resolveDevelopmentIdentities();
  const adminConfig = identities.find((identity) => identity.role === 'ADMIN');
  const authorConfig = identities.find((identity) => ['INSTRUCTOR', 'CREATOR'].includes(identity.role));
  if (!adminConfig || !authorConfig) fail('Existing development Admin and Creator identities are required.');
  const admin = await login(adminConfig.email);
  const author = await login(authorConfig.email);
  const reviewer = await login('content-reviewer@nexedu.test');
  if (admin.role !== 'ADMIN' || reviewer.role !== 'ADMIN' || reviewer.id === admin.id
    || !['INSTRUCTOR', 'CREATOR'].includes(author.role)) fail('Independent development publication identities are required.');
  const authDb = await getOwnerDb('auth');
  try {
    if (!(await readCreatorEligibility(authDb, author)).eligible) fail('Existing Creator is not currently eligible.');
  } finally {
    await authDb.query('ROLLBACK');
    await authDb.end();
  }
  const knowledge = await populateKnowledge({
    adminToken: admin.token, reviewerToken: reviewer.token,
    api: async <T>(method: string, route: string, token: string, body?: unknown) => apiData(await callApi<T>(method, route, token, body)),
  });
  checkpointManifest(knowledge);
  const learner = await ensureTaskLearner(fixture);
  checkpointManifest({ learner: { id: learner.id, email: learner.email } });
  await populateCourse(fixture.courses.free, learner, author, reviewer, {
    version: 1, key: fixture.courses.free.resourceKeyV1,
    title: 'HTTP retry decision checklist v1', fixturePath: fixture.media.freeResourceV1Path,
  });
  await populateCourse(fixture.courses.free, learner, author, reviewer, {
    version: 2, key: fixture.courses.free.resourceKeyV2,
    title: 'HTTP retry decision checklist v2', fixturePath: fixture.media.freeResourceV2Path,
  });
  await populateCourse(fixture.courses.paid, null, author, reviewer, {
    version: 1, key: fixture.courses.paid.resourceKeyV1,
    title: 'HTTP retry paid checklist v1', fixturePath: fixture.media.paidResourcePath,
  });
  const manifest = checkpointManifest({ populationStatus: 'COMPLETE', humanLearningValidation: 'PENDING' });
  console.log(JSON.stringify({ mode: 'APPLY', populationStatus: manifest.populationStatus,
    catalogs: manifest.catalogs, javaPack: manifest.javaPack, courses: manifest.courses,
    learner: manifest.learner, checkout: 'NOT_ACTIVATED', humanLearningValidation: 'PENDING' }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  (process.argv.includes('--apply') ? runApply() : runDryRun()).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'NexEdu simplification dry-run failed.');
    process.exitCode = 1;
  });
}
