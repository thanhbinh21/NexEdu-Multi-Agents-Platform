import { Controller, Get, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { validateRequiresDag, type ApiResponse, type SkillAssociationInput } from '@lms/types';
import type { Request, Response } from '../../../common/http.js';
import { AuthGuard, InternalGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';

const GOALS = ['FOUNDATION', 'INTERVIEW', 'TECHNOLOGY_UPDATE'] as const;
const pathItemSchema = z.object({
  courseId: z.string().uuid(),
  order: z.number().int().min(0),
  purpose: z.string().trim().max(500).optional(),
  skillKeys: z.array(z.string().min(1)).default([]),
  prerequisiteKeys: z.array(z.string().min(1)).default([]),
  outcomes: z.array(z.string().min(1)).default([]),
  evidenceMapping: z.array(z.string().min(1)).default([]),
});
const createPathSchema = z.object({
  key: z.string().trim().regex(/^[A-Z0-9_:-]{3,100}$/),
  goalId: z.enum(GOALS),
  topicKey: z.string().trim().min(1).max(100).optional(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
  items: z.array(pathItemSchema).min(1),
});
const mapSkillSchema = z.object({
  courseId: z.string().uuid(),
  skillKey: z.string().min(1),
  relationType: z.enum(['OUTCOME', 'PREREQUISITE']),
  level: z.string().max(50).optional(),
  evidenceTypes: z.array(z.string().min(1)).default([]),
});
const freshnessSchema = z.object({
  lessonId: z.string().uuid().nullable().optional(),
  technologyVersion: z.string().trim().max(80).optional(),
  lastReviewedAt: z.string().datetime().nullable().optional(),
  status: z.enum(['FRESH', 'STALE', 'NEEDS_REVIEW', 'UNKNOWN']),
  changeNote: z.string().trim().max(2000).optional(),
});
const versionedMapSkillSchema = z.object({
  courseId: z.string().uuid(),
  skillKey: z.string().trim().min(1).max(120),
  relationType: z.enum(['OUTCOME', 'PREREQUISITE']),
  level: z.number().int().min(0).max(4).optional(),
  evidenceTypes: z.array(z.string().trim().min(1)).default([]),
});
const frameworkSchema = z.object({
  key: z.string().trim().regex(/^[A-Z0-9_:-]{3,100}$/),
  name: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).optional(),
  version: z.number().int().min(1).optional(),
  skills: z.array(z.object({
    key: z.string().trim().regex(/^[A-Z0-9_:-]{2,120}$/),
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(2000).optional(),
    externalUri: z.string().url().max(2000).optional(),
    descriptors: z.array(z.object({
      level: z.number().int().min(0).max(4),
      label: z.string().trim().min(1).max(120),
      behavior: z.string().trim().min(5).max(4000),
    })).length(5),
  })).min(1),
  associations: z.array(z.object({
    fromSkillKey: z.string().trim().min(2).max(120),
    toSkillKey: z.string().trim().min(2).max(120),
    relationType: z.enum(['REQUIRES', 'IS_PART_OF', 'RELATED_TO', 'EQUIVALENT_TO']),
  })).default([]),
});
const pathVersionSchema = z.object({
  pathKey: z.string().trim().regex(/^[A-Z0-9_:-]{3,100}$/),
  frameworkVersionId: z.string().trim().min(1).max(160),
  version: z.number().int().min(1).optional(),
  goalId: z.enum(GOALS),
  topicKey: z.string().trim().min(1).max(100).optional(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).optional(),
  items: z.array(z.object({
    courseId: z.string().trim().min(1).max(160),
    courseVersionId: z.string().trim().min(1).max(160),
    order: z.number().int().min(0),
    purpose: z.string().trim().max(500).optional(),
    skillKeys: z.array(z.string().trim().min(1)).min(1),
    prerequisiteKeys: z.array(z.string().trim().min(1)).default([]),
    outcomes: z.array(z.string().trim().min(1)).default([]),
    evidenceMapping: z.array(z.string().trim().min(1)).default([]),
    estimatedMinutes: z.number().int().min(1).max(1440).default(30),
  })).min(1),
});

function traceId(req: Request): string {
  return (req.headers['x-trace-id'] as string) || '';
}

function jsonArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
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

function actorId(req: Request): string {
  return req.user?.userId || (req.headers['x-user-id'] as string) || '';
}

@Controller()
export class FoundationController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('api/skills')
  @UseGuards(AuthGuard)
  async listSkills(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const domains = await this.prisma.skillDomain.findMany({
        orderBy: { order: 'asc' },
        include: {
          skills: {
            orderBy: { order: 'asc' },
            include: { courseMappings: { select: { courseId: true, relationType: true, level: true, evidenceTypes: true } } },
          },
        },
      });
      return ok(res, trace, domains.map((domain) => ({
        key: domain.key,
        name: domain.name,
        description: domain.description,
        skills: domain.skills.map((skill) => ({
          key: skill.key,
          name: skill.name,
          description: skill.description,
          prerequisiteKeys: jsonArray(skill.prerequisiteKeys),
          courseMappings: skill.courseMappings,
        })),
      })));
    } catch {
      return fail(res, trace, 500, 'Không thể tải skill taxonomy');
    }
  }

  @Get('api/learning-paths')
  @UseGuards(AuthGuard)
  async listPaths(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const goalId = typeof req.query.goalId === 'string' ? req.query.goalId : undefined;
    const topicKey = typeof req.query.topicKey === 'string' ? req.query.topicKey : undefined;
    try {
      const paths = await this.prisma.learningPath.findMany({
        where: {
          status: 'PUBLISHED',
          ...(goalId ? { goalId } : {}),
          ...(topicKey ? { topicKey } : {}),
        },
        orderBy: [{ goalId: 'asc' }, { updatedAt: 'desc' }],
        include: {
          items: {
            orderBy: { order: 'asc' },
            include: {
              course: {
                select: {
                  id: true, title: true, slug: true, thumbnail: true, price: true, level: true,
                  totalLessons: true, totalDuration: true, status: true,
                  courseSkills: { include: { skill: { select: { key: true, name: true } } } },
                  freshnessRecords: { where: { lessonId: null }, orderBy: { updatedAt: 'desc' }, take: 1 },
                },
              },
            },
          },
        },
      });
      return ok(res, trace, paths.map((path) => ({
        id: path.id,
        key: path.key,
        goalId: path.goalId,
        topicKey: path.topicKey,
        title: path.title,
        description: path.description,
        version: path.version,
        items: path.items.map((item) => ({
          id: item.id,
          order: item.order,
          purpose: item.purpose,
          skillKeys: jsonArray(item.skillKeys),
          prerequisiteKeys: jsonArray(item.prerequisiteKeys),
          outcomes: jsonArray(item.outcomes),
          evidenceMapping: jsonArray(item.evidenceMapping),
          course: {
            ...item.course,
            price: item.course.price.toNumber(),
            skills: item.course.courseSkills.map((mapping) => ({ key: mapping.skill.key, relationType: mapping.relationType, level: mapping.level })),
            freshness: item.course.freshnessRecords[0] ?? null,
          },
        })),
      })));
    } catch {
      return fail(res, trace, 500, 'Không thể tải learning paths');
    }
  }

  @Post('api/learning-paths')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async createPath(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = createPathSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Path không hợp lệ');
    const input = parsed.data;
    const ownerId = actorId(req);
    try {
      const courses = await this.prisma.course.findMany({
        where: { id: { in: input.items.map((item) => item.courseId) } },
        select: { id: true, instructorId: true },
      });
      if (courses.length !== new Set(input.items.map((item) => item.courseId)).size) return fail(res, trace, 400, 'Path chứa course không tồn tại');
      const role = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      if (role !== 'ADMIN' && courses.some((course) => course.instructorId !== ownerId)) return fail(res, trace, 403, 'Instructor chỉ được compose course của mình');
      const skillKeys = [...new Set(input.items.flatMap((item) => [...item.skillKeys, ...item.prerequisiteKeys]))];
      const knownSkills = await this.prisma.skill.findMany({ where: { key: { in: skillKeys } }, select: { key: true } });
      if (knownSkills.length !== skillKeys.length) return fail(res, trace, 400, 'Path chứa skill chưa có trong taxonomy');
      const path = await this.prisma.learningPath.create({
        data: {
          key: input.key,
          goalId: input.goalId,
          topicKey: input.topicKey,
          title: input.title,
          description: input.description,
          status: input.status,
          ownerId,
          items: { create: input.items.map((item) => ({ ...item, skillKeys: item.skillKeys, prerequisiteKeys: item.prerequisiteKeys, outcomes: item.outcomes, evidenceMapping: item.evidenceMapping })) },
        },
        include: { items: { orderBy: { order: 'asc' } } },
      });
      return ok(res, trace, path, 'Learning path đã được lưu');
    } catch (error: any) {
      if (error?.code === 'P2002') return fail(res, trace, 409, 'Path key đã tồn tại');
      return fail(res, trace, 500, 'Không thể lưu learning path');
    }
  }

  @Post('api/skills/mappings')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async mapSkill(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = mapSkillSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Skill mapping không hợp lệ');
    const input = parsed.data;
    try {
      const [course, skill] = await Promise.all([
        this.prisma.course.findUnique({ where: { id: input.courseId }, select: { id: true, instructorId: true } }),
        this.prisma.skill.findUnique({ where: { key: input.skillKey }, select: { id: true, key: true } }),
      ]);
      if (!course || !skill) return fail(res, trace, 404, 'Course hoặc skill không tồn tại');
      const role = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      if (role !== 'ADMIN' && course.instructorId !== actorId(req)) return fail(res, trace, 403, 'Không có quyền map skill cho course này');
      const mapping = await this.prisma.courseSkill.upsert({
        where: { courseId_skillId_relationType: { courseId: course.id, skillId: skill.id, relationType: input.relationType } },
        update: { level: input.level, evidenceTypes: input.evidenceTypes },
        create: { courseId: course.id, skillId: skill.id, relationType: input.relationType, level: input.level, evidenceTypes: input.evidenceTypes },
      });
      return ok(res, trace, mapping, 'Skill mapping đã được lưu');
    } catch {
      return fail(res, trace, 500, 'Không thể lưu skill mapping');
    }
  }

  @Put('api/courses/:courseId/freshness')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async upsertFreshness(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = freshnessSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Freshness record không hợp lệ');
    const courseId = req.params.courseId;
    const input = parsed.data;
    try {
      const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { instructorId: true } });
      if (!course) return fail(res, trace, 404, 'Course không tồn tại');
      const role = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      if (role !== 'ADMIN' && course.instructorId !== actorId(req)) return fail(res, trace, 403, 'Không có quyền cập nhật freshness');
      const lessonId = input.lessonId ?? null;
      const existing = await this.prisma.contentFreshnessRecord.findFirst({ where: { courseId, lessonId } });
      const data = {
        courseId,
        lessonId,
        technologyVersion: input.technologyVersion,
        lastReviewedAt: input.lastReviewedAt ? new Date(input.lastReviewedAt) : null,
        ownerId: actorId(req),
        status: input.status,
        changeNote: input.changeNote,
      };
      const record = existing
        ? await this.prisma.contentFreshnessRecord.update({ where: { id: existing.id }, data })
        : await this.prisma.contentFreshnessRecord.create({ data });
      return ok(res, trace, record, 'Freshness metadata đã được lưu');
    } catch {
      return fail(res, trace, 500, 'Không thể lưu freshness metadata');
    }
  }

  @Post('api/skill-frameworks/:versionId/course-mappings')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async mapVersionedSkill(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = versionedMapSkillSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Invalid versioned skill mapping');
    try {
      const [frameworkVersion, course] = await Promise.all([
        this.prisma.skillFrameworkVersion.findUnique({ where: { id: req.params.versionId } }),
        this.prisma.course.findUnique({ where: { id: parsed.data.courseId }, select: { id: true, instructorId: true } }),
      ]);
      if (!frameworkVersion || frameworkVersion.status !== 'PUBLISHED' || !course) return fail(res, trace, 404, 'Published framework version or course not found');
      const requestRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      if (requestRole !== 'ADMIN' && course.instructorId !== actorId(req)) return fail(res, trace, 403, 'Instructor chỉ được map skill cho course của mình');
      const skill = await this.prisma.skillDefinition.findUnique({ where: { frameworkVersionId_key: { frameworkVersionId: frameworkVersion.id, key: parsed.data.skillKey } }, select: { id: true } });
      if (!skill) return fail(res, trace, 400, 'Skill is outside the framework version');
      const mapping = await this.prisma.courseSkillVersionMapping.upsert({
        where: { courseId_skillDefinitionId_relationType: { courseId: course.id, skillDefinitionId: skill.id, relationType: parsed.data.relationType } },
        update: { level: parsed.data.level, evidenceTypes: parsed.data.evidenceTypes },
        create: { courseId: course.id, skillDefinitionId: skill.id, relationType: parsed.data.relationType, level: parsed.data.level, evidenceTypes: parsed.data.evidenceTypes },
      });
      return ok(res, trace, mapping, 'Versioned skill mapping saved');
    } catch {
      return fail(res, trace, 500, 'Unable to save versioned skill mapping');
    }
  }

  @Get('api/skill-frameworks/current')
  @UseGuards(AuthGuard)
  async currentFramework(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const framework = await this.prisma.skillFrameworkVersion.findFirst({
        where: { status: 'PUBLISHED' },
        orderBy: [{ publishedAt: 'desc' }, { version: 'desc' }],
        include: { framework: true, skills: { orderBy: { order: 'asc' }, include: { descriptors: { orderBy: { level: 'asc' } } } }, associations: { include: { fromSkill: true, toSkill: true } } },
      });
      if (!framework) return ok(res, trace, null);
      return ok(res, trace, {
        id: framework.id,
        framework: { key: framework.framework.key, name: framework.framework.name, description: framework.framework.description },
        version: framework.version,
        status: framework.status,
        skills: framework.skills,
        associations: framework.associations.map((association) => ({
          fromSkillKey: association.fromSkill.key,
          toSkillKey: association.toSkill.key,
          relationType: association.relationType,
        })),
      });
    } catch {
      return fail(res, trace, 500, 'Unable to load skill framework');
    }
  }

  @Get('internal/skill-frameworks/current')
  @UseGuards(InternalGuard)
  async currentFrameworkInternal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const framework = await this.prisma.skillFrameworkVersion.findFirst({
        where: { status: 'PUBLISHED' },
        orderBy: [{ publishedAt: 'desc' }, { version: 'desc' }],
        select: { id: true, version: true, status: true, skills: { orderBy: { order: 'asc' }, select: { key: true } } },
      });
      return ok(res, trace, framework);
    } catch {
      return fail(res, trace, 500, 'Unable to load internal skill framework');
    }
  }

  @Get('api/learning-path-versions')
  @UseGuards(AuthGuard)
  async listPathVersions(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const goalId = typeof req.query.goalId === 'string' ? req.query.goalId : undefined;
    const topicKey = typeof req.query.topicKey === 'string' ? req.query.topicKey : undefined;
    try {
      const paths = await this.prisma.learningPathVersion.findMany({
        where: { status: 'PUBLISHED', ...(goalId ? { goalId } : {}), ...(topicKey ? { topicKey } : {}) },
        orderBy: [{ goalId: 'asc' }, { publishedAt: 'desc' }, { version: 'desc' }],
        include: {
          frameworkVersion: { select: { version: true } },
          items: { orderBy: { order: 'asc' }, include: { courseVersion: { select: { id: true, courseId: true, versionNumber: true, status: true, title: true } } } },
        },
      });
      return ok(res, trace, paths.map((path) => ({
        id: path.id,
        pathKey: path.pathKey,
        version: path.version,
        goalId: path.goalId,
        topicKey: path.topicKey,
        title: path.title,
        description: path.description,
        frameworkVersionId: path.frameworkVersionId,
        frameworkVersion: path.frameworkVersion.version,
        items: path.items,
      })));
    } catch {
      return fail(res, trace, 500, 'Unable to load published path versions');
    }
  }

  @Post('api/skill-frameworks')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async createFramework(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = frameworkSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Invalid skill framework');
    const input = parsed.data;
    const ownerId = actorId(req);
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const existingFramework = await tx.skillFramework.findUnique({ where: { key: input.key }, select: { id: true, ownerId: true } });
        if (existingFramework && existingFramework.ownerId !== ownerId && String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase() !== 'ADMIN') throw new Error('FRAMEWORK_OWNER_MISMATCH');
        const framework = await tx.skillFramework.upsert({
          where: { key: input.key },
          update: { name: input.name, description: input.description },
          create: { key: input.key, name: input.name, description: input.description, ownerId },
        });
        const latest = await tx.skillFrameworkVersion.findFirst({ where: { frameworkId: framework.id }, orderBy: { version: 'desc' }, select: { version: true } });
        const version = input.version ?? (latest?.version ?? 0) + 1;
        const frameworkVersion = await tx.skillFrameworkVersion.create({ data: { frameworkId: framework.id, version, ownerId, status: 'DRAFT' } });
        const skillIds = new Map<string, string>();
        for (const [order, skill] of input.skills.entries()) {
          const row = await tx.skillDefinition.create({ data: { frameworkVersionId: frameworkVersion.id, key: skill.key, name: skill.name, description: skill.description, externalUri: skill.externalUri, order } });
          skillIds.set(skill.key, row.id);
          await tx.skillLevelDescriptor.createMany({ data: skill.descriptors.map((descriptor) => ({ skillId: row.id, ...descriptor })) });
        }
        const knownKeys = new Set(skillIds.keys());
        if (input.associations.some((association) => !knownKeys.has(association.fromSkillKey) || !knownKeys.has(association.toSkillKey))) throw new Error('ASSOCIATION_SKILL_NOT_FOUND');
        await tx.skillAssociation.createMany({ data: input.associations.map((association) => ({ frameworkVersionId: frameworkVersion.id, fromSkillId: skillIds.get(association.fromSkillKey)!, toSkillId: skillIds.get(association.toSkillKey)!, relationType: association.relationType })) });
        return frameworkVersion;
      });
      return created(res, trace, result, 'Skill framework draft created');
    } catch (error) {
      if (error instanceof Error && error.message === 'ASSOCIATION_SKILL_NOT_FOUND') return fail(res, trace, 400, 'Association references an unknown skill');
      if (error instanceof Error && error.message === 'FRAMEWORK_OWNER_MISMATCH') return fail(res, trace, 403, 'Instructor chỉ được chỉnh sửa framework của mình');
      return fail(res, trace, 500, 'Unable to create skill framework');
    }
  }

  @Post('api/skill-frameworks/:versionId/publish')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async publishFramework(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const version = await this.prisma.skillFrameworkVersion.findUnique({ where: { id: req.params.versionId }, include: { framework: true, skills: { include: { descriptors: true } }, associations: { include: { fromSkill: true, toSkill: true } } } });
      if (!version) return fail(res, trace, 404, 'Skill framework version not found');
      if (version.status !== 'DRAFT') return fail(res, trace, 409, 'Only draft framework versions can be published');
      const requestRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      if (requestRole !== 'ADMIN' && version.framework.ownerId !== actorId(req)) return fail(res, trace, 403, 'Instructor chỉ được publish framework của mình');
      const associations: SkillAssociationInput[] = version.associations.map((association) => ({ fromSkillKey: association.fromSkill.key, toSkillKey: association.toSkill.key, relationType: association.relationType as SkillAssociationInput['relationType'] }));
      const dag = validateRequiresDag(associations);
      if (!dag.valid) return fail(res, trace, 400, `Skill graph contains a cycle: ${dag.cycle?.join(' -> ')}`);
      if (version.skills.length === 0 || version.skills.some((skill) => {
        const levels = new Set(skill.descriptors.map((descriptor) => descriptor.level));
        return levels.size !== 5 || ![0, 1, 2, 3, 4].every((level) => levels.has(level));
      })) return fail(res, trace, 400, 'Every published skill needs five behavioral level descriptors');
      const published = await this.prisma.skillFrameworkVersion.update({ where: { id: version.id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
      return ok(res, trace, published, 'Skill framework version published');
    } catch {
      return fail(res, trace, 500, 'Unable to publish skill framework');
    }
  }

  @Post('api/learning-path-versions')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async createPathVersion(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = pathVersionSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Invalid path version');
    const input = parsed.data;
    try {
      const framework = await this.prisma.skillFrameworkVersion.findUnique({ where: { id: input.frameworkVersionId }, select: { id: true, status: true } });
      if (!framework || framework.status !== 'PUBLISHED') return fail(res, trace, 400, 'Path must pin to a published framework version');
      const keys = [...new Set(input.items.flatMap((item) => [...item.skillKeys, ...item.prerequisiteKeys]))];
      const knownSkills = await this.prisma.skillDefinition.findMany({ where: { frameworkVersionId: framework.id, key: { in: keys } }, select: { key: true } });
      if (knownSkills.length !== keys.length) return fail(res, trace, 400, 'Path contains a skill outside the framework version');
      const requestedVersions = input.items.map((item) => item.courseVersionId);
      const courses = await this.prisma.course.findMany({ where: { id: { in: [...new Set(input.items.map((item) => item.courseId))] } }, select: { id: true, instructorId: true } });
      if (courses.length !== new Set(input.items.map((item) => item.courseId)).size) return fail(res, trace, 400, 'Path references an unknown course');
      const requestRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      if (requestRole !== 'ADMIN' && courses.some((course) => course.instructorId !== actorId(req))) return fail(res, trace, 403, 'Instructor chỉ được compose course của mình');
      if (requestedVersions.length > 0) {
        const courseVersions = await this.prisma.courseVersion.findMany({ where: { id: { in: requestedVersions } }, select: { id: true, courseId: true, status: true } });
        if (courseVersions.length !== new Set(requestedVersions).size || input.items.some((item) => item.courseVersionId && courseVersions.find((version) => version.id === item.courseVersionId)?.courseId !== item.courseId)) return fail(res, trace, 400, 'Path item course version does not belong to the referenced course');
      }
      const publishedCourseVersions = await this.prisma.courseVersion.count({ where: { id: { in: requestedVersions }, status: 'PUBLISHED' } });
      if (publishedCourseVersions !== new Set(requestedVersions).size) return fail(res, trace, 400, 'Path chỉ được tham chiếu course version đã publish');
      const latest = await this.prisma.learningPathVersion.findFirst({ where: { pathKey: input.pathKey }, orderBy: { version: 'desc' }, select: { version: true } });
      const path = await this.prisma.learningPathVersion.create({
        data: {
          pathKey: input.pathKey,
          frameworkVersionId: framework.id,
          version: input.version ?? (latest?.version ?? 0) + 1,
          goalId: input.goalId,
          topicKey: input.topicKey,
          title: input.title,
          description: input.description,
          ownerId: actorId(req),
          status: 'DRAFT',
          items: { create: input.items.map((item) => ({ ...item })) },
        },
        include: { items: { orderBy: { order: 'asc' } } },
      });
      return created(res, trace, path, 'Learning path version draft created');
    } catch {
      return fail(res, trace, 500, 'Unable to create learning path version');
    }
  }

  @Post('api/learning-path-versions/:versionId/publish')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async publishPathVersion(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const path = await this.prisma.learningPathVersion.findUnique({ where: { id: req.params.versionId }, include: { frameworkVersion: { include: { framework: true } }, items: { include: { courseVersion: { select: { id: true, courseId: true, status: true } } } } } });
      if (!path) return fail(res, trace, 404, 'Learning path version not found');
      if (path.status !== 'DRAFT') return fail(res, trace, 409, 'Only draft path versions can be published');
      if (path.items.length === 0) return fail(res, trace, 400, 'Published path needs at least one item');
      const requestRole = String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
      if (requestRole !== 'ADMIN' && path.ownerId !== actorId(req)) return fail(res, trace, 403, 'Instructor chỉ được publish path của mình');
      if (path.frameworkVersion.status !== 'PUBLISHED') return fail(res, trace, 400, 'Published path phải pin framework version đã publish');
      if (path.items.some((item) => !item.courseVersionId || item.courseVersion?.courseId !== item.courseId || item.courseVersion.status !== 'PUBLISHED')) return fail(res, trace, 400, 'Published path phải pin course version đã publish');
      const published = await this.prisma.learningPathVersion.update({ where: { id: path.id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
      return ok(res, trace, published, 'Learning path version published');
    } catch {
      return fail(res, trace, 500, 'Unable to publish learning path version');
    }
  }

  @Get('internal/learning-path-versions/:id/snapshot')
  @UseGuards(InternalGuard)
  async pathVersionSnapshot(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const path = await this.prisma.learningPathVersion.findUnique({ where: { id: req.params.id }, include: { frameworkVersion: true, items: { orderBy: { order: 'asc' }, include: { courseVersion: { select: { id: true, versionNumber: true, status: true, title: true } } } } } });
      if (!path) return fail(res, trace, 404, 'Learning path version not found');
      return ok(res, trace, { id: path.id, pathKey: path.pathKey, version: path.version, goalId: path.goalId, topicKey: path.topicKey, status: path.status, frameworkVersionId: path.frameworkVersionId, frameworkVersion: path.frameworkVersion.version, items: path.items });
    } catch {
      return fail(res, trace, 500, 'Unable to load learning path snapshot');
    }
  }

  @Post('internal/learning-foundation/validate')
  @UseGuards(InternalGuard)
  async validateLearningFoundation(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const payload = req.body as { frameworkVersionId?: string; pathVersionId?: string } | undefined;
    if (!payload?.frameworkVersionId && !payload?.pathVersionId) return fail(res, trace, 400, 'frameworkVersionId or pathVersionId is required');
    try {
      const [framework, path] = await Promise.all([
        payload.frameworkVersionId ? this.prisma.skillFrameworkVersion.findUnique({ where: { id: payload.frameworkVersionId }, include: { skills: true, associations: { include: { fromSkill: true, toSkill: true } } } }) : null,
        payload.pathVersionId ? this.prisma.learningPathVersion.findUnique({ where: { id: payload.pathVersionId }, include: { items: { include: { courseVersion: { select: { id: true, courseId: true, status: true } } } } } }) : null,
      ]);
      const graph = framework ? validateRequiresDag(framework.associations.map((association) => ({ fromSkillKey: association.fromSkill.key, toSkillKey: association.toSkill.key, relationType: association.relationType as SkillAssociationInput['relationType'] }))) : null;
      const pathValid = path ? path.status === 'PUBLISHED' && path.items.length > 0 && path.items.every((item) => item.courseVersionId && item.courseVersion?.courseId === item.courseId && item.courseVersion.status === 'PUBLISHED') : null;
      return ok(res, trace, { framework: framework ? { id: framework.id, status: framework.status, skillCount: framework.skills.length, graph } : null, path: path ? { id: path.id, status: path.status, itemCount: path.items.length, valid: pathValid } : null });
    } catch {
      return fail(res, trace, 500, 'Unable to validate learning foundation');
    }
  }
}
