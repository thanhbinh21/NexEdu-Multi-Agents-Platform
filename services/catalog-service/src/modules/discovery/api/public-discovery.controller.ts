import crypto from 'node:crypto';
import { Controller, Get, Req, Res } from '@nestjs/common';
import { z } from 'zod';
import type { ApiResponse, PublicDiscoveryPage } from '@lms/types';
import type { Request, Response } from '../../../common/http.js';
import { handlePrismaError } from '../../../lib/prisma-errors.js';
import { PublicDiscoveryService } from '../application/public-discovery.service.js';
import { PublicDiscoveryV2Service } from '../application/public-discovery-v2.service.js';

const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(160),
  kind: z.enum(['COURSE', 'PACK', 'UNIT', 'CREATOR']).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

const taxonomyKeySchema = z.string().trim().min(1).max(80).regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const searchV2QuerySchema = z.object({
  q: z.string().trim().max(160).default(''),
  kind: z.enum(['PATH', 'COURSE', 'PACK', 'UNIT', 'CREATOR', 'TECHNOLOGY']).optional(),
  mode: z.enum(['KNOWLEDGE', 'INTERVIEW']).optional(),
  topicKey: taxonomyKeySchema.optional(),
  roleKey: taxonomyKeySchema.optional(),
  technology: z.string().trim().max(80).optional(),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
  price: z.enum(['FREE', 'PAID']).optional(),
  availability: z.enum(['SUPPORTED', 'EXPLORATION']).optional(),
  prerequisite: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict().superRefine((query, context) => {
  if (query.topicKey && query.roleKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['roleKey'], message: 'Topic and role filters cannot be combined' });
  if (query.mode === 'KNOWLEDGE' && query.roleKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['roleKey'], message: 'Knowledge paths cannot use an interview role filter' });
  if (query.mode === 'INTERVIEW' && query.topicKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['topicKey'], message: 'Interview paths use a role filter' });
});

@Controller()
export class PublicDiscoveryController {
  constructor(private readonly discovery: PublicDiscoveryService, private readonly discoveryV2?: PublicDiscoveryV2Service) {}

  @Get('api/public/discovery/v2')
  async searchV2(@Req() req: Request, @Res() res: Response) {
    const trace = typeof req.headers['x-trace-id'] === 'string' ? req.headers['x-trace-id'] : crypto.randomUUID();
    const parsed = searchV2QuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ success: false, code: 400, message: 'Bộ lọc khám phá không hợp lệ.', data: null, trace_id: trace });
    try {
      const { q, ...filters } = parsed.data;
      const data = await this.discoveryV2!.search({ ...filters, query: q, traceId: trace });
      return res.status(200).json({ success: true, code: 200, message: 'Kết quả khám phá', data, trace_id: trace });
    } catch (error) { return handlePrismaError(error, res, trace, 'publicDiscoveryV2'); }
  }

  @Get('api/public/discovery')
  async search(@Req() req: Request, @Res() res: Response) {
    const traceId = typeof req.headers['x-trace-id'] === 'string'
      ? req.headers['x-trace-id']
      : Array.isArray(req.headers['x-trace-id']) ? req.headers['x-trace-id'][0] ?? '' : '';
    const trace = traceId || crypto.randomUUID();
    const parsed = searchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      const badRequest: ApiResponse<null> = {
        success: false,
        code: 400,
        message: parsed.error.issues[0]?.message ?? 'Invalid public discovery query',
        data: null,
        trace_id: trace,
      };
      return res.status(400).json(badRequest);
    }

    try {
      const data = await this.discovery.search({
        query: parsed.data.q,
        kind: parsed.data.kind,
        page: parsed.data.page,
        limit: parsed.data.limit,
        traceId: trace,
      });
      const response: ApiResponse<PublicDiscoveryPage> = {
        success: true,
        code: 200,
        message: 'Public discovery results',
        data,
        trace_id: trace,
      };
      return res.status(200).json(response);
    } catch (error) {
      return handlePrismaError(error, res, trace, 'publicDiscovery');
    }
  }
}
