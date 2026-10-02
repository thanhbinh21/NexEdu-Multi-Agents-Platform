import { PrismaClient as AuthPrisma } from '../../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../../services/course-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../../services/learning-service/src/generated/prisma/index.js';
import { createAuthPrismaAdapter } from '../../services/auth-service/src/lib/prisma-adapter.js';
import { createCoursePrismaAdapter } from '../../services/course-service/src/lib/prisma-adapter.js';
import { createLearningPrismaAdapter } from '../../services/learning-service/src/lib/prisma-adapter.js';
import { GoalPackController } from '../../services/course-service/src/goal-pack/goal-pack.controller.js';
import { CANONICAL_GOAL_PACKS, type CanonicalGoalPack, type CanonicalLearningUnit } from './canonical-content.js';
import { getCanonicalProducerIdentity } from './canonical-producer-contract.js';
import { resolveCanonicalDraftVersion } from './canonical-version.js';
import { resolveDevelopmentTargets, verifyDevelopmentTargets } from '../lib/development-targets.mjs';
import crypto from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const developmentTargets = resolveDevelopmentTargets();
const targetByService = new Map(developmentTargets.map((target) => [target.service, target]));
const sourceReviewDate = new Date('2026-09-20T00:00:00.000Z');
const NEXEDU_FOUNDATION_OWNER_ID = 'nexedu-foundation-platform';

function databaseUrl(service: string): string {
  const target = targetByService.get(service);
  if (!target) throw new Error(`Missing verified development database target for ${service}-service`);
  return target.connectionString;
}

const auth = new AuthPrisma({ adapter: createAuthPrismaAdapter(databaseUrl('auth')) }) as any;
const course = new CoursePrisma({ adapter: createCoursePrismaAdapter(databaseUrl('course')) }) as any;
const learning = new LearningPrisma({ adapter: createLearningPrismaAdapter(databaseUrl('learning')) }) as any;
const goalPackPublisher = new GoalPackController(course as never);

async function restoreFoundationRecoveryFiles() {
  const directory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'foundation-recovery');
  let files: string[] = [];
  try {
    files = readdirSync(directory).filter((name) => name.toLowerCase().endsWith('.json')).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const restored: Array<{ key: string; insertedVersions: number[] }> = [];
  for (const file of files) {
    const artifact = JSON.parse(readFileSync(path.join(directory, file), 'utf8')) as {
      exportVersion?: number;
      pack?: { id?: string; key?: string; title?: string; description?: string | null; isFoundation?: boolean; versions?: Array<Record<string, any>> };
    };
    if (artifact.exportVersion !== 1 || !artifact.pack?.key || artifact.pack.isFoundation !== true || !Array.isArray(artifact.pack.versions)) {
      throw new Error(`Foundation recovery artifact ${file} is invalid or does not declare NexEdu Foundation ownership.`);
    }
    const packSource = artifact.pack;
    const insertedVersions = await course.$transaction(async (tx: any) => {
      let pack = await tx.goalLearningPack.findUnique({ where: { key: packSource.key } });
      if (pack && !pack.isFoundation) throw new Error(`Foundation recovery key ${packSource.key} belongs to a non-Foundation pack.`);
      if (!pack) {
        pack = await tx.goalLearningPack.create({ data: {
          ...(packSource.id ? { id: packSource.id } : {}),
          key: packSource.key,
          title: packSource.title || packSource.key,
          description: packSource.description ?? null,
          ownerId: NEXEDU_FOUNDATION_OWNER_ID,
          isFoundation: true,
        } });
      }
      const versions = [...packSource.versions].sort((left, right) => Number(right.version) - Number(left.version));
      const inserted: number[] = [];
      for (const source of versions) {
        if (!source.id || !Number.isInteger(source.version) || !Array.isArray(source.units)) throw new Error(`Foundation recovery artifact ${file} has an invalid version row.`);
        const currentPublished = await tx.goalLearningPackVersion.findFirst({ where: { packId: pack.id, status: 'PUBLISHED' }, orderBy: { version: 'desc' } });
        const existingById = await tx.goalLearningPackVersion.findUnique({ where: { id: source.id } });
        if (existingById) {
          if (existingById.packId !== pack.id || existingById.version !== source.version) throw new Error(`Foundation recovery version ID ${source.id} is already assigned to a different revision.`);
          if (source.status !== 'DRAFT' && currentPublished && currentPublished.version < source.version) {
            await tx.goalLearningPackVersion.update({ where: { id: currentPublished.id }, data: {
              status: 'RETIRED',
              replacementVersionId: source.id,
              lifecycleEvents: [...(Array.isArray(currentPublished.lifecycleEvents) ? currentPublished.lifecycleEvents : []), { action: 'REPLACED', reason: 'Restored from source-controlled Foundation history', replacementVersionId: source.id, occurredAt: new Date().toISOString() }],
            } });
          }
          continue;
        }
        const existingByNumber = await tx.goalLearningPackVersion.findUnique({ where: { packId_version: { packId: pack.id, version: source.version } } });
        if (existingByNumber) throw new Error(`Foundation recovery ${pack.key} v${source.version} has a conflicting version ID.`);
        let status = String(source.status || 'DRAFT');
        let replacementVersionId = source.replacementVersionId ?? null;
        if (status === 'PUBLISHED' && currentPublished && currentPublished.version >= source.version) {
          status = 'RETIRED';
          replacementVersionId = currentPublished.id;
        }
        if (status !== 'DRAFT' && currentPublished && source.version > currentPublished.version) {
          await tx.goalLearningPackVersion.update({ where: { id: currentPublished.id }, data: {
            status: 'RETIRED',
            replacementVersionId: source.id,
            lifecycleEvents: [...(Array.isArray(currentPublished.lifecycleEvents) ? currentPublished.lifecycleEvents : []), { action: 'REPLACED', reason: 'Restored from source-controlled Foundation history', replacementVersionId: source.id, occurredAt: new Date().toISOString() }],
          } });
        }
        const version = await tx.goalLearningPackVersion.create({ data: {
          id: source.id,
          packId: pack.id,
          version: source.version,
          goalId: source.goalId,
          title: source.title,
          description: source.description ?? null,
          status,
          targetClaims: source.targetClaims ?? [],
          requirements: source.requirements ?? [],
          prerequisites: source.prerequisites ?? [],
          sourceReferences: source.sourceReferences ?? [],
          changeSummary: source.changeSummary ?? null,
          internalReview: source.internalReview ?? {},
          lifecycleEvents: source.lifecycleEvents ?? [],
          replacementVersionId,
          withdrawalReason: source.withdrawalReason ?? null,
          ownerId: NEXEDU_FOUNDATION_OWNER_ID,
          publishedAt: source.publishedAt ? new Date(source.publishedAt) : null,
          ...(source.createdAt ? { createdAt: new Date(source.createdAt) } : {}),
          ...(source.updatedAt ? { updatedAt: new Date(source.updatedAt) } : {}),
        } });
        await tx.learningUnit.createMany({ data: source.units.map((unit: Record<string, any>) => ({
          id: unit.id,
          packVersionId: version.id,
          key: unit.key,
          title: unit.title,
          order: unit.order,
          conceptKey: unit.conceptKey,
          summary: unit.summary,
          mentalModel: unit.mentalModel,
          examples: unit.examples ?? [],
          counterexamples: unit.counterexamples ?? [],
          misconceptions: unit.misconceptions ?? [],
          tradeoffs: unit.tradeoffs ?? [],
          verificationCues: unit.verificationCues ?? [],
          prerequisiteKeys: unit.prerequisiteKeys ?? [],
          assessmentBlueprint: unit.assessmentBlueprint ?? {},
          workedExample: unit.workedExample ?? undefined,
          practiceItems: unit.practiceItems ?? [],
          sourceReferences: unit.sourceReferences ?? [],
          freshnessAt: unit.freshnessAt ? new Date(unit.freshnessAt) : null,
          estimatedMinutes: unit.estimatedMinutes ?? 15,
          courseId: unit.courseId ?? null,
          courseVersionId: unit.courseVersionId ?? null,
          lessonVersionId: unit.lessonVersionId ?? null,
          ...(unit.createdAt ? { createdAt: new Date(unit.createdAt) } : {}),
          ...(unit.updatedAt ? { updatedAt: new Date(unit.updatedAt) } : {}),
        })) });
        inserted.push(source.version);
      }
      return inserted;
    });
    restored.push({ key: packSource.key, insertedVersions });
  }
  return restored;
}

function sourceReferences(pack: CanonicalGoalPack, unit: CanonicalLearningUnit) {
  const refs = [unit.source, ...(unit.additionalSources ?? []), pack.source];
  return refs.filter((reference, index) => refs.findIndex((candidate) => candidate.uri === reference.uri) === index);
}

function requirements(pack: CanonicalGoalPack, retrievalIds?: Map<string, string>, seedFingerprint?: string) {
  return pack.units.map((unit) => {
    const producer = getCanonicalProducerIdentity(pack, unit);
    const retrievalId = retrievalIds?.get(unit.key) || producer.retrieval;
    return {
      claimKey: unit.claimKey,
      ...(unit.courseOutcome ? { courseOutcome: unit.courseOutcome } : {}),
      description: unit.summary,
      conceptKeys: [unit.conceptKey],
      skillKeys: [unit.practical.skillKey],
      unitKeys: [unit.key],
      criteria: [
        ...(unit.objective ? [{ key: `${unit.key.toLowerCase()}.objective`, source: 'OBJECTIVE', producerVersionId: producer.assessment, itemKeys: [unit.objective.itemKey], minScore: 70 }] : []),
        { key: `${unit.key.toLowerCase()}.practical`, source: 'PRACTICAL', producerVersionId: producer.practical, rubricKeys: [unit.practical.rubricKey], minScore: 70 },
        { key: `${unit.key.toLowerCase()}.retrieval`, source: 'RETRIEVAL', producerVersionId: retrievalId, retrievalItemIds: [retrievalId], minScore: 70 },
      ],
      verification: { requiresDelayedRecall: true },
      definitionVersion: producer.definitionVersion,
      ...(seedFingerprint ? { seedFingerprint } : {}),
    };
  });
}

async function resolveCourseOutcomePin(unit: CanonicalLearningUnit) {
  if (!unit.courseSlug || !unit.courseOutcome) throw new Error(`Canonical Goal Pack unit ${unit.key} needs a Course slug and outcome or must be marked standalone.`);
  const versions = await course.courseVersion.findMany({
    where: { status: 'PUBLISHED', course: { slug: unit.courseSlug, status: 'PUBLISHED' } },
    orderBy: { versionNumber: 'desc' },
    take: 10,
    include: {
      course: { select: { id: true, instructorId: true } },
      sections: { include: { lessons: { select: { id: true, stableLessonKey: true } } } },
    },
  });
  const match = versions.map((version: any) => {
    const policy = version.completionPolicy && typeof version.completionPolicy === 'object'
      ? version.completionPolicy as { outcomeMappings?: Array<{ outcome?: string; lessonKeys?: string[] }> }
      : {};
    const mapping = policy.outcomeMappings?.find((entry) => entry.outcome === unit.courseOutcome);
    const lessonKeys = Array.isArray(mapping?.lessonKeys) ? mapping.lessonKeys : [];
    const lessons = version.sections.flatMap((section: any) => section.lessons)
      .filter((lesson: any) => lessonKeys.includes(lesson.stableLessonKey));
    return { version, lessonKeys, lessons };
  }).find(({ lessonKeys, lessons }: { lessonKeys: string[]; lessons: any[] }) =>
    lessonKeys.length > 0 && lessonKeys.length === lessons.length
      && lessonKeys.length === new Set(lessonKeys).size
      && lessonKeys.length === 1,
  );
  if (!match) throw new Error(`Canonical Goal Pack unit ${unit.key} cannot resolve ${unit.courseSlug} outcome "${unit.courseOutcome}" to exactly one lesson in a published CourseVersion.`);
  const lesson = match.lessons[0];
  return {
    courseId: match.version.courseId,
    courseVersionId: match.version.id,
    lessonVersionId: lesson.id,
    ownerId: match.version.course.instructorId,
    producerCourseId: match.version.courseId,
  };
}

async function resolvePackUnitPin(pack: CanonicalGoalPack, unit: CanonicalLearningUnit) {
  if (!unit.publicStandalone) return resolveCourseOutcomePin(unit);
  if (pack.foundationOwned) return { courseId: null, courseVersionId: null, lessonVersionId: null, ownerId: NEXEDU_FOUNDATION_OWNER_ID, producerCourseId: null };
  if (!pack.publisherOwnerCourseSlug) throw new Error(`Standalone Goal Pack ${pack.key} needs an existing Creator owner source.`);
  const ownerCourse = await course.course.findUnique({ where: { slug: pack.publisherOwnerCourseSlug }, select: { instructorId: true } });
  if (!ownerCourse?.instructorId) throw new Error(`Standalone Goal Pack ${pack.key} cannot resolve its existing Creator owner.`);
  return { courseId: null, courseVersionId: null, lessonVersionId: null, ownerId: ownerCourse.instructorId, producerCourseId: null };
}

async function publishGoalPackVersion(versionId: string, ownerId: string) {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  await goalPackPublisher.publishPack({
    params: { versionId },
    headers: { 'x-user-id': ownerId, 'x-user-role': 'ADMIN', 'x-trace-id': `canonical-goal-pack:${versionId}` },
  } as any, result);
  if (result.statusCode !== 200 || result.body?.success !== true || result.body?.data?.status !== 'PUBLISHED') {
    throw new Error(`Canonical Goal Pack publisher rejected ${versionId}: ${JSON.stringify(result.body?.data ?? result.body)}`);
  }
}

async function ensureCreatorEligibility(ownerId: string) {
  const user = await auth.user.findUnique({ where: { id: ownerId }, select: { id: true, role: true, status: true, email: true, name: true } });
  if (!user || user.status !== 'ACTIVE' || !['CREATOR', 'INSTRUCTOR'].includes(String(user.role))) {
    throw new Error(`Existing active Creator/Instructor ${ownerId} is required; refusing to invent an owner.`);
  }
  await auth.instructorRequest.upsert({
    where: { id: 'canonical-content-owner-request' },
    update: {
      userId: ownerId,
      fullName: user.name,
      phone: '0900000022',
      email: user.email,
      expertise: 'Software reliability and learning content',
      specialization: 'Backend, authorization, SQL and frontend recovery',
      experienceYears: 5,
      currentJob: 'Development content owner',
      bio: 'Development-only content owner for the canonical learning packs.',
      courseTitle: 'NexEdu canonical development packs',
      courseCategory: 'Engineering',
      courseDescription: 'Source-backed development content for current product direction.',
      status: 'approved',
      reviewedBy: ownerId,
      reviewedAt: sourceReviewDate,
    },
    create: {
      id: 'canonical-content-owner-request',
      userId: ownerId,
      fullName: user.name,
      phone: '0900000022',
      email: user.email,
      expertise: 'Software reliability and learning content',
      specialization: 'Backend, authorization, SQL and frontend recovery',
      experienceYears: 5,
      currentJob: 'Development content owner',
      bio: 'Development-only content owner for the canonical learning packs.',
      courseTitle: 'NexEdu canonical development packs',
      courseCategory: 'Engineering',
      courseDescription: 'Source-backed development content for current product direction.',
      status: 'approved',
      reviewedBy: ownerId,
      reviewedAt: sourceReviewDate,
    },
  });
}

async function ensureProducers(pack: CanonicalGoalPack, unit: CanonicalLearningUnit, ownerId: string, courseId: string | null, packVersionId: string) {
  const ids = getCanonicalProducerIdentity(pack, unit);
  const refs = sourceReferences(pack, unit);
  const definitionVersion = ids.definitionVersion;
  const retrievalVersion = ids.retrievalVersion;

  if (unit.objective && courseId) {
  await learning.assessment.upsert({
    where: { id: ids.assessmentRoot },
    update: { courseId, scope: 'LESSON', lessonId: null },
    create: { id: ids.assessmentRoot, courseId, scope: 'LESSON', lessonId: null },
  });

  const existingAssessment = await learning.assessmentVersion.findUnique({ where: { id: ids.assessment } });
  if (!existingAssessment) {
    await learning.assessmentVersion.create({
      data: {
        id: ids.assessment,
        assessmentId: ids.assessmentRoot,
        versionNumber: 1,
        status: 'PUBLISHED',
        purpose: 'KNOWLEDGE_CHECK',
        contentUnitKey: unit.key,
        conceptKeys: [unit.conceptKey],
        skillKeys: [unit.practical.skillKey],
        definitionVersion,
        sourceReferences: refs,
        title: unit.title,
        description: unit.summary,
        passScore: 70,
        attemptLimit: 3,
        retryDelaySec: 0,
        feedbackPolicy: 'ON_SUBMIT',
      },
    });
  } else if (existingAssessment.status !== 'PUBLISHED') {
    await learning.assessmentVersion.update({
      where: { id: ids.assessment },
      data: {
        assessmentId: ids.assessmentRoot,
        versionNumber: 1,
        status: 'PUBLISHED',
        purpose: 'KNOWLEDGE_CHECK',
        contentUnitKey: unit.key,
        conceptKeys: [unit.conceptKey],
        skillKeys: [unit.practical.skillKey],
        definitionVersion,
        sourceReferences: refs,
        title: unit.title,
        description: unit.summary,
        passScore: 70,
        attemptLimit: 3,
        retryDelaySec: 0,
        feedbackPolicy: 'ON_SUBMIT',
      },
    });
  }

  const existingItem = await learning.assessmentItemVersion.findUnique({ where: { id: ids.item } });
  if (!existingItem) {
    await learning.assessmentItemVersion.create({
      data: {
        id: ids.item,
        assessmentVersionId: ids.assessment,
        itemKey: unit.objective.itemKey,
        order: 0,
        prompt: unit.objective.prompt,
        choices: unit.objective.choices,
        correctKey: unit.objective.correctKey,
        rationale: unit.objective.rationale,
        points: 100,
      },
    });
  } else if (existingAssessment?.status !== 'PUBLISHED') {
    await learning.assessmentItemVersion.update({
      where: { id: ids.item },
      data: {
        assessmentVersionId: ids.assessment,
        itemKey: unit.objective.itemKey,
        order: 0,
        prompt: unit.objective.prompt,
        choices: unit.objective.choices,
        correctKey: unit.objective.correctKey,
        rationale: unit.objective.rationale,
        points: 100,
      },
    });
  }

  }

  const existingPractical = await learning.practicalTask.findUnique({ where: { id: ids.practical } });
  if (!existingPractical) {
    await learning.practicalTask.create({
      data: {
        id: ids.practical,
        courseId,
        goalId: pack.goalId,
        title: unit.practical.title,
        brief: unit.practical.brief,
        skillKeys: [unit.practical.skillKey],
        rubric: [{ key: unit.practical.rubricKey, label: unit.practical.rubricLabel, skillKey: unit.practical.skillKey, weight: 100, description: unit.practical.rubricDescription }],
        evidenceMapping: [`claim:${unit.claimKey}`, 'PRACTICAL_REVIEW'],
        definitionVersion,
        rubricVersion: definitionVersion,
        estimatedMinutes: unit.estimatedMinutes,
        status: 'PUBLISHED',
        createdBy: ownerId,
      },
    });
  } else if (existingPractical.status !== 'PUBLISHED') {
    await learning.practicalTask.update({
      where: { id: ids.practical },
      data: {
        courseId,
        goalId: pack.goalId,
        title: unit.practical.title,
        brief: unit.practical.brief,
        skillKeys: [unit.practical.skillKey],
        rubric: [{ key: unit.practical.rubricKey, label: unit.practical.rubricLabel, skillKey: unit.practical.skillKey, weight: 100, description: unit.practical.rubricDescription }],
        evidenceMapping: [`claim:${unit.claimKey}`, 'PRACTICAL_REVIEW'],
        definitionVersion,
        rubricVersion: definitionVersion,
        estimatedMinutes: unit.estimatedMinutes,
        status: 'PUBLISHED',
        createdBy: ownerId,
      },
    });
  }

  const existingRetrieval = await learning.retrievalDefinition.findUnique({
    where: { key_version: { key: ids.retrievalKey, version: retrievalVersion } },
  });
  let retrievalId = ids.retrieval;
  if (!existingRetrieval) {
    const created = await learning.retrievalDefinition.create({
      data: {
        id: ids.retrieval,
        key: ids.retrievalKey,
        version: retrievalVersion,
        goalId: pack.goalId,
        claimKey: unit.claimKey,
        skillKey: unit.retrieval.skillKey,
        prompt: unit.retrieval.prompt,
        expectedAnswer: unit.retrieval.expectedAnswer,
        sourceType: 'GOAL_PACK',
        sourceId: packVersionId,
        itemVersion: retrievalVersion,
        schedulerVersion: 'fixed-v2',
        gradingPolicyVersion: 'deterministic-v1',
        purpose: 'DELAYED_RECALL',
        status: 'PUBLISHED',
        createdBy: ownerId,
      },
    });
    retrievalId = created.id;
  } else if (existingRetrieval.status !== 'PUBLISHED') {
    const updated = await learning.retrievalDefinition.update({
      where: { key_version: { key: ids.retrievalKey, version: retrievalVersion } },
      data: {
        goalId: pack.goalId,
        claimKey: unit.claimKey,
        skillKey: unit.retrieval.skillKey,
        prompt: unit.retrieval.prompt,
        expectedAnswer: unit.retrieval.expectedAnswer,
        sourceType: 'GOAL_PACK',
        sourceId: packVersionId,
        itemVersion: retrievalVersion,
        schedulerVersion: 'fixed-v2',
        gradingPolicyVersion: 'deterministic-v1',
        purpose: 'DELAYED_RECALL',
        status: 'PUBLISHED',
        createdBy: ownerId,
      },
    });
    retrievalId = updated.id;
  } else {
    retrievalId = existingRetrieval.id;
  }
  return { retrievalId };
}

async function ensurePack(pack: CanonicalGoalPack) {
  const packSlug = pack.key.toLowerCase().replaceAll('_', '-');
  const pinnedUnits = await Promise.all(pack.units.map(async (unit) => ({ unit, pin: await resolvePackUnitPin(pack, unit) })));
  const ownerId = pinnedUnits[0]?.pin.ownerId;
  if (!ownerId) throw new Error(`Canonical Goal Pack ${pack.key} has no declared content owner.`);
  if (!pack.foundationOwned) await ensureCreatorEligibility(ownerId);
  const seedFingerprint = crypto.createHash('sha256').update(JSON.stringify({
    key: pack.key,
    goalId: pack.goalId,
    producerContracts: pack.units.map((unit) => getCanonicalProducerIdentity(pack, unit).fingerprint),
    title: pack.title,
    description: pack.description,
    prerequisites: pack.prerequisites ?? [],
    units: pinnedUnits.map(({ unit, pin }) => ({ ...unit, ...pin })),
  })).digest('hex');
  const existingBeforeSeed = await course.goalLearningPack.findUnique({ where: { key: pack.key }, select: { isFoundation: true } });
  const wasFoundationOwned = existingBeforeSeed?.isFoundation === true;
  const existing = await course.goalLearningPack.upsert({
    where: { key: pack.key },
    update: { title: pack.title, description: pack.description, ownerId, isFoundation: pack.foundationOwned ?? false },
    create: { key: pack.key, title: pack.title, description: pack.description, ownerId, isFoundation: pack.foundationOwned ?? false },
  });
  const versions = await course.goalLearningPackVersion.findMany({
    where: { packId: existing.id },
    orderBy: { version: 'desc' },
    include: { units: { orderBy: { order: 'asc' }, select: { id: true } } },
  });
  const published = versions.find((version: any) => version.status === 'PUBLISHED'
    && Array.isArray(version.requirements)
    && version.requirements.some((requirement: any) => requirement?.seedFingerprint === seedFingerprint));
  if (published) return { packId: existing.id, versionId: published.id, draftVersion: published.version, status: published.status, ownerId, units: published.units };

  const latestServing = versions.find((version: any) => ['PUBLISHED', 'RETIRED', 'WITHDRAWN'].includes(version.status));
  const latestIsSourceControlled = latestServing && Array.isArray(latestServing.requirements)
    && latestServing.requirements.some((requirement: any) => typeof requirement?.seedFingerprint === 'string');
  if (pack.foundationOwned) {
    const authoredDraft = versions.find((version: any) => version.status === 'DRAFT' && typeof version.changeSummary === 'string' && version.changeSummary.trim().length > 0);
    if (authoredDraft) {
      // Admin-authored drafts are workflow state, even if an earlier source
      // import supplied their initial content. Never replace them on reseed.
      return { packId: existing.id, versionId: authoredDraft.id, draftVersion: authoredDraft.version, status: authoredDraft.status, ownerId, units: authoredDraft.units ?? [] };
    }
  }
  if (pack.foundationOwned && wasFoundationOwned && latestServing && !latestIsSourceControlled) {
    // Admin-authored revisions are the serving authority once adopted. A normal
    // reseed must not silently publish an older source snapshot over them.
    return { packId: existing.id, versionId: latestServing.id, draftVersion: latestServing.version, status: latestServing.status, ownerId, units: latestServing.units ?? [] };
  }

  // Version numbers remain occupied after publish/retire/archive; never derive a new
  // draft from the published version alone or it can collide with another state.
  const selection = resolveCanonicalDraftVersion(versions);
  let draft = selection.kind === 'existing'
    ? { id: selection.id, version: selection.version }
    : null;
  if (!draft) {
    const version = selection.version;
    const versionId = `canonical-${packSlug}-v${version}`;
    draft = await course.goalLearningPackVersion.create({
      data: {
        id: versionId,
        packId: existing.id,
        version,
        goalId: pack.goalId,
        title: pack.title,
        description: pack.description,
        status: 'DRAFT',
        targetClaims: pack.units.map((unit) => unit.claimKey),
        requirements: requirements(pack, undefined, seedFingerprint),
        prerequisites: pack.prerequisites ?? ['HTTP request/response và kiến thức nền tảng về code của domain.'],
        sourceReferences: [pack.source],
        ownerId,
      },
    });
  } else {
    await course.goalLearningPackVersion.update({
      where: { id: draft!.id },
      data: {
        goalId: pack.goalId,
        title: pack.title,
        description: pack.description,
        targetClaims: pack.units.map((unit) => unit.claimKey),
        requirements: requirements(pack, undefined, seedFingerprint),
        prerequisites: pack.prerequisites ?? ['HTTP request/response và kiến thức nền tảng về code của domain.'],
        sourceReferences: [pack.source],
        ownerId,
      },
    });
  }
  await course.learningUnit.deleteMany({ where: { packVersionId: draft!.id } });
  for (const [order, { unit, pin }] of pinnedUnits.entries()) {
    await course.learningUnit.create({
      data: {
        packVersionId: draft!.id,
        key: unit.key,
        title: unit.title,
        order,
        conceptKey: unit.conceptKey,
        summary: unit.summary,
        mentalModel: unit.mentalModel,
        examples: unit.examples,
        counterexamples: unit.counterexamples,
        misconceptions: unit.misconceptions,
        tradeoffs: unit.tradeoffs,
        verificationCues: unit.verificationCues,
        prerequisiteKeys: unit.prerequisiteKeys,
        assessmentBlueprint: { claims: [unit.claimKey], rubric: [{ criterion: unit.practical.rubricLabel, evidence: unit.practical.rubricDescription }] },
        workedExample: unit.workedExample ?? undefined,
        practiceItems: unit.practiceItems ?? [],
        sourceReferences: sourceReferences(pack, unit),
        freshnessAt: new Date(unit.source.reviewedAt),
        estimatedMinutes: unit.estimatedMinutes,
        courseId: pin.courseId,
        courseVersionId: pin.courseVersionId,
        lessonVersionId: pin.lessonVersionId,
      },
    });
  }
  const retrievalIds = new Map<string, string>();
  for (const { unit, pin } of pinnedUnits) {
    const producer = await ensureProducers(pack, unit, ownerId, pin.courseId, draft!.id);
    retrievalIds.set(unit.key, producer.retrievalId);
  }
  await course.goalLearningPackVersion.update({ where: { id: draft!.id }, data: { requirements: requirements(pack, retrievalIds, seedFingerprint) } });
  const publishedVersion = await course.goalLearningPackVersion.findUniqueOrThrow({
    where: { id: draft!.id },
    include: { units: { orderBy: { order: 'asc' }, select: { id: true } } },
  });
  if (!pack.foundationOwned) await publishGoalPackVersion(draft!.id, ownerId);
  return { packId: existing.id, versionId: publishedVersion.id, draftVersion: publishedVersion.version, status: publishedVersion.status, ownerId, units: publishedVersion.units };
}

async function ensureOpportunity(pack: CanonicalGoalPack, ownerId: string, unitIds: string[]) {
  const slug = `canonical-${pack.key.toLowerCase().replaceAll('_', '-')}`;
  await course.technologyOpportunity.upsert({
    where: { slug },
    update: {
      title: `${pack.title}: opportunity`,
      summary: `Cơ hội học tập có nguồn để kiểm chứng ${pack.description.toLowerCase()}`,
      sourceName: pack.source.title,
      sourceUrl: pack.source.uri,
      publishedAt: sourceReviewDate,
      technologyKeys: [pack.key.toLowerCase(), pack.units[0].conceptKey.toLowerCase()],
      goalKeys: [pack.goalId],
      conceptKeys: pack.units.map((unit) => unit.conceptKey),
      learningUnitIds: unitIds,
      impactSummary: `Nắm được boundary và failure mode cụ thể của ${pack.title}.`,
      affectedAudience: 'Learner đang xây hoặc review workflow phần mềm.',
      learningNeed: pack.description,
      actionLabel: 'Đọc nguồn nền tảng',
      actionUrl: pack.source.uri,
      editorialLabel: 'Source-backed editorial review',
      status: 'PUBLISHED',
      ownerId,
    },
    create: {
      slug,
      title: `${pack.title}: opportunity`,
      summary: `Cơ hội học tập có nguồn để kiểm chứng ${pack.description.toLowerCase()}`,
      sourceName: pack.source.title,
      sourceUrl: pack.source.uri,
      publishedAt: sourceReviewDate,
      technologyKeys: [pack.key.toLowerCase(), pack.units[0].conceptKey.toLowerCase()],
      goalKeys: [pack.goalId],
      conceptKeys: pack.units.map((unit) => unit.conceptKey),
      learningUnitIds: unitIds,
      impactSummary: `Nắm được boundary và failure mode cụ thể của ${pack.title}.`,
      affectedAudience: 'Learner đang xây hoặc review workflow phần mềm.',
      learningNeed: pack.description,
      actionLabel: 'Đọc nguồn nền tảng',
      actionUrl: pack.source.uri,
      editorialLabel: 'Source-backed editorial review',
      status: 'PUBLISHED',
      ownerId,
    },
  });
}

async function main() {
  const foundationOnly = process.argv.includes('--foundation-only');
  await verifyDevelopmentTargets(developmentTargets);
  const recovered = await restoreFoundationRecoveryFiles();
  const results = [];
  const packs = foundationOnly ? CANONICAL_GOAL_PACKS.filter((pack) => pack.foundationOwned) : CANONICAL_GOAL_PACKS;
  if (foundationOnly && packs.length !== 1) throw new Error('Foundation-only seed requires exactly one source-controlled NexEdu Foundation pack.');
  for (const pack of packs) {
    const result = await ensurePack(pack);
    if (!pack.units.every((unit) => unit.publicStandalone)) {
      await ensureOpportunity(pack, result.ownerId, result.units.map((unit: { id: string }) => unit.id));
    }
    results.push({ key: pack.key, ...result, units: undefined, unitCount: result.units.length });
  }
  console.log(JSON.stringify({ status: 'OK', mode: foundationOnly ? 'foundation-only' : 'canonical', sourceReviewDate: sourceReviewDate.toISOString(), recoveredFoundation: recovered, packs: results }, null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect()]);
  });
