import crypto from 'node:crypto';
import { Controller, Delete, Get, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import type { Response, Request } from '../common/http.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { cacheGet, cacheInvalidate, cacheInvalidatePattern } from '@lms/cache';
import { writeAuditLog } from '../lib/audit.js';
import { publishCourseCatalogEvent } from '../lib/course-catalog-events.js';
import { AuthGuard, RoleGuard, Roles } from '../common/guards/request.guards.js';

const createCategorySchema = z.object({
  name: z.string().min(2, 'Ten danh muc toi thieu 2 ky tu'),
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/, 'Slug chi chua chu thuong, so va dau gach ngang').optional(),
  order: z.number().int().min(0).default(0),
});

const updateCategorySchema = z.object({
  name: z.string().min(2, 'Ten danh muc toi thieu 2 ky tu').optional(),
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/, 'Slug chi chua chu thuong, so va dau gach ngang').optional(),
  order: z.number().int().min(0).optional(),
}).refine((value) => Boolean(value.name || value.slug || value.order !== undefined), {
  message: 'At least one field is required',
});

function normalizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function invalidateCategoryRelatedCaches(): Promise<void> {
  await Promise.all([
    cacheInvalidate('cache:categories:all'),
    cacheInvalidatePattern('cache:courses:list:*'),
  ]);
}

@Controller()
export class CategoryController {
  constructor(private readonly prisma: PrismaService) {}

  private async generateUniqueCategorySlug(name: string): Promise<string> {
    const base = normalizeSlug(name);
    const existing = await this.prisma.category.findMany({
      where: { slug: { startsWith: base } },
      select: { slug: true },
    });

    const existingSet = new Set(existing.map((item) => item.slug));
    if (!existingSet.has(base)) {
      return base;
    }

    let counter = 1;
    while (existingSet.has(`${base}-${counter}`)) {
      counter += 1;
    }
    return `${base}-${counter}`;
  }

  /** GET /api/categories */
  @Get('api/categories')
  async listCategories(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const categories = await cacheGet(
        'cache:categories:all',
        () => this.prisma.category.findMany({
          include: { _count: { select: { courses: { where: { status: 'PUBLISHED' } } } } },
          orderBy: { order: 'asc' },
        }),
        600,
      );

      const data = categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        order: c.order,
        courseCount: c._count.courses,
      }));

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Categories fetched',
        data,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listCategories');
    }
  }

  /** POST /api/admin/categories — admin only */
  @Post('api/admin/categories')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  async createCategory(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const validated = createCategorySchema.parse(req.body);

      const slugInput = validated.slug?.trim();
      const normalizedSlug = slugInput ? normalizeSlug(slugInput) : '';

      if (normalizedSlug) {
        const existedSlug = await this.prisma.category.findUnique({ where: { slug: normalizedSlug } });
        if (existedSlug) {
          const conflict: ApiResponse<null> = {
            success: false,
            code: 409,
            message: 'Slug da ton tai',
            data: null,
            trace_id: traceId,
          };
          return res.status(409).json(conflict);
        }
      }

      const category = await this.prisma.category.create({
        data: {
          name: validated.name,
          slug: normalizedSlug || (await this.generateUniqueCategorySlug(validated.name)),
          order: validated.order,
        },
      });

      await writeAuditLog({
        actorId: req.user?.userId || '',
        actorRole: 'ADMIN',
        action: 'CATEGORY_CREATED',
        resourceType: 'CATEGORY',
        resourceId: category.id,
        targetLabel: category.name,
        payload: category,
        traceId,
      });

      const response: ApiResponse<unknown> = {
        success: true,
        code: 201,
        message: 'Category created',
        data: category,
        trace_id: traceId,
      };
      // Danh muc thay doi anh huong sidebar + course list filter.
      await invalidateCategoryRelatedCaches();
      return res.status(201).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: err.errors[0].message,
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      return handlePrismaError(err, res, traceId, 'createCategory');
    }
  }

  /** PATCH /api/admin/categories/:id — admin only */
  @Patch('api/admin/categories/:id')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  async updateCategory(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const { id } = req.params;
      const validated = updateCategorySchema.parse(req.body);

      const existing = await this.prisma.category.findUnique({ where: { id } });
      if (!existing) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Category not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      const slugInput = validated.slug?.trim();
      const normalizedSlug = slugInput ? normalizeSlug(slugInput) : undefined;

      if (normalizedSlug && normalizedSlug !== existing.slug) {
        const conflict = await this.prisma.category.findUnique({ where: { slug: normalizedSlug } });
        if (conflict) {
          const response: ApiResponse<null> = {
            success: false,
            code: 409,
            message: 'Slug da ton tai',
            data: null,
            trace_id: traceId,
          };
          return res.status(409).json(response);
        }
      }

      const category = await this.prisma.category.update({
        where: { id },
        data: {
          ...(validated.name ? { name: validated.name } : {}),
          ...(normalizedSlug ? { slug: normalizedSlug } : {}),
          ...(validated.order !== undefined ? { order: validated.order } : {}),
        },
      });

      await writeAuditLog({
        actorId: req.user?.userId || '',
        actorRole: 'ADMIN',
        action: 'CATEGORY_UPDATED',
        resourceType: 'CATEGORY',
        resourceId: category.id,
        targetLabel: category.name,
        payload: { before: existing, after: category },
        traceId,
      });

      await invalidateCategoryRelatedCaches();
      if (category.name !== existing.name || category.slug !== existing.slug) {
        const affectedCourses = await this.prisma.course.findMany({
          where: { categoryId: id, status: 'PUBLISHED' },
          select: { id: true },
        });
        await Promise.all(
          affectedCourses.map((course) => publishCourseCatalogEvent(course.id, 'updated', traceId)),
        );
      }

      const response: ApiResponse<typeof category> = {
        success: true,
        code: 200,
        message: 'Category updated',
        data: category,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: err.errors[0].message,
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      return handlePrismaError(err, res, traceId, 'updateCategory');
    }
  }

  /** DELETE /api/admin/categories/:id — admin only */
  @Delete('api/admin/categories/:id')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  async deleteCategory(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const { id } = req.params;

      const existing = await this.prisma.category.findUnique({
        where: { id },
        include: { _count: { select: { courses: true } } },
      });

      if (!existing) {
        const response: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Category not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(response);
      }

      if (existing._count.courses > 0) {
        const response: ApiResponse<null> = {
          success: false,
          code: 409,
          message: 'Cannot delete category that still has courses',
          data: null,
          trace_id: traceId,
        };
        return res.status(409).json(response);
      }

      await this.prisma.category.delete({ where: { id } });

      await writeAuditLog({
        actorId: req.user?.userId || '',
        actorRole: 'ADMIN',
        action: 'CATEGORY_DELETED',
        resourceType: 'CATEGORY',
        resourceId: existing.id,
        targetLabel: existing.name,
        payload: existing,
        traceId,
      });

      await invalidateCategoryRelatedCaches();

      const response: ApiResponse<null> = {
        success: true,
        code: 200,
        message: 'Category deleted',
        data: null,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteCategory');
    }
  }

  /** POST /api/instructor/categories — instructor & admin */
  @Post('api/instructor/categories')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  async createInstructorCategory(@Req() req: Request, @Res() res: Response) {
    return this.createCategory(req, res);
  }
}
