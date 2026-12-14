import crypto from 'node:crypto';
import { Controller, Get, Req, Res } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import type { Response, Request } from '../../common/http.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { handlePrismaError } from '../../lib/prisma-errors.js';
import { cacheGet } from '@lms/cache';

@Controller()
export class CategoryController {
  constructor(private readonly prisma: PrismaService) {}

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
}
