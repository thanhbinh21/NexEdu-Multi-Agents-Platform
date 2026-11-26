import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv } = require('../lib/development-identities.cjs') as { loadDevelopmentIdentityEnv: () => void };

type Practice = {
  key: string;
  title: string;
  prompt: string;
  successCriteria: string[];
  hint: string;
  solution: string;
};
type SeedContent = {
  key: string;
  creatorKey?: string;
  coverKey?: string;
  idempotencyKey: string;
  title: string;
  description: string;
  priceVnd: number;
  lessonTitle: string;
  body: string;
  practice: Practice;
  outcomes: string[];
  targetLearners: string[];
  prerequisites: string[];
  workload: string;
  guidedLearningMinutes: number;
  optionalPracticeMinutes: number;
  completionSummary: string;
  accessibilitySummary: string;
};
type SeedPathEntry = { id: string; contentKey: string; context: string };
type SeedPathStage = { id: string; title: string; description: string; entries: SeedPathEntry[] };
type SeedPathDocument = {
  schemaVersion: 2;
  learningMode?: 'FREE' | 'SEQUENTIAL';
  title: string;
  description: string;
  goal: string;
  targetAudience: string;
  prerequisites: string[];
  estimatedHours: number | null;
  stages: SeedPathStage[];
};
type SeedManifest = { schemaVersion: 1; description: string; contents: SeedContent[]; paths: Array<{ key: string; creatorKey?: string; coverKey?: string; document: SeedPathDocument }>; assets?: Record<string, { mimeType: string; imageBase64: string }> };
type ApiEnvelope<T> = { success: boolean; data: T | null; message?: string };
type Identity = { id: string; token: string };
type CourseRecord = {
  id: string;
  title: string;
  slug: string;
  status: string;
  instructorId: string;
  creatorResourceKind: string;
  draftRevision: number;
  price: number;
  activeVersionId?: string | null;
  authoringDraft?: Record<string, unknown> | null;
};
type PublicPathEntry = { kind: string; access: string; availability: string; price: number | null };
type PublicPath = {
  id: string;
  slug: string;
  schemaVersion?: number;
  title: string;
  stages: Array<{ entries: PublicPathEntry[] }>;
};
type OwnerPath = {
  id: string;
  slug: string;
  status: string;
  draftRevision: number;
  document: Omit<SeedPathDocument, 'stages'> & { stages: Array<Omit<SeedPathStage, 'entries'> & { entries: Array<{ id: string; kind: 'CONTENT'; contentId: string; context: string }> }> };
  archivedAt: string | null;
  draftFingerprint: string;
  latestSubmission?: { id: string; status: string; revision: number; draftRevision: number; fingerprint: string } | null;
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const manifestFlag = process.argv.indexOf('--manifest');
const manifestPath = manifestFlag >= 0
  ? path.resolve(root, process.argv[manifestFlag + 1] ?? '')
  : path.join(root, 'data', 'fixtures', 'creator-content-paths', 'manifest.json');
const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
};

function fail(message: string): never {
  throw new Error(message);
}

function validateManifest(value: unknown): SeedManifest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Creator Content/Path manifest must be a JSON object.');
  const manifest = value as SeedManifest;
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.contents) || manifest.contents.length === 0
    || !Array.isArray(manifest.paths) || manifest.paths.length === 0) {
    fail('Creator Content/Path manifest must use schemaVersion 1 and include Content and paths.');
  }
  const contentKeys = new Set<string>();
  const contentIds = new Set<string>();
  for (const content of manifest.contents) {
    if (!content || !/^[a-z0-9-]+$/.test(content.key) || contentKeys.has(content.key)
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(content.idempotencyKey)
      || contentIds.has(content.idempotencyKey) || typeof content.title !== 'string' || content.title.trim().length < 3
      || typeof content.description !== 'string' || content.description.length < 10
      || !Number.isSafeInteger(content.priceVnd) || content.priceVnd < 0 || typeof content.body !== 'string' || content.body.length < 30
      || !content.practice || !Array.isArray(content.practice.successCriteria) || content.practice.successCriteria.length === 0) {
      fail('Creator Content manifest contains an invalid or duplicate key, id, title, price, article, or practice.');
    }
    contentKeys.add(content.key);
    contentIds.add(content.idempotencyKey);
  }
  const pathKeys = new Set<string>();
  for (const seedPath of manifest.paths) {
    const document = seedPath?.document;
    if (!seedPath || !/^[a-z0-9-]+$/.test(seedPath.key) || pathKeys.has(seedPath.key)
      || document?.schemaVersion !== 2 || typeof document.title !== 'string' || document.title.trim().length < 3
      || !Array.isArray(document.stages) || document.stages.length === 0) {
      fail('Creator Path manifest contains an invalid key or schemaVersion 2 document.');
    }
    pathKeys.add(seedPath.key);
    const ids = new Set<string>();
    let entryCount = 0;
    for (const stage of document.stages) {
      if (!stage || !/^[A-Za-z0-9._:-]{1,160}$/.test(stage.id) || ids.has(stage.id)
        || typeof stage.title !== 'string' || stage.title.trim().length === 0
        || !Array.isArray(stage.entries) || stage.entries.length === 0) fail(`Creator Path "${seedPath.key}" has an invalid or empty stage.`);
      ids.add(stage.id);
      entryCount += stage.entries.length;
      for (const entry of stage.entries) {
        if (!entry || !/^[A-Za-z0-9._:-]{1,160}$/.test(entry.id) || ids.has(entry.id)
          || !contentKeys.has(entry.contentKey) || typeof entry.context !== 'string' || entry.context.trim().length === 0) {
          fail(`Creator Path "${seedPath.key}" has an invalid Content entry.`);
        }
        ids.add(entry.id);
      }
    }
    if (entryCount > 200) fail(`Creator Path "${seedPath.key}" exceeds 200 entries.`);
  }
  return manifest;
}

const args = process.argv.slice(2).filter((arg, index, values) => arg !== '--' && !['--manifest', '--creator'].includes(arg) && !['--manifest', '--creator'].includes(values[index - 1] ?? ''));
const creatorFlag = process.argv.indexOf('--creator');
const creatorKey = creatorFlag >= 0 ? process.argv[creatorFlag + 1] : undefined;
if (args.some((arg) => !['--apply', '--dry-run'].includes(arg)) || (args.includes('--apply') && args.includes('--dry-run'))) {
  fail('Use either --dry-run or --apply.');
}
const apply = args.includes('--apply');
loadDevelopmentIdentityEnv();
if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') fail('Creator Content/Path seed only runs with NODE_ENV=development.');
process.env.NODE_ENV = 'development';

const gateway = new URL(process.env.GATEWAY_URL || 'http://localhost:8000');
if (gateway.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname.toLowerCase())) {
  fail('Creator Content/Path seed only accepts the local HTTP development Gateway (localhost:8000).');
}
const creatorEmail = process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test';
const password = process.env.E2E_PASSWORD;
if (!password) fail('Set the development E2E_PASSWORD in the local root .env first.');

await resolveAndVerifyDevelopmentTargets(['auth', 'course']);
const sourceManifest = validateManifest(JSON.parse(await readFile(manifestPath, 'utf8')));
const manifest = creatorKey ? { ...sourceManifest, contents: sourceManifest.contents.filter((item) => item.creatorKey === creatorKey), paths: sourceManifest.paths.filter((item) => item.creatorKey === creatorKey) } : sourceManifest;
if (!manifest.contents.length || !manifest.paths.length) fail('No Content or paths match the selected Creator.');

async function api<T>(token: string | undefined, endpoint: string, method = 'GET', body?: unknown, allow404 = false): Promise<T | null> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(new URL(endpoint, gateway), {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (response.status === 429 && attempt < 2) {
      const retryAfter = Number(response.headers.get('retry-after') || response.headers.get('ratelimit-reset') || 10);
      await new Promise((resolve) => setTimeout(resolve, Math.max(1, Math.min(60, retryAfter)) * 1_000));
      continue;
    }
    if (allow404 && response.status === 404) return null;
    let envelope: ApiEnvelope<T>;
    try { envelope = await response.json() as ApiEnvelope<T>; }
    catch { fail(`${method} ${endpoint} returned a non-JSON response (${response.status}).`); }
    if (!response.ok || envelope.success !== true || envelope.data === null) {
      fail(`${method} ${endpoint} failed (${response.status}): ${envelope.message || 'request failed'}`);
    }
    return envelope.data;
  }
}

async function login(email: string, expectedRole: 'CREATOR' | 'ADMIN'): Promise<Identity> {
  const result = await api<{ accessToken: string; user: { id: string; role: string } }>(undefined, '/auth/login', 'POST', { email, password });
  if (!result?.accessToken || result.user?.role !== expectedRole || !result.user.id) {
    fail(`Development account ${email} must have the ${expectedRole} role.`);
  }
  return { id: result.user.id, token: result.accessToken };
}

const creator = await login(creatorEmail, 'CREATOR');
const [categories, ownerCourses, existingPaths] = await Promise.all([
  api<Array<{ id: string; name: string }>>(creator.token, '/course/api/categories'),
  api<Array<Pick<CourseRecord, 'id' | 'title' | 'slug' | 'status' | 'creatorResourceKind' | 'draftRevision'>>>(creator.token, '/course/api/instructor/courses'),
  api<OwnerPath[]>(creator.token, '/course/api/creator/learning-paths'),
]);
if (!categories?.length) fail('Course service has no category available for Creator Content.');
const categoryName = ({ web: 'Frontend Web', backend: 'Backend', data: 'Database', platform: 'Developer Tools' } as Record<string, string>)[creatorKey ?? ''];
const category = categories.find(item => item.name === categoryName)
  ?? categories.find(item => !/uat|regression|test|recovery/i.test(item.name));
if (!category) fail('Seed the normal development categories before creating demo Content.');
const ownedCourses = new Map(ownerCourses!.map((item) => [item.id, item]));
const contentIds = new Map(manifest.contents.map((content) => [content.key, content.idempotencyKey]));
const materializePath = (document: SeedPathDocument): OwnerPath['document'] => ({
  ...document,
  learningMode: document.learningMode ?? 'FREE',
  stages: document.stages.map((stage) => ({
    ...stage,
    entries: stage.entries.map(({ contentKey, ...entry }) => ({ ...entry, kind: 'CONTENT' as const, contentId: contentIds.get(contentKey)! })),
  })),
});
const pathSeeds = manifest.paths.map((seed) => ({ seed, document: materializePath(seed.document) }));
const comparablePath = (document: OwnerPath['document']) => {
  const { thumbnailMediaId: _thumbnail, ...rest } = document as OwnerPath['document'] & { thumbnailMediaId?: string };
  return stableJson(rest);
};

console.log(`Creator Content/Path seed: ${apply ? 'APPLY' : 'DRY RUN'}; ${manifest.contents.length} article Contents, ${pathSeeds.length} Creator Paths; category "${category.name}".`);
for (const content of manifest.contents) {
  const existing = ownedCourses.get(content.idempotencyKey);
  if (existing && (existing.title !== content.title || existing.creatorResourceKind !== 'CONTENT')) {
    fail(`Idempotency key for "${content.key}" is already used by another Creator resource.`);
  }
  console.log(`- Content ${content.key}: ${existing ? `${existing.status}${existing.status === 'PUBLISHED' ? ', immutable version reused' : ', draft will be resumed'}` : 'new'}; ${content.priceVnd === 0 ? 'free' : `${content.priceVnd.toLocaleString('vi-VN')}₫`}.`);
}
for (const { seed, document } of pathSeeds) {
  const matches = existingPaths!.filter((item) => item.document.title === document.title);
  if (matches.length > 1) fail(`More than one Creator Path is titled "${document.title}"; resolve the duplicate before seeding.`);
  const current = matches[0];
  if (current && current.status === 'PUBLISHED' && current.archivedAt === null && comparablePath(current.document) !== comparablePath(document)) {
    fail(`Published Creator Path "${document.title}" differs from the seed. Published versions are immutable; use a new fixture title.`);
  }
  console.log(`- Path ${seed.key}: ${current ? `${current.status}${comparablePath(current.document) === comparablePath(document) ? ', unchanged' : ', draft will be resumed'}` : 'new'}; ${countPathEntries(document)} Content entries.`);
}

if (!apply) {
  console.log('No data changed. Run "pnpm seed:creator-content-paths -- --apply" to create Content and submit/publish the development Paths.');
  process.exit(0);
}

const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;
const covers = new Map<string, string>();

async function uploadCover(key: string, creatorPathId?: string): Promise<{ id: string; url: string }> {
  const asset = manifest.assets?.[key];
  if (!asset || asset.mimeType !== 'image/png') fail('Demo cover is missing or unsupported.');
  const bytes = Buffer.from(asset.imageBase64, 'base64');
  const upload = await api<{ mediaId: string; presignedUrl: string; uploadMethod?: string; uploadFields?: Record<string, string> }>(creator.token, '/media/api/upload/presigned', 'POST', {
    filename: `${key}.png`, mimeType: asset.mimeType, size: bytes.length, type: 'IMAGE', accessClass: 'PUBLIC_CATALOG', ...(creatorPathId ? { creatorPathId } : {}),
  });
  if (!upload) fail('Could not prepare demo cover upload.');
  const url = new URL(upload.presignedUrl, gateway);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) fail('Unexpected upload destination.');
  let body: BodyInit = new Uint8Array(bytes);
  let method = 'PUT';
  let headers: Record<string, string> = { 'content-type': asset.mimeType };
  if (upload.uploadMethod === 'POST_FORM') {
    const form = new FormData();
    for (const [name, value] of Object.entries(upload.uploadFields ?? {})) form.set(name, value);
    form.set('file', new Blob([new Uint8Array(bytes)], { type: asset.mimeType }), `${key}.png`);
    body = form; method = 'POST'; headers = {};
  }
  const response = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) fail(`Demo cover upload failed (${response.status}); signed URL omitted.`);
  const media = await api<{ id: string; url: string }>(creator.token, '/media/api/upload/complete', 'POST', { mediaId: upload.mediaId });
  if (!media?.url) fail('Demo cover confirmation did not return a public URL.');
  return media;
}
const ownerCourseDetail = (id: string) => api<CourseRecord & { authoringDraft?: Record<string, any> }>(creator.token, `/course/api/instructor/courses/${encodeURIComponent(id)}`, 'GET', undefined, true);

async function ensureContent(seed: SeedContent): Promise<{ id: string; status: string; versionId: string }> {
  let current = await ownerCourseDetail(seed.idempotencyKey);
  if (!current) {
    await api(creator.token, '/course/api/courses', 'POST', {
      title: seed.title,
      description: seed.description,
      price: seed.priceVnd,
      level: seed.priceVnd === 0 ? 'BEGINNER' : 'INTERMEDIATE',
      categoryId: category.id,
      creatorResourceKind: 'CONTENT',
      contentFormat: 'ARTICLE',
      idempotencyKey: seed.idempotencyKey,
    });
    current = await ownerCourseDetail(seed.idempotencyKey);
  }
  if (!current || current.id !== seed.idempotencyKey || current.instructorId !== creator.id
    || current.creatorResourceKind !== 'CONTENT' || current.title !== seed.title) {
    fail(`Could not safely resolve Creator-owned Content "${seed.key}".`);
  }
  if (current.status === 'ARCHIVED') fail(`Content "${seed.key}" is archived; the seed will not restore it automatically.`);

  const coverKey = seed.coverKey;
  const contentThumbnail = current.status === 'PUBLISHED' ? undefined : coverKey
    ? covers.get(coverKey) ?? (await uploadCover(coverKey)).url : thumbnail;
  if (coverKey && contentThumbnail) covers.set(coverKey, contentThumbnail);

  const curriculum = await api<{ chapters: Array<{ lessons: Array<{ id: string }> }> }>(creator.token, `/course/api/courses/${encodeURIComponent(current.id)}/curriculum`);
  const lessons = curriculum!.chapters.flatMap((chapter) => chapter.lessons);
  if (lessons.length !== 1) fail(`Content "${seed.key}" must have exactly one system-managed primary lesson.`);
  const lesson = lessons[0]!;
  const document = {
    title: seed.title,
    description: seed.description,
    priceVnd: seed.priceVnd,
    lesson: {
      stableLessonKey: `lesson:${lesson.id}`,
      title: seed.lessonTitle,
      format: 'ARTICLE',
      source: { kind: 'TEXT', body: seed.body },
    },
    practice: [{ ...seed.practice, starterMaterials: [], order: 0 }],
  };
  const promise = {
    outcomes: seed.outcomes,
    targetLearners: seed.targetLearners,
    prerequisites: seed.prerequisites,
    workload: seed.workload,
    guidedLearningMinutes: seed.guidedLearningMinutes,
    optionalPracticeMinutes: seed.optionalPracticeMinutes,
    language: 'vi',
    completionSummary: seed.completionSummary,
    accessibilitySummary: seed.accessibilitySummary,
    supportPromise: { hasDirectSupport: false, exclusions: ['Không bao gồm hỗ trợ cá nhân.'] },
  };
  const completionPolicy = {
    completionMode: 'CONTENT_ONLY',
    requiredAssessmentKeys: [],
    outcomeMappings: seed.outcomes.map((outcome) => ({
      outcome,
      lessonKeys: [document.lesson.stableLessonKey],
      assessmentVersionIds: [],
      assessmentEvidence: [],
    })),
  };
  const expectedDraft = {
    creatorContentFormat: 'ARTICLE',
    creatorContentDocument: document,
    promise,
    completionPolicy,
  };
  const currentDraft = current.authoringDraft ?? {};
  if (current.status === 'PUBLISHED') {
    if (!current.activeVersionId || stableJson(currentDraft.creatorContentDocument) !== stableJson(document)
      || stableJson(currentDraft.promise) !== stableJson(promise)) {
      fail(`Published Content "${seed.key}" does not match this seed manifest; its published version will not be changed.`);
    }
    return { id: current.id, status: current.status, versionId: current.activeVersionId };
  }

  if (stableJson({
    creatorContentFormat: currentDraft.creatorContentFormat,
    creatorContentDocument: currentDraft.creatorContentDocument,
    promise: currentDraft.promise,
    completionPolicy: currentDraft.completionPolicy,
  }) !== stableJson(expectedDraft)) {
    await api(creator.token, `/course/api/instructor/courses/${encodeURIComponent(current.id)}/draft-save`, 'POST', {
      commandId: randomUUID(),
      expectedRevision: current.draftRevision,
      metadata: {
        title: seed.title,
        description: seed.description,
        thumbnail: contentThumbnail ?? thumbnail,
        price: seed.priceVnd,
        level: seed.priceVnd === 0 ? 'BEGINNER' : 'INTERMEDIATE',
        categoryId: category.id,
      },
      authoringDraft: expectedDraft,
    });
  }
  const publishInput = { ...completionPolicy, thumbnail: contentThumbnail ?? thumbnail, promise };
  const preflight = await api<{ ready: boolean; blockers: Array<{ code: string; message: string }>; sourceFingerprint: string }>(
    creator.token, `/course/api/instructor/courses/${encodeURIComponent(current.id)}/publish-preflight`, 'POST', publishInput,
  );
  if (!preflight?.ready || !preflight.sourceFingerprint) {
    fail(`Content "${seed.key}" did not pass publish preflight: ${JSON.stringify(preflight?.blockers ?? [])}`);
  }
  await api(creator.token, `/course/api/courses/${encodeURIComponent(current.id)}/publish`, 'POST', {
    ...publishInput,
    expectedSourceFingerprint: preflight.sourceFingerprint,
  });
  current = await ownerCourseDetail(current.id);
  if (!current || current.status !== 'PUBLISHED' || !current.activeVersionId) {
    fail(`Content "${seed.key}" did not reach PUBLISHED with an active version.`);
  }
  console.log(`Published Content: ${seed.title} (${seed.priceVnd === 0 ? 'free' : `${seed.priceVnd.toLocaleString('vi-VN')}₫`}, 1 practice).`);
  return { id: current.id, status: current.status, versionId: current.activeVersionId };
}

function countPathEntries(document: OwnerPath['document']): number {
  return document.stages.reduce((total, stage) => total + stage.entries.length, 0);
}

async function ensurePublishedPath(seed: { key: string; coverKey?: string; document: OwnerPath['document'] }, initial?: OwnerPath): Promise<{ slug: string; unchanged: boolean; entries: number }> {
  let current = initial;
  if (current?.archivedAt) fail(`Creator Path "${seed.key}" is archived; the seed will not restore it automatically.`);
  if (current?.status === 'PUBLISHED') {
    if (comparablePath(current.document) !== comparablePath(seed.document)) fail(`Published Creator Path "${seed.key}" differs from the seed manifest.`);
    const publicPath = await api<PublicPath>(undefined, `/course/api/creator-learning-paths/${encodeURIComponent(current.slug)}`);
    if (!publicPath || publicPath.schemaVersion !== 2 || publicPath.stages.flatMap((stage) => stage.entries).some((entry) => entry.availability !== 'AVAILABLE')) {
      fail(`Published Creator Path "${seed.key}" is not fully available in the public catalog.`);
    }
    return { slug: current.slug, unchanged: true, entries: countPathEntries(seed.document) };
  }
  if (!current) {
    current = await api<OwnerPath>(creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(), expectedRevision: 0, document: seed.document,
    });
  } else if (comparablePath(current.document) !== comparablePath(seed.document)) {
    current = await api<OwnerPath>(creator.token, `/course/api/creator/learning-paths/${encodeURIComponent(current.id)}/draft-save`, 'POST', {
      commandId: randomUUID(), expectedRevision: current.draftRevision, document: seed.document,
    });
  }

  if (seed.coverKey && !(current!.document as { thumbnailMediaId?: string }).thumbnailMediaId) {
    const media = await uploadCover(seed.coverKey, current!.id);
    current = await api<OwnerPath>(creator.token, `/course/api/creator/learning-paths/${encodeURIComponent(current!.id)}/draft-save`, 'POST', {
      commandId: randomUUID(), expectedRevision: current!.draftRevision, document: { ...seed.document, thumbnailMediaId: media.id },
    });
  }
  if (!current?.draftFingerprint) fail(`Creator Path "${seed.key}" has no current draft fingerprint.`);
  await api(creator.token, `/course/api/creator/learning-paths/${encodeURIComponent(current.id)}/publish`, 'POST', {
    commandId: randomUUID(), expectedRevision: current.draftRevision,
    expectedFingerprint: current.draftFingerprint,
  });
  const published = await api<OwnerPath>(creator.token, `/course/api/creator/learning-paths/${encodeURIComponent(current.id)}`);
  const publicPath = await api<PublicPath>(undefined, `/course/api/creator-learning-paths/${encodeURIComponent(published!.slug)}`);
  const publicEntries = publicPath!.stages.flatMap((stage) => stage.entries);
  if (publicPath?.schemaVersion !== 2 || publicEntries.length !== countPathEntries(seed.document)
    || publicEntries.some((entry) => entry.availability !== 'AVAILABLE')) {
    fail(`Published Creator Path "${seed.key}" has unavailable or missing Content entries.`);
  }
  console.log(`Published Creator Path: ${published!.slug} (${publicEntries.length} available Content entries).`);
  return { slug: published!.slug, unchanged: false, entries: publicEntries.length };
}

for (const content of manifest.contents) await ensureContent(content);
const refreshedPaths = await api<OwnerPath[]>(creator.token, '/course/api/creator/learning-paths');
for (const { seed, document } of pathSeeds) {
  const currentMatches = refreshedPaths!.filter((item) => item.document.title === document.title);
  if (currentMatches.length > 1) fail(`More than one Creator Path is titled "${document.title}".`);
  const result = await ensurePublishedPath({ key: seed.key, coverKey: seed.coverKey, document }, currentMatches[0]);
  console.log(`${result.unchanged ? 'Unchanged' : 'Published'} path: /creator-paths/${result.slug} (${result.entries} Content entries).`);
}
console.log('Creator Content/Path development seed is ready. No payment orders were created.');
