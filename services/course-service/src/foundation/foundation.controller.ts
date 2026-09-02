import { Controller, Get, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import type { Request, Response } from '../common/http.js';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service.js';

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
  @Roles('INSTRUCTOR', 'ADMIN')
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
  @Roles('INSTRUCTOR', 'ADMIN')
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
  @Roles('INSTRUCTOR', 'ADMIN')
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
}
