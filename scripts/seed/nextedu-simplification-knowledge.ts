import { createRequire } from 'node:module';
import { simplifiedJavaBackendPack } from '../../services/catalog-service/src/scripts/data/java-backend-simplified.js';
import { learningPathCatalogInputSchema, validateCatalogInput } from '../../services/catalog-service/src/catalog/learning-path-catalog.validation.js';
import { learningPathManifests, resolveManifestReferences, type LearningPathManifest } from '../../services/catalog-service/src/scripts/data/learning-path-manifests.js';

type Api = <T>(method: string, route: string, token: string, body?: unknown) => Promise<T>;

type PublishedPackSummary = {
  id: string;
  key: string;
  isFoundation: boolean;
  versions: Array<{ id: string; version: number; status: string }>;
};

type FoundationVersion = {
  id: string;
  version: number;
  status: string;
  updatedAt: string;
  key?: string;
  isFoundation?: boolean;
  pack?: { key: string; isFoundation: boolean };
  units: Array<Record<string, unknown> & { id: string; key: string; order: number }>;
};

type CatalogSummary = {
  key: string;
  version: {
    id: string;
    version: number;
    status: string;
    selection?: { mode: 'KNOWLEDGE' | 'INTERVIEW'; topicKey?: string; roleKey?: string } | null;
    title: string;
    titleVi: string | null;
    description: string;
    aliases: string[];
    audience: string[];
    prerequisites: string[];
    outcomes: string[];
    technologyKeys: string[];
    sections: Array<Record<string, unknown> & { key: string; title: string; summary: string; order: number; prerequisites: string[]; modules: Array<Record<string, unknown>> }>;
  };
};

type FoundationPayload = {
  key: string;
  title: string;
  description: string;
  goalId: string;
  changeSummary: string;
  targetClaims: string[];
  requirements: unknown[];
  prerequisites: string[];
  sourceReferences: Array<Record<string, unknown>>;
  units: Array<Record<string, unknown>>;
};

type CatalogDraft = { id: string; key: string; version: number; updatedAt: string };
type OwnerDatabaseClient = {
  connect(): Promise<void>;
  query<Row = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
  end(): Promise<void>;
};

const require = createRequire(import.meta.url);

const JAVA_KEY = simplifiedJavaBackendPack.key;
const JAVA_VERSION = 2;
const WEB_KEY = 'GOAL_PUBLIC_WEB_API_FOUNDATION';
const WEB_VERSION = 6;
const catalogTargets = [
  { label: 'knowledge', key: 'java-foundations', selection: { mode: 'KNOWLEDGE' as const, topicKey: 'java' } },
  { label: 'interview', key: 'java-backend-with-spring', selection: { mode: 'INTERVIEW' as const, roleKey: 'java-backend' } },
] as const;

function fail(message: string): never {
  throw new Error(message);
}

function stable(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value as Record<string, unknown>).sort().map((key) => [key, stable((value as Record<string, unknown>)[key])]));
  }
  return value;
}

function sourceForApi(value: Record<string, unknown>): Record<string, unknown> {
  return {
    title: value.title,
    uri: value.uri,
    version: value.version,
    reviewedAt: value.reviewedAt,
    ...(value.owner ? { owner: value.owner } : {}),
    ...(value.accessedAt ? { accessedAt: value.accessedAt } : {}),
    ...(value.locator ? { locator: value.locator } : {}),
    ...(value.useBasis ? { useBasis: value.useBasis } : {}),
    ...(value.attribution ? { attribution: value.attribution } : {}),
  };
}

async function readCatalogDraftFromOwnerDatabase(key: string): Promise<CatalogDraft | null> {
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await import('../lib/development-targets.mjs');
  const target = resolveDevelopmentTarget('course', { includeGenericOverrides: false, includeServiceOverride: false });
  await verifyDevelopmentTarget(target);

  const { Client: PgClient } = require('pg') as {
    Client: new (options: { connectionString: string; connectionTimeoutMillis: number }) => OwnerDatabaseClient;
  };
  const db = new PgClient({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
  let transactionOpen = false;
  try {
    await db.connect();
    await db.query('BEGIN READ ONLY');
    transactionOpen = true;
    const { rows } = await db.query<{ id: string; key: string; version: number; status: string; updatedAt: Date | string }>(
      `SELECT v.id, p.key, v.version, v.status, v.updated_at AS "updatedAt"
         FROM platform_learning_paths p
         JOIN platform_learning_path_versions v ON v.path_id = p.id
        WHERE p.key = $1 AND v.version = 2`,
      [key],
    );
    await db.query('ROLLBACK');
    transactionOpen = false;

    if (rows.length > 1) fail(`Learning Path ${key} has duplicate v2 owner records; refusing an ambiguous draft recovery.`);
    const row = rows[0];
    if (!row) return null;
    if (row.status !== 'DRAFT') fail(`Learning Path ${key} v2 exists in ${row.status}; refusing to create or rewrite another version.`);
    const updatedAt = row.updatedAt instanceof Date ? row.updatedAt.toISOString() : new Date(row.updatedAt).toISOString();
    if (!row.id || row.key !== key || row.version !== 2 || !Number.isFinite(Date.parse(updatedAt))) {
      fail(`Learning Path ${key} v2 draft failed owner database verification.`);
    }
    return { id: row.id, key: row.key, version: row.version, updatedAt };
  } finally {
    if (transactionOpen) {
      try { await db.query('ROLLBACK'); } catch { /* Preserve the original database error. */ }
    }
    try { await db.end(); } catch { /* Preserve the original database result. */ }
  }
}

const foundationPayload: FoundationPayload = {
  key: simplifiedJavaBackendPack.key,
  title: simplifiedJavaBackendPack.title,
  description: simplifiedJavaBackendPack.description,
  goalId: simplifiedJavaBackendPack.goalId,
  changeSummary: 'Simplified Java Foundation v2: concise source-backed knowledge, formative retrieval, and bounded study prompts; no mastery or interview-pass claims.',
  targetClaims: [],
  requirements: [],
  prerequisites: [...simplifiedJavaBackendPack.prerequisites],
  sourceReferences: simplifiedJavaBackendPack.sourceReferences.map((source) => sourceForApi(source as unknown as Record<string, unknown>)),
  units: simplifiedJavaBackendPack.units.map((unit) => ({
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
    studyGuide: unit.studyGuide,
    sourceReferences: unit.sourceReferences.map((source) => sourceForApi(source as unknown as Record<string, unknown>)),
    freshnessAt: unit.freshnessAt,
    estimatedMinutes: unit.estimatedMinutes,
    courseId: null,
    courseVersionId: null,
    lessonVersionId: null,
  })),
};

function foundationComparable(value: Record<string, any>): unknown {
  const units = Array.isArray(value.units) ? value.units : [];
  return stable({
    key: value.pack?.key ?? value.key,
    title: value.title,
    description: value.description ?? null,
    goalId: value.goalId,
    targetClaims: value.targetClaims ?? [],
    requirements: value.requirements ?? [],
    prerequisites: value.prerequisites ?? [],
    sourceReferences: (value.sourceReferences ?? []).map(sourceForApi),
    units: [...units].sort((left, right) => Number(left.order) - Number(right.order)).map((unit) => ({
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
      workedExample: unit.workedExample ?? null,
      practiceItems: unit.practiceItems,
      ...(unit.studyGuide ? { studyGuide: unit.studyGuide } : {}),
      sourceReferences: (unit.sourceReferences ?? []).map(sourceForApi),
      freshnessAt: unit.freshnessAt instanceof Date ? unit.freshnessAt.toISOString() : unit.freshnessAt,
      estimatedMinutes: unit.estimatedMinutes,
      courseId: unit.courseId ?? null,
      courseVersionId: unit.courseVersionId ?? null,
      lessonVersionId: unit.lessonVersionId ?? null,
    })),
  });
}

function assertFoundationMatches(actual: Record<string, any>, context: string): void {
  if (JSON.stringify(foundationComparable(actual)) !== JSON.stringify(foundationComparable(foundationPayload as unknown as Record<string, any>))) {
    fail(`${context} differs from the authored simplified Java Foundation v2; immutable content was preserved.`);
  }
}

function readUnitIds(version: FoundationVersion): Record<string, string> {
  const expectedKeys = foundationPayload.units.map((unit) => String(unit.key));
  const ids = Object.fromEntries(version.units.map((unit) => [unit.key, unit.id]));
  if (version.units.length !== expectedKeys.length
    || expectedKeys.some((key) => typeof ids[key] !== 'string' || !ids[key])
    || new Set(Object.values(ids)).size !== expectedKeys.length) {
    fail(`${JAVA_KEY} v2 owner readback is missing an exact Unit ID mapping.`);
  }
  return ids;
}

async function readJavaV1Checkpoint(
  versions: PublishedPackSummary['versions'],
  adminToken: string,
  api: Api,
): Promise<{ id: string; content: string }> {
  const summary = versions.find((version) => version.version === 1);
  if (!summary || !['PUBLISHED', 'RETIRED'].includes(summary.status)) fail(`${JAVA_KEY} v1 predecessor is unavailable or has an unexpected lifecycle state.`);
  const predecessor = await api<FoundationVersion>('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(summary.id)}`, adminToken);
  if (predecessor.id !== summary.id || predecessor.version !== 1 || !['PUBLISHED', 'RETIRED'].includes(predecessor.status)
    || (predecessor.pack?.key ?? predecessor.key) !== JAVA_KEY || (predecessor.pack?.isFoundation ?? predecessor.isFoundation) !== true) {
    fail(`${JAVA_KEY} v1 predecessor failed owner API verification.`);
  }
  return { id: predecessor.id, content: JSON.stringify(foundationComparable(predecessor)) };
}

async function assertJavaV1Unchanged(
  checkpoint: { id: string; content: string },
  adminToken: string,
  api: Api,
): Promise<void> {
  const predecessor = await api<FoundationVersion>('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(checkpoint.id)}`, adminToken);
  if (predecessor.id !== checkpoint.id || predecessor.version !== 1 || !['PUBLISHED', 'RETIRED'].includes(predecessor.status)
    || JSON.stringify(foundationComparable(predecessor)) !== checkpoint.content) {
    fail(`${JAVA_KEY} v1 content changed while publishing v2; the predecessor was not modified by this helper.`);
  }
}

async function publishJavaFoundation(adminToken: string, reviewerToken: string, api: Api): Promise<{ versionId: string; unitIds: Record<string, string> }> {
  const packs = await api<PublishedPackSummary[]>('GET', '/course/api/admin/goal-packs', adminToken);
  const pack = packs.find((candidate) => candidate.key === JAVA_KEY);
  if (!pack?.isFoundation) fail(`${JAVA_KEY} is missing or no longer a NexEdu Foundation pack.`);

  const version2 = pack.versions.find((version) => version.version === JAVA_VERSION);
  if (version2?.status === 'PUBLISHED') {
    const latest = [...pack.versions].sort((left, right) => right.version - left.version)[0];
    if (latest?.version !== JAVA_VERSION || latest.status !== 'PUBLISHED') {
      fail(`${JAVA_KEY} v2 exists but is not the current published Foundation version.`);
    }
    const predecessorCheckpoint = await readJavaV1Checkpoint(pack.versions, adminToken, api);
    const published = await api<FoundationVersion>('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(version2.id)}`, adminToken);
    if (published.status !== 'PUBLISHED' || published.version !== JAVA_VERSION || (published.pack?.isFoundation ?? published.isFoundation) !== true) {
      fail(`Published ${JAVA_KEY} v2 failed owner API readback.`);
    }
    assertFoundationMatches(published, `Published ${JAVA_KEY} v2`);
    await assertJavaV1Unchanged(predecessorCheckpoint, adminToken, api);
    return { versionId: published.id, unitIds: readUnitIds(published) };
  }

  const latest = [...pack.versions].sort((left, right) => right.version - left.version)[0];
  const predecessor = pack.versions.find((version) => version.version === 1);
  if (!predecessor || predecessor.status !== 'PUBLISHED'
    || !latest || (latest.version !== 1 && !(latest.version === JAVA_VERSION && latest.status === 'DRAFT'))) {
    fail(`${JAVA_KEY} v2 requires the immutable published v1 predecessor and no later history; no other version was changed.`);
  }
  if (version2 && version2.status !== 'DRAFT') {
    fail(`${JAVA_KEY} v2 exists in ${version2.status}; refusing to rewrite or republish it.`);
  }
  const predecessorCheckpoint = await readJavaV1Checkpoint(pack.versions, adminToken, api);

  let draft: FoundationVersion;
  if (version2) {
    draft = await api<FoundationVersion>('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(version2.id)}`, adminToken);
    if (draft.status !== 'DRAFT' || draft.version !== JAVA_VERSION || (draft.pack?.isFoundation ?? draft.isFoundation) !== true) {
      fail(`${JAVA_KEY} v2 changed lifecycle or ownership; no publication mutation was applied.`);
    }
  } else {
    draft = await api<FoundationVersion>('POST', '/course/api/admin/foundation-packs', adminToken, foundationPayload);
    if (draft.version !== JAVA_VERSION || draft.status !== 'DRAFT') fail(`Expected a ${JAVA_KEY} v2 draft from the Foundation owner API.`);
  }

  draft = await api<FoundationVersion>('PUT', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(draft.id)}`, adminToken, {
    ...foundationPayload,
    expectedUpdatedAt: draft.updatedAt,
  });
  const authoredDraft = await api<FoundationVersion>('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(draft.id)}`, adminToken);
  if (authoredDraft.status !== 'DRAFT' || authoredDraft.version !== JAVA_VERSION) fail(`${JAVA_KEY} v2 draft could not be read back before review.`);
  assertFoundationMatches(authoredDraft, `${JAVA_KEY} v2 draft`);

  const review = await api<{ id: string; updatedAt: string; internalReview: { authority?: string; contentHash?: string } }>(
    'POST', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(draft.id)}/review`, reviewerToken,
    {
      expectedUpdatedAt: authoredDraft.updatedAt,
      note: 'Technical development review: source attribution, concise knowledge, bounded formative quiz explanations, representative role hierarchy, and no mastery/interview-pass claims checked against this exact revision.',
    },
  );
  if (review.id !== draft.id || review.internalReview?.authority !== 'NEXEDU_INTERNAL') fail(`${JAVA_KEY} v2 did not receive the required independent technical Admin review.`);

  const published = await api<FoundationVersion>('POST', `/course/api/goal-pack-versions/${encodeURIComponent(draft.id)}/publish`, adminToken, {
    expectedUpdatedAt: review.updatedAt,
  });
  if (published.status !== 'PUBLISHED' || published.version !== JAVA_VERSION) fail(`${JAVA_KEY} v2 did not publish through the Foundation owner command.`);
  const final = await api<FoundationVersion>('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(draft.id)}`, adminToken);
  if (final.status !== 'PUBLISHED' || final.version !== JAVA_VERSION || (final.pack?.isFoundation ?? final.isFoundation) !== true) fail(`Published ${JAVA_KEY} v2 failed exact owner readback.`);
  assertFoundationMatches(final, `Published ${JAVA_KEY} v2`);
  await assertJavaV1Unchanged(predecessorCheckpoint, adminToken, api);
  return { versionId: final.id, unitIds: readUnitIds(final) };
}

function catalogComparable(input: Record<string, any>): unknown {
  return stable({
    key: input.key,
    title: input.title,
    titleVi: input.titleVi ?? null,
    description: input.description,
    aliases: input.aliases,
    audience: input.audience,
    prerequisites: input.prerequisites,
    outcomes: input.outcomes,
    technologyKeys: input.technologyKeys,
    selection: input.selection ?? null,
    sections: input.sections.map((section: Record<string, any>) => ({
      key: section.key,
      title: section.title,
      summary: section.summary,
      order: section.order,
      prerequisites: section.prerequisites,
      modules: section.modules.map((module: Record<string, any>) => ({
        key: module.key,
        title: module.title,
        summary: module.summary,
        order: module.order,
        estimatedMinutes: module.estimatedMinutes,
        prerequisites: module.prerequisites,
        references: (module.references ?? []).map((reference: Record<string, any>) => ({ packVersionId: reference.packVersionId, unitKey: reference.unitKey })),
        learnMore: module.learnMore,
        optionalCourses: (module.optionalCourses ?? []).map((course: Record<string, any>) => ({
          courseId: course.courseId,
          courseVersionId: course.courseVersionId,
          reason: course.reason,
          outcomeKeys: course.outcomeKeys ?? [],
        })),
      })),
    })),
  });
}

function catalogDtoComparable(path: CatalogSummary): unknown {
  return catalogComparable({ key: path.key, ...path.version });
}

async function publishCatalog(
  key: string,
  input: Record<string, unknown>,
  adminToken: string,
  reviewerToken: string,
  api: Api,
): Promise<{ key: string; versionId: string; version: number }> {
  const predecessor = await api<CatalogSummary>(
    'GET', `/course/api/public/learning-paths/${encodeURIComponent(key)}?version=1`, adminToken,
  );
  if (predecessor.key !== key || predecessor.version.version !== 1) fail(`Learning Path ${key} v1 predecessor is unavailable through the owner API.`);
  const predecessorContent = JSON.stringify(catalogDtoComparable(predecessor));

  const paths = await api<CatalogSummary[]>('GET', '/course/api/public/learning-paths', adminToken);
  const current = paths.find((path) => path.key === key);
  if (current?.version.version === 2 && current.version.status === 'PUBLISHED') {
    if (JSON.stringify(catalogDtoComparable(current)) !== JSON.stringify(catalogComparable(input as Record<string, any>))) {
      fail(`Published Learning Path ${key} v2 differs from the exact authored selection/composition; immutable content was preserved.`);
    }
    const historical = await api<CatalogSummary>(
      'GET', `/course/api/public/learning-paths/${encodeURIComponent(key)}?version=1`, adminToken,
    );
    if (JSON.stringify(catalogDtoComparable(historical)) !== predecessorContent) fail(`Learning Path ${key} v1 history changed during published-version recovery.`);
    return { key, versionId: current.version.id, version: current.version.version };
  }
  if (!current || current.version.version !== 1 || current.version.status !== 'PUBLISHED') {
    fail(`Learning Path ${key} v2 requires its published v1 predecessor and no later published version.`);
  }

  let draft = await readCatalogDraftFromOwnerDatabase(key);
  if (!draft) {
    draft = await api<{ id: string; key: string; version: number; updatedAt: string }>(
      'POST', `/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions`, adminToken,
    );
    if (draft.version !== 2 || draft.key !== key) fail(`Expected Learning Path ${key} v2 draft from the Catalog owner API.`);
  }
  if (draft.version !== 2 || draft.key !== key) fail(`Course owner database did not identify Learning Path ${key} v2.`);

  const updated = await api<{ id: string; version: number; updatedAt: string }>(
    'PUT', `/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions/${encodeURIComponent(draft.id)}`,
    adminToken, { ...input, expectedUpdatedAt: draft.updatedAt },
  );
  if (updated.id !== draft.id || updated.version !== 2) fail(`Learning Path ${key} v2 owner update returned an unexpected draft.`);
  const reviewed = await api<{ id: string; reviewStatus: string; updatedAt: string }>(
    'POST', `/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions/${encodeURIComponent(draft.id)}/review`,
    reviewerToken,
    {
      expectedUpdatedAt: updated.updatedAt,
      decision: 'APPROVED',
      note: 'Technical development review: exact Foundation version pins, source references, module hierarchy, partial/planned scope, and formative-only outcomes checked against this exact revision.',
    },
  );
  if (reviewed.id !== draft.id || reviewed.reviewStatus !== 'APPROVED') fail(`Learning Path ${key} v2 did not receive independent technical Admin review.`);
  const published = await api<{ id: string; key: string; version: number; status: string }>(
    'POST', `/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions/${encodeURIComponent(draft.id)}/publish`,
    adminToken, { expectedUpdatedAt: reviewed.updatedAt },
  );
  if (published.id !== draft.id || published.key !== key || published.version !== 2 || published.status !== 'PUBLISHED') {
    fail(`Learning Path ${key} v2 did not publish through the Catalog owner command.`);
  }

  const final = (await api<CatalogSummary[]>('GET', '/course/api/public/learning-paths', adminToken)).find((path) => path.key === key);
  if (!final || final.version.id !== draft.id || final.version.version !== 2 || final.version.status !== 'PUBLISHED'
    || JSON.stringify(catalogDtoComparable(final)) !== JSON.stringify(catalogComparable(input as Record<string, any>))) {
    fail(`Published Learning Path ${key} v2 failed exact public owner readback.`);
  }
  const historical = await api<CatalogSummary>(
    'GET', `/course/api/public/learning-paths/${encodeURIComponent(key)}?version=1`, adminToken,
  );
  if (JSON.stringify(catalogDtoComparable(historical)) !== predecessorContent) fail(`Learning Path ${key} v1 content changed when v2 was published.`);
  return { key, versionId: final.version.id, version: final.version.version };
}

export async function populateKnowledge(input: {
  adminToken: string;
  reviewerToken: string;
  api: Api;
}): Promise<{
  javaPack: { versionId: string; unitIds: Record<string, string> };
  catalogs: {
    knowledge: { key: string; versionId: string; version: number };
    interview: { key: string; versionId: string; version: number };
  };
}> {
  if (!input.adminToken || !input.reviewerToken || input.adminToken === input.reviewerToken) fail('Separate author and technical reviewer Admin tokens are required.');

  const javaPack = await publishJavaFoundation(input.adminToken, input.reviewerToken, input.api);
  const packList = await input.api<PublishedPackSummary[]>('GET', '/course/api/admin/goal-packs', input.adminToken);
  const javaPublished = packList.find((pack) => pack.key === JAVA_KEY)?.versions.find((version) => version.version === JAVA_VERSION && version.status === 'PUBLISHED');
  const latestJava = packList.find((pack) => pack.key === JAVA_KEY)?.versions.slice().sort((left, right) => right.version - left.version)[0];
  if (!javaPublished || javaPublished.id !== javaPack.versionId || latestJava?.version !== JAVA_VERSION || latestJava.status !== 'PUBLISHED') {
    fail(`Exact published ${JAVA_KEY} v2 must be the current Foundation version before catalog publication.`);
  }

  const webPack = packList.find((pack) => pack.key === WEB_KEY);
  const webPublished = webPack?.versions.find((version) => version.version === WEB_VERSION && version.status === 'PUBLISHED');
  const references = new Map<string, { id: string; version: number; isFoundation: boolean; units: ReadonlySet<string> }>();
  const javaDetails = await input.api<FoundationVersion>('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(javaPublished.id)}`, input.adminToken);
  if (javaDetails.status !== 'PUBLISHED' || javaDetails.version !== JAVA_VERSION || (javaDetails.pack?.isFoundation ?? javaDetails.isFoundation) !== true) fail(`Exact published ${JAVA_KEY} v2 is not a Foundation owner record.`);
  references.set(JAVA_KEY, { id: javaDetails.id, version: javaDetails.version, isFoundation: true, units: new Set(javaDetails.units.map((unit) => unit.key)) });

  if (webPublished) {
    const webDetails = await input.api<FoundationVersion>('GET', `/course/api/admin/foundation-pack-versions/${encodeURIComponent(webPublished.id)}`, input.adminToken);
    if (webDetails.status !== 'PUBLISHED' || webDetails.version !== WEB_VERSION || (webDetails.pack?.key ?? webDetails.key) !== WEB_KEY
      || (webDetails.pack?.isFoundation ?? webDetails.isFoundation) !== true) fail(`Exact published ${WEB_KEY} v${WEB_VERSION} could not be verified.`);
    references.set(WEB_KEY, { id: webDetails.id, version: webDetails.version, isFoundation: true, units: new Set(webDetails.units.map((unit) => unit.key)) });
  }

  const manifests = learningPathManifests.filter((manifest) => catalogTargets.some((target) => target.key === manifest.key));
  if (manifests.length !== catalogTargets.length) fail('One or more authored Java catalog manifests are missing.');
  const repinnedManifests: LearningPathManifest[] = manifests.map((manifest) => ({
    ...manifest,
    sections: manifest.sections.map((section) => ({
      ...section,
      modules: section.modules.map((module) => ({
        ...module,
        foundationRefs: module.foundationRefs.map((reference) => reference.packKey === JAVA_KEY
          ? { ...reference, packVersion: JAVA_VERSION }
          : reference),
      })),
    })),
  }));
  const inputs = resolveManifestReferences(repinnedManifests, references);
  const byKey = new Map(inputs.map((catalog) => [catalog.key, catalog]));
  const results: Record<string, { key: string; versionId: string; version: number }> = {};

  for (const target of catalogTargets) {
    const authored = byKey.get(target.key);
    if (!authored) fail(`Authored catalog input ${target.key} is missing.`);
    const catalogInput = { ...authored, selection: target.selection };
    const parsed = learningPathCatalogInputSchema.safeParse(catalogInput);
    if (!parsed.success) fail(`Learning Path ${target.key} has invalid source data: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
    const issues = validateCatalogInput(parsed.data);
    if (issues.length > 0) fail(`Learning Path ${target.key} has invalid graph/content: ${issues.join('; ')}`);
    const label = target.label;
    results[label] = await publishCatalog(target.key, parsed.data as unknown as Record<string, unknown>, input.adminToken, input.reviewerToken, input.api);
  }

  return {
    javaPack,
    catalogs: {
      knowledge: results.knowledge,
      interview: results.interview,
    },
  };
}
