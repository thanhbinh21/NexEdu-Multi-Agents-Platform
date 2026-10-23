import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv } = require('../lib/development-identities.cjs') as { loadDevelopmentIdentityEnv: () => void };

type SeedCourse = { key: string; slug: string };
type SeedEntry = { id: string; kind: 'COURSE'; courseKey: string; context: string };
type SeedStage = { id: string; title: string; description?: string; entries: SeedEntry[] };
type SeedDocument = {
  title: string;
  description: string;
  goal: string;
  targetAudience: string;
  prerequisites: string[];
  estimatedHours: number | null;
  stages: SeedStage[];
};
type MaterializedEntry = { id: string; kind: 'COURSE'; courseId: string; context: string };
type MaterializedDocument = Omit<SeedDocument, 'stages'> & {
  stages: Array<Omit<SeedStage, 'entries'> & { entries: MaterializedEntry[] }>;
};
type SeedPath = { key: string; document: SeedDocument };
type SeedManifest = {
  schemaVersion: number;
  description: string;
  courses: SeedCourse[];
  paths: SeedPath[];
};
type ApiEnvelope<T> = { success: boolean; data: T | null; message?: string };
type CourseReference = { id: string; title: string; slug: string; price: number };
type PathSubmission = {
  id: string;
  pathId: string;
  draftRevision: number;
  fingerprint: string;
  revision: number;
  status: string;
};
type OwnerPath = {
  id: string;
  slug: string;
  status: string;
  draftRevision: number;
  document: MaterializedDocument;
  publicFingerprint: string | null;
  archivedAt: string | null;
  latestSubmission?: {
    id: string;
    status: string;
    revision: number;
    draftRevision: number;
    fingerprint: string;
  } | null;
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const manifestPath = path.join(root, 'data', 'fixtures', 'creator-learning-paths', 'manifest.json');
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
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Creator path manifest must be a JSON object.');
  const manifest = value as SeedManifest;
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.courses) || !Array.isArray(manifest.paths) || manifest.paths.length === 0) {
    fail('Creator path manifest must use schemaVersion 1 and include Courses and paths.');
  }
  const courseKeys = new Set<string>();
  const courseSlugs = new Set<string>();
  for (const course of manifest.courses) {
    if (!course || !/^[a-z0-9-]+$/.test(course.key) || !/^[a-z0-9-]+$/.test(course.slug)
      || courseKeys.has(course.key) || courseSlugs.has(course.slug)) fail('Creator path manifest contains an invalid or duplicate Course key/slug.');
    courseKeys.add(course.key);
    courseSlugs.add(course.slug);
  }
  const pathKeys = new Set<string>();
  for (const seedPath of manifest.paths) {
    if (!seedPath || !/^[a-z0-9-]+$/.test(seedPath.key) || pathKeys.has(seedPath.key)) fail('Creator path manifest contains an invalid or duplicate path key.');
    pathKeys.add(seedPath.key);
    const doc = seedPath.document;
    if (!doc || typeof doc.title !== 'string' || doc.title.trim().length < 3 || doc.title.length > 150
      || typeof doc.description !== 'string' || doc.description.length > 2_000
      || typeof doc.goal !== 'string' || doc.goal.length > 1_000
      || typeof doc.targetAudience !== 'string' || doc.targetAudience.length > 1_000
      || !Array.isArray(doc.prerequisites) || doc.prerequisites.length > 20
      || !(doc.estimatedHours === null || (Number.isFinite(doc.estimatedHours) && doc.estimatedHours >= 0 && doc.estimatedHours <= 10_000))
      || !Array.isArray(doc.stages) || doc.stages.length === 0 || doc.stages.length > 50) {
      fail(`Creator path "${seedPath.key}" has invalid document fields.`);
    }
    const ids = new Set<string>();
    let entryCount = 0;
    for (const stage of doc.stages) {
      if (!stage || !/^[A-Za-z0-9._:-]{1,160}$/.test(stage.id) || ids.has(stage.id)
        || typeof stage.title !== 'string' || stage.title.trim().length < 1 || stage.title.length > 200
        || (stage.description !== undefined && (typeof stage.description !== 'string' || stage.description.length > 1_000))
        || !Array.isArray(stage.entries) || stage.entries.length === 0 || stage.entries.length > 50) {
        fail(`Creator path "${seedPath.key}" has an invalid or empty stage.`);
      }
      ids.add(stage.id);
      entryCount += stage.entries.length;
      for (const entry of stage.entries) {
        if (!entry || entry.kind !== 'COURSE' || !courseKeys.has(entry.courseKey)
          || !/^[A-Za-z0-9._:-]{1,160}$/.test(entry.id) || ids.has(entry.id)
          || typeof entry.context !== 'string' || entry.context.trim().length < 1 || entry.context.length > 1_000) {
          fail(`Creator path "${seedPath.key}" has an invalid Course entry.`);
        }
        ids.add(entry.id);
      }
    }
    if (entryCount > 200) fail(`Creator path "${seedPath.key}" exceeds 200 entries.`);
  }
  return manifest;
}

function materializeDocument(document: SeedDocument, coursesByKey: Map<string, CourseReference>): MaterializedDocument {
  return {
    ...document,
    stages: document.stages.map((stage) => ({
      ...stage,
      entries: stage.entries.map(({ courseKey, ...entry }) => {
        const course = coursesByKey.get(courseKey);
        if (!course) fail(`Course key "${courseKey}" was not resolved.`);
        return { ...entry, courseId: course.id };
      }),
    })),
  };
}

const args = process.argv.slice(2).filter((arg) => arg !== '--');
if (args.some((arg) => !['--apply', '--dry-run'].includes(arg)) || (args.includes('--apply') && args.includes('--dry-run'))) {
  fail('Use either --dry-run or --apply.');
}
const apply = args.includes('--apply');
loadDevelopmentIdentityEnv();
if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') fail('Creator path seed only runs with NODE_ENV=development.');
process.env.NODE_ENV = 'development';

const gateway = new URL(process.env.GATEWAY_URL || 'http://localhost:8000');
if (gateway.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname.toLowerCase())) {
  fail('Creator path seed only accepts the local HTTP development Gateway (localhost:8000).');
}
const creatorEmail = process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test';
const adminEmail = process.env.E2E_ADMIN_EMAIL || 'admin@nexedu.test';
const password = process.env.E2E_PASSWORD;
if (!password) fail('Set the development E2E_PASSWORD in the local root .env first.');

await resolveAndVerifyDevelopmentTargets(['auth', 'course']);
const manifest = validateManifest(JSON.parse(await readFile(manifestPath, 'utf8')));

async function api<T>(token: string | undefined, endpoint: string, method = 'GET', body?: unknown): Promise<T> {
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
    let envelope: ApiEnvelope<T>;
    try { envelope = await response.json() as ApiEnvelope<T>; }
    catch { fail(`${method} ${endpoint} returned a non-JSON response (${response.status}).`); }
    if (!response.ok || envelope.success !== true || envelope.data === null) {
      fail(`${method} ${endpoint} failed (${response.status}): ${envelope.message || 'request failed'}`);
    }
    return envelope.data;
  }
}

async function login(email: string, expectedRole: 'CREATOR' | 'ADMIN') {
  const result = await api<{ accessToken: string; user: { id: string; role: string } }>(undefined, '/auth/login', 'POST', { email, password });
  if (!result.accessToken || result.user?.role !== expectedRole || !result.user.id) {
    fail(`Development account ${email} must have the ${expectedRole} role.`);
  }
  return { id: result.user.id, token: result.accessToken };
}

const [creator, admin] = await Promise.all([login(creatorEmail, 'CREATOR'), login(adminEmail, 'ADMIN')]);
if (creator.id === admin.id) fail('Creator and Admin development identities must be separate for the review workflow.');
const [references, existingPaths] = await Promise.all([
  api<{ courses: CourseReference[]; items: unknown[] }>(creator.token, '/course/api/creator/learning-paths/references'),
  api<OwnerPath[]>(creator.token, '/course/api/creator/learning-paths'),
]);
const referencesBySlug = new Map(references.courses.map((course) => [course.slug, course]));
const coursesByKey = new Map<string, CourseReference>();
const missingCourses: string[] = [];
for (const definition of manifest.courses) {
  const course = referencesBySlug.get(definition.slug);
  if (!course) missingCourses.push(definition.slug);
  else coursesByKey.set(definition.key, course);
}
if (missingCourses.length) {
  fail(`Creator library is missing required published Courses: ${missingCourses.join(', ')}. Run "pnpm dev:seed" once, then retry.`);
}
const seeds = manifest.paths.map((seed) => ({ seed, document: materializeDocument(seed.document, coursesByKey) }));

console.log(`Creator path seed: ${apply ? 'APPLY' : 'DRY RUN'}; ${seeds.length} paths; ${coursesByKey.size} published Courses resolved.`);
for (const { seed, document } of seeds) {
  const matches = existingPaths.filter((item) => item.document.title === document.title);
  if (matches.length > 1) fail(`More than one existing Creator path is titled "${document.title}"; resolve the duplicate before seeding.`);
  const current = matches[0];
  const unchanged = Boolean(current && stableJson(current.document) === stableJson(document));
  console.log(`- ${seed.key}: ${current ? `${current.status}${unchanged ? ', content unchanged' : ', update required'}` : 'new'} — ${document.title}`);
}

if (!apply) {
  console.log('No data changed. Run "pnpm seed:creator-paths -- --apply" to create, review and publish these development fixtures.');
  process.exit(0);
}

async function ensurePublished(seed: SeedPath, document: MaterializedDocument, initial?: OwnerPath): Promise<{ slug: string; status: string; stages: number; entries: number; unchanged: boolean }> {
  let current = initial;
  if (!current) {
    current = await api<OwnerPath>(creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(), expectedRevision: 0, document,
    });
  } else if (current.status === 'PUBLISHED' && current.archivedAt === null && stableJson(current.document) === stableJson(document)) {
    await api(creator.token, `/course/api/creator-learning-paths/${encodeURIComponent(current.slug)}`);
    return { slug: current.slug, status: current.status, stages: document.stages.length, entries: countEntries(document), unchanged: true };
  } else if (stableJson(current.document) !== stableJson(document) || current.status === 'ARCHIVED') {
    current = await api<OwnerPath>(creator.token, `/course/api/creator/learning-paths/${encodeURIComponent(current.id)}/draft-save`, 'POST', {
      commandId: randomUUID(), expectedRevision: current.draftRevision, document,
    });
  }

  let submission: PathSubmission | null = null;
  if (current.status === 'SUBMITTED' && current.latestSubmission?.status === 'SUBMITTED') {
    submission = await api<PathSubmission>(admin.token, `/course/api/admin/creator-learning-paths/submissions/${encodeURIComponent(current.latestSubmission.id)}`);
  } else if (current.status === 'APPROVED' && current.latestSubmission?.status === 'APPROVED') {
    submission = await api<PathSubmission>(admin.token, `/course/api/admin/creator-learning-paths/submissions/${encodeURIComponent(current.latestSubmission.id)}`);
  } else {
    const submitted = await api<{ submissionId: string }>(creator.token, `/course/api/creator/learning-paths/${encodeURIComponent(current.id)}/submit`, 'POST', {
      commandId: randomUUID(), expectedRevision: current.draftRevision,
    });
    submission = await api<PathSubmission>(admin.token, `/course/api/admin/creator-learning-paths/submissions/${encodeURIComponent(submitted.submissionId)}`);
  }

  if (submission.status === 'SUBMITTED') {
    await api(admin.token, `/course/api/admin/creator-learning-paths/${encodeURIComponent(current.id)}/review`, 'POST', {
      commandId: randomUUID(), submissionId: submission.id, expectedRevision: submission.revision,
      expectedFingerprint: submission.fingerprint, decision: 'APPROVE',
      reason: `Synthetic development seed ${seed.key}: references, order and authoring contract verified for technical setup.`,
    });
    current = await api<OwnerPath>(creator.token, `/course/api/creator/learning-paths/${encodeURIComponent(current.id)}`);
    submission = await api<PathSubmission>(admin.token, `/course/api/admin/creator-learning-paths/submissions/${encodeURIComponent(submission.id)}`);
  }
  if (current.status !== 'APPROVED' || submission.status !== 'APPROVED') {
    fail(`Creator path "${seed.key}" did not reach APPROVED; current state is ${current.status}/${submission.status}.`);
  }
  await api(creator.token, `/course/api/creator/learning-paths/${encodeURIComponent(current.id)}/publish`, 'POST', {
    commandId: randomUUID(), expectedRevision: submission.draftRevision,
    submissionId: submission.id, expectedFingerprint: submission.fingerprint,
  });
  const published = await api<OwnerPath>(creator.token, `/course/api/creator/learning-paths/${encodeURIComponent(current.id)}`);
  await api(creator.token, `/course/api/creator-learning-paths/${encodeURIComponent(published.slug)}`);
  return { slug: published.slug, status: published.status, stages: document.stages.length, entries: countEntries(document), unchanged: false };
}

function countEntries(document: MaterializedDocument): number {
  return document.stages.reduce((total, stage) => total + stage.entries.length, 0);
}

for (const { seed, document } of seeds) {
  const current = existingPaths.find((item) => item.document.title === document.title);
  const result = await ensurePublished(seed, document, current);
  console.log(`${result.unchanged ? 'Unchanged' : 'Published'}: ${result.slug} (${result.stages} stages, ${result.entries} Courses)`);
}
console.log('Creator path fixtures are available on /courses and searchable by title or description.');
