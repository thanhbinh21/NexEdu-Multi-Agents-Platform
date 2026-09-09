import crypto from 'node:crypto';
import { Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import type { Request, Response } from '../common/http.js';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service.js';
import { fetchWithTimeout } from '../lib/http.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { fetchCreatorEligibility } from '../lib/auth-client.js';

const LEARNING_SERVICE_URL = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');
const INTERNAL_SERVICE_SECRET = process.env.INTERNAL_SERVICE_SECRET || '';

const sourceReferenceSchema = z.object({
  title: z.string().trim().min(2).max(240),
  uri: z.string().url().max(2000),
  version: z.string().trim().min(1).max(120),
  reviewedAt: z.string().datetime(),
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
    claims: z.array(z.string().trim().min(2).max(4000)).min(1),
    rubric: z.array(z.object({
      criterion: z.string().trim().min(2).max(240),
      evidence: z.string().trim().min(2).max(2000),
    })).min(1).max(20),
  }),
  sourceReferences: z.array(sourceReferenceSchema).min(1).max(20),
  freshnessAt: z.string().datetime(),
  estimatedMinutes: z.number().int().min(1).max(1440).default(15),
  courseId: z.string().uuid(),
  courseVersionId: z.string().trim().min(1).max(160),
  lessonVersionId: z.string().trim().min(1).max(160).nullable().optional(),
});

const requirementSchema = z.object({
  claimKey: z.string().trim().regex(/^[a-z0-9][a-z0-9._:-]{1,119}$/),
  description: z.string().trim().min(3).max(4000),
  conceptKeys: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  skillKeys: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  unitKeys: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  criteria: z.array(z.object({
    key: z.string().trim().regex(/^[a-z0-9][a-z0-9._:-]{1,119}$/),
    source: z.enum(['OBJECTIVE', 'PRACTICAL', 'RETRIEVAL']),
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
});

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

async function isEnrolled(userId: string, courseId: string, trace: string): Promise<boolean> {
  if (!userId) return false;
  try {
    const response = await fetchWithTimeout(
      `${LEARNING_SERVICE_URL}/internal/enrollment/check?userId=${encodeURIComponent(userId)}&courseId=${encodeURIComponent(courseId)}`,
      {
        method: 'GET',
        headers: {
          'x-internal-call': 'course-service',
          'x-internal-secret': INTERNAL_SERVICE_SECRET,
          'x-trace-id': trace,
        },
      },
    );
    if (!response.ok) return false;
    const payload = (await response.json()) as { success?: boolean; data?: { enrolled?: boolean } };
    return payload.success === true && payload.data?.enrolled === true;
  } catch {
    return false;
  }
}

@Controller()
export class GoalPackController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('api/goal-packs')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async createPack(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = createPackSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Invalid goal pack');
    const input = parsed.data;
    const ownerId = actorId(req);
    if (!ownerId) return fail(res, trace, 401, 'Authentication required');
    // A Creator may prepare drafts before approval, but publishing eligibility
    // is checked at the publish boundary. Legacy INSTRUCTOR tokens remain
    // readable during migration and are not reclassified here.
    if (new Set(input.units.map((unit) => unit.key)).size !== input.units.length) return fail(res, trace, 400, 'Learning unit key phải unique trong pack version');
    if (new Set(input.units.map((unit) => unit.order)).size !== input.units.length) return fail(res, trace, 400, 'Learning unit order phải unique trong pack version');
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.goalLearningPack.findUnique({ where: { key: input.key }, select: { id: true, ownerId: true } });
        if (existing && existing.ownerId !== ownerId && role(req) !== 'ADMIN') throw new Error('PACK_OWNER_MISMATCH');
        const pack = existing
          ? await tx.goalLearningPack.update({ where: { id: existing.id }, data: { title: input.title, description: input.description } })
          : await tx.goalLearningPack.create({ data: { key: input.key, title: input.title, description: input.description, ownerId } });
        const latest = await tx.goalLearningPackVersion.findFirst({ where: { packId: pack.id }, orderBy: { version: 'desc' }, select: { version: true } });
        const version = input.version ?? (latest?.version ?? 0) + 1;
        if (latest && version <= latest.version) throw new Error('PACK_VERSION_NOT_INCREMENTAL');
        const refs = await tx.courseVersion.findMany({ where: { id: { in: input.units.map((unit) => unit.courseVersionId) } }, select: { id: true, courseId: true } });
        if (refs.length !== new Set(input.units.map((unit) => unit.courseVersionId)).size) throw new Error('COURSE_VERSION_NOT_FOUND');
        if (input.units.some((unit) => refs.find((ref) => ref.id === unit.courseVersionId)?.courseId !== unit.courseId)) throw new Error('COURSE_VERSION_MISMATCH');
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
            ownerId,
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
                sourceReferences: unit.sourceReferences,
                freshnessAt: new Date(unit.freshnessAt),
                estimatedMinutes: unit.estimatedMinutes,
                courseId: unit.courseId,
                courseVersionId: unit.courseVersionId,
                lessonVersionId: unit.lessonVersionId,
              })),
            },
          },
          include: { units: { orderBy: { order: 'asc' } } },
        });
        return { pack, packVersion };
      });
      return created(res, trace, { id: result.pack.id, versionId: result.packVersion.id, version: result.packVersion.version }, 'Goal pack draft created');
    } catch (error) {
      if (error instanceof Error && error.message === 'PACK_OWNER_MISMATCH') return fail(res, trace, 403, 'Instructor chỉ được chỉnh sửa pack của mình');
      if (error instanceof Error && error.message === 'PACK_VERSION_NOT_INCREMENTAL') return fail(res, trace, 409, 'Pack version phải tăng dần');
      if (error instanceof Error && error.message === 'COURSE_VERSION_NOT_FOUND') return fail(res, trace, 400, 'Learning unit tham chiếu course version không tồn tại');
      if (error instanceof Error && error.message === 'COURSE_VERSION_MISMATCH') return fail(res, trace, 400, 'Course version không thuộc course được tham chiếu');
      return handlePrismaError(error, res, trace, 'createGoalPack');
    }
  }

  @Get('api/admin/goal-packs')
  @UseGuards(AuthGuard, RoleGuard)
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
        versions: pack.versions.map((version) => ({ id: version.id, version: version.version, goalId: version.goalId, status: version.status, publishedAt: version.publishedAt, unitCount: version._count.units })),
      })));
    } catch (error) {
      return handlePrismaError(error, res, trace, 'listAdminGoalPacks');
    }
  }

  @Post('api/goal-pack-versions/:versionId/publish')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async publishPack(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const version = await this.prisma.goalLearningPackVersion.findUnique({
        where: { id: req.params.versionId },
        include: { pack: true, units: { orderBy: { order: 'asc' }, include: { course: { select: { id: true, status: true } }, courseVersion: { select: { id: true, courseId: true, status: true } } } } },
      });
      if (!version) return fail(res, trace, 404, 'Goal pack version not found');
      if (version.status !== 'DRAFT') return fail(res, trace, 409, 'Only draft goal pack versions can be published');
      if (role(req) !== 'ADMIN' && version.pack.ownerId !== actorId(req)) return fail(res, trace, 403, 'Creator chỉ được publish pack của mình');
      if (role(req) === 'CREATOR') {
        const eligibility = await fetchCreatorEligibility(actorId(req), trace);
        if (!eligibility?.eligible) return fail(res, trace, 403, 'Creator cần được duyệt hồ sơ trước khi publish nội dung');
      }
      if (version.units.length === 0) return fail(res, trace, 400, 'Goal pack phải có ít nhất một learning unit');
      const unitKeys = new Set(version.units.map((unit) => unit.key));
      if (version.units.some((unit) => strings(unit.prerequisiteKeys).some((key) => !unitKeys.has(key)))) return fail(res, trace, 400, 'Prerequisite tham chiếu learning unit không tồn tại');
      if (hasPrerequisiteCycle(version.units)) return fail(res, trace, 400, 'Learning unit prerequisite chứa cycle');
      const claims = new Set(version.units.flatMap((unit) => strings((unit.assessmentBlueprint as { claims?: unknown[] })?.claims)));
      if (strings(version.targetClaims).some((claim) => !claims.has(claim))) return fail(res, trace, 400, 'Mỗi target claim phải có assessment/rubric blueprint');
      const requirements = Array.isArray(version.requirements) ? version.requirements : [];
      if (requirements.length > 0) {
        const requirementKeys = requirements.map((item) => typeof item === 'object' && item !== null && typeof (item as { claimKey?: unknown }).claimKey === 'string' ? (item as { claimKey: string }).claimKey : '');
        if (new Set(requirementKeys).size !== requirementKeys.length || requirementKeys.some((key) => !key)) return fail(res, trace, 400, 'Structured requirement claimKey phải unique và hợp lệ');
        if (requirements.some((item) => {
          if (!item || typeof item !== 'object') return true;
          const value = item as { unitKeys?: unknown; criteria?: unknown };
          if (!Array.isArray(value.unitKeys) || value.unitKeys.some((key) => !unitKeys.has(key)) || !Array.isArray(value.criteria) || value.criteria.length === 0) return true;
          return value.criteria.some((criterion) => {
            if (!criterion || typeof criterion !== 'object') return true;
            const entry = criterion as { source?: unknown; itemKeys?: unknown; rubricKeys?: unknown; retrievalItemIds?: unknown };
            const refs = entry.source === 'OBJECTIVE' ? entry.itemKeys : entry.source === 'PRACTICAL' ? entry.rubricKeys : entry.retrievalItemIds;
            return !Array.isArray(refs) || refs.length === 0 || refs.some((ref) => typeof ref !== 'string' || !ref.trim());
          });
        })) return fail(res, trace, 400, 'Structured requirement phải pin unit và criterion tồn tại');
      }
      if (version.units.some((unit) => !unit.courseId || !unit.courseVersionId || unit.courseVersion?.status !== 'PUBLISHED' || unit.courseVersion.courseId !== unit.courseId || unit.course?.status !== 'PUBLISHED')) return fail(res, trace, 400, 'Published pack phải pin tới course và course version đã publish');
      if (version.units.some((unit) => !Array.isArray(unit.sourceReferences) || unit.sourceReferences.length === 0 || (unit.sourceReferences as Array<{ version?: unknown }>).some((ref) => typeof ref.version !== 'string' || !ref.version.trim()))) return fail(res, trace, 400, 'Mỗi learning unit phải có source reference có version');
      const published = await this.prisma.$transaction(async (tx) => {
        await tx.goalLearningPackVersion.updateMany({ where: { packId: version.packId, status: 'PUBLISHED' }, data: { status: 'RETIRED' } });
        return tx.goalLearningPackVersion.update({ where: { id: version.id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
      });
      return ok(res, trace, { id: published.id, version: published.version, status: published.status, publishedAt: published.publishedAt }, 'Goal pack version published');
    } catch (error) {
      return handlePrismaError(error, res, trace, 'publishGoalPack');
    }
  }

  @Get('api/goal-packs')
  @UseGuards(AuthGuard)
  async listPublishedPacks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const goalId = typeof req.query.goalId === 'string' ? req.query.goalId : undefined;
    try {
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
      const versions = await this.prisma.goalLearningPackVersion.findMany({
        where: { status: 'PUBLISHED', ...(goalId ? { goalId } : {}) },
        orderBy: [{ publishedAt: 'desc' }, { version: 'desc' }],
        take: limit,
        include: { pack: true, units: { orderBy: { order: 'asc' }, select: { id: true, key: true, title: true, order: true, conceptKey: true, summary: true, estimatedMinutes: true, courseId: true } } },
      });
      return ok(res, trace, versions.map((version) => ({
        versionId: version.id,
        key: version.pack.key,
        title: version.title,
        description: version.description,
        goalId: version.goalId,
        version: version.version,
        publishedAt: version.publishedAt,
        targetClaims: strings(version.targetClaims),
        requirements: version.requirements,
        prerequisites: strings(version.prerequisites),
        units: version.units,
      })));
    } catch (error) {
      return handlePrismaError(error, res, trace, 'listPublishedGoalPacks');
    }
  }

  @Get('api/goal-packs/:key')
  @UseGuards(AuthGuard)
  async getPublishedPack(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const version = await this.prisma.goalLearningPackVersion.findFirst({
        where: { status: 'PUBLISHED', pack: { key: req.params.key } },
        orderBy: { version: 'desc' },
        include: { pack: true, units: { orderBy: { order: 'asc' }, select: { id: true, key: true, title: true, order: true, conceptKey: true, summary: true, estimatedMinutes: true, courseId: true } } },
      });
      if (!version) return fail(res, trace, 404, 'Published goal pack not found');
      return ok(res, trace, { versionId: version.id, key: version.pack.key, title: version.title, description: version.description, goalId: version.goalId, version: version.version, publishedAt: version.publishedAt, targetClaims: strings(version.targetClaims), requirements: version.requirements, prerequisites: strings(version.prerequisites), units: version.units });
    } catch (error) {
      return handlePrismaError(error, res, trace, 'getPublishedGoalPack');
    }
  }

  @Get('api/learning-units/:unitId')
  @UseGuards(AuthGuard)
  async getLearningUnit(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const unit = await this.prisma.learningUnit.findFirst({
        where: { id: req.params.unitId, packVersion: { status: 'PUBLISHED' } },
        include: { packVersion: { include: { pack: true } }, courseVersion: { select: { id: true, courseId: true, versionNumber: true, status: true, title: true } } },
      });
      if (!unit) return fail(res, trace, 404, 'Published learning unit not found');
      const userId = actorId(req);
      if (unit.courseId && !(await isEnrolled(userId, unit.courseId, trace))) return fail(res, trace, 403, 'Bạn cần ghi danh course để mở learning unit này');
      return ok(res, trace, {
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
        sourceReferences: unit.sourceReferences,
        freshnessAt: unit.freshnessAt,
        estimatedMinutes: unit.estimatedMinutes,
        courseId: unit.courseId,
        courseVersionId: unit.courseVersionId,
        lessonVersionId: unit.lessonVersionId,
        packVersionId: unit.packVersionId,
        pack: {
          id: unit.packVersion.id,
          key: unit.packVersion.pack.key,
          title: unit.packVersion.title,
          version: unit.packVersion.version,
          goalId: unit.packVersion.goalId,
          targetClaims: strings(unit.packVersion.targetClaims),
          requirements: unit.packVersion.requirements,
        },
        courseVersion: unit.courseVersion,
      });
    } catch (error) {
      return handlePrismaError(error, res, trace, 'getLearningUnit');
    }
  }
}
