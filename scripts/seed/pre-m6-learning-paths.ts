import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { PrismaClient } from '../../services/course-service/src/generated/prisma/index.js';
import { createCoursePrismaAdapter } from '../../services/course-service/src/lib/prisma-adapter.js';
import { javaBackendPack, javaBackendUnits } from '../../services/course-service/src/scripts/data/java-backend-foundation.js';
import { learningPathCatalogInputSchema, validateCatalogInput } from '../../services/course-service/src/catalog/learning-path-catalog.validation.js';
import { learningPathManifests, resolveManifestReferences } from '../../services/course-service/src/scripts/data/learning-path-manifests.js';
import { DRY_RUN_FOUNDATION_VERSION_ID, findJavaFoundationDraft, mergePublishedVersionCheckpoints } from '../../services/course-service/src/scripts/data/pre-m6-learning-path-population.js';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } = require('../lib/development-identities.cjs');
let resolveDevelopmentTarget: typeof import('../lib/development-targets.mjs').resolveDevelopmentTarget;
let verifyDevelopmentTarget: typeof import('../lib/development-targets.mjs').verifyDevelopmentTarget;
loadDevelopmentIdentityEnv();

const apply = process.argv.includes('--apply');
const gateway = (process.env.GATEWAY_URL || 'http://localhost:8000').replace(/\/$/, '');
const reviewerEmail = (process.env.E2E_CONTENT_REVIEWER_EMAIL || 'content-reviewer@nexedu.test').trim().toLowerCase();
const reviewerName = 'NexEdu Development Content Reviewer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const demoManifestPath = path.join(root, 'scripts', 'fixtures', 'pre-m6-demo-manifest.json');
const populationManifestPath = path.join(root, 'scripts', 'fixtures', 'pre-m6-learning-path-population-local.json');
const javaVersion = 1;
const webVersion = 6;
let prisma: PrismaClient;
const minimumGatewayRequestIntervalMs = 850;
let nextGatewayRequestAt = 0;

type ApiResult = { status: number; json: any };
type FoundationVersionShape = { id: string; version: number; status: string; updatedAt: string; key?: string; isFoundation?: boolean; pack?: { key: string; isFoundation: boolean }; units?: any[] };

function fail(message: string): never { throw new Error(message); }

function assertDevelopmentTarget() {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') fail('Pre-M6 path population only runs in development.');
  process.env.NODE_ENV = 'development';
  const url = new URL(gateway);
  if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname.replace(/^\[|\]$/g, ''))) fail('Refusing API mutations unless GATEWAY_URL points to localhost.');
  if (!process.env.E2E_PASSWORD || process.env.E2E_PASSWORD.length < 12 || process.env.E2E_PASSWORD.startsWith('replace-')) fail('A development E2E_PASSWORD is required.');
  const admin = resolveDevelopmentIdentities().find((identity: any) => identity.role === 'ADMIN');
  if (!admin) fail('A reusable development Admin identity is required.');
  return admin;
}

async function callApi(method: string, route: string, token?: string, body?: unknown, allow: number[] = []): Promise<ApiResult> {
  const delay = nextGatewayRequestAt - Date.now();
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  nextGatewayRequestAt = Date.now() + minimumGatewayRequestIntervalMs;
  const response = await fetch(`${gateway}${route}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      'x-trace-id': `pre-m6-paths-${randomUUID()}`,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(45_000),
  });
  let json: any = null;
  try { json = await response.json(); } catch { /* The sanitized failure below omits response bodies. */ }
  if ((!response.ok || json?.success === false) && !allow.includes(response.status)) fail(`${method} ${route} failed (${response.status}); response body omitted.`);
  return { status: response.status, json };
}

function data(result: ApiResult): any {
  if (!result.json || result.json.success !== true) fail('Owner API returned an invalid response envelope.');
  return result.json.data;
}

async function login(email: string) {
  const result = await callApi('POST', '/auth/login', undefined, { email, password: process.env.E2E_PASSWORD });
  const value = data(result);
  if (!value?.accessToken || !value?.user?.id) fail(`Development account ${email} could not authenticate.`);
  return { id: value.user.id as string, email: value.user.email as string, name: value.user.name as string, role: String(value.user.role).toUpperCase(), token: value.accessToken as string };
}

async function ensureReviewer(primary: Awaited<ReturnType<typeof login>>) {
  if (reviewerEmail === primary.email.toLowerCase()) fail('Content reviewer email must differ from the author Admin email.');
  let result = await callApi('POST', '/auth/login', undefined, { email: reviewerEmail, password: process.env.E2E_PASSWORD }, [401]);
  let reviewer: { id: string; email: string; name: string; role: string; token: string };
  if (result.status === 401) {
    result = await callApi('POST', '/auth/register', undefined, { accountType: 'LEARNER', email: reviewerEmail, password: process.env.E2E_PASSWORD, name: reviewerName }, [409]);
    if (result.status !== 409) {
      const registered = data(result);
      if (!registered?.user?.id || !registered?.accessToken) fail('Development reviewer registration returned an incomplete response.');
      reviewer = { id: registered.user.id, email: registered.user.email, name: registered.user.name, role: String(registered.user.role).toUpperCase(), token: registered.accessToken };
    } else {
      reviewer = await login(reviewerEmail);
    }
  } else {
    const value = data(result);
    reviewer = { id: value.user.id, email: value.user.email, name: value.user.name, role: String(value.user.role).toUpperCase(), token: value.accessToken };
  }
  if (reviewer.name !== reviewerName) fail('Reviewer email belongs to another development identity; refusing to repurpose it.');
  if (reviewer.id === primary.id) fail('Author and content reviewer must be different accounts.');
  if (reviewer.role !== 'ADMIN') {
    await callApi('PATCH', `/auth/admin/users/${encodeURIComponent(reviewer.id)}/role`, primary.token, {
      role: 'ADMIN', reason: 'Dedicated development identity for independent technical content review.',
    });
    reviewer = await login(reviewerEmail);
  }
  if (reviewer.role !== 'ADMIN' || reviewer.id === primary.id) fail('A distinct active Admin reviewer could not be established.');
  return reviewer;
}

function sourceForApi(value: any) {
  return {
    title: value.title,
    uri: value.uri,
    version: value.version,
    reviewedAt: value.reviewedAt,
    ...(value.locator ? { locator: value.locator } : {}),
    ...(value.useBasis ? { useBasis: value.useBasis } : {}),
    ...(value.attribution ? { attribution: value.attribution } : {}),
  };
}

const authoredFoundationUnits = javaBackendUnits.map((unit) => ({
  key: unit.key,
  title: unit.title,
  order: unit.order,
  conceptKey: unit.conceptKey,
  summary: unit.summary,
  mentalModel: unit.mentalModel,
  examples: unit.examples,
  counterexamples: unit.counterexamples,
  misconceptions: unit.misconceptions,
  tradeoffs: unit.tradeoffs,
  verificationCues: unit.verificationCues,
  prerequisiteKeys: unit.prerequisiteKeys,
  assessmentBlueprint: unit.assessmentBlueprint,
  workedExample: unit.workedExample,
  practiceItems: unit.practiceItems,
  sourceReferences: unit.sourceReferences.map(sourceForApi),
  freshnessAt: unit.freshnessAt,
  estimatedMinutes: unit.estimatedMinutes,
  courseId: null,
  courseVersionId: null,
  lessonVersionId: null,
}));

const foundationPayload = {
  key: javaBackendPack.key,
  title: javaBackendPack.title,
  description: javaBackendPack.description,
  goalId: javaBackendPack.goalId,
  changeSummary: 'Pre-M6 source-backed Java Backend core. Practice remains formative and grants no verified mastery.',
  targetClaims: [],
  requirements: [],
  prerequisites: ['Biết đọc code cơ bản và sử dụng terminal.'],
  sourceReferences: javaBackendPack.sourceReferences.map(sourceForApi),
  units: authoredFoundationUnits,
};

function stable(value: any): any {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  return value;
}

function foundationComparable(value: any) {
  return stable({
    key: value.pack?.key ?? value.key,
    title: value.title,
    description: value.description ?? null,
    goalId: value.goalId,
    targetClaims: value.targetClaims,
    requirements: value.requirements,
    prerequisites: value.prerequisites,
    sourceReferences: (value.sourceReferences ?? []).map(sourceForApi),
    units: [...(value.units ?? [])].sort((left, right) => left.order - right.order).map((unit) => Object.fromEntries([
      'key', 'title', 'order', 'conceptKey', 'summary', 'mentalModel', 'examples', 'counterexamples', 'misconceptions', 'tradeoffs',
      'verificationCues', 'prerequisiteKeys', 'assessmentBlueprint', 'workedExample', 'practiceItems', 'sourceReferences', 'freshnessAt',
      'estimatedMinutes', 'courseId', 'courseVersionId', 'lessonVersionId',
    ].map((key) => [key, key === 'sourceReferences' ? (unit[key] ?? []).map(sourceForApi) : unit[key] ?? null]))),
  });
}

function foundationMatches(actual: any) {
  return JSON.stringify(foundationComparable(actual)) === JSON.stringify(foundationComparable(foundationPayload));
}

function demoCourseEntries(): Record<string, any> {
  if (!readFileSync) return {};
  return JSON.parse(readFileSync(demoManifestPath, 'utf8')).courses ?? {};
}

async function resolveDemoCourses() {
  const demoCourses = demoCourseEntries();
  const manifestKeys = new Set(learningPathManifests.flatMap((path) => path.sections.flatMap((section) => section.modules.flatMap((module) => module.demoCourseRefs.map((reference) => reference.manifestKey)))));
  const resolved = new Map<string, { courseId: string; courseVersionId: string }>();
  for (const key of manifestKeys) {
    const entry = demoCourses[key];
    if (!entry?.id || entry.status !== 'PUBLISHED' || entry.ownership !== 'PRE_M6_DEMO_MANIFEST') fail(`Related Course ${key} is not a published Pre-M6 development demo Course.`);
    const course = await prisma.course.findUnique({ where: { id: entry.id }, select: { id: true, slug: true, status: true } });
    if (!course || course.status !== 'PUBLISHED' || course.slug !== entry.slug) fail(`Related Course ${key} no longer matches its development manifest.`);
    const version = await prisma.courseVersion.findFirst({ where: { courseId: course.id, status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, select: { id: true, courseId: true } });
    if (!version || version.courseId !== course.id) fail(`Related Course ${key} has no exact published CourseVersion.`);
    resolved.set(key, { courseId: course.id, courseVersionId: version.id });
  }
  return resolved;
}

async function exactPublishedFoundationReferences() {
  const versions = await prisma.goalLearningPackVersion.findMany({
    where: { status: 'PUBLISHED', version: { in: [javaVersion, webVersion] }, pack: { isFoundation: true, key: { in: [javaBackendPack.key, 'GOAL_PUBLIC_WEB_API_FOUNDATION'] } } },
    include: { pack: true, units: { select: { key: true } } },
  });
  return new Map(versions.map((version) => [version.pack.key, {
    id: version.id, version: version.version, isFoundation: version.pack.isFoundation, units: new Set(version.units.map((unit) => unit.key)),
  }]));
}

async function populateJavaFoundation(primary: Awaited<ReturnType<typeof login>>, reviewer: Awaited<ReturnType<typeof login>>) {
  const existing = await prisma.goalLearningPackVersion.findFirst({ where: { pack: { key: javaBackendPack.key }, version: javaVersion }, include: { pack: true, units: { orderBy: { order: 'asc' } } } });
  if (existing?.status === 'PUBLISHED') {
    if (!existing.pack.isFoundation || !foundationMatches(existing)) fail('Published Java Backend Foundation v1 exists with different content; immutable version was preserved.');
    return { versionId: existing.id, status: 'EXISTS_PUBLISHED', unitCount: existing.units.length };
  }

  const packs = data(await callApi('GET', '/course/api/admin/goal-packs', primary.token)) as any[];
  const pack = packs.find((candidate) => candidate.key === javaBackendPack.key);
  if (pack && !pack.isFoundation) fail('JAVA_BACKEND_FOUNDATION key belongs to non-Foundation content.');
  const { draft, canCreate } = findJavaFoundationDraft(pack);
  if (!draft && !canCreate) fail('Java Backend Foundation v1 is not available and cannot be rewritten after version history exists.');

  let versionId: string;
  if (draft?.id) {
    versionId = draft.id;
  } else {
    const created = data(await callApi('POST', '/course/api/admin/foundation-packs', primary.token, foundationPayload));
    versionId = created.id;
    if (created.version !== javaVersion) fail(`Expected Java Backend Foundation v${javaVersion}; owner API returned v${created.version}.`);
  }
  let current = data(await callApi('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}`, primary.token)) as FoundationVersionShape;
  if (current.status !== 'DRAFT' || current.version !== javaVersion || (current.pack?.isFoundation ?? current.isFoundation) !== true) fail('Resolved Java Foundation draft changed lifecycle or ownership.');
  await callApi('PUT', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}`, primary.token, { ...foundationPayload, expectedUpdatedAt: current.updatedAt });
  current = data(await callApi('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}`, primary.token));
  if (!foundationMatches(current)) fail('Java Foundation draft readback does not match the authored source payload.');
  const reviewed = data(await callApi('POST', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}/review`, reviewer.token, {
    expectedUpdatedAt: current.updatedAt,
    note: 'Technical development review: source references, concise unit knowledge, formative quiz explanations, prerequisites, and no mastery claims checked against this exact revision.',
  }));
  const reviewedDraft = data(await callApi('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}`, primary.token));
  if (!reviewed?.internalReview || reviewedDraft.status !== 'DRAFT' || !foundationMatches(reviewedDraft)) fail('Java Foundation review did not preserve the exact authored revision.');
  const published = data(await callApi('POST', `/course/api/goal-pack-versions/${encodeURIComponent(versionId)}/publish`, primary.token, { expectedUpdatedAt: reviewedDraft.updatedAt }));
  if (published.status !== 'PUBLISHED') fail('Java Backend Foundation did not publish through the owning API.');
  const final = await prisma.goalLearningPackVersion.findUnique({ where: { id: versionId }, include: { pack: true, units: { select: { key: true } } } });
  if (!final || final.status !== 'PUBLISHED' || final.version !== javaVersion || !final.pack.isFoundation) fail('Published Java Backend Foundation exact version failed owner readback.');
  return { versionId, status: 'PUBLISHED', unitCount: final.units.length };
}

function catalogComparable(input: any) {
  return stable({
    key: input.key, title: input.title, titleVi: input.titleVi ?? null, description: input.description,
    aliases: input.aliases, audience: input.audience, prerequisites: input.prerequisites, outcomes: input.outcomes, technologyKeys: input.technologyKeys,
    sections: input.sections.map((section: any) => ({
      key: section.key, title: section.title, summary: section.summary, order: section.order, prerequisites: section.prerequisites,
      modules: section.modules.map((module: any) => ({
        key: module.key, title: module.title, summary: module.summary, order: module.order, estimatedMinutes: module.estimatedMinutes,
        prerequisites: module.prerequisites,
        references: module.references.map((reference: any) => ({ packVersionId: reference.packVersionId, unitKey: reference.unitKey })),
        learnMore: module.learnMore,
        optionalCourses: module.optionalCourses,
      })),
    })),
  });
}

function contentSha256(value: unknown) {
  return createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
}

function savePopulationManifest(manifest: unknown) {
  mkdirSync(path.dirname(populationManifestPath), { recursive: true });
  const temporary = `${populationManifestPath}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporary, populationManifestPath);
}

function readPopulationManifest(): { foundationVersions: any[]; learningPathVersions: any[]; relatedCourses: any[] } {
  if (!existsSync(populationManifestPath)) return { foundationVersions: [], learningPathVersions: [], relatedCourses: [] };
  const manifest = JSON.parse(readFileSync(populationManifestPath, 'utf8'));
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.foundationVersions) || !Array.isArray(manifest.learningPathVersions) || !Array.isArray(manifest.relatedCourses)) {
    fail('Existing Pre-M6 Learning Path publication checkpoint has an unsupported shape.');
  }
  return manifest;
}

function recordAsCatalogInput(record: any) {
  const composition = record.composition as { sections?: any[] };
  const sections = composition.sections ?? [];
  return {
    key: record.path.key,
    title: record.title, titleVi: record.titleVi, description: record.description,
    aliases: record.aliases, audience: record.audience, prerequisites: record.prerequisites,
    outcomes: record.outcomes, technologyKeys: record.technologyKeys,
    sections: sections.map((section) => ({ ...section, modules: section.modules.map((module: any) => ({
      ...module,
      references: (module.references ?? []).map((reference: any) => ({ packVersionId: reference.packVersionId, unitKey: reference.unitKey })),
      optionalCourses: module.optionalCourses ?? [],
    })) })),
  };
}

async function latestCatalogVersion(key: string) {
  const pathRecord = await prisma.platformLearningPath.findUnique({
    where: { key }, include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
  });
  return pathRecord?.versions[0] ? { path: { key: pathRecord.key }, ...pathRecord.versions[0] } : null;
}

async function publishedCatalogHistory(key: string) {
  const versions = await prisma.platformLearningPathVersion.findMany({
    where: { path: { key }, status: 'PUBLISHED' },
    include: { path: true },
    orderBy: { version: 'asc' },
  });
  return versions.map((version) => ({
    key, id: version.id, version: version.version,
    contentSha256: contentSha256(catalogComparable(recordAsCatalogInput(version))),
    status: version.status,
  }));
}

async function publishCatalogPaths(primary: Awaited<ReturnType<typeof login>>, reviewer: Awaited<ReturnType<typeof login>>, catalogInputs: any[]) {
  const results: Array<{ id: string; key: string; version: number; status: string; contentSha256: string; usableModules: number; relatedCourses: number }> = [];
  for (const input of catalogInputs) {
    const usableModules = input.sections.flatMap((section: any) => section.modules).filter((module: any) => module.references.length > 0).length;
    if (usableModules === 0) fail(`Learning Path ${input.key} has no exact Foundation-backed module.`);
    const latest = await latestCatalogVersion(input.key);
    if (latest?.status === 'PUBLISHED' && JSON.stringify(catalogComparable(recordAsCatalogInput(latest))) === JSON.stringify(catalogComparable(input))) {
      results.push({ id: latest.id, key: input.key, version: latest.version, status: 'EXISTS_PUBLISHED', contentSha256: contentSha256(catalogComparable(input)), usableModules, relatedCourses: input.sections.flatMap((section: any) => section.modules).reduce((sum: number, module: any) => sum + module.optionalCourses.length, 0) });
      continue;
    }

    let draft: any;
    if (!latest) {
      draft = data(await callApi('POST', '/course/api/admin/learning-path-catalog', primary.token, input));
    } else if (latest.status === 'DRAFT') {
      draft = { id: latest.id, key: input.key, version: latest.version, updatedAt: latest.updatedAt };
      draft = data(await callApi('PUT', `/course/api/admin/learning-path-catalog/${encodeURIComponent(input.key)}/versions/${encodeURIComponent(draft.id)}`, primary.token, { ...input, expectedUpdatedAt: draft.updatedAt }));
    } else {
      const created = data(await callApi('POST', `/course/api/admin/learning-path-catalog/${encodeURIComponent(input.key)}/versions`, primary.token));
      draft = data(await callApi('PUT', `/course/api/admin/learning-path-catalog/${encodeURIComponent(input.key)}/versions/${encodeURIComponent(created.id)}`, primary.token, { ...input, expectedUpdatedAt: created.updatedAt }));
    }

    const current = await prisma.platformLearningPathVersion.findUnique({ where: { id: draft.id }, include: { path: true } });
    if (!current || current.status !== 'DRAFT' || JSON.stringify(catalogComparable(recordAsCatalogInput(current))) !== JSON.stringify(catalogComparable(input))) fail(`Learning Path ${input.key} draft readback differs from its exact source manifest.`);
    const reviewed = data(await callApi('POST', `/course/api/admin/learning-path-catalog/${encodeURIComponent(input.key)}/versions/${encodeURIComponent(draft.id)}/review`, reviewer.token, {
      expectedUpdatedAt: current.updatedAt.toISOString(), decision: 'APPROVED',
      note: 'Technical development review: exact published Foundation pins, usable knowledge modules, prerequisites, sources, optional Course boundaries, and formative-only practice checked for this revision.',
    }));
    if (reviewed.reviewStatus !== 'APPROVED') fail(`Learning Path ${input.key} did not receive technical Admin review.`);
    const publish = data(await callApi('POST', `/course/api/admin/learning-path-catalog/${encodeURIComponent(input.key)}/versions/${encodeURIComponent(draft.id)}/publish`, primary.token, { expectedUpdatedAt: reviewed.updatedAt }));
    if (publish.status !== 'PUBLISHED') fail(`Learning Path ${input.key} did not publish through the owning API.`);
    const final = await prisma.platformLearningPathVersion.findUnique({ where: { id: draft.id }, include: { path: true } });
    if (!final || final.status !== 'PUBLISHED' || JSON.stringify(catalogComparable(recordAsCatalogInput(final))) !== JSON.stringify(catalogComparable(input))) fail(`Published Learning Path ${input.key} failed exact composition readback.`);
    results.push({ id: final.id, key: input.key, version: final.version, status: 'PUBLISHED', contentSha256: contentSha256(catalogComparable(input)), usableModules, relatedCourses: input.sections.flatMap((section: any) => section.modules).reduce((sum: number, module: any) => sum + module.optionalCourses.length, 0) });
  }
  return results;
}

async function main() {
  ({ resolveDevelopmentTarget, verifyDevelopmentTarget } = await import('../lib/development-targets.mjs'));
  const target = resolveDevelopmentTarget('course', { includeGenericOverrides: false, includeServiceOverride: false });
  await verifyDevelopmentTarget(target);
  prisma = new PrismaClient({ adapter: createCoursePrismaAdapter(target.connectionString) });
  const courseRefs = await resolveDemoCourses();
  let foundationResult: { versionId: string; status: string; unitCount: number } | null = null;
  if (apply) {
    const adminIdentity = assertDevelopmentTarget();
    const primary = await login(adminIdentity.email);
    if (primary.role !== 'ADMIN') fail('Reusable development Admin account did not authenticate with Admin role.');
    const reviewer = await ensureReviewer(primary);
    foundationResult = await populateJavaFoundation(primary, reviewer);
  }
  const references = await exactPublishedFoundationReferences();
  const javaFoundationWasPublished = references.has('JAVA_BACKEND_FOUNDATION');
  if (!references.has('JAVA_BACKEND_FOUNDATION') && !apply) {
    references.set('JAVA_BACKEND_FOUNDATION', { id: DRY_RUN_FOUNDATION_VERSION_ID, version: javaVersion, isFoundation: true, units: new Set(javaBackendUnits.map((unit) => unit.key)) });
  }
  const inputs = resolveManifestReferences(learningPathManifests, references, courseRefs);
  for (const input of inputs) {
    const parsed = learningPathCatalogInputSchema.safeParse(input);
    if (!parsed.success) fail(`Learning Path ${input.key} has invalid data: ${JSON.stringify(parsed.error.issues.map(({ path, message }) => ({ path, message })))}`);
    const issues = validateCatalogInput(parsed.data);
    if (issues.length) fail(`Learning Path ${input.key} has invalid graph/content: ${issues.join('; ')}`);
  }
  if (!apply) {
    console.log(JSON.stringify({ mode: 'dry-run', mutation: false, manifestCount: inputs.length, javaFoundation: { version: javaVersion, units: javaBackendUnits.length, published: javaFoundationWasPublished, dryRunReferenceSubstitution: !javaFoundationWasPublished }, exactWebFoundation: references.has('GOAL_PUBLIC_WEB_API_FOUNDATION'), relatedCourses: courseRefs.size, paths: inputs.map((input) => ({ key: input.key, title: input.title, modules: input.sections.flatMap((section) => section.modules).length, usableModules: input.sections.flatMap((section) => section.modules).filter((module) => module.references.length > 0).length, relatedCourses: input.sections.flatMap((section) => section.modules).reduce((sum, module) => sum + module.optionalCourses.length, 0) })), command: 'pnpm exec tsx scripts/seed/pre-m6-learning-paths.ts --apply' }, null, 2));
    return;
  }
  if (!references.has('JAVA_BACKEND_FOUNDATION')) fail('Java Backend Foundation is not published after owner API workflow.');
  const adminIdentity = assertDevelopmentTarget();
  const primary = await login(adminIdentity.email);
  const reviewer = await ensureReviewer(primary);
  const results = await publishCatalogPaths(primary, reviewer, inputs);
  const publishedFoundations = [...references.entries()].map(([key, reference]) => ({
    key, id: reference.id, version: reference.version, unitKeys: [...reference.units].sort(),
    contentSha256: key === javaBackendPack.key ? contentSha256(foundationComparable(foundationPayload)) : null,
  })).sort((left, right) => left.key.localeCompare(right.key));
  const publishedCourses = [...courseRefs.entries()].map(([key, reference]) => ({ key, courseId: reference.courseId, courseVersionId: reference.courseVersionId })).sort((left, right) => left.key.localeCompare(right.key));
  const priorCheckpoint = readPopulationManifest();
  const pathKeys = [...new Set(results.map(({ key }) => key))];
  const databaseHistory = (await Promise.all(pathKeys.map(publishedCatalogHistory))).flat();
  const currentPathVersions = results.map(({ id, key, version, contentSha256: hash, status }) => ({ id, key, version, contentSha256: hash, status }));
  const foundationVersions = mergePublishedVersionCheckpoints(priorCheckpoint.foundationVersions, publishedFoundations.map(({ key, id, version, contentSha256: hash, ...extra }) => ({ key, id, version, contentSha256: hash, ...extra })));
  const learningPathVersions = mergePublishedVersionCheckpoints(priorCheckpoint.learningPathVersions, [...databaseHistory, ...currentPathVersions]);
  const relatedCourseVersions = new Map<string, any>();
  for (const course of [...priorCheckpoint.relatedCourses, ...publishedCourses]) relatedCourseVersions.set(`${course.key}:${course.courseVersionId}`, course);
  savePopulationManifest({
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    technicalEvidenceOnly: true,
    humanLearningValidation: 'PENDING',
    foundationVersions,
    learningPathVersions,
    relatedCourses: [...relatedCourseVersions.values()].sort((left, right) => left.key.localeCompare(right.key) || left.courseVersionId.localeCompare(right.courseVersionId)),
    review: { authorId: primary.id, reviewerId: reviewer.id, reviewerRole: reviewer.role, distinctAuthor: reviewer.id !== primary.id },
  });
  console.log(JSON.stringify({ mode: 'development-apply', javaFoundation: foundationResult, pathCount: results.length, publishedPathVersions: learningPathVersions.length, usableModules: results.reduce((sum, result) => sum + result.usableModules, 0), relatedCourses: publishedCourses.length, reviewer: { role: reviewer.role, distinctFromAuthor: reviewer.id !== primary.id }, populationManifest: path.relative(root, populationManifestPath), technicalEvidenceOnly: true, humanLearningValidation: 'PENDING' }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Pre-M6 Learning Path population failed.');
  process.exitCode = 1;
}).finally(async () => {
  await prisma?.$disconnect();
});
