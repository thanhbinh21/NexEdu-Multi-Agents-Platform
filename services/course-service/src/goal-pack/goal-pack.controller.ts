import { publicSourceReferences } from '../draft-assistance/public-source-references.js';
import crypto from 'node:crypto';
import { Controller, Get, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { getFoundationCoverage, gradeFoundationPracticeAnswer, type ApiResponse, type CreatorContributionDraftMetadata, type CreatorContributionMetadata, type FoundationPracticeItem } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import type { Request, Response } from '../common/http.js';
import { AuthGuard, canonicalRole, internalHeaders, RoleGuard, Roles } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service.js';
import { fetchWithTimeout } from '../lib/http.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { checkCreatorMutationEligibility, fetchInternalUsersBatch } from '../lib/auth-client.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { fetchGoalPackProducerPreflight, type GoalPackProducerPreflightInput } from '../lib/learning-client.js';
import { bindCreatorContributionMetadata, creatorContributionDraftMetadataSchema, parseCreatorContributionMetadata, type ContributionAuthorSnapshot } from './contribution-metadata.js';
import { assertAdminCreatorMaintenanceAllowed } from './contribution-maintenance.js';
import { contributionContentIssue, contributionRelationIssue, contributionReviewIssue } from './contribution-publication.js';
import { creatorContributionContentHash } from './contribution-review.js';
import { lockGoalPackByKey, lockGoalPackByVersionId, lockGoalPacksByVersionIds } from './goal-pack-lock.js';
import { validatedPublicContributionEditorialReview } from './contribution-review.js';
import { isDevelopmentOnlyGoalPack, isDevelopmentOnlyGoalPackKey } from './goal-pack-visibility.js';

const LEARNING_SERVICE_URL = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');

const sourceReferenceSchema = z.object({
  title: z.string().trim().min(2).max(240),
  uri: z.string().url().max(2000).refine((value) => {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  }, 'Source references require safe HTTP(S) URLs'),
  version: z.string().trim().min(1).max(120),
  reviewedAt: z.string().datetime(),
  owner: z.string().trim().min(1).max(240).optional(),
  accessedAt: z.string().datetime().optional(),
  locator: z.string().trim().min(3).max(800).optional(),
  useBasis: z.enum(['REFERENCE_LINK_ONLY', 'LICENSED_REUSE', 'WRITTEN_PERMISSION', 'ORIGINAL_CREATOR_CONTENT', 'ORIGINAL_PLATFORM_CONTENT', 'UNKNOWN']).optional(),
  attribution: z.string().trim().max(1000).optional(),
});

const workedExampleSchema = z.object({
  input: z.string().trim().min(1).max(12000),
  expectedOutput: z.string().trim().min(1).max(12000),
  explanation: z.string().trim().min(20).max(12000),
});

type JsonCompatible = string | number | boolean | null | JsonCompatible[] | { [key: string]: JsonCompatible };

function isJsonValue(value: unknown): value is JsonCompatible {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return (prototype === Object.prototype || prototype === null) && Object.values(value).every(isJsonValue);
}

function studyGuideJson(value: unknown): Prisma.InputJsonValue {
  if (!isJsonValue(value) || value === null) throw new TypeError('StudyGuide metadata must be JSON compatible');
  return value as Prisma.InputJsonValue;
}

const practiceItemSchema = z.object({
  key: z.string().trim().regex(/^[A-Z0-9_:-]{2,120}$/),
  type: z.enum(['MULTIPLE_CHOICE', 'TRUE_FALSE', 'TEXT']),
  prompt: z.string().trim().min(5).max(5000),
  stimulus: z.string().trim().max(12000).optional(),
  choices: z.array(z.object({ key: z.string().trim().min(1).max(20), text: z.string().trim().min(1).max(2000) })).max(12).optional(),
  expectedAnswer: z.string().trim().min(1).max(4000),
  acceptedAnswers: z.array(z.string().trim().min(1).max(4000)).max(20).optional(),
  successFeedback: z.string().trim().min(3).max(3000),
  explanation: z.string().trim().min(20).max(8000),
}).superRefine((item, context) => {
  if (item.type === 'MULTIPLE_CHOICE' && (!item.choices || item.choices.length < 2)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['choices'], message: 'Multiple choice cần ít nhất hai lựa chọn' });
  }
  if (item.type === 'TRUE_FALSE' && !['true', 'false'].includes(item.expectedAnswer.toLowerCase())) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['expectedAnswer'], message: 'True/false chỉ nhận true hoặc false' });
  }
});

const unitSchema = z.object({
  key: z.string().trim().regex(/^[A-Z0-9_:-]{2,120}$/),
  title: z.string().trim().min(3).max(200),
  order: z.number().int().min(0),
  conceptKey: z.string().trim().min(2).max(120),
  summary: z.string().trim().min(20).max(4000),
  mentalModel: z.string().trim().min(20).max(12000),
  examples: z.array(z.string().trim().min(2).max(4000)).min(1).max(20),
  counterexamples: z.array(z.string().trim().min(2).max(4000)).min(1).max(20),
  misconceptions: z.array(z.string().trim().min(2).max(4000)).min(1).max(20),
  tradeoffs: z.array(z.string().trim().min(2).max(4000)).min(1).max(20),
  verificationCues: z.array(z.string().trim().min(2).max(4000)).min(1).max(20),
  prerequisiteKeys: z.array(z.string().trim().min(2).max(120)).max(50).default([]),
  assessmentBlueprint: z.object({
    claims: z.array(z.string().trim().min(2).max(4000)).max(100).default([]),
    rubric: z.array(z.object({
      criterion: z.string().trim().min(2).max(240),
      evidence: z.string().trim().min(2).max(2000),
    })).max(20).default([]),
  }).default({ claims: [], rubric: [] }),
  workedExample: workedExampleSchema.nullable().optional(),
  practiceItems: z.array(practiceItemSchema).max(100).default([]),
  studyGuide: z.object({
    schemaVersion: z.literal(1),
    coreIdeas: z.array(z.string().trim().min(3).max(2000)).min(4).max(7),
    deepStudyPrompts: z.array(z.string().trim().min(10).max(4000)).min(1).max(5),
    quizCountReason: z.string().trim().min(20).max(1000).optional(),
  }).passthrough().superRefine((guide, context) => {
    for (const [key, value] of Object.entries(guide)) {
      if (!isJsonValue(value)) context.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: 'StudyGuide metadata must be JSON compatible' });
    }
  }).nullable().optional(),
  sourceReferences: z.array(sourceReferenceSchema).min(1).max(20),
  freshnessAt: z.string().datetime(),
  estimatedMinutes: z.number().int().min(1).max(1440).default(15),
  courseId: z.string().uuid().nullable().optional(),
  courseVersionId: z.string().trim().min(1).max(160).nullable().optional(),
  lessonVersionId: z.string().trim().min(1).max(160).nullable().optional(),
}).superRefine((unit, context) => {
  if (unit.studyGuide && (unit.practiceItems.length < 5 || unit.practiceItems.length > 10) && !unit.studyGuide.quizCountReason) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['studyGuide', 'quizCountReason'], message: 'A concise module needs 5–10 quiz items or an explicit reason for its count' });
  }
});

const requirementSchema = z.object({
  claimKey: z.string().trim().regex(/^[a-z0-9][a-z0-9._:-]{1,119}$/),
  /** Exact immutable CourseVersion outcome label. The published pack owns this crosswalk. */
  courseOutcome: z.string().trim().min(1).max(500).optional(),
  description: z.string().trim().min(3).max(4000),
  conceptKeys: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  skillKeys: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  unitKeys: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  criteria: z.array(z.object({
    key: z.string().trim().regex(/^[a-z0-9][a-z0-9._:-]{1,119}$/),
    source: z.enum(['OBJECTIVE', 'PRACTICAL', 'RETRIEVAL']),
    producerVersionId: z.string().trim().min(1).max(160).optional(),
    minScore: z.number().int().min(0).max(100).optional(),
    itemKeys: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
    rubricKeys: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
    retrievalItemIds: z.array(z.string().trim().min(1).max(160)).max(50).optional(),
  })).min(1).max(20),
  verification: z.object({ requiresDelayedRecall: z.boolean().optional() }).optional(),
  freshnessWindowDays: z.number().int().positive().max(3650).nullable().optional(),
  definitionVersion: z.string().trim().min(1).max(120).optional(),
});

const createPackSchema = z.object({
  key: z.string().trim().regex(/^[A-Z0-9_:-]{3,100}$/),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(4000).optional(),
  goalId: z.enum(['FOUNDATION', 'INTERVIEW', 'TECHNOLOGY_UPDATE']),
  version: z.number().int().min(1).optional(),
  targetClaims: z.array(z.string().trim().min(2).max(4000)).min(1).max(100),
  requirements: z.array(requirementSchema).max(100).default([]),
  prerequisites: z.array(z.string().trim().min(2).max(4000)).max(50).default([]),
  sourceReferences: z.array(sourceReferenceSchema).min(1).max(20),
  units: z.array(unitSchema).min(1).max(100),
  contributionMetadata: creatorContributionDraftMetadataSchema.nullable().optional(),
});

const draftPackBaseSchema = z.object({
  key: z.string().trim().regex(/^[A-Z0-9_:-]{3,100}$/),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(4000).nullable().optional(),
  goalId: z.enum(['FOUNDATION', 'INTERVIEW', 'TECHNOLOGY_UPDATE']),
  foundationOwned: z.boolean().optional(),
  changeSummary: z.string().trim().min(5).max(2000).optional(),
  targetClaims: z.array(z.string().trim().min(2).max(4000)).max(100).default([]),
  requirements: z.array(requirementSchema).max(100).default([]),
  prerequisites: z.array(z.string().trim().min(2).max(4000)).max(50).default([]),
  sourceReferences: z.array(sourceReferenceSchema).max(20).default([]),
  units: z.array(unitSchema).max(100).default([]),
});

const draftPackSchema = draftPackBaseSchema.extend({
  contributionMetadata: creatorContributionDraftMetadataSchema.nullable().optional(),
});

const adminFoundationDraftSchema = draftPackBaseSchema.extend({
  changeSummary: z.string().trim().min(5).max(2000),
});

const updateDraftPackSchema = draftPackSchema.extend({
  expectedUpdatedAt: z.string().datetime(),
});

const updateAdminFoundationDraftSchema = adminFoundationDraftSchema.extend({
  expectedUpdatedAt: z.string().datetime(),
});

const reviewFoundationDraftSchema = z.object({
  expectedUpdatedAt: z.string().datetime(),
  note: z.string().trim().min(10).max(2000),
});

const reviewContributionDraftSchema = z.object({
  expectedUpdatedAt: z.string().datetime(),
  note: z.string().trim().min(10).max(2000),
  relationDecisions: z.array(z.object({
    relationIndex: z.number().int().min(0),
    status: z.enum(['ACCEPTED', 'PENDING', 'DISPUTED', 'REJECTED']),
    note: z.string().trim().min(1).max(2000),
  }).strict()).max(100),
}).strict();

const lifecycleCommandSchema = z.object({
  expectedUpdatedAt: z.string().datetime(),
  reason: z.string().trim().min(10).max(2000),
  commandId: z.string().trim().min(8).max(128),
}).strict();

const publishCommandSchema = z.object({ expectedUpdatedAt: z.string().datetime().optional() }).optional();
const foundationPracticeAnswerSchema = z.object({
  itemKey: z.string().trim().regex(/^[A-Z0-9_:-]{2,120}$/),
  answer: z.string().trim().min(1).max(4000),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

type DraftPackInput = z.infer<typeof draftPackSchema>;

const PLATFORM_CONTRIBUTION_AUTHOR: ContributionAuthorSnapshot = {
  kind: 'PLATFORM',
  id: 'nexedu-foundation-platform',
  displayName: 'NexEdu',
};

type CourseVersionReferenceClient = Pick<Prisma.TransactionClient, 'courseVersion'>;
type UnitCourseReference = { key: string; order: number; courseId?: string | null; courseVersionId?: string | null; lessonVersionId?: string | null };

async function validateUnitCourseReferences(tx: CourseVersionReferenceClient, units: UnitCourseReference[]): Promise<void> {
  if (units.length === 0) return;
  if (new Set(units.map((unit) => unit.key)).size !== units.length) throw new Error('DRAFT_UNIT_KEY_DUPLICATE');
  if (new Set(units.map((unit) => unit.order)).size !== units.length) throw new Error('DRAFT_UNIT_ORDER_DUPLICATE');

  if (units.some((unit) => Boolean(unit.courseId) !== Boolean(unit.courseVersionId)
    || (!unit.courseId && Boolean(unit.lessonVersionId)))) throw new Error('COURSE_VERSION_MISMATCH');
  const linkedUnits = units.filter((unit) => unit.courseId && unit.courseVersionId);
  if (linkedUnits.length === 0) return;

  const refs = await tx.courseVersion.findMany({
    where: { id: { in: linkedUnits.map((unit) => unit.courseVersionId!) } },
    select: { id: true, courseId: true },
  });
  if (refs.length !== new Set(linkedUnits.map((unit) => unit.courseVersionId)).size) throw new Error('COURSE_VERSION_NOT_FOUND');
  if (linkedUnits.some((unit) => refs.find((ref) => ref.id === unit.courseVersionId)?.courseId !== unit.courseId)) throw new Error('COURSE_VERSION_MISMATCH');
}

function draftUnitData(unit: DraftPackInput['units'][number]) {
  return {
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
    workedExample: unit.workedExample ?? undefined,
    practiceItems: unit.practiceItems,
    studyGuide: unit.studyGuide == null ? undefined : studyGuideJson(unit.studyGuide),
    sourceReferences: unit.sourceReferences,
    freshnessAt: new Date(unit.freshnessAt),
    estimatedMinutes: unit.estimatedMinutes,
    courseId: unit.courseId ?? null,
    courseVersionId: unit.courseVersionId ?? null,
    lessonVersionId: unit.lessonVersionId ?? null,
  };
}

function draftVersionSummary(version: {
  id: string;
  packId: string;
  version: number;
  goalId: string;
  title: string;
  description: string | null;
  status: string;
  ownerId: string;
  publishedAt: Date | null;
  updatedAt: Date;
  contributionMetadata?: unknown;
  units?: Array<unknown>;
  _count?: { units: number };
}, includeContributionMetadata = false) {
  return {
    id: version.id,
    packId: version.packId,
    version: version.version,
    goalId: version.goalId,
    title: version.title,
    description: version.description,
    status: version.status,
    ownerId: version.ownerId,
    publishedAt: version.publishedAt,
    updatedAt: version.updatedAt,
    ...(includeContributionMetadata ? { contributionMetadata: parseCreatorContributionMetadata(version.contributionMetadata) } : {}),
    unitCount: version._count?.units ?? version.units?.length ?? 0,
  };
}

function traceId(req: Request): string {
  return (req.headers['x-trace-id'] as string) || crypto.randomUUID();
}

function actorId(req: Request): string {
  return req.user?.userId || (req.headers['x-user-id'] as string) || '';
}

function role(req: Request): string {
  return String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
}

function ok<T>(res: Response, trace: string, data: T, message = 'OK'): Response {
  const body: ApiResponse<T> = { success: true, code: 200, message, data, trace_id: trace };
  return res.status(200).json(body);
}

function created<T>(res: Response, trace: string, data: T, message: string): Response {
  const body: ApiResponse<T> = { success: true, code: 201, message, data, trace_id: trace };
  return res.status(201).json(body);
}

function fail(res: Response, trace: string, code: number, message: string): Response {
  const body: ApiResponse<null> = { success: false, code, message, data: null, trace_id: trace };
  return res.status(code).json(body);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function hasOwnContributionMetadata(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, 'contributionMetadata'));
}

function contributionMetadataJson(value: CreatorContributionMetadata): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function records(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    : [];
}

function appendLifecycleEvent(value: unknown, event: Record<string, unknown>) {
  return [...records(value), event];
}

function publicPracticeItems(value: unknown) {
  return records(value).map((item) => ({
    key: item.key,
    type: item.type,
    prompt: item.prompt,
    stimulus: item.stimulus,
    choices: item.choices,
  }));
}

function foundationContentHash(version: {
  pack?: { key?: string; title?: string; description?: string | null };
  key?: string;
  title: string;
  description: string | null;
  goalId: string;
  targetClaims: unknown;
  requirements: unknown;
  prerequisites: unknown;
  sourceReferences: unknown;
  units: Array<Record<string, unknown>>;
}): string {
  const content = {
    key: version.pack?.key ?? version.key,
    title: version.title,
    description: version.description,
    goalId: version.goalId,
    targetClaims: version.targetClaims,
    requirements: version.requirements,
    prerequisites: version.prerequisites,
    sourceReferences: version.sourceReferences,
    units: [...version.units].sort((a, b) => Number(a.order) - Number(b.order)).map((unit) => ({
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
      ...(unit.studyGuide ? { studyGuide: unit.studyGuide } : {}),
      sourceReferences: unit.sourceReferences,
      freshnessAt: unit.freshnessAt,
      estimatedMinutes: unit.estimatedMinutes,
      courseId: unit.courseId,
      courseVersionId: unit.courseVersionId,
      lessonVersionId: unit.lessonVersionId,
    })),
  };
  return crypto.createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

async function packContinuityNotice(
  prisma: PrismaService | Prisma.TransactionClient,
  input: { packVersion: { id: string; packId: string; version: number; status: string; replacementVersionId?: string | null; changeSummary?: string | null; withdrawalReason?: string | null }; key: string },
) {
  const version = input.packVersion;
  if (version.status === 'PUBLISHED') return null;
  const recordedReplacement = version.replacementVersionId
    ? await prisma.goalLearningPackVersion.findFirst({
      where: { id: version.replacementVersionId, packId: version.packId },
      select: { id: true, version: true, status: true },
    })
    : null;
  const replacementVersion = recordedReplacement?.id !== version.id ? recordedReplacement : null;
  const replacementUnit = replacementVersion
    ? await prisma.learningUnit.findFirst({ where: { packVersionId: replacementVersion.id, key: input.key }, select: { id: true, key: true, title: true } })
    : null;
  const replacementAvailable = replacementVersion && ['PUBLISHED', 'RETIRED'].includes(replacementVersion.status);
  return {
    status: version.status,
    contentAvailable: version.status !== 'WITHDRAWN',
    reason: version.withdrawalReason ?? version.changeSummary ?? (version.status === 'RETIRED' ? 'Một phiên bản mới đã thay thế nội dung này.' : 'Nội dung đã được NexEdu rút khỏi phục vụ.'),
    replacement: replacementUnit && replacementVersion ? {
      unitId: replacementUnit.id,
      key: replacementUnit.key,
      title: replacementUnit.title,
      version: replacementVersion.version,
      href: replacementAvailable ? `/learn/unit/${encodeURIComponent(replacementUnit.id)}` : null,
      status: replacementVersion.status,
      contentAvailable: Boolean(replacementAvailable),
      packVersionId: replacementVersion.id,
    } : null,
  };
}

function publicGoalPackUnitSummary(unit: {
  id: string;
  key: string;
  title: string;
  order: number;
  conceptKey: string;
  summary: string;
  estimatedMinutes: number;
  courseId: string | null;
  prerequisiteKeys: unknown;
}) {
  return {
    id: unit.id,
    key: unit.key,
    title: unit.title,
    order: unit.order,
    conceptKey: unit.conceptKey,
    summary: unit.summary,
    estimatedMinutes: unit.estimatedMinutes,
    courseId: unit.courseId,
    prerequisiteKeys: strings(unit.prerequisiteKeys),
  };
}

function persistedFoundationUnitDraftData(value: unknown) {
  const record = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const freshnessAt = record.freshnessAt instanceof Date
    ? record.freshnessAt.toISOString()
    : record.freshnessAt;
  const parsed = unitSchema.safeParse({
    ...record,
    freshnessAt,
    assessmentBlueprint: record.assessmentBlueprint ?? {},
    workedExample: record.workedExample ?? null,
  });
  if (!parsed.success) throw new Error('FOUNDATION_VERSION_INVALID');
  return draftUnitData(parsed.data);
}

function persistedJsonInput(value: Prisma.JsonValue): Prisma.InputJsonValue {
  if (value === null) throw new Error('FOUNDATION_VERSION_INVALID');
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function publicOutcomeLabels(value: unknown, targetClaims: string[]) {
  const allowedClaims = new Set(targetClaims);
  if (!Array.isArray(value)) return [];
  return value.flatMap((requirement) => {
    if (!requirement || typeof requirement !== 'object' || Array.isArray(requirement)) return [];
    const row = requirement as Record<string, unknown>;
    const claimKey = typeof row.claimKey === 'string' ? row.claimKey : '';
    const label = typeof row.description === 'string' ? row.description.trim() : '';
    return claimKey && label && allowedClaims.has(claimKey) ? [{ claimKey, label }] : [];
  });
}

function publicUnitOutcomeLabels(value: unknown, unitKey: string, targetClaims: string[]): string[] {
  const allowedClaims = new Set(targetClaims);
  if (!Array.isArray(value)) return [];
  return value.flatMap((requirement) => {
    if (!requirement || typeof requirement !== 'object' || Array.isArray(requirement)) return [];
    const row = requirement as Record<string, unknown>;
    const claimKey = typeof row.claimKey === 'string' ? row.claimKey : '';
    const label = typeof row.description === 'string' ? row.description.trim() : '';
    return claimKey && label && allowedClaims.has(claimKey) && strings(row.unitKeys).includes(unitKey) ? [label] : [];
  });
}

type StructuredRequirement = {
  claimKey?: unknown;
  courseOutcome?: unknown;
  unitKeys?: unknown;
  criteria?: unknown;
};

/**
 * Validate the part of a published requirement contract that Course Service
 * can prove locally. Producer records live in Learning Service, so this does
 * not pretend to verify an assessment or rubric row across databases; it
 * ensures every claim/criterion is structurally pinned and unambiguous before
 * that owner-specific check is consumed.
 */
export function validateStructuredRequirements(
  requirements: unknown[],
  unitKeys: Set<string>,
  targetClaims: Set<string>,
): string | null {
  const claimKeys = requirements.map((item) => {
    const claim = item && typeof item === 'object' ? (item as StructuredRequirement).claimKey : undefined;
    return typeof claim === 'string' ? claim : '';
  });
  if (claimKeys.some((key) => !key) || new Set(claimKeys).size !== claimKeys.length) return 'Structured requirement claimKey phải unique và hợp lệ';
  if (claimKeys.some((key) => !targetClaims.has(key))) return 'Mỗi structured requirement phải thuộc target claim đã publish';

  for (const item of requirements) {
    if (!item || typeof item !== 'object') return 'Structured requirement không hợp lệ';
    const value = item as StructuredRequirement;
    const mappedUnits = strings(value.unitKeys);
    if (mappedUnits.length === 0 || mappedUnits.some((key) => key.trim().length === 0) || new Set(mappedUnits).size !== mappedUnits.length || mappedUnits.some((key) => !unitKeys.has(key))) {
      return 'Structured requirement phải pin unit duy nhất tồn tại trong pack';
    }
    const criteria = Array.isArray(value.criteria) ? value.criteria : [];
    const criterionKeys = criteria.map((criterion) => criterion && typeof criterion === 'object' && typeof (criterion as { key?: unknown }).key === 'string' ? (criterion as { key: string }).key : '');
    if (criteria.length === 0 || criterionKeys.some((key) => !key) || new Set(criterionKeys).size !== criterionKeys.length) return 'Structured requirement criterion phải unique và hợp lệ';
    for (const criterion of criteria) {
      if (!criterion || typeof criterion !== 'object') return 'Structured requirement criterion không hợp lệ';
      const entry = criterion as { source?: unknown; itemKeys?: unknown; rubricKeys?: unknown; retrievalItemIds?: unknown };
      if (entry.source !== 'OBJECTIVE' && entry.source !== 'PRACTICAL' && entry.source !== 'RETRIEVAL') return 'Structured requirement criterion source không hợp lệ';
      const refs = entry.source === 'OBJECTIVE' ? entry.itemKeys : entry.source === 'PRACTICAL' ? entry.rubricKeys : entry.retrievalItemIds;
      const referenceKeys = strings(refs);
      if (referenceKeys.length === 0 || referenceKeys.some((key) => key.trim().length === 0) || new Set(referenceKeys).size !== referenceKeys.length) return 'Mỗi criterion phải có reference producer duy nhất';
    }
  }
  return null;
}

type GoalPackReadinessInput = {
  targetClaims: unknown;
  requirements: unknown;
  units: Array<{ key: string; assessmentBlueprint?: unknown; sourceReferences?: unknown }>;
};

/**
 * Validate the local, publish-time readiness contract for a goal pack.
 *
 * This deliberately stops at facts Course Service owns: every target claim
 * must have a structured requirement, a unit blueprint and a versioned source
 * reference. Assessment, practical and retrieval producer rows belong to
 * Learning Service and are verified by the runtime readiness scenarios; this
 * helper must never claim to have inspected that other database.
 */
export function validateGoalPackReadiness(input: GoalPackReadinessInput): string | null {
  const targetClaims = strings(input.targetClaims);
  const targetClaimSet = new Set(targetClaims);
  if (targetClaims.some((claim) => claim.trim().length === 0) || targetClaimSet.size !== targetClaims.length) return 'Goal pack phải có target claim duy nhất';

  const unitsByClaim = new Map<string, number>();
  for (const unit of input.units) {
    const blueprint = unit.assessmentBlueprint && typeof unit.assessmentBlueprint === 'object' ? unit.assessmentBlueprint as { claims?: unknown[]; rubric?: unknown[] } : {};
    const blueprintClaims = strings(blueprint.claims);
    if (blueprintClaims.length > 0 && (!Array.isArray(blueprint.rubric) || blueprint.rubric.length === 0)) return 'Mỗi target claim phải có assessment/rubric blueprint';
    for (const claim of blueprintClaims) unitsByClaim.set(claim, (unitsByClaim.get(claim) ?? 0) + 1);
    const references = Array.isArray(unit.sourceReferences) ? unit.sourceReferences : [];
    if (references.length === 0 || references.some((reference) => {
      const value = reference && typeof reference === 'object' ? reference as { version?: unknown; uri?: unknown } : {};
      return typeof value.version !== 'string' || value.version.trim().length === 0 || typeof value.uri !== 'string' || value.uri.trim().length === 0;
    })) return 'Mỗi learning unit phải có source reference có version và URI';
  }
  const requirements = Array.isArray(input.requirements) ? input.requirements : [];
  if (targetClaims.length === 0) {
    if (requirements.length > 0 || unitsByClaim.size > 0) return 'Assessment claim phải được khai báo trong target claims';
    return null;
  }
  if (targetClaims.some((claim) => !unitsByClaim.has(claim))) return 'Mỗi target claim phải có assessment/rubric blueprint';

  if (requirements.length !== targetClaimSet.size) return 'Mỗi target claim phải có structured requirement';
  return validateStructuredRequirements(requirements, new Set(input.units.map((unit) => unit.key)), targetClaimSet);
}

type CourseOutcomeContractUnit = {
  key: string;
  courseId: string | null;
  courseVersionId: string | null;
  courseVersion?: {
    id: string;
    courseId: string;
    status: string;
    completionPolicy: unknown;
  } | null;
  lessonVersion?: {
    stableLessonKey: string;
    sectionVersion?: { courseVersionId: string } | null;
  } | null;
};

export type GoalPackContractBlocker = {
  source: 'COURSE_OUTCOME' | 'PRODUCER';
  referenceId: string | null;
  code: string;
  reason: string;
};

/**
 * Goal Pack publishes after CourseVersion, so it can pin an immutable Course
 * outcome without making CourseVersion point back to the containing PackVersion.
 * All facts here are owned by Course Service; producer readiness stays with Learning.
 */
export function validateGoalPackOutcomeContract(
  requirements: unknown[],
  units: CourseOutcomeContractUnit[],
): GoalPackContractBlocker[] {
  const blockers: GoalPackContractBlocker[] = [];
  const unitByKey = new Map(units.map((unit) => [unit.key, unit]));
  const outcomeGroups = new Map<string, { referenceId: string; courseOutcome: string; courseVersion: NonNullable<CourseOutcomeContractUnit['courseVersion']>; units: CourseOutcomeContractUnit[] }>();
  const versionsByCourseOutcome = new Map<string, Set<string>>();

  for (const requirement of requirements) {
    if (!requirement || typeof requirement !== 'object') continue;
    const value = requirement as StructuredRequirement;
    const claimKey = typeof value.claimKey === 'string' ? value.claimKey : null;
    const courseOutcome = typeof value.courseOutcome === 'string' ? value.courseOutcome.trim() : '';
    const unitKeys = strings(value.unitKeys);
    const mappedUnits = unitKeys.map((key) => unitByKey.get(key)).filter((unit): unit is CourseOutcomeContractUnit => Boolean(unit));

    if (!courseOutcome && mappedUnits.length === unitKeys.length && mappedUnits.length > 0
      && mappedUnits.every((unit) => !unit.courseId && !unit.courseVersionId)) continue;
    if (!courseOutcome) {
      blockers.push({ source: 'COURSE_OUTCOME', referenceId: claimKey, code: 'COURSE_OUTCOME_REQUIRED', reason: 'Each Goal Pack claim must pin an exact CourseVersion outcome' });
      continue;
    }
    if (mappedUnits.length !== unitKeys.length || mappedUnits.length === 0) {
      blockers.push({ source: 'COURSE_OUTCOME', referenceId: claimKey, code: 'COURSE_OUTCOME_UNIT_MAPPING_INVALID', reason: 'The Course outcome must resolve to existing Goal Pack units' });
      continue;
    }

    const courseIds = new Set(mappedUnits.map((unit) => unit.courseId).filter((id): id is string => Boolean(id)));
    const courseVersionIds = new Set(mappedUnits.map((unit) => unit.courseVersionId).filter((id): id is string => Boolean(id)));
    if (courseIds.size !== 1 || courseVersionIds.size !== 1 || mappedUnits.some((unit) => !unit.courseId || !unit.courseVersionId)) {
      blockers.push({ source: 'COURSE_OUTCOME', referenceId: claimKey, code: 'COURSE_OUTCOME_VERSION_MIXED', reason: 'All units for one Course outcome must pin the same course and CourseVersion' });
      continue;
    }

    const versionId = [...courseVersionIds][0]!;
    const courseId = [...courseIds][0]!;
    const versions = mappedUnits.map((unit) => unit.courseVersion);
    if (versions.some((version) => !version || version.id !== versionId || version.courseId !== courseId || version.status !== 'PUBLISHED')) {
      blockers.push({ source: 'COURSE_OUTCOME', referenceId: versionId, code: 'COURSE_OUTCOME_VERSION_INVALID', reason: 'The pinned CourseVersion must belong to the same course and be PUBLISHED' });
      continue;
    }

    const version = versions[0]!;
    const outcomeGroupKey = `${courseId}:${versionId}:${courseOutcome}`;
    const current = outcomeGroups.get(outcomeGroupKey) ?? { referenceId: versionId, courseOutcome, courseVersion: version, units: [] };
    current.units.push(...mappedUnits);
    outcomeGroups.set(outcomeGroupKey, current);
    const courseOutcomeKey = `${courseId}:${courseOutcome}`;
    const pinnedVersions = versionsByCourseOutcome.get(courseOutcomeKey) ?? new Set<string>();
    pinnedVersions.add(versionId);
    versionsByCourseOutcome.set(courseOutcomeKey, pinnedVersions);
  }

  for (const [courseOutcomeKey, pinnedVersions] of versionsByCourseOutcome) {
    if (pinnedVersions.size > 1) blockers.push({ source: 'COURSE_OUTCOME', referenceId: courseOutcomeKey, code: 'COURSE_OUTCOME_VERSION_MIXED', reason: 'One Course outcome cannot be joined across multiple CourseVersion pins in one Goal PackVersion' });
  }

  for (const group of outcomeGroups.values()) {
    const policy = group.courseVersion.completionPolicy && typeof group.courseVersion.completionPolicy === 'object' && !Array.isArray(group.courseVersion.completionPolicy)
      ? group.courseVersion.completionPolicy as { outcomeMappings?: unknown }
      : {};
    const mappings = Array.isArray(policy.outcomeMappings) ? policy.outcomeMappings : [];
    const mapping = mappings.find((item) => item && typeof item === 'object' && (item as { outcome?: unknown }).outcome === group.courseOutcome) as { lessonKeys?: unknown } | undefined;
    if (!mapping) {
      blockers.push({ source: 'COURSE_OUTCOME', referenceId: group.referenceId, code: 'COURSE_OUTCOME_NOT_FOUND', reason: `CourseVersion does not publish outcome "${group.courseOutcome}"` });
      continue;
    }
    const expectedLessonKeys = new Set(strings(mapping.lessonKeys));
    const mappedLessonKeys = group.units.map((unit) => unit.lessonVersion?.stableLessonKey ?? '');
    const actualLessonKeys = new Set(mappedLessonKeys);
    // Several knowledge units may teach or assess distinct claims supported by
    // one Course lesson. Compare the distinct lesson coverage to the published
    // outcome while still rejecting missing or unrelated lesson pins.
    if (expectedLessonKeys.size === 0 || mappedLessonKeys.some((key) => !key)
      || expectedLessonKeys.size !== actualLessonKeys.size
      || [...expectedLessonKeys].some((key) => !actualLessonKeys.has(key))) {
      blockers.push({ source: 'COURSE_OUTCOME', referenceId: group.referenceId, code: 'COURSE_OUTCOME_MAPPING_PARTIAL', reason: 'Goal Pack units must cover exactly the lessons pinned by the Course outcome' });
    }
    if (group.units.some((unit) => unit.lessonVersion?.sectionVersion?.courseVersionId !== group.courseVersion.id)) {
      blockers.push({ source: 'COURSE_OUTCOME', referenceId: group.referenceId, code: 'COURSE_OUTCOME_LESSON_VERSION_INVALID', reason: 'Each Goal Pack lesson pin must belong to the exact CourseVersion pinned by its unit' });
    }
  }

  return blockers;
}

function failWithBlockers(res: Response, trace: string, blockers: GoalPackContractBlocker[]): Response {
  const body: ApiResponse<{ status: 'BLOCKED'; blockers: GoalPackContractBlocker[] }> = {
    success: false,
    code: 400,
    message: 'Goal Pack Course outcome contract is blocked',
    data: { status: 'BLOCKED', blockers },
    trace_id: trace,
  };
  return res.status(400).json(body);
}

function buildGoalPackProducerReferences(
  requirements: unknown[],
  units: Array<{ key: string; courseId: string | null; courseVersionId: string | null }>,
  goalId: string,
): { producer: GoalPackProducerPreflightInput; blockers: Array<{ source: string; referenceId: string | null; reason: string }> } {
  const producer: GoalPackProducerPreflightInput = { objective: [], practical: [], retrieval: [] };
  const blockers: Array<{ source: string; referenceId: string | null; reason: string }> = [];
  const unitByKey = new Map(units.map((unit) => [unit.key, unit]));

  for (const requirement of requirements) {
    if (!requirement || typeof requirement !== 'object') continue;
    const value = requirement as { unitKeys?: unknown; criteria?: unknown };
    const unitKeys = strings(value.unitKeys);
    const mappedUnits = unitKeys.map((key) => unitByKey.get(key)).filter((unit): unit is NonNullable<typeof unit> => Boolean(unit));
    for (const criterion of Array.isArray(value.criteria) ? value.criteria : []) {
      if (!criterion || typeof criterion !== 'object') continue;
      const item = criterion as {
        source?: unknown;
        producerVersionId?: unknown;
        itemKeys?: unknown;
        rubricKeys?: unknown;
        retrievalItemIds?: unknown;
      };
      const source = item.source === 'OBJECTIVE' || item.source === 'PRACTICAL' || item.source === 'RETRIEVAL' ? item.source : 'UNKNOWN';
      const producerVersionId = typeof item.producerVersionId === 'string' ? item.producerVersionId.trim() : '';
      if (!producerVersionId) {
        blockers.push({ source, referenceId: null, reason: 'Criterion phải pin producerVersionId trước khi publish' });
        continue;
      }

      if (source === 'OBJECTIVE') {
        const courseIds = new Set(mappedUnits.map((unit) => unit.courseId).filter((id): id is string => Boolean(id)));
        const courseVersionIds = new Set(mappedUnits.map((unit) => unit.courseVersionId).filter((id): id is string => Boolean(id)));
        const itemKeys = strings(item.itemKeys);
        if (mappedUnits.length !== unitKeys.length || courseIds.size !== 1 || courseVersionIds.size !== 1) {
          blockers.push({ source, referenceId: producerVersionId, reason: 'Objective criterion phải thuộc cùng pinned course và course version của mọi unit được map' });
        } else if (itemKeys.length === 0 || new Set(itemKeys).size !== itemKeys.length) {
          blockers.push({ source, referenceId: producerVersionId, reason: 'Objective criterion phải map itemKey duy nhất' });
        } else {
          producer.objective.push({
            versionId: producerVersionId,
            courseId: [...courseIds][0]!,
            courseVersionId: [...courseVersionIds][0]!,
            unitKeys,
            itemKeys,
          });
        }
      } else if (source === 'PRACTICAL') {
        const rubricKeys = strings(item.rubricKeys);
        if (rubricKeys.length === 0 || new Set(rubricKeys).size !== rubricKeys.length) {
          blockers.push({ source, referenceId: producerVersionId, reason: 'Practical criterion phải map rubricKey duy nhất' });
        } else {
          producer.practical.push({ definitionId: producerVersionId, rubricKeys, goalId });
        }
      } else if (source === 'RETRIEVAL') {
        const itemIds = strings(item.retrievalItemIds);
        if (itemIds.length === 0 || new Set(itemIds).size !== itemIds.length) {
          blockers.push({ source, referenceId: producerVersionId, reason: 'Retrieval criterion phải map retrieval item ID duy nhất' });
        } else {
          producer.retrieval.push({ definitionId: producerVersionId, itemIds });
        }
      } else {
        blockers.push({ source, referenceId: producerVersionId, reason: 'Criterion source không hợp lệ' });
      }
    }
  }

  return { producer, blockers };
}

export function hasPrerequisiteCycle(units: Array<{ key: string; prerequisiteKeys: unknown }>): boolean {
  const edges = new Map(units.map((unit) => [unit.key, strings(unit.prerequisiteKeys)]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (key: string): boolean => {
    if (visiting.has(key)) return true;
    if (visited.has(key)) return false;
    visiting.add(key);
    for (const prerequisite of edges.get(key) || []) {
      if (visit(prerequisite)) return true;
    }
    visiting.delete(key);
    visited.add(key);
    return false;
  };
  return [...edges.keys()].some(visit);
}

type EnrollmentAccess = 'ALLOWED' | 'DENIED' | 'UNAVAILABLE';

async function getEnrollmentAccess(userId: string, courseId: string, courseVersionId: string, trace: string): Promise<EnrollmentAccess> {
  if (!userId || !courseVersionId) return 'DENIED';
  try {
    const response = await fetchWithTimeout(
      `${LEARNING_SERVICE_URL}/internal/enrollment/check?userId=${encodeURIComponent(userId)}&courseId=${encodeURIComponent(courseId)}&courseVersionId=${encodeURIComponent(courseVersionId)}`,
      {
        method: 'GET',
        headers: {
          ...internalHeaders('course-service', trace),
        },
      },
    );
    if (!response.ok) return 'UNAVAILABLE';
    const payload = (await response.json()) as { success?: boolean; data?: { enrolled?: boolean } };
    if (payload.success !== true || typeof payload.data?.enrolled !== 'boolean') return 'UNAVAILABLE';
    return payload.data.enrolled ? 'ALLOWED' : 'DENIED';
  } catch {
    return 'UNAVAILABLE';
  }
}

@Controller()
export class GoalPackController {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveContributionAuthorSnapshot(
    kind: ContributionAuthorSnapshot['kind'],
    userId: string,
    userRole: string,
    trace: string,
  ): Promise<ContributionAuthorSnapshot> {
    if (userRole === 'ADMIN' && kind === 'PLATFORM') return PLATFORM_CONTRIBUTION_AUTHOR;
    if (userRole !== 'CREATOR' && userRole !== 'INSTRUCTOR') throw new Error('CONTRIBUTION_AUTHOR_KIND_FORBIDDEN');
    if (kind !== 'CREATOR') throw new Error('CONTRIBUTION_AUTHOR_KIND_FORBIDDEN');

    const profile = await this.prisma.instructorProfile.findUnique({
      where: { instructorId: userId },
      select: { displayName: true },
    });
    const profileName = typeof profile?.displayName === 'string' ? profile.displayName.trim() : '';
    if (profileName) return { kind: 'CREATOR', id: userId, displayName: profileName };

    const users = await fetchInternalUsersBatch([userId], trace);
    const user = users[userId];
    const displayName = typeof user?.name === 'string' && user.name.trim()
      ? user.name.trim()
      : typeof user?.username === 'string' && user.username.trim()
        ? user.username.trim()
        : '';
    if (!displayName) throw new Error('CONTRIBUTION_AUTHOR_UNAVAILABLE');
    return { kind: 'CREATOR', id: userId, displayName };
  }

  private async prepareContributionMetadata(
    draft: CreatorContributionDraftMetadata | null | undefined,
    userId: string,
    userRole: string,
    trace: string,
    existingValue?: unknown,
  ): Promise<CreatorContributionMetadata | null | undefined> {
    const existing = parseCreatorContributionMetadata(existingValue);
    if (existingValue !== null && existingValue !== undefined && !existing) throw new Error('CONTRIBUTION_METADATA_INVALID');
    if (!draft) return existing ?? draft;
    const author = existing?.author ?? await this.resolveContributionAuthorSnapshot(draft.author.kind, userId, userRole, trace);
    return bindCreatorContributionMetadata(draft, author, existingValue);
  }

  @Post('api/goal-packs')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async createPack(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = createPackSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Invalid goal pack');
    const input = parsed.data;
    const ownerId = actorId(req);
    if (!ownerId) return fail(res, trace, 401, 'Authentication required');
    const mutationEligibility = await checkCreatorMutationEligibility(ownerId, role(req), trace);
    if (!mutationEligibility.allowed) return fail(res, trace, mutationEligibility.statusCode, mutationEligibility.message);
    // A Creator may prepare drafts before approval, but publishing eligibility
    // is checked at the publish boundary. Legacy INSTRUCTOR tokens remain
    // readable during migration and are not reclassified here.
    if (new Set(input.units.map((unit) => unit.key)).size !== input.units.length) return fail(res, trace, 400, 'Learning unit key phải unique trong pack version');
    if (new Set(input.units.map((unit) => unit.order)).size !== input.units.length) return fail(res, trace, 400, 'Learning unit order phải unique trong pack version');
    try {
      let preparedContributionMetadata: CreatorContributionMetadata | null | undefined;
      let packSnapshot: { ownerId: string; isFoundation: boolean; versions: Array<{ status: string; contributionMetadata: unknown }> } | null = null;
      if (input.contributionMetadata) {
        packSnapshot = await this.prisma.goalLearningPack.findUnique({
          where: { key: input.key },
          select: {
            ownerId: true,
            isFoundation: true,
            versions: { orderBy: { version: 'desc' }, take: 1, select: { status: true, contributionMetadata: true } },
          },
        });
        if (packSnapshot?.isFoundation) throw new Error('CONTRIBUTION_FOUNDATION_FORBIDDEN');
        if (packSnapshot && packSnapshot.ownerId !== ownerId && role(req) !== 'ADMIN') throw new Error('PACK_OWNER_MISMATCH');
        preparedContributionMetadata = await this.prepareContributionMetadata(
          input.contributionMetadata,
          ownerId,
          role(req),
          trace,
          packSnapshot?.versions[0]?.contributionMetadata,
        );
        if (preparedContributionMetadata?.author.kind === 'PLATFORM' && packSnapshot && packSnapshot.ownerId !== PLATFORM_CONTRIBUTION_AUTHOR.id) {
          throw new Error('CONTRIBUTION_OWNER_MISMATCH');
        }
      }
      const result = await this.prisma.$transaction(async (tx) => {
        await lockGoalPackByKey(tx, input.key);
        const existing = await tx.goalLearningPack.findUnique({ where: { key: input.key }, select: { id: true, ownerId: true, isFoundation: true } });
        if (existing && existing.ownerId !== ownerId && role(req) !== 'ADMIN') throw new Error('PACK_OWNER_MISMATCH');
        if (input.contributionMetadata && existing?.isFoundation) throw new Error('CONTRIBUTION_FOUNDATION_FORBIDDEN');
        const latest = existing
          ? await tx.goalLearningPackVersion.findFirst({ where: { packId: existing.id }, orderBy: { version: 'desc' }, select: { version: true, contributionMetadata: true } })
          : null;
        if (existing) assertAdminCreatorMaintenanceAllowed(role(req), ownerId, existing.ownerId, existing.isFoundation, PLATFORM_CONTRIBUTION_AUTHOR.id, latest?.contributionMetadata, input.contributionMetadata);
        const version = input.version ?? (latest?.version ?? 0) + 1;
        if (latest && version <= latest.version) throw new Error('PACK_VERSION_NOT_INCREMENTAL');
        const contributionMetadata = latest?.contributionMetadata !== null && latest?.contributionMetadata !== undefined
          ? await this.prepareContributionMetadata(input.contributionMetadata, ownerId, role(req), trace, latest.contributionMetadata)
          : input.contributionMetadata
            ? preparedContributionMetadata ?? await this.prepareContributionMetadata(input.contributionMetadata, ownerId, role(req), trace)
            : null;
        if (contributionMetadata?.author.kind === 'PLATFORM' && existing && existing.ownerId !== PLATFORM_CONTRIBUTION_AUTHOR.id) {
          throw new Error('CONTRIBUTION_OWNER_MISMATCH');
        }
        const pack = existing
          ? await tx.goalLearningPack.update({ where: { id: existing.id }, data: { title: input.title, description: input.description } })
          : await tx.goalLearningPack.create({
            data: {
              key: input.key,
              title: input.title,
              description: input.description,
              ownerId: contributionMetadata?.author.kind === 'PLATFORM' ? PLATFORM_CONTRIBUTION_AUTHOR.id : ownerId,
            },
          });
        await validateUnitCourseReferences(tx, input.units);
        const packVersion = await tx.goalLearningPackVersion.create({
          data: {
            packId: pack.id,
            version,
            goalId: input.goalId,
            title: input.title,
            description: input.description,
            targetClaims: input.targetClaims,
            requirements: input.requirements,
            prerequisites: input.prerequisites,
            sourceReferences: input.sourceReferences,
            ...(contributionMetadata ? { contributionMetadata: contributionMetadataJson(contributionMetadata) } : {}),
            ownerId: pack.ownerId,
            units: {
              create: input.units.map((unit) => ({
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
                workedExample: unit.workedExample ?? undefined,
                practiceItems: unit.practiceItems,
                studyGuide: unit.studyGuide == null ? undefined : studyGuideJson(unit.studyGuide),
                sourceReferences: unit.sourceReferences,
                freshnessAt: new Date(unit.freshnessAt),
                estimatedMinutes: unit.estimatedMinutes,
                courseId: unit.courseId ?? null,
                courseVersionId: unit.courseVersionId ?? null,
                lessonVersionId: unit.lessonVersionId ?? null,
              })),
            },
          },
          include: { units: { orderBy: { order: 'asc' } } },
        });
        return { pack, packVersion };
      });
      return created(res, trace, {
        id: result.pack.id,
        versionId: result.packVersion.id,
        version: result.packVersion.version,
        contributionMetadata: parseCreatorContributionMetadata(result.packVersion.contributionMetadata),
      }, 'Goal pack draft created');
    } catch (error) {
      if (error instanceof Error && error.message === 'PACK_OWNER_MISMATCH') return fail(res, trace, 403, 'Creator chỉ được chỉnh sửa pack của mình');
      if (error instanceof Error && error.message === 'CONTRIBUTION_MAINTENANCE_CONSENT_REQUIRED') return fail(res, trace, 403, 'Creator has not authorized Admin maintenance for this content');
      if (error instanceof Error && error.message === 'CONTRIBUTION_RIGHTS_IMMUTABLE') return fail(res, trace, 403, 'Only the Creator may change contribution rights');
      if (error instanceof Error && error.message === 'PACK_VERSION_NOT_INCREMENTAL') return fail(res, trace, 409, 'Pack version phải tăng dần');
      if (error instanceof Error && error.message === 'CONTRIBUTION_FOUNDATION_FORBIDDEN') return fail(res, trace, 400, 'Foundation drafts do not accept Creator contribution metadata');
      if (error instanceof Error && error.message === 'CONTRIBUTION_AUTHOR_KIND_FORBIDDEN') return fail(res, trace, 403, 'Only the authoring role may select this contribution author kind');
      if (error instanceof Error && error.message === 'CONTRIBUTION_AUTHOR_IMMUTABLE') return fail(res, trace, 409, 'Contribution author snapshot is immutable for this pack revision');
      if (error instanceof Error && error.message === 'CONTRIBUTION_OWNER_MISMATCH') return fail(res, trace, 409, 'Platform contributions require the NexEdu platform pack owner');
      if (error instanceof Error && (error.message === 'CONTRIBUTION_AUTHOR_UNAVAILABLE' || error.message === 'CONTRIBUTION_METADATA_INVALID')) return fail(res, trace, 503, 'Contribution author metadata is unavailable; draft was not saved');
      if (error instanceof Error && error.message === 'COURSE_VERSION_NOT_FOUND') return fail(res, trace, 400, 'Learning unit tham chiếu course version không tồn tại');
      if (error instanceof Error && error.message === 'COURSE_VERSION_MISMATCH') return fail(res, trace, 400, 'Course version không thuộc course được tham chiếu');
      return handlePrismaError(error, res, trace, 'createGoalPack');
    }
  }

  @Get('api/creator/goal-packs')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async listCreatorDraftPacks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const ownerId = actorId(req);
    if (!ownerId) return fail(res, trace, 401, 'Authentication required');
    try {
      const packs = await this.prisma.goalLearningPack.findMany({
        where: role(req) === 'ADMIN' ? undefined : { ownerId, isFoundation: false },
        orderBy: { updatedAt: 'desc' },
        take: 100,
        include: { versions: { orderBy: { version: 'desc' }, include: { _count: { select: { units: true } } } } },
      });
      return ok(res, trace, packs.map((pack) => ({
        id: pack.id,
        key: pack.key,
        title: pack.title,
        description: pack.description,
        ownerId: pack.ownerId,
        versions: pack.versions.map((version) => draftVersionSummary(version, true)),
      })));
    } catch (error) {
      return handlePrismaError(error, res, trace, 'listCreatorDraftGoalPacks');
    }
  }

  @Get('api/creator/goal-pack-versions/:versionId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async getCreatorDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const ownerId = actorId(req);
    if (!ownerId) return fail(res, trace, 401, 'Authentication required');
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.versionId },
        include: { pack: true, units: { orderBy: { order: 'asc' } } },
      });
      if (!version) return fail(res, trace, 404, 'Goal pack draft not found');
      if (role(req) !== 'ADMIN' && version.pack.ownerId !== ownerId) return fail(res, trace, 403, 'Creator chỉ được xem pack của mình');
      return ok(res, trace, {
        ...draftVersionSummary(version, true),
        key: version.pack.key,
        targetClaims: strings(version.targetClaims),
        requirements: version.requirements,
        prerequisites: strings(version.prerequisites),
        sourceReferences: version.sourceReferences,
        units: version.units,
      });
    } catch (error) {
      return handlePrismaError(error, res, trace, 'getCreatorDraftGoalPack');
    }
  }

  @Post('api/creator/goal-packs')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async createCreatorDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = draftPackSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Invalid goal pack draft');
    const input = parsed.data;
    const ownerId = actorId(req);
    if (!ownerId) return fail(res, trace, 401, 'Authentication required');
    if (input.foundationOwned && role(req) !== 'ADMIN') return fail(res, trace, 403, 'Chỉ Admin được tạo NexEdu Foundation');
    const mutationEligibility = await checkCreatorMutationEligibility(ownerId, role(req), trace);
    if (!mutationEligibility.allowed) return fail(res, trace, mutationEligibility.statusCode, mutationEligibility.message);
    try {
      if (input.foundationOwned && input.contributionMetadata) {
        return fail(res, trace, 400, 'Foundation drafts use the dedicated Foundation authoring route');
      }
      let preparedContributionMetadata: CreatorContributionMetadata | null | undefined;
      if (input.contributionMetadata) {
        const snapshot = await this.prisma.goalLearningPack.findUnique({
          where: { key: input.key },
          include: { versions: { orderBy: { version: 'desc' }, take: 1, select: { status: true, contributionMetadata: true } } },
        });
        const latestSnapshot = snapshot?.versions[0];
        if (latestSnapshot?.status !== 'DRAFT') {
          if (snapshot && snapshot.ownerId !== ownerId && role(req) !== 'ADMIN') throw new Error('PACK_OWNER_MISMATCH');
          preparedContributionMetadata = await this.prepareContributionMetadata(
            input.contributionMetadata,
            ownerId,
            role(req),
            trace,
            latestSnapshot?.contributionMetadata,
          );
          if (preparedContributionMetadata?.author.kind === 'PLATFORM' && snapshot && snapshot.ownerId !== PLATFORM_CONTRIBUTION_AUTHOR.id) {
            throw new Error('CONTRIBUTION_OWNER_MISMATCH');
          }
        }
      }
      const result = await this.prisma.$transaction(async (tx) => {
        await lockGoalPackByKey(tx, input.key);
        const existing = await tx.goalLearningPack.findUnique({
          where: { key: input.key },
          include: { versions: { orderBy: { version: 'desc' }, take: 1, include: { _count: { select: { units: true } } } } },
        });
        if (existing && existing.ownerId !== ownerId && role(req) !== 'ADMIN') throw new Error('PACK_OWNER_MISMATCH');
        if (existing?.isFoundation && role(req) !== 'ADMIN') throw new Error('FOUNDATION_ADMIN_ONLY');
        if (input.foundationOwned && existing && !existing.isFoundation) throw new Error('FOUNDATION_PACK_CONFLICT');
        const latest = existing?.versions[0];
        if (latest?.status === 'DRAFT') return { created: false, version: latest };

        if (existing) assertAdminCreatorMaintenanceAllowed(role(req), ownerId, existing.ownerId, existing.isFoundation, PLATFORM_CONTRIBUTION_AUTHOR.id, latest?.contributionMetadata, input.contributionMetadata);

        if ((existing?.isFoundation || input.foundationOwned) && input.contributionMetadata) throw new Error('CONTRIBUTION_FOUNDATION_FORBIDDEN');
        const contributionMetadata = latest?.contributionMetadata !== null && latest?.contributionMetadata !== undefined
          ? await this.prepareContributionMetadata(input.contributionMetadata, ownerId, role(req), trace, latest.contributionMetadata)
          : input.contributionMetadata
            ? preparedContributionMetadata ?? await this.prepareContributionMetadata(input.contributionMetadata, ownerId, role(req), trace)
            : null;
        if (contributionMetadata?.author.kind === 'PLATFORM' && existing && existing.ownerId !== PLATFORM_CONTRIBUTION_AUTHOR.id) {
          throw new Error('CONTRIBUTION_OWNER_MISMATCH');
        }

        const pack = existing || await tx.goalLearningPack.create({
          data: {
            key: input.key,
            title: input.title,
            description: input.description ?? null,
            ownerId: input.foundationOwned || contributionMetadata?.author.kind === 'PLATFORM'
              ? PLATFORM_CONTRIBUTION_AUTHOR.id
              : ownerId,
            isFoundation: input.foundationOwned ?? false,
          },
        });
        if (contributionMetadata?.author.kind === 'PLATFORM' && pack.ownerId !== PLATFORM_CONTRIBUTION_AUTHOR.id) {
          throw new Error('CONTRIBUTION_OWNER_MISMATCH');
        }
        await validateUnitCourseReferences(tx, input.units);
        const version = await tx.goalLearningPackVersion.create({
          data: {
            packId: pack.id,
            version: (latest?.version ?? 0) + 1,
            goalId: input.goalId,
            title: input.title,
            description: input.description ?? null,
            targetClaims: input.targetClaims,
            requirements: input.requirements,
            prerequisites: input.prerequisites,
            sourceReferences: input.sourceReferences,
            ...(contributionMetadata ? { contributionMetadata: contributionMetadataJson(contributionMetadata) } : {}),
            changeSummary: input.changeSummary ?? null,
            lifecycleEvents: [{ action: 'CREATED', actorId: ownerId, actorRole: role(req), reason: input.changeSummary ?? 'Draft created', occurredAt: new Date().toISOString() }],
            ownerId: pack.ownerId,
            units: { create: input.units.map(draftUnitData) },
          },
          include: { _count: { select: { units: true } } },
        });
        await tx.goalLearningPack.update({ where: { id: pack.id }, data: { title: input.title, description: input.description ?? null } });
        return { created: true, version };
      });
      const status = result.created ? 201 : 200;
      const message = result.created ? 'Goal pack draft created' : 'Goal pack draft already exists';
      return status === 201 ? created(res, trace, draftVersionSummary(result.version, true), message) : ok(res, trace, draftVersionSummary(result.version, true), message);
    } catch (error) {
      if (error instanceof Error && error.message === 'PACK_OWNER_MISMATCH') return fail(res, trace, 403, 'Creator chỉ được chỉnh sửa pack của mình');
      if (error instanceof Error && error.message === 'CONTRIBUTION_MAINTENANCE_CONSENT_REQUIRED') return fail(res, trace, 403, 'Creator has not authorized Admin maintenance for this content');
      if (error instanceof Error && error.message === 'CONTRIBUTION_RIGHTS_IMMUTABLE') return fail(res, trace, 403, 'Only the Creator may change contribution rights');
      if (error instanceof Error && error.message === 'FOUNDATION_ADMIN_ONLY') return fail(res, trace, 403, 'NexEdu Foundation chỉ được quản trị bởi Admin');
      if (error instanceof Error && error.message === 'FOUNDATION_PACK_CONFLICT') return fail(res, trace, 409, 'Pack đang thuộc owner khác; tạo Foundation key riêng để bảo toàn quyền và lịch sử');
      if (error instanceof Error && error.message === 'CONTRIBUTION_FOUNDATION_FORBIDDEN') return fail(res, trace, 400, 'Foundation drafts do not accept Creator contribution metadata');
      if (error instanceof Error && error.message === 'CONTRIBUTION_AUTHOR_KIND_FORBIDDEN') return fail(res, trace, 403, 'Only the authoring role may select this contribution author kind');
      if (error instanceof Error && error.message === 'CONTRIBUTION_AUTHOR_IMMUTABLE') return fail(res, trace, 409, 'Contribution author snapshot is immutable for this pack revision');
      if (error instanceof Error && error.message === 'CONTRIBUTION_OWNER_MISMATCH') return fail(res, trace, 409, 'Platform contributions require the NexEdu platform pack owner');
      if (error instanceof Error && (error.message === 'CONTRIBUTION_AUTHOR_UNAVAILABLE' || error.message === 'CONTRIBUTION_METADATA_INVALID')) return fail(res, trace, 503, 'Contribution author metadata is unavailable; draft was not saved');
      if (error instanceof Error && error.message === 'DRAFT_UNIT_KEY_DUPLICATE') return fail(res, trace, 400, 'Learning unit key phải unique trong pack version');
      if (error instanceof Error && error.message === 'DRAFT_UNIT_ORDER_DUPLICATE') return fail(res, trace, 400, 'Learning unit order phải unique trong pack version');
      if (error instanceof Error && error.message === 'COURSE_VERSION_NOT_FOUND') return fail(res, trace, 400, 'Learning unit tham chiếu course version không tồn tại');
      if (error instanceof Error && error.message === 'COURSE_VERSION_MISMATCH') return fail(res, trace, 400, 'Course version không thuộc course được tham chiếu');
      return handlePrismaError(error, res, trace, 'createCreatorDraftGoalPack');
    }
  }

  @Put('api/creator/goal-pack-versions/:versionId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async updateCreatorDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = updateDraftPackSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Invalid goal pack draft');
    const input = parsed.data;
    const ownerId = actorId(req);
    if (!ownerId) return fail(res, trace, 401, 'Authentication required');
    const mutationEligibility = await checkCreatorMutationEligibility(ownerId, role(req), trace);
    if (!mutationEligibility.allowed) return fail(res, trace, mutationEligibility.statusCode, mutationEligibility.message);
    try {
      const version = await this.prisma.$transaction(async (tx) => {
        await lockGoalPackByVersionId(tx, req.params.versionId);
        const current = await tx.goalLearningPackVersion.findUnique({
          where: { id: req.params.versionId },
          include: { pack: true },
        });
        if (!current) throw new Error('DRAFT_NOT_FOUND');
        if (role(req) !== 'ADMIN' && current.pack.ownerId !== ownerId) throw new Error('PACK_OWNER_MISMATCH');
        if (current.pack.isFoundation && role(req) !== 'ADMIN') throw new Error('FOUNDATION_ADMIN_ONLY');
        if (current.pack.isFoundation && input.contributionMetadata) throw new Error('CONTRIBUTION_FOUNDATION_FORBIDDEN');
        if (current.status !== 'DRAFT') throw new Error('DRAFT_NOT_EDITABLE');
        if (current.pack.key !== input.key) throw new Error('PACK_KEY_IMMUTABLE');
        assertAdminCreatorMaintenanceAllowed(role(req), ownerId, current.pack.ownerId, current.pack.isFoundation, PLATFORM_CONTRIBUTION_AUTHOR.id, current.contributionMetadata, input.contributionMetadata);
        await validateUnitCourseReferences(tx, input.units);
        const contributionMetadata = input.contributionMetadata
          ? await this.prepareContributionMetadata(input.contributionMetadata, ownerId, role(req), trace, current.contributionMetadata)
          : undefined;

        const updated = await tx.goalLearningPackVersion.updateMany({
          where: { id: current.id, status: 'DRAFT', updatedAt: new Date(input.expectedUpdatedAt) },
          data: {
            goalId: input.goalId,
            title: input.title,
            description: input.description ?? null,
            targetClaims: input.targetClaims,
            requirements: input.requirements,
            prerequisites: input.prerequisites,
            sourceReferences: input.sourceReferences,
            ...(contributionMetadata ? { contributionMetadata: contributionMetadataJson(contributionMetadata) } : {}),
            changeSummary: input.changeSummary ?? current.changeSummary,
            internalReview: {},
            lifecycleEvents: appendLifecycleEvent(current.lifecycleEvents, { action: 'DRAFT_UPDATED', actorId: ownerId, actorRole: role(req), reason: input.changeSummary ?? current.changeSummary ?? 'Draft content updated', occurredAt: new Date().toISOString() }) as Prisma.InputJsonValue,
          },
        });
        if (updated.count !== 1) throw new Error('DRAFT_CONFLICT');
        await tx.learningUnit.deleteMany({ where: { packVersionId: current.id } });
        if (input.units.length > 0) await tx.learningUnit.createMany({ data: input.units.map((unit) => ({ packVersionId: current.id, ...draftUnitData(unit) })) });
        await tx.goalLearningPack.update({ where: { id: current.pack.id }, data: { title: input.title, description: input.description ?? null } });
        return tx.goalLearningPackVersion.findUniqueOrThrow({ where: { id: current.id }, include: { _count: { select: { units: true } } } });
      });
      return ok(res, trace, draftVersionSummary(version, true), 'Goal pack draft saved');
    } catch (error) {
      if (error instanceof Error && error.message === 'DRAFT_NOT_FOUND') return fail(res, trace, 404, 'Goal pack draft not found');
      if (error instanceof Error && error.message === 'CONTRIBUTION_MAINTENANCE_CONSENT_REQUIRED') return fail(res, trace, 403, 'Creator has not authorized Admin maintenance for this content');
      if (error instanceof Error && error.message === 'CONTRIBUTION_RIGHTS_IMMUTABLE') return fail(res, trace, 403, 'Only the Creator may change contribution rights');
      if (error instanceof Error && error.message === 'PACK_OWNER_MISMATCH') return fail(res, trace, 403, 'Creator chỉ được chỉnh sửa pack của mình');
      if (error instanceof Error && error.message === 'FOUNDATION_ADMIN_ONLY') return fail(res, trace, 403, 'NexEdu Foundation chỉ được quản trị bởi Admin');
      if (error instanceof Error && error.message === 'CONTRIBUTION_FOUNDATION_FORBIDDEN') return fail(res, trace, 400, 'Foundation drafts do not accept Creator contribution metadata');
      if (error instanceof Error && error.message === 'DRAFT_NOT_EDITABLE') return fail(res, trace, 409, 'Published goal pack version is immutable');
      if (error instanceof Error && error.message === 'PACK_KEY_IMMUTABLE') return fail(res, trace, 409, 'Pack key không thể thay đổi sau khi tạo draft');
      if (error instanceof Error && error.message === 'CONTRIBUTION_AUTHOR_KIND_FORBIDDEN') return fail(res, trace, 403, 'Only the authoring role may select this contribution author kind');
      if (error instanceof Error && error.message === 'CONTRIBUTION_AUTHOR_IMMUTABLE') return fail(res, trace, 409, 'Contribution author snapshot is immutable for this pack revision');
      if (error instanceof Error && (error.message === 'CONTRIBUTION_AUTHOR_UNAVAILABLE' || error.message === 'CONTRIBUTION_METADATA_INVALID')) return fail(res, trace, 503, 'Contribution author metadata is unavailable; draft was not saved');
      if (error instanceof Error && error.message === 'DRAFT_CONFLICT') return fail(res, trace, 409, 'Draft đã được cập nhật ở tab khác; hãy tải lại trước khi lưu');
      if (error instanceof Error && error.message === 'DRAFT_UNIT_KEY_DUPLICATE') return fail(res, trace, 400, 'Learning unit key phải unique trong pack version');
      if (error instanceof Error && error.message === 'DRAFT_UNIT_ORDER_DUPLICATE') return fail(res, trace, 400, 'Learning unit order phải unique trong pack version');
      if (error instanceof Error && error.message === 'COURSE_VERSION_NOT_FOUND') return fail(res, trace, 400, 'Learning unit tham chiếu course version không tồn tại');
      if (error instanceof Error && error.message === 'COURSE_VERSION_MISMATCH') return fail(res, trace, 400, 'Course version không thuộc course được tham chiếu');
      return handlePrismaError(error, res, trace, 'updateCreatorDraftGoalPack');
    }
  }

  @Get('api/creator/goal-pack-versions/:versionId/preflight')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async preflightCreatorDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const ownerId = actorId(req);
    if (!ownerId) return fail(res, trace, 401, 'Authentication required');
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.versionId },
        include: {
          pack: true,
          units: {
            orderBy: { order: 'asc' },
            include: {
              courseVersion: { select: { id: true, courseId: true, status: true, completionPolicy: true } },
              lessonVersion: { select: { stableLessonKey: true, sectionVersion: { select: { courseVersionId: true } } } },
            },
          },
        },
      });
      if (!version) return fail(res, trace, 404, 'Goal pack draft not found');
      if (role(req) !== 'ADMIN' && version.pack.ownerId !== ownerId) return fail(res, trace, 403, 'Creator chỉ được kiểm tra pack của mình');
      if (version.status !== 'DRAFT') return fail(res, trace, 409, 'Chỉ draft goal pack mới được preflight');

      const localBlockers: Array<{ source: string; referenceId: string | null; reason: string; code?: string }> = [];
      if (version.units.length === 0) localBlockers.push({ source: 'CONTENT', referenceId: null, reason: 'Goal pack phải có ít nhất một learning unit' });
      const localReadinessError = version.units.length > 0
        ? validateGoalPackReadiness({ targetClaims: version.targetClaims, requirements: version.requirements, units: version.units })
        : null;
      if (localReadinessError) localBlockers.push({ source: 'CONTENT', referenceId: null, reason: localReadinessError });

      const requirements = Array.isArray(version.requirements) ? version.requirements : [];
      localBlockers.push(...validateGoalPackOutcomeContract(requirements, version.units));
      const producerReadiness = buildGoalPackProducerReferences(requirements, version.units, version.goalId);
      localBlockers.push(...producerReadiness.blockers.map((blocker) => ({
        ...blocker,
        code: blocker.referenceId ? `${blocker.source}_PRODUCER_PIN_INVALID` : `${blocker.source}_PRODUCER_VERSION_REQUIRED`,
      })));
      const producer = producerReadiness.producer;

      const producerResult = producer.objective.length + producer.practical.length + producer.retrieval.length > 0
        ? await fetchGoalPackProducerPreflight(producer, trace)
        : { status: 'NOT_REQUESTED' as const, blockers: [], resolved: { objective: [], practical: [], retrieval: [] }, available: true };
      if (!producerResult.available) localBlockers.push({ source: 'PRODUCER', referenceId: null, reason: 'Learning Service chưa sẵn sàng; draft vẫn được giữ nguyên để retry preflight' });
      const blockers = [...localBlockers, ...producerResult.blockers.map((blocker) => ({
        ...blocker,
        code: `${blocker.source}_PRODUCER_NOT_READY`,
      }))];
      return ok(res, trace, { status: blockers.length > 0 ? 'BLOCKED' : 'READY', blockers, local: { status: localBlockers.length > 0 ? 'BLOCKED' : 'READY' }, producer: producerResult }, 'Goal pack preflight completed');
    } catch (error) {
      return handlePrismaError(error, res, trace, 'preflightCreatorGoalPack');
    }
  }

  @Get('api/admin/goal-packs')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async listAdminPacks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const packs = await this.prisma.goalLearningPack.findMany({
        where: role(req) === 'ADMIN' ? undefined : { ownerId: actorId(req) },
        orderBy: { updatedAt: 'desc' },
        take: 100,
        include: { versions: { orderBy: { version: 'desc' }, include: { _count: { select: { units: true } } } } },
      });
      return ok(res, trace, packs.map((pack) => ({
        id: pack.id,
        key: pack.key,
        title: pack.title,
        description: pack.description,
        ownerId: pack.ownerId,
        isFoundation: pack.isFoundation,
        versions: pack.versions.map((version) => ({ id: version.id, version: version.version, goalId: version.goalId, status: version.status, publishedAt: version.publishedAt, updatedAt: version.updatedAt, unitCount: version._count.units, changeSummary: version.changeSummary, internalReview: version.internalReview, replacementVersionId: version.replacementVersionId, withdrawalReason: version.withdrawalReason, lifecycleEvents: version.lifecycleEvents })),
      })));
    } catch (error) {
      return handlePrismaError(error, res, trace, 'listAdminGoalPacks');
    }
  }

  @Get('api/admin/foundation-pack-versions/:versionId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async getAdminFoundationDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.versionId },
        include: { pack: true, units: { orderBy: { order: 'asc' } } },
      });
      if (!version || !version.pack.isFoundation) return fail(res, trace, 404, 'Foundation version not found');
      return ok(res, trace, {
        ...draftVersionSummary(version),
        key: version.pack.key,
        isFoundation: true,
        targetClaims: strings(version.targetClaims),
        requirements: version.requirements,
        prerequisites: strings(version.prerequisites),
        sourceReferences: version.sourceReferences,
        changeSummary: version.changeSummary,
        internalReview: version.internalReview,
        lifecycleEvents: version.lifecycleEvents,
        replacementVersionId: version.replacementVersionId,
        withdrawalReason: version.withdrawalReason,
        units: version.units,
      });
    } catch (error) {
      return handlePrismaError(error, res, trace, 'getAdminFoundationDraft');
    }
  }

  @Post('api/admin/foundation-packs')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async createAdminFoundationDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (hasOwnContributionMetadata(req.body)) return fail(res, trace, 400, 'Foundation drafts do not accept contribution metadata');
    const parsed = adminFoundationDraftSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Foundation draft không hợp lệ');
    const input = parsed.data;
    const adminId = actorId(req);
    if (!adminId) return fail(res, trace, 401, 'Authentication required');
    if (new Set(input.units.map((unit) => unit.key)).size !== input.units.length || new Set(input.units.map((unit) => unit.order)).size !== input.units.length) {
      return fail(res, trace, 400, 'Foundation unit key và thứ tự phải duy nhất');
    }
    try {
      const version = await this.prisma.$transaction(async (tx) => {
        await lockGoalPackByKey(tx, input.key);
        let pack = await tx.goalLearningPack.findUnique({ where: { key: input.key }, include: { versions: { orderBy: { version: 'desc' }, take: 1 } } });
        if (pack && !pack.isFoundation) throw new Error('FOUNDATION_KEY_CONFLICT');
        if (!pack) {
          pack = await tx.goalLearningPack.create({
            data: { key: input.key, title: input.title, description: input.description ?? null, ownerId: 'nexedu-foundation-platform', isFoundation: true },
            include: { versions: true },
          });
        }
        const latest = pack.versions[0];
        if (latest?.status === 'DRAFT') return latest;
        await validateUnitCourseReferences(tx, input.units);
        return tx.goalLearningPackVersion.create({
          data: {
            packId: pack.id,
            version: (latest?.version ?? 0) + 1,
            goalId: input.goalId,
            title: input.title,
            description: input.description ?? null,
            targetClaims: input.targetClaims,
            requirements: input.requirements,
            prerequisites: input.prerequisites,
            sourceReferences: input.sourceReferences,
            changeSummary: input.changeSummary,
            internalReview: {},
            lifecycleEvents: [{ action: 'DRAFT_CREATED', actorId: adminId, actorRole: 'ADMIN', reason: input.changeSummary, occurredAt: new Date().toISOString() }],
            ownerId: 'nexedu-foundation-platform',
            units: { create: input.units.map(draftUnitData) },
          },
        });
      });
      return created(res, trace, { id: version.id, packId: version.packId, version: version.version, updatedAt: version.updatedAt, status: version.status }, 'Foundation draft is ready to edit');
    } catch (error) {
      if (error instanceof Error && error.message === 'FOUNDATION_KEY_CONFLICT') return fail(res, trace, 409, 'Key đang thuộc nội dung không phải NexEdu Foundation');
      if (error instanceof Error && error.message === 'DRAFT_UNIT_KEY_DUPLICATE') return fail(res, trace, 400, 'Learning unit key phải unique trong pack version');
      if (error instanceof Error && error.message === 'DRAFT_UNIT_ORDER_DUPLICATE') return fail(res, trace, 400, 'Learning unit order phải unique trong pack version');
      if (error instanceof Error && error.message === 'COURSE_VERSION_NOT_FOUND') return fail(res, trace, 400, 'Learning unit tham chiếu course version không tồn tại');
      if (error instanceof Error && error.message === 'COURSE_VERSION_MISMATCH') return fail(res, trace, 400, 'Course version không thuộc course được tham chiếu');
      return handlePrismaError(error, res, trace, 'createAdminFoundationDraft');
    }
  }

  @Put('api/admin/foundation-pack-versions/:versionId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async updateAdminFoundationDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (hasOwnContributionMetadata(req.body)) return fail(res, trace, 400, 'Foundation drafts do not accept contribution metadata');
    const parsed = updateAdminFoundationDraftSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Foundation draft không hợp lệ');
    const input = parsed.data;
    const adminId = actorId(req);
    try {
      const version = await this.prisma.$transaction(async (tx) => {
        await lockGoalPackByVersionId(tx, req.params.versionId);
        const current = await tx.goalLearningPackVersion.findUnique({ where: { id: req.params.versionId }, include: { pack: true } });
        if (!current || !current.pack.isFoundation) throw new Error('FOUNDATION_DRAFT_NOT_FOUND');
        if (current.status !== 'DRAFT') throw new Error('DRAFT_NOT_EDITABLE');
        if (current.pack.key !== input.key) throw new Error('PACK_KEY_IMMUTABLE');
        await validateUnitCourseReferences(tx, input.units);
        const updated = await tx.goalLearningPackVersion.updateMany({
          where: { id: current.id, status: 'DRAFT', updatedAt: new Date(input.expectedUpdatedAt) },
          data: {
            goalId: input.goalId,
            title: input.title,
            description: input.description ?? null,
            targetClaims: input.targetClaims,
            requirements: input.requirements,
            prerequisites: input.prerequisites,
            sourceReferences: input.sourceReferences,
            changeSummary: input.changeSummary,
            internalReview: {},
            lifecycleEvents: appendLifecycleEvent(current.lifecycleEvents, { action: 'DRAFT_UPDATED', actorId: adminId, actorRole: 'ADMIN', reason: input.changeSummary, occurredAt: new Date().toISOString() }) as Prisma.InputJsonValue,
          },
        });
        if (updated.count !== 1) throw new Error('DRAFT_CONFLICT');
        await tx.learningUnit.deleteMany({ where: { packVersionId: current.id } });
        await tx.learningUnit.createMany({ data: input.units.map((unit) => ({ packVersionId: current.id, ...draftUnitData(unit) })) });
        await tx.goalLearningPack.update({ where: { id: current.packId }, data: { title: input.title, description: input.description ?? null } });
        return tx.goalLearningPackVersion.findUniqueOrThrow({ where: { id: current.id }, include: { _count: { select: { units: true } } } });
      });
      return ok(res, trace, { ...draftVersionSummary(version), updatedAt: version.updatedAt }, 'Foundation draft saved');
    } catch (error) {
      if (error instanceof Error && error.message === 'FOUNDATION_DRAFT_NOT_FOUND') return fail(res, trace, 404, 'Foundation draft not found');
      if (error instanceof Error && error.message === 'DRAFT_NOT_EDITABLE') return fail(res, trace, 409, 'Published version is immutable; create a new revision');
      if (error instanceof Error && error.message === 'PACK_KEY_IMMUTABLE') return fail(res, trace, 409, 'Pack key không thể thay đổi sau khi tạo');
      if (error instanceof Error && error.message === 'DRAFT_CONFLICT') return fail(res, trace, 409, 'Draft đã đổi ở tab khác; tải lại trước khi lưu');
      if (error instanceof Error && error.message === 'DRAFT_UNIT_KEY_DUPLICATE') return fail(res, trace, 400, 'Learning unit key phải unique trong pack version');
      if (error instanceof Error && error.message === 'DRAFT_UNIT_ORDER_DUPLICATE') return fail(res, trace, 400, 'Learning unit order phải unique trong pack version');
      if (error instanceof Error && error.message === 'COURSE_VERSION_NOT_FOUND') return fail(res, trace, 400, 'Learning unit tham chiếu course version không tồn tại');
      if (error instanceof Error && error.message === 'COURSE_VERSION_MISMATCH') return fail(res, trace, 400, 'Course version không thuộc course được tham chiếu');
      return handlePrismaError(error, res, trace, 'updateAdminFoundationDraft');
    }
  }

  @Post('api/admin/foundation-pack-versions/:versionId/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async reviewAdminFoundationDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = reviewFoundationDraftSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Review note không hợp lệ');
    const adminId = actorId(req);
    try {
      const saved = await this.prisma.$transaction(async (tx) => {
        await lockGoalPackByVersionId(tx, req.params.versionId);
        const version = await tx.goalLearningPackVersion.findUnique({ where: { id: req.params.versionId }, include: { pack: true, units: { orderBy: { order: 'asc' } } } });
        if (!version || !version.pack.isFoundation) return null;
        if (version.status !== 'DRAFT') throw new Error('FOUNDATION_REVIEW_NOT_DRAFT');
        if (version.updatedAt.getTime() !== new Date(parsed.data.expectedUpdatedAt).getTime()) throw new Error('FOUNDATION_REVIEW_CONFLICT');
        const hash = foundationContentHash(version);
        const review = { authority: 'NEXEDU_INTERNAL', reviewedBy: adminId, reviewedAt: new Date().toISOString(), contentHash: hash, note: parsed.data.note };
        const updated = await tx.goalLearningPackVersion.updateMany({
          where: { id: version.id, status: 'DRAFT', updatedAt: new Date(parsed.data.expectedUpdatedAt) },
          data: {
            internalReview: review as Prisma.InputJsonValue,
            lifecycleEvents: appendLifecycleEvent(version.lifecycleEvents, { action: 'INTERNAL_REVIEWED', actorId: adminId, actorRole: 'ADMIN', reason: parsed.data.note, contentHash: hash, occurredAt: review.reviewedAt }) as Prisma.InputJsonValue,
          },
        });
        if (updated.count !== 1) throw new Error('FOUNDATION_REVIEW_CONFLICT');
        return tx.goalLearningPackVersion.findUniqueOrThrow({ where: { id: version.id } });
      });
      if (!saved) return fail(res, trace, 404, 'Foundation draft not found');
      return ok(res, trace, { id: saved.id, updatedAt: saved.updatedAt, internalReview: saved.internalReview }, 'NexEdu internal review saved for this exact content revision');
    } catch (error) {
      if (error instanceof Error && error.message === 'FOUNDATION_REVIEW_NOT_DRAFT') return fail(res, trace, 409, 'Chỉ draft mới được review');
      if (error instanceof Error && error.message === 'FOUNDATION_REVIEW_CONFLICT') return fail(res, trace, 409, 'Draft đã đổi trong lúc review; tải lại và review revision hiện tại');
      return handlePrismaError(error, res, trace, 'reviewAdminFoundationDraft');
    }
  }

  @Post('api/admin/contribution-pack-versions/:versionId/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async reviewContributionDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = reviewContributionDraftSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Contribution review command is invalid');
    const adminId = actorId(req);
    if (!adminId) return fail(res, trace, 401, 'Authentication required');
    try {
      const snapshot = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.versionId },
        select: { updatedAt: true, contributionMetadata: true },
      });
      if (!snapshot) return fail(res, trace, 404, 'Contribution draft not found');
      if (snapshot.updatedAt.getTime() !== new Date(parsed.data.expectedUpdatedAt).getTime()) return fail(res, trace, 409, 'Contribution draft changed; reload the exact revision before review');
      const snapshotMetadata = parseCreatorContributionMetadata(snapshot.contributionMetadata);
      if (snapshotMetadata?.author.id === adminId) return fail(res, trace, 403, 'An Admin cannot editorially review their own contribution');
      const relationVersionIds = snapshotMetadata?.relations.flatMap((relation) => relation.foundationPackVersionId ? [relation.foundationPackVersionId] : []) ?? [];
      const lockedVersionIds = [req.params.versionId, ...relationVersionIds];
      const result = await this.prisma.$transaction(async (tx) => {
        await lockGoalPacksByVersionIds(tx, lockedVersionIds);
        const version = await tx.goalLearningPackVersion.findUnique({
          where: { id: req.params.versionId },
          include: { pack: true, units: { orderBy: { order: 'asc' } } },
        });
        if (!version || version.pack.isFoundation) return null;
        if (version.status !== 'DRAFT') throw new Error('CONTRIBUTION_REVIEW_NOT_DRAFT');
        if (version.updatedAt.getTime() !== new Date(parsed.data.expectedUpdatedAt).getTime()) throw new Error('CONTRIBUTION_REVIEW_CONFLICT');
        const metadata = parseCreatorContributionMetadata(version.contributionMetadata);
        if (!metadata) throw new Error('CONTRIBUTION_REVIEW_INVALID_CONTENT:Contribution publication requires valid authorship and rights metadata');
        if (metadata.author.id === adminId) throw new Error('CONTRIBUTION_REVIEW_SELF_REVIEW');
        const currentRelationVersionIds = metadata.relations.flatMap((relation) => relation.foundationPackVersionId ? [relation.foundationPackVersionId] : []);
        if ([...new Set(currentRelationVersionIds)].sort().join('\0') !== [...new Set(relationVersionIds)].sort().join('\0')) {
          throw new Error('CONTRIBUTION_REVIEW_CONFLICT');
        }
        const contentIssue = contributionContentIssue(version);
        if (contentIssue) throw new Error(`CONTRIBUTION_REVIEW_INVALID_CONTENT:${contentIssue}`);
        const relationIssue = await contributionRelationIssue(tx, metadata);
        if (relationIssue) throw new Error(`CONTRIBUTION_REVIEW_INVALID_RELATION:${relationIssue}`);
        const reviewedAt = new Date().toISOString();
        const review = {
          authority: 'NEXEDU_EDITORIAL' as const,
          reviewerId: adminId,
          reviewedAt,
          contentHash: creatorContributionContentHash(version),
          note: parsed.data.note,
          relationDecisions: parsed.data.relationDecisions,
        };
        const reviewIssue = contributionReviewIssue(version, review);
        if (reviewIssue) throw new Error(`CONTRIBUTION_REVIEW_INVALID_REVIEW:${reviewIssue}`);
        const updated = await tx.goalLearningPackVersion.updateMany({
          where: { id: version.id, status: 'DRAFT', updatedAt: new Date(parsed.data.expectedUpdatedAt) },
          data: {
            internalReview: review as Prisma.InputJsonValue,
            lifecycleEvents: appendLifecycleEvent(version.lifecycleEvents, {
              action: 'EDITORIAL_REVIEWED', actorId: adminId, actorRole: 'ADMIN', reason: parsed.data.note,
              contentHash: review.contentHash, occurredAt: reviewedAt,
            }) as Prisma.InputJsonValue,
          },
        });
        if (updated.count !== 1) throw new Error('CONTRIBUTION_REVIEW_CONFLICT');
        return tx.goalLearningPackVersion.findUniqueOrThrow({ where: { id: version.id } });
      });
      if (!result) return fail(res, trace, 404, 'Contribution draft not found');
      return ok(res, trace, { id: result.id, updatedAt: result.updatedAt, internalReview: result.internalReview }, 'Editorial review saved for this exact contribution revision');
    } catch (error) {
      if (error instanceof Error && error.message === 'CONTRIBUTION_REVIEW_NOT_DRAFT') return fail(res, trace, 409, 'Only a contribution draft can be reviewed');
      if (error instanceof Error && error.message === 'CONTRIBUTION_REVIEW_SELF_REVIEW') return fail(res, trace, 403, 'An Admin cannot editorially review their own contribution');
      if (error instanceof Error && error.message === 'CONTRIBUTION_REVIEW_CONFLICT') return fail(res, trace, 409, 'Contribution draft changed during review; reload the exact revision');
      if (error instanceof Error && error.message.startsWith('CONTRIBUTION_REVIEW_INVALID_CONTENT:')) return fail(res, trace, 400, error.message.slice('CONTRIBUTION_REVIEW_INVALID_CONTENT:'.length));
      if (error instanceof Error && error.message.startsWith('CONTRIBUTION_REVIEW_INVALID_RELATION:')) return fail(res, trace, 400, error.message.slice('CONTRIBUTION_REVIEW_INVALID_RELATION:'.length));
      if (error instanceof Error && error.message.startsWith('CONTRIBUTION_REVIEW_INVALID_REVIEW:')) return fail(res, trace, 400, error.message.slice('CONTRIBUTION_REVIEW_INVALID_REVIEW:'.length));
      return handlePrismaError(error, res, trace, 'reviewContributionDraft');
    }
  }

  @Post('api/admin/foundation-pack-versions/:versionId/withdraw')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async withdrawAdminFoundationVersion(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.withdrawPackVersion(req, res, true);
  }

  @Post('api/creator/goal-pack-versions/:versionId/withdraw')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async withdrawCreatorPackVersion(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.withdrawPackVersion(req, res, false);
  }

  private async withdrawPackVersion(req: Request, res: Response, foundationOnly: boolean): Promise<Response> {
    const trace = traceId(req);
    const parsed = lifecycleCommandSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Withdrawal reason không hợp lệ');
    const adminId = actorId(req);
    if (canonicalRole(role(req)) === 'creator') {
      const eligibility = await checkCreatorMutationEligibility(adminId, role(req), trace);
      if (!eligibility.allowed) return fail(res, trace, eligibility.statusCode, eligibility.message);
    }
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        await lockGoalPackByVersionId(tx, req.params.versionId);
        const version = await tx.goalLearningPackVersion.findUnique({ where: { id: req.params.versionId }, include: { pack: true } });
        if (!version || version.pack.isFoundation !== foundationOnly) return { kind: 'NOT_FOUND' as const };
        if (role(req) !== 'ADMIN' && version.pack.ownerId !== adminId) return { kind: 'FORBIDDEN' as const };
        const priorCommand = records(version.lifecycleEvents).find((event) => event.commandId === parsed.data.commandId);
        if (priorCommand) {
          if (priorCommand.action === 'WITHDRAWN' && priorCommand.reason === parsed.data.reason
            && priorCommand.actorId === adminId && priorCommand.actorRole === role(req)
            && priorCommand.expectedUpdatedAt === parsed.data.expectedUpdatedAt) {
            return {
              kind: 'REPLAY' as const,
              data: { id: version.id, status: 'WITHDRAWN' as const, replacementVersionId: version.replacementVersionId, withdrawalReason: version.withdrawalReason },
            };
          }
          return { kind: 'COMMAND_CONFLICT' as const };
        }
        if (!['PUBLISHED', 'RETIRED'].includes(version.status)) return { kind: 'STATE_CONFLICT' as const };
        const replacement = version.replacementVersionId
          ? await tx.goalLearningPackVersion.findFirst({ where: { id: version.replacementVersionId, packId: version.packId }, select: { id: true } })
          : null;
        const event = { action: 'WITHDRAWN', commandId: parsed.data.commandId, actorId: adminId, actorRole: role(req), expectedUpdatedAt: parsed.data.expectedUpdatedAt, reason: parsed.data.reason, replacementVersionId: replacement?.id ?? null, occurredAt: new Date().toISOString() };
        const updated = await tx.goalLearningPackVersion.updateMany({
          where: { id: version.id, status: version.status, updatedAt: new Date(parsed.data.expectedUpdatedAt) },
          data: { status: 'WITHDRAWN', withdrawalReason: parsed.data.reason, replacementVersionId: replacement?.id ?? null, lifecycleEvents: appendLifecycleEvent(version.lifecycleEvents, event) as Prisma.InputJsonValue },
        });
        if (updated.count !== 1) return { kind: 'VERSION_CONFLICT' as const };
        return {
          kind: 'WITHDRAWN' as const,
          data: { id: version.id, status: 'WITHDRAWN' as const, replacementVersionId: replacement?.id ?? null, withdrawalReason: parsed.data.reason },
        };
      });
      if (result.kind === 'NOT_FOUND') return fail(res, trace, 404, 'Pack version not found');
      if (result.kind === 'FORBIDDEN') return fail(res, trace, 403, 'Only the contribution owner or Admin can withdraw this version');
      if (result.kind === 'COMMAND_CONFLICT') return fail(res, trace, 409, 'Command ID already used for another change');
      if (result.kind === 'STATE_CONFLICT') return fail(res, trace, 409, 'Only a published or retired version can be withdrawn');
      if (result.kind === 'VERSION_CONFLICT') return fail(res, trace, 409, 'Version changed in another tab; reload before withdrawal');
      if (result.kind === 'REPLAY') return ok(res, trace, result.data, 'Withdrawal already recorded');
      return ok(res, trace, result.data, 'Pack version withdrawn');
    } catch (error) {
      return handlePrismaError(error, res, trace, 'withdrawAdminFoundationVersion');
    }
  }

  @Post('api/admin/foundation-pack-versions/:versionId/restore')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async restoreAdminFoundationVersion(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.restorePackVersion(req, res, true);
  }

  @Post('api/creator/goal-pack-versions/:versionId/restore')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async restoreCreatorPackVersion(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.restorePackVersion(req, res, false);
  }

  private async restorePackVersion(req: Request, res: Response, foundationOnly: boolean): Promise<Response> {
    const trace = traceId(req);
    const parsed = lifecycleCommandSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Restore reason không hợp lệ');
    const adminId = actorId(req);
    if (canonicalRole(role(req)) === 'creator') {
      const eligibility = await checkCreatorMutationEligibility(adminId, role(req), trace);
      if (!eligibility.allowed) return fail(res, trace, eligibility.statusCode, eligibility.message);
    }
    try {
      const draft = await this.prisma.$transaction(async (tx) => {
        await lockGoalPackByVersionId(tx, req.params.versionId);
        const source = await tx.goalLearningPackVersion.findUnique({ where: { id: req.params.versionId }, include: { pack: true, units: { orderBy: { order: 'asc' } } } });
        if (!source || source.pack.isFoundation !== foundationOnly) throw new Error('FOUNDATION_VERSION_NOT_FOUND');
        if (role(req) !== 'ADMIN' && source.pack.ownerId !== adminId) throw new Error('CONTRIBUTION_LIFECYCLE_FORBIDDEN');
        const priorCommand = records(source.lifecycleEvents).find((event) => event.commandId === parsed.data.commandId);
        if (priorCommand) {
          if (priorCommand.action !== 'RESTORE_DRAFT_CREATED' || priorCommand.reason !== parsed.data.reason
            || priorCommand.actorId !== adminId || priorCommand.actorRole !== role(req)
            || priorCommand.expectedUpdatedAt !== parsed.data.expectedUpdatedAt
            || typeof priorCommand.createdVersionId !== 'string') throw new Error('FOUNDATION_VERSION_COMMAND_CONFLICT');
          const priorDraft = await tx.goalLearningPackVersion.findFirst({ where: { id: priorCommand.createdVersionId, packId: source.packId } });
          if (!priorDraft) throw new Error('FOUNDATION_VERSION_COMMAND_CONFLICT');
          return priorDraft;
        }
        if (!['WITHDRAWN', 'RETIRED'].includes(source.status)) throw new Error('FOUNDATION_VERSION_NOT_RESTORABLE');
        if (source.updatedAt.getTime() !== new Date(parsed.data.expectedUpdatedAt).getTime()) throw new Error('FOUNDATION_VERSION_CONFLICT');
        assertAdminCreatorMaintenanceAllowed(role(req), adminId, source.pack.ownerId, source.pack.isFoundation, PLATFORM_CONTRIBUTION_AUTHOR.id, source.contributionMetadata, undefined);
        if (!foundationOnly && !parseCreatorContributionMetadata(source.contributionMetadata)) throw new Error('CONTRIBUTION_RESTORE_METADATA_INVALID');
        const latest = await tx.goalLearningPackVersion.findFirst({ where: { packId: source.packId }, orderBy: { version: 'desc' }, select: { version: true } });
        const draftId = crypto.randomUUID();
        const event = { action: 'RESTORE_DRAFT_CREATED', commandId: parsed.data.commandId, createdVersionId: draftId, actorId: adminId, actorRole: role(req), expectedUpdatedAt: parsed.data.expectedUpdatedAt, reason: parsed.data.reason, sourceVersionId: source.id, occurredAt: new Date().toISOString() };
        const claimed = await tx.goalLearningPackVersion.updateMany({
          where: { id: source.id, status: source.status, updatedAt: new Date(parsed.data.expectedUpdatedAt) },
          data: { lifecycleEvents: appendLifecycleEvent(source.lifecycleEvents, event) as Prisma.InputJsonValue },
        });
        if (claimed.count !== 1) throw new Error('FOUNDATION_VERSION_CONFLICT');
        return tx.goalLearningPackVersion.create({
          data: {
            id: draftId,
            packId: source.packId,
            version: (latest?.version ?? source.version) + 1,
            goalId: source.goalId,
            title: source.title,
            description: source.description,
            targetClaims: persistedJsonInput(source.targetClaims),
            requirements: persistedJsonInput(source.requirements),
            prerequisites: persistedJsonInput(source.prerequisites),
            sourceReferences: persistedJsonInput(source.sourceReferences),
            changeSummary: `Restored from v${source.version}: ${parsed.data.reason}`,
            internalReview: {},
            lifecycleEvents: [event],
            ownerId: source.ownerId,
            ...(!foundationOnly ? { contributionMetadata: persistedJsonInput(source.contributionMetadata) } : {}),
            units: { create: source.units.map(persistedFoundationUnitDraftData) },
          },
        });
      });
      return created(res, trace, { id: draft.id, packId: draft.packId, version: draft.version, updatedAt: draft.updatedAt, status: draft.status }, 'Restore copied to a new draft; review and publish it to serve');
    } catch (error) {
      if (error instanceof Error && error.message === 'CONTRIBUTION_LIFECYCLE_FORBIDDEN') return fail(res, trace, 403, 'Only the contribution owner or Admin can restore this version');
      if (error instanceof Error && error.message === 'CONTRIBUTION_MAINTENANCE_CONSENT_REQUIRED') return fail(res, trace, 403, 'Creator has not authorized Admin maintenance for this content');
      if (error instanceof Error && error.message === 'CONTRIBUTION_RESTORE_METADATA_INVALID') return fail(res, trace, 409, 'Legacy contribution needs verified authorship and rights before a maintenance draft can be restored');
      if (error instanceof Error && error.message === 'FOUNDATION_VERSION_NOT_FOUND') return fail(res, trace, 404, 'Pack version not found');
      if (error instanceof Error && error.message === 'FOUNDATION_VERSION_NOT_RESTORABLE') return fail(res, trace, 409, 'Only withdrawn or retired versions can be restored');
      if (error instanceof Error && error.message === 'FOUNDATION_VERSION_COMMAND_CONFLICT') return fail(res, trace, 409, 'Command ID đã được dùng cho một thay đổi khác');
      if (error instanceof Error && error.message === 'FOUNDATION_VERSION_CONFLICT') return fail(res, trace, 409, 'Version changed in another tab; reload before restoring');
      return handlePrismaError(error, res, trace, 'restoreAdminFoundationVersion');
    }
  }

  @Get('api/admin/foundation-packs/:key/export')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async exportAdminFoundationPack(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const pack = await this.prisma.goalLearningPack.findUnique({
        where: { key: req.params.key },
        include: { versions: { orderBy: { version: 'asc' }, include: { units: { orderBy: { order: 'asc' } } } } },
      });
      if (!pack || !pack.isFoundation) return fail(res, trace, 404, 'Foundation pack not found');
      return ok(res, trace, {
        exportVersion: 1,
        exportedAt: new Date().toISOString(),
        pack: {
          id: pack.id,
          key: pack.key,
          title: pack.title,
          description: pack.description,
          isFoundation: true,
          ownerId: pack.ownerId,
          versions: pack.versions.map((version) => ({
            id: version.id,
            packId: version.packId,
            version: version.version,
            status: version.status,
            goalId: version.goalId,
            title: version.title,
            description: version.description,
            targetClaims: version.targetClaims,
            requirements: version.requirements,
            prerequisites: version.prerequisites,
            sourceReferences: version.sourceReferences,
            changeSummary: version.changeSummary,
            internalReview: version.internalReview,
            lifecycleEvents: version.lifecycleEvents,
            replacementVersionId: version.replacementVersionId,
            withdrawalReason: version.withdrawalReason,
            ownerId: version.ownerId,
            publishedAt: version.publishedAt,
            createdAt: version.createdAt,
            updatedAt: version.updatedAt,
            units: version.units,
          })),
        },
      }, 'Foundation history export created');
    } catch (error) {
      return handlePrismaError(error, res, trace, 'exportAdminFoundationPack');
    }
  }

  @Post('api/goal-pack-versions/:versionId/publish')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async publishPack(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsedCommand = publishCommandSchema.safeParse(req.body);
    if (!parsedCommand.success) return fail(res, trace, 400, 'Publish command không hợp lệ');
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.versionId },
        include: {
          pack: true,
          units: {
            orderBy: { order: 'asc' },
            include: {
              course: { select: { id: true, status: true } },
              courseVersion: { select: { id: true, courseId: true, status: true, completionPolicy: true } },
              lessonVersion: { select: { stableLessonKey: true, sectionVersion: { select: { courseVersionId: true } } } },
            },
          },
        },
      });
      if (!version) return fail(res, trace, 404, 'Goal pack version not found');
      if (version.status !== 'DRAFT') return fail(res, trace, 409, 'Only draft goal pack versions can be published');
      if (role(req) !== 'ADMIN' && version.pack.ownerId !== actorId(req)) return fail(res, trace, 403, 'Creator chỉ được publish pack của mình');
      if (canonicalRole(role(req)) === 'creator') {
        const eligibility = await checkCreatorMutationEligibility(actorId(req), role(req), trace);
        if (!eligibility.allowed) return fail(res, trace, eligibility.statusCode, eligibility.message);
      }
      const expectedUpdatedAt = parsedCommand.data?.expectedUpdatedAt;
      if (!expectedUpdatedAt || version.updatedAt.getTime() !== new Date(expectedUpdatedAt).getTime()) {
        return fail(res, trace, 409, 'Draft đã đổi hoặc thiếu revision; tải lại trước khi publish');
      }
      if (!version.pack.isFoundation) {
        const contentIssue = contributionContentIssue(version);
        if (contentIssue) return fail(res, trace, 400, contentIssue);
        const reviewIssue = contributionReviewIssue(version, version.internalReview);
        if (reviewIssue) return fail(res, trace, 409, reviewIssue);
      }
      if (version.pack.isFoundation) {
        if (role(req) !== 'ADMIN') return fail(res, trace, 403, 'NexEdu Foundation chỉ được publish bởi Admin');
        if (!parsedCommand.data?.expectedUpdatedAt || version.updatedAt.getTime() !== new Date(parsedCommand.data.expectedUpdatedAt).getTime()) return fail(res, trace, 409, 'Foundation draft đã đổi; tải lại và review revision hiện tại');
        const review = version.internalReview && typeof version.internalReview === 'object' && !Array.isArray(version.internalReview)
          ? version.internalReview as Record<string, unknown>
          : {};
        if (review.authority !== 'NEXEDU_INTERNAL' || review.contentHash !== foundationContentHash(version)) return fail(res, trace, 409, 'Foundation draft cần internal review còn khớp chính xác nội dung trước khi publish');
        if (version.units.some((unit) => !unit.workedExample || records(unit.practiceItems).length === 0)) return fail(res, trace, 400, 'Mỗi Foundation unit cần worked example và deterministic practice');
        const references = [...records(version.sourceReferences), ...version.units.flatMap((unit) => records(unit.sourceReferences))];
        if (references.some((reference) => !reference.useBasis || reference.useBasis === 'UNKNOWN' || typeof reference.attribution !== 'string' || !reference.attribution.trim())) {
          return fail(res, trace, 400, 'Foundation source cần use basis và attribution rõ trước khi publish');
        }
      }
      if (version.units.length === 0) return fail(res, trace, 400, 'Goal pack phải có ít nhất một learning unit');
      const unitKeys = new Set(version.units.map((unit) => unit.key));
      if (version.units.some((unit) => strings(unit.prerequisiteKeys).some((key) => !unitKeys.has(key)))) return fail(res, trace, 400, 'Prerequisite tham chiếu learning unit không tồn tại');
      if (hasPrerequisiteCycle(version.units)) return fail(res, trace, 400, 'Learning unit prerequisite chứa cycle');
      const requirements = Array.isArray(version.requirements) ? version.requirements : [];
      const readinessError = validateGoalPackReadiness({ targetClaims: version.targetClaims, requirements, units: version.units });
      if (readinessError) return fail(res, trace, 400, readinessError);
      const outcomeBlockers = validateGoalPackOutcomeContract(requirements, version.units);
      if (outcomeBlockers.length > 0) return failWithBlockers(res, trace, outcomeBlockers);
      if (version.units.some((unit) => {
        const hasCourseReference = Boolean(unit.courseId || unit.courseVersionId || unit.lessonVersionId);
        if (!hasCourseReference) return false;
        return !unit.courseId || !unit.courseVersionId || unit.courseVersion?.status !== 'PUBLISHED'
          || unit.courseVersion.courseId !== unit.courseId || unit.course?.status !== 'PUBLISHED'
          || (unit.lessonVersionId && unit.lessonVersion?.sectionVersion?.courseVersionId !== unit.courseVersionId);
      })) return fail(res, trace, 400, 'Course-linked learning units must pin a published course and matching version');
      const producerReadiness = buildGoalPackProducerReferences(requirements, version.units, version.goalId);
      if (producerReadiness.blockers.length > 0) return fail(res, trace, 400, producerReadiness.blockers.map((blocker) => `${blocker.source}: ${blocker.reason}`).join('; '));
      const producer = producerReadiness.producer;
      const hasProducerReferences = producer.objective.length + producer.practical.length + producer.retrieval.length > 0;
      if (hasProducerReferences) {
        const producerResult = await fetchGoalPackProducerPreflight(producer, trace);
        if (!producerResult.available) return fail(res, trace, 503, 'Producer readiness service unavailable; pack remains DRAFT');
        if (producerResult.blockers.length > 0) {
          return failWithBlockers(res, trace, producerResult.blockers.map((blocker) => ({
            source: 'PRODUCER' as const,
            referenceId: blocker.referenceId,
            code: `${blocker.source}_PRODUCER_NOT_READY`,
            reason: blocker.reason,
          })));
        }
      }
      const snapshotHash = version.pack.isFoundation ? foundationContentHash(version) : creatorContributionContentHash(version);
      const relationVersionIds = parseCreatorContributionMetadata(version.contributionMetadata)?.relations.flatMap((relation) => relation.foundationPackVersionId ? [relation.foundationPackVersionId] : []) ?? [];
      const published = await this.prisma.$transaction(async (tx) => {
        await lockGoalPacksByVersionIds(tx, [version.id, ...relationVersionIds]);
        const current = await tx.goalLearningPackVersion.findUnique({
          where: { id: version.id },
          include: { pack: true, units: { orderBy: { order: 'asc' } } },
        });
        if (!current || current.status !== 'DRAFT' || current.updatedAt.getTime() !== new Date(expectedUpdatedAt).getTime()
          || current.packId !== version.packId || current.pack.isFoundation !== version.pack.isFoundation
          || current.pack.ownerId !== version.pack.ownerId) throw new Error('PUBLISH_CONFLICT');
        const currentHash = current.pack.isFoundation ? foundationContentHash(current) : creatorContributionContentHash(current);
        if (currentHash !== snapshotHash) throw new Error('PUBLISH_CONFLICT');
        if (current.pack.isFoundation) {
          const review = current.internalReview as Record<string, unknown> | null;
          if (review?.authority !== 'NEXEDU_INTERNAL' || review.contentHash !== currentHash) throw new Error('PUBLISH_REVIEW_CONFLICT');
        } else {
          const contentIssue = contributionContentIssue(current);
          if (contentIssue) throw new Error(`PUBLISH_CONTENT:${contentIssue}`);
          const reviewIssue = contributionReviewIssue(current, current.internalReview);
          if (reviewIssue) throw new Error('PUBLISH_REVIEW_CONFLICT');
          const relationIssue = await contributionRelationIssue(tx, parseCreatorContributionMetadata(current.contributionMetadata)!);
          if (relationIssue) throw new Error(`PUBLISH_CONTENT:${relationIssue}`);
        }
        const publishedAt = new Date();
        await tx.goalLearningPack.update({ where: { id: version.packId }, data: { updatedAt: publishedAt } });
        const priorPublished = await tx.goalLearningPackVersion.findMany({ where: { packId: version.packId, status: 'PUBLISHED', id: { not: version.id } } });
        const currentClaimed = await tx.goalLearningPackVersion.updateMany({
          where: { id: version.id, status: 'DRAFT', updatedAt: new Date(expectedUpdatedAt) },
          data: {
            status: 'PUBLISHED',
            publishedAt,
            lifecycleEvents: appendLifecycleEvent(current.lifecycleEvents, { action: 'PUBLISHED', actorId: actorId(req), actorRole: role(req), reason: current.changeSummary ?? 'Exact reviewed version published', contentHash: currentHash, occurredAt: publishedAt.toISOString() }) as Prisma.InputJsonValue,
          },
        });
        const claimed = currentClaimed;
        if (claimed.count !== 1) throw new Error('PUBLISH_CONFLICT');
        for (const previous of priorPublished) {
          await tx.goalLearningPackVersion.update({
            where: { id: previous.id },
            data: {
              status: 'RETIRED',
                replacementVersionId: version.id,
                withdrawalReason: null,
                lifecycleEvents: appendLifecycleEvent(previous.lifecycleEvents, { action: 'REPLACED', actorId: actorId(req), actorRole: role(req), reason: version.changeSummary ?? 'New version published', replacementVersionId: version.id, occurredAt: publishedAt.toISOString() }) as Prisma.InputJsonValue,
            },
          });
        }
        return tx.goalLearningPackVersion.findUniqueOrThrow({ where: { id: version.id } });
      });
      return ok(res, trace, { id: published.id, version: published.version, status: published.status, publishedAt: published.publishedAt }, 'Goal pack version published');
    } catch (error) {
      if (error instanceof Error && error.message === 'PUBLISH_CONFLICT') return fail(res, trace, 409, 'Goal pack publish đã được xử lý bởi request khác');
      if (error instanceof Error && error.message === 'PUBLISH_REVIEW_CONFLICT') return fail(res, trace, 409, 'Exact revision editorial review is missing or stale');
      if (error instanceof Error && error.message.startsWith('PUBLISH_CONTENT:')) return fail(res, trace, 400, error.message.slice('PUBLISH_CONTENT:'.length));
      return handlePrismaError(error, res, trace, 'publishGoalPack');
    }
  }

  @Get('api/public/goal-packs')
  async listPublicPacks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const goalId = typeof req.query.goalId === 'string' ? req.query.goalId : undefined;
      const versions = await this.prisma.goalLearningPackVersion.findMany({
        where: { status: 'PUBLISHED', ...(goalId ? { goalId } : {}) },
        orderBy: [{ publishedAt: 'desc' }, { version: 'desc' }],
        take: 50,
        include: { pack: true, units: { orderBy: { order: 'asc' } } },
      });
      return ok(res, trace, versions.filter((version) => !isDevelopmentOnlyGoalPack(version)).map((version) => {
        const targetClaims = strings(version.targetClaims);
        return { versionId: version.id, isFoundation: version.pack.isFoundation, coverage: getFoundationCoverage(version.pack.key, version.version, version.pack.isFoundation), key: version.pack.key, title: version.title, description: version.description, goalId: version.goalId, version: version.version, publishedAt: version.publishedAt, targetClaims, outcomes: publicOutcomeLabels(version.requirements, targetClaims), prerequisites: strings(version.prerequisites), contributionMetadata: parseCreatorContributionMetadata(version.contributionMetadata), contributionReview: validatedPublicContributionEditorialReview(version), units: version.units.map(publicGoalPackUnitSummary) };
      }));
    } catch (error) {
      return handlePrismaError(error, res, trace, 'listPublicGoalPacks');
    }
  }

  @Get('api/public/goal-packs/:key')
  async getPublicPack(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const versionQuery = req.query?.versionId;
    if (versionQuery !== undefined && (typeof versionQuery !== 'string' || !z.string().regex(/^[A-Za-z0-9:_-]{1,160}$/).safeParse(versionQuery).success)) return fail(res, trace, 400, 'Invalid exact pack version');
    if (isDevelopmentOnlyGoalPackKey(req.params.key)) return fail(res, trace, 404, 'Published goal pack not found');
    const versionId = typeof versionQuery === 'string' ? versionQuery : undefined;
    try {
      const version = await this.prisma.goalLearningPackVersion.findFirst({
        where: {
          status: versionId ? { in: ['PUBLISHED', 'RETIRED'] } : 'PUBLISHED',
          ...(versionId ? { id: versionId } : {}),
          pack: { key: req.params.key },
        },
        orderBy: { version: 'desc' },
        include: { pack: true, units: { orderBy: { order: 'asc' } } },
      });
      if (!version) {
        const withdrawn = versionId ? await this.prisma.goalLearningPackVersion.findFirst({
          where: { status: 'WITHDRAWN', id: versionId, pack: { key: req.params.key } },
          orderBy: { version: 'desc' },
          include: { pack: true },
        }) : null;
        if (withdrawn) return ok(res, trace, {
          status: 'WITHDRAWN',
          versionId: withdrawn.id,
          key: withdrawn.pack.key,
          title: withdrawn.title,
          description: null,
          goalId: withdrawn.goalId,
          version: withdrawn.version,
          publishedAt: withdrawn.publishedAt,
          targetClaims: [],
          outcomes: [],
          notice: withdrawn.withdrawalReason ?? 'Nội dung này đã được NexEdu rút khỏi phục vụ.',
          replacementVersionId: withdrawn.replacementVersionId,
          contributionMetadata: parseCreatorContributionMetadata(withdrawn.contributionMetadata),
          prerequisites: [],
          units: [],
        });
        return fail(res, trace, 404, 'Published goal pack not found');
      }
      const targetClaims = strings(version.targetClaims);
      return ok(res, trace, { versionId: version.id, isFoundation: version.pack.isFoundation, coverage: getFoundationCoverage(version.pack.key, version.version, version.pack.isFoundation), key: version.pack.key, title: version.title, description: version.description, goalId: version.goalId, version: version.version, status: version.status, publishedAt: version.publishedAt, targetClaims, outcomes: publicOutcomeLabels(version.requirements, targetClaims), prerequisites: strings(version.prerequisites), contributionMetadata: parseCreatorContributionMetadata(version.contributionMetadata), contributionReview: validatedPublicContributionEditorialReview(version), units: version.units.map(publicGoalPackUnitSummary) });
    } catch (error) {
      return handlePrismaError(error, res, trace, 'getPublicGoalPack');
    }
  }

  @Get('api/public/learning-units/:unitId')
  async getPublicLearningUnit(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const unit = await this.prisma.learningUnit.findFirst({
        where: { id: req.params.unitId, packVersion: { status: { in: ['PUBLISHED', 'RETIRED', 'WITHDRAWN'] } } },
        include: { packVersion: { include: { pack: true, units: { orderBy: { order: 'asc' } } } } },
      });
      if (!unit) return fail(res, trace, 404, 'Public learning unit not found');
      if (isDevelopmentOnlyGoalPack({ pack: unit.packVersion.pack })) return fail(res, trace, 404, 'Public learning unit not found');
      const continuityNotice = await packContinuityNotice(this.prisma, { packVersion: unit.packVersion, key: unit.key });
      if (unit.packVersion.status === 'WITHDRAWN') return ok(res, trace, {
        kind: 'CONTINUITY_NOTICE',
        id: unit.id,
        packVersionId: unit.packVersionId,
        key: unit.key,
        title: unit.title,
        pack: {
          key: unit.packVersion.pack.key, title: unit.packVersion.title, version: unit.packVersion.version,
          isFoundation: unit.packVersion.pack.isFoundation,
          contributionMetadata: parseCreatorContributionMetadata(unit.packVersion.contributionMetadata),
        },
        continuityNotice: continuityNotice!,
      }, 'NexEdu has withdrawn this learning pack version');
      if (unit.courseId) return fail(res, trace, 403, 'Bạn cần đăng nhập và ghi danh course để mở learning unit này');
      return ok(res, trace, {
        kind: 'LEARNING_UNIT',
        id: unit.id, key: unit.key, title: unit.title, order: unit.order, conceptKey: unit.conceptKey, summary: unit.summary,
        mentalModel: unit.mentalModel, examples: unit.examples, counterexamples: unit.counterexamples, misconceptions: unit.misconceptions,
        tradeoffs: unit.tradeoffs, verificationCues: unit.verificationCues, prerequisiteKeys: strings(unit.prerequisiteKeys),
        workedExample: unit.workedExample,
        practiceItems: publicPracticeItems(unit.practiceItems),
        studyGuide: unit.studyGuide ?? null,
        outcomes: publicUnitOutcomeLabels(unit.packVersion.requirements, unit.key, strings(unit.packVersion.targetClaims)),
        sourceReferences: publicSourceReferences(unit.sourceReferences),
        freshnessAt: unit.freshnessAt, estimatedMinutes: unit.estimatedMinutes, courseId: null, courseVersionId: null, lessonVersionId: null, packVersionId: unit.packVersionId,
        pack: { id: unit.packVersion.id, isFoundation: unit.packVersion.pack.isFoundation, coverage: getFoundationCoverage(unit.packVersion.pack.key, unit.packVersion.version, unit.packVersion.pack.isFoundation), key: unit.packVersion.pack.key, title: unit.packVersion.title, version: unit.packVersion.version, goalId: unit.packVersion.goalId, targetClaims: strings(unit.packVersion.targetClaims), contributionMetadata: parseCreatorContributionMetadata(unit.packVersion.contributionMetadata), contributionReview: validatedPublicContributionEditorialReview(unit.packVersion) },
        continuityNotice,
        courseVersion: null,
      });
    } catch (error) {
      return handlePrismaError(error, res, trace, 'getPublicLearningUnit');
    }
  }

  @Post('api/public/learning-units/:unitId/practice/:itemKey/answer')
  async gradePublicFoundationPractice(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = foundationPracticeAnswerSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Practice answer không hợp lệ');
    try {
      const unit = await this.prisma.learningUnit.findFirst({
        where: { id: req.params.unitId, courseId: null, packVersion: { status: { in: ['PUBLISHED', 'RETIRED'] }, pack: { isFoundation: true } } },
        include: { packVersion: { include: { pack: true } } },
      });
      if (!unit) return fail(res, trace, 404, 'Free Foundation practice not found');
      if (isDevelopmentOnlyGoalPack({ pack: unit.packVersion.pack })) return fail(res, trace, 404, 'Free Foundation practice not found');
      const item = records(unit.practiceItems).find((candidate) => candidate.key === req.params.itemKey);
      if (!item) return fail(res, trace, 404, 'Practice item not found in this available version');
      const result = gradeFoundationPracticeAnswer(item as unknown as FoundationPracticeItem, parsed.data.answer);
      return ok(res, trace, { ...result, packVersionId: unit.packVersionId, unitId: unit.id, unitKey: unit.key, practiceKey: String(item.key) }, 'Deterministic practice feedback');
    } catch (error) {
      return handlePrismaError(error, res, trace, 'gradePublicFoundationPractice');
    }
  }

  @Get('api/goal-packs')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listPublishedPacks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const goalId = typeof req.query.goalId === 'string' ? req.query.goalId : undefined;
    try {
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
      const versions = await this.prisma.goalLearningPackVersion.findMany({
        where: { status: 'PUBLISHED', ...(goalId ? { goalId } : {}) },
        orderBy: [{ publishedAt: 'desc' }, { version: 'desc' }],
        take: limit,
        include: { pack: true, units: { orderBy: { order: 'asc' } } },
      });
      return ok(res, trace, versions.filter((version) => !isDevelopmentOnlyGoalPack(version)).map((version) => ({
        versionId: version.id, isFoundation: version.pack.isFoundation, coverage: getFoundationCoverage(version.pack.key, version.version, version.pack.isFoundation),
        key: version.pack.key,
        title: version.title,
        description: version.description,
        goalId: version.goalId,
        version: version.version,
        publishedAt: version.publishedAt,
        targetClaims: strings(version.targetClaims),
        requirements: version.requirements,
        prerequisites: strings(version.prerequisites),
        contributionMetadata: parseCreatorContributionMetadata(version.contributionMetadata),
        contributionReview: validatedPublicContributionEditorialReview(version),
        units: version.units.map((unit) => ({
          id: unit.id,
          key: unit.key,
          title: unit.title,
          order: unit.order,
          conceptKey: unit.conceptKey,
          summary: unit.summary,
          estimatedMinutes: unit.estimatedMinutes,
          courseId: unit.courseId,
        })),
      })));
    } catch (error) {
      return handlePrismaError(error, res, trace, 'listPublishedGoalPacks');
    }
  }

  @Get('api/goal-packs/:key')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getPublishedPack(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const versionQuery = req.query?.versionId;
    if (versionQuery !== undefined && (typeof versionQuery !== 'string' || !z.string().regex(/^[A-Za-z0-9:_-]{1,160}$/).safeParse(versionQuery).success)) return fail(res, trace, 400, 'Invalid exact pack version');
    const versionId = typeof versionQuery === 'string' ? versionQuery : undefined;
    try {
      const version = await this.prisma.goalLearningPackVersion.findFirst({
        where: { status: versionId ? { in: ['PUBLISHED', 'RETIRED'] } : 'PUBLISHED', ...(versionId ? { id: versionId } : {}), pack: { key: req.params.key } },
        orderBy: { version: 'desc' },
        include: { pack: true, units: { orderBy: { order: 'asc' } } },
      });
      if (!version) {
        const withdrawn = versionId ? await this.prisma.goalLearningPackVersion.findFirst({
          where: { id: versionId, status: 'WITHDRAWN', pack: { key: req.params.key } }, include: { pack: true },
        }) : null;
        if (withdrawn) return ok(res, trace, {
          versionId: withdrawn.id, key: withdrawn.pack.key, title: withdrawn.title, description: null,
          goalId: withdrawn.goalId, version: withdrawn.version, status: 'WITHDRAWN', publishedAt: withdrawn.publishedAt,
          targetClaims: [], outcomes: [], prerequisites: [], units: [],
          contributionMetadata: parseCreatorContributionMetadata(withdrawn.contributionMetadata),
          notice: withdrawn.withdrawalReason ?? 'Nội dung đã được NexEdu rút khỏi phục vụ.',
          replacementVersionId: withdrawn.replacementVersionId,
        });
        return fail(res, trace, 404, 'Available exact goal pack version not found');
      }
      const userId = actorId(req);
      const units = await Promise.all(version.units.map(async (unit) => {
        let access: 'AVAILABLE' | 'ENROLLMENT_REQUIRED' | 'UNAVAILABLE';
        if (!unit.courseId) access = 'AVAILABLE';
        else if (!unit.courseVersionId) access = 'UNAVAILABLE';
        else {
          const enrollmentAccess = await getEnrollmentAccess(userId, unit.courseId, unit.courseVersionId, trace);
          access = enrollmentAccess === 'ALLOWED' ? 'AVAILABLE' : enrollmentAccess === 'DENIED' ? 'ENROLLMENT_REQUIRED' : 'UNAVAILABLE';
        }
        return {
          id: unit.id,
          key: unit.key,
          title: unit.title,
          order: unit.order,
          conceptKey: unit.conceptKey,
          summary: unit.summary,
          estimatedMinutes: unit.estimatedMinutes,
          courseId: unit.courseId,
          courseVersionId: unit.courseVersionId,
          prerequisiteKeys: strings(unit.prerequisiteKeys),
          access,
        };
      }));
      const targetClaims = strings(version.targetClaims);
      return ok(res, trace, { versionId: version.id, isFoundation: version.pack.isFoundation, coverage: getFoundationCoverage(version.pack.key, version.version, version.pack.isFoundation), key: version.pack.key, title: version.title, description: version.description, goalId: version.goalId, version: version.version, status: version.status, publishedAt: version.publishedAt, targetClaims, outcomes: publicOutcomeLabels(version.requirements, targetClaims), prerequisites: strings(version.prerequisites), contributionMetadata: parseCreatorContributionMetadata(version.contributionMetadata), contributionReview: validatedPublicContributionEditorialReview(version), units });
    } catch (error) {
      return handlePrismaError(error, res, trace, 'getPublishedGoalPack');
    }
  }

  @Get('api/learning-units/:unitId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getLearningUnit(@Req() req: Request, @Res() res: Response): Promise<Response> {
      const trace = traceId(req);
    try {
      const unit = await this.prisma.learningUnit.findFirst({
        // A pinned learner may finish a retired pack version. Retired units
        // stay hidden from discovery; entitlement is still checked below so
        // they are not made public by this compatibility path.
        where: { id: req.params.unitId, packVersion: { status: { in: ['PUBLISHED', 'RETIRED', 'WITHDRAWN'] } } },
        include: { packVersion: { include: { pack: true, units: { orderBy: { order: 'asc' } } } }, courseVersion: { select: { id: true, courseId: true, versionNumber: true, status: true, title: true } } },
      });
      if (!unit) return fail(res, trace, 404, 'Available learning unit not found');
      const continuityNotice = await packContinuityNotice(this.prisma, { packVersion: unit.packVersion, key: unit.key });
      if (unit.packVersion.status === 'WITHDRAWN') return ok(res, trace, {
        kind: 'CONTINUITY_NOTICE',
        id: unit.id,
        packVersionId: unit.packVersionId,
        key: unit.key,
        title: unit.title,
        pack: {
          key: unit.packVersion.pack.key, title: unit.packVersion.title, version: unit.packVersion.version,
          isFoundation: unit.packVersion.pack.isFoundation,
          contributionMetadata: parseCreatorContributionMetadata(unit.packVersion.contributionMetadata),
        },
        continuityNotice: continuityNotice!,
      }, 'NexEdu has withdrawn this learning pack version');
      const userId = actorId(req);
      if (unit.courseId) {
        if (!unit.courseVersionId) return fail(res, trace, 409, 'Learning unit thiếu pinned course version');
        const access = await getEnrollmentAccess(userId, unit.courseId, unit.courseVersionId, trace);
        if (access === 'UNAVAILABLE') return fail(res, trace, 503, 'Enrollment authorization is unavailable');
        if (access !== 'ALLOWED') return fail(res, trace, 403, 'Bạn cần ghi danh đúng phiên bản course để mở learning unit này');
      }
      return ok(res, trace, {
        kind: 'LEARNING_UNIT',
        id: unit.id,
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
        prerequisiteKeys: strings(unit.prerequisiteKeys),
        assessmentBlueprint: unit.assessmentBlueprint,
        workedExample: unit.workedExample,
        practiceItems: publicPracticeItems(unit.practiceItems),
        studyGuide: unit.studyGuide ?? null,
        sourceReferences: publicSourceReferences(unit.sourceReferences),
        freshnessAt: unit.freshnessAt,
        estimatedMinutes: unit.estimatedMinutes,
        courseId: unit.courseId,
        courseVersionId: unit.courseVersionId,
        lessonVersionId: unit.lessonVersionId,
        packVersionId: unit.packVersionId,
        pack: {
          id: unit.packVersion.id,
          isFoundation: unit.packVersion.pack.isFoundation,
          key: unit.packVersion.pack.key,
          coverage: getFoundationCoverage(unit.packVersion.pack.key, unit.packVersion.version, unit.packVersion.pack.isFoundation),
          title: unit.packVersion.title,
          version: unit.packVersion.version,
          goalId: unit.packVersion.goalId,
          targetClaims: strings(unit.packVersion.targetClaims),
          requirements: unit.packVersion.requirements,
          contributionMetadata: parseCreatorContributionMetadata(unit.packVersion.contributionMetadata),
          contributionReview: validatedPublicContributionEditorialReview(unit.packVersion),
        },
        continuityNotice,
        courseVersion: unit.courseVersion,
      });
    } catch (error) {
      return handlePrismaError(error, res, trace, 'getLearningUnit');
    }
  }
}
