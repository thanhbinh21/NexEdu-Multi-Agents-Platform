import { PrismaClient as AuthPrisma } from '../../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../../services/course-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../../services/learning-service/src/generated/prisma/index.js';
import { GoalPackController } from '../../services/course-service/src/goal-pack/goal-pack.controller.js';
import { CANONICAL_GOAL_PACKS, type CanonicalGoalPack, type CanonicalLearningUnit } from './canonical-content.js';
import { resolveCanonicalDraftVersion } from './canonical-version.js';
import { resolveDevelopmentTargets, verifyDevelopmentTargets } from '../lib/development-targets.mjs';
import crypto from 'node:crypto';

const developmentTargets = resolveDevelopmentTargets();
const targetByService = new Map(developmentTargets.map((target) => [target.service, target]));
const sourceReviewDate = new Date('2026-09-20T00:00:00.000Z');

function databaseUrl(service: string): string {
  const target = targetByService.get(service);
  if (!target) throw new Error(`Missing verified development database target for ${service}-service`);
  return target.connectionString;
}

const auth = new AuthPrisma({ datasources: { db: { url: databaseUrl('auth') } } }) as any;
const course = new CoursePrisma({ datasources: { db: { url: databaseUrl('course') } } }) as any;
const learning = new LearningPrisma({ datasources: { db: { url: databaseUrl('learning') } } }) as any;
const goalPackPublisher = new GoalPackController(course as never);

function sourceReferences(pack: CanonicalGoalPack, unit: CanonicalLearningUnit) {
  return [unit.source, ...(unit.source.uri === pack.source.uri ? [] : [pack.source])];
}

function producerIds(pack: CanonicalGoalPack, unit: CanonicalLearningUnit) {
  const packSlug = pack.key.toLowerCase().replaceAll('_', '-');
  const unitSlug = unit.key.toLowerCase().replaceAll('_', '-');
  const prefix = `canonical-${packSlug}-${unitSlug}`;
  return {
    assessment: `${prefix}-assessment-v1`,
    assessmentRoot: `${prefix}-assessment`,
    item: `${prefix}-item`,
    practical: `${prefix}-practical-v1`,
    retrieval: `${prefix}-retrieval-v1`,
  };
}

function requirements(pack: CanonicalGoalPack, retrievalIds?: Map<string, string>, seedFingerprint?: string) {
  const packSlug = pack.key.toLowerCase().replaceAll('_', '-');
  return pack.units.map((unit) => {
    const ids = producerIds(pack, unit);
    const retrievalId = retrievalIds?.get(unit.key) || ids.retrieval;
    return {
      claimKey: unit.claimKey,
      courseOutcome: unit.courseOutcome,
      description: unit.summary,
      conceptKeys: [unit.conceptKey],
      skillKeys: [unit.practical.skillKey],
      unitKeys: [unit.key],
      criteria: [
        { key: `${unit.key.toLowerCase()}.objective`, source: 'OBJECTIVE', producerVersionId: ids.assessment, itemKeys: [unit.objective.itemKey], minScore: 70 },
        { key: `${unit.key.toLowerCase()}.practical`, source: 'PRACTICAL', producerVersionId: ids.practical, rubricKeys: [unit.practical.rubricKey], minScore: 70 },
        { key: `${unit.key.toLowerCase()}.retrieval`, source: 'RETRIEVAL', producerVersionId: retrievalId, retrievalItemIds: [retrievalId], minScore: 70 },
      ],
      verification: { requiresDelayedRecall: true },
      definitionVersion: `canonical-${packSlug}-v1`,
      ...(seedFingerprint ? { seedFingerprint } : {}),
    };
  });
}

async function resolveCourseOutcomePin(unit: CanonicalLearningUnit) {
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
  };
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

async function ensureProducers(pack: CanonicalGoalPack, unit: CanonicalLearningUnit, ownerId: string, courseId: string, packVersionId: string) {
  const ids = producerIds(pack, unit);
  const refs = sourceReferences(pack, unit);
  const packSlug = pack.key.toLowerCase().replaceAll('_', '-');
  const definitionVersion = `canonical-${packSlug}-v1`;
  const retrievalVersion = `canonical-${packSlug}-v1`;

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
    where: { key_version: { key: unit.retrieval.definitionKey, version: retrievalVersion } },
  });
  let retrievalId = ids.retrieval;
  if (!existingRetrieval) {
    const created = await learning.retrievalDefinition.create({
      data: {
        id: ids.retrieval,
        key: unit.retrieval.definitionKey,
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
      where: { key_version: { key: unit.retrieval.definitionKey, version: retrievalVersion } },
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
  const pinnedUnits = await Promise.all(pack.units.map(async (unit) => ({ unit, pin: await resolveCourseOutcomePin(unit) })));
  const ownerId = pinnedUnits[0]?.pin.ownerId;
  if (!ownerId) throw new Error(`Canonical Goal Pack ${pack.key} has no verified Course owner.`);
  await ensureCreatorEligibility(ownerId);
  const seedFingerprint = crypto.createHash('sha256').update(JSON.stringify({
    key: pack.key,
    goalId: pack.goalId,
    title: pack.title,
    description: pack.description,
    units: pinnedUnits.map(({ unit, pin }) => ({ ...unit, ...pin })),
  })).digest('hex');
  const existing = await course.goalLearningPack.upsert({
    where: { key: pack.key },
    update: { title: pack.title, description: pack.description, ownerId },
    create: { key: pack.key, title: pack.title, description: pack.description, ownerId },
  });
  const versions = await course.goalLearningPackVersion.findMany({
    where: { packId: existing.id },
    orderBy: { version: 'desc' },
    include: { units: { orderBy: { order: 'asc' }, select: { id: true } } },
  });
  const published = versions.find((version: any) => version.status === 'PUBLISHED'
    && Array.isArray(version.requirements)
    && version.requirements.some((requirement: any) => requirement?.seedFingerprint === seedFingerprint));
  if (published) return { packId: existing.id, versionId: published.id, draftVersion: published.version, ownerId, units: published.units };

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
        prerequisites: ['HTTP request/response và kiến thức nền tảng về code của domain.'],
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
        prerequisites: ['HTTP request/response và kiến thức nền tảng về code của domain.'],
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
        sourceReferences: sourceReferences(pack, unit),
        freshnessAt: sourceReviewDate,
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
  await publishGoalPackVersion(draft!.id, ownerId);
  const publishedVersion = await course.goalLearningPackVersion.findUniqueOrThrow({
    where: { id: draft!.id },
    include: { units: { orderBy: { order: 'asc' }, select: { id: true } } },
  });
  return { packId: existing.id, versionId: publishedVersion.id, draftVersion: publishedVersion.version, ownerId, units: publishedVersion.units };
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
  await verifyDevelopmentTargets(developmentTargets);
  const results = [];
  for (const pack of CANONICAL_GOAL_PACKS) {
    const result = await ensurePack(pack);
    await ensureOpportunity(pack, result.ownerId, result.units.map((unit: { id: string }) => unit.id));
    results.push({ key: pack.key, ...result, units: undefined, unitCount: result.units.length });
  }
  console.log(JSON.stringify({ status: 'OK', sourceReviewDate: sourceReviewDate.toISOString(), packs: results }, null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect()]);
  });
