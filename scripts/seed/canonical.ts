import { PrismaClient as AuthPrisma } from '../../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../../services/course-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../../services/learning-service/src/generated/prisma/index.js';
import { CANONICAL_GOAL_PACKS, type CanonicalGoalPack, type CanonicalLearningUnit } from './canonical-content.js';
import { resolveCanonicalDraftVersion } from './canonical-version.js';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OWNER_FALLBACK = 'nexedu-demo-instructor';
const ACCESS_COURSE_SLUG = process.env.NEXEDU_ACCESS_COURSE_SLUG || 'nexedu-demo-free-course';
const sourceReviewDate = new Date('2026-09-20T00:00:00.000Z');

function readEnv(service: string, key: string): string | undefined {
  const file = path.join(ROOT, 'services', `${service}-service`, '.env');
  if (!fs.existsSync(file)) return undefined;
  const line = fs.readFileSync(file, 'utf8').split(/\r?\n/).find((value) => value.trim().startsWith(`${key}=`));
  return line?.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '');
}

function databaseUrl(service: string): string {
  const url = process.env[`DATABASE_URL_${service.toUpperCase()}`]
    || readEnv(service, 'DIRECT_URL')
    || readEnv(service, 'DATABASE_URL');
  if (!url) throw new Error(`Missing development database URL for ${service}-service`);
  return url;
}

const auth = new AuthPrisma({ datasources: { db: { url: databaseUrl('auth') } } }) as any;
const course = new CoursePrisma({ datasources: { db: { url: databaseUrl('course') } } }) as any;
const learning = new LearningPrisma({ datasources: { db: { url: databaseUrl('learning') } } }) as any;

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

function requirements(pack: CanonicalGoalPack, retrievalIds?: Map<string, string>) {
  const packSlug = pack.key.toLowerCase().replaceAll('_', '-');
  return pack.units.map((unit) => {
    const ids = producerIds(pack, unit);
    const retrievalId = retrievalIds?.get(unit.key) || ids.retrieval;
    return {
      claimKey: unit.claimKey,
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
    };
  });
}

async function findAccessCourse() {
  const version = await course.courseVersion.findFirst({
    where: { status: 'PUBLISHED', course: { slug: ACCESS_COURSE_SLUG, status: 'PUBLISHED', price: 0 } },
    orderBy: { versionNumber: 'desc' },
    select: { id: true, courseId: true, course: { select: { id: true, instructorId: true, title: true } } },
  });
  if (!version) throw new Error(`No published free access course found for ${ACCESS_COURSE_SLUG}; refusing fallback content.`);
  return version;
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

async function ensurePack(pack: CanonicalGoalPack, ownerId: string, accessCourse: { id: string; courseId: string }) {
  const packSlug = pack.key.toLowerCase().replaceAll('_', '-');
  const existing = await course.goalLearningPack.upsert({
    where: { key: pack.key },
    update: { title: pack.title, description: pack.description, ownerId },
    create: { key: pack.key, title: pack.title, description: pack.description, ownerId },
  });
  const versions = await course.goalLearningPackVersion.findMany({
    where: { packId: existing.id },
    select: { id: true, version: true, status: true },
  });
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
        requirements: requirements(pack),
        prerequisites: ['HTTP request/response và kiến thức nền tảng về code của domain.'],
        sourceReferences: [pack.source],
        ownerId,
      },
    });
  } else {
    await course.goalLearningPackVersion.update({
      where: { id: draft.id },
      data: {
        goalId: pack.goalId,
        title: pack.title,
        description: pack.description,
        targetClaims: pack.units.map((unit) => unit.claimKey),
        requirements: requirements(pack),
        prerequisites: ['HTTP request/response và kiến thức nền tảng về code của domain.'],
        sourceReferences: [pack.source],
        ownerId,
      },
    });
  }
  await course.learningUnit.deleteMany({ where: { packVersionId: draft.id } });
  for (const [order, unit] of pack.units.entries()) {
    await course.learningUnit.create({
      data: {
        packVersionId: draft.id,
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
        courseId: accessCourse.courseId,
        courseVersionId: accessCourse.id,
        lessonVersionId: null,
      },
    });
  }
  const retrievalIds = new Map<string, string>();
  for (const unit of pack.units) {
    const producer = await ensureProducers(pack, unit, ownerId, accessCourse.courseId, draft.id);
    retrievalIds.set(unit.key, producer.retrievalId);
  }
  await course.goalLearningPackVersion.update({ where: { id: draft.id }, data: { requirements: requirements(pack, retrievalIds) } });
  return { packId: existing.id, draftVersionId: draft.id, draftVersion: draft.version };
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
  const accessCourse = await findAccessCourse();
  const ownerId = accessCourse.course.instructorId || OWNER_FALLBACK;
  await ensureCreatorEligibility(ownerId);
  const results = [];
  for (const pack of CANONICAL_GOAL_PACKS) {
    const result = await ensurePack(pack, ownerId, { id: accessCourse.id, courseId: accessCourse.courseId });
    const units = await course.learningUnit.findMany({ where: { packVersionId: result.draftVersionId }, orderBy: { order: 'asc' }, select: { id: true } });
    await ensureOpportunity(pack, ownerId, units.map((unit: { id: string }) => unit.id));
    results.push({ key: pack.key, ...result, unitCount: units.length });
  }
  console.log(JSON.stringify({ status: 'OK', ownerId, accessCourseId: accessCourse.courseId, sourceReviewDate: sourceReviewDate.toISOString(), packs: results }, null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect()]);
  });
