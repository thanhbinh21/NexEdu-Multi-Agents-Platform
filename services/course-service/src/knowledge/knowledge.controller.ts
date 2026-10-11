import { Controller, Delete, Get, Param, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { expandKnowledgeGraph, type ApiResponse, type KnowledgeExpansionOptions } from '@lms/types';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import type { Request, Response } from '../common/http.js';
import { KnowledgeError, KnowledgeService } from './knowledge.service.js';

function actorId(req: Request): string {
  return req.user?.userId || (Array.isArray(req.headers['x-user-id']) ? req.headers['x-user-id'][0] : req.headers['x-user-id']) || '';
}

function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function ok<T>(res: Response, trace: string, data: T, message = 'OK'): Response {
  const body: ApiResponse<T> = { success: true, code: 200, message, data, trace_id: trace };
  return res.status(200).json(body);
}

function created<T>(res: Response, trace: string, data: T, message: string): Response {
  const body: ApiResponse<T> = { success: true, code: 201, message, data, trace_id: trace };
  return res.status(201).json(body);
}

function fail(res: Response, trace: string, status: number, code: string, message: string): Response {
  const body: ApiResponse<null> = { success: false, code: status, message: `${code}: ${message}`, data: null, trace_id: trace };
  return res.status(status).json(body);
}

function bodyRecord(body: unknown): Record<string, unknown> | null {
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? body as Record<string, unknown> : null;
}

function optionsFromQuery(query: Record<string, unknown>): KnowledgeExpansionOptions {
  let choices: Record<string, string> | undefined;
  if (typeof query.choices === 'string') {
    try {
      const parsed: unknown = JSON.parse(query.choices);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        && Object.entries(parsed).every(([key, value]) => key.length <= 240 && typeof value === 'string')) choices = parsed as Record<string, string>;
      else throw new Error('invalid choices');
    } catch { throw new KnowledgeError('INVALID_QUERY', 400, 'choices must be a JSON object of group keys to node IDs'); }
  }
  const includeOptional = query.includeOptional === 'true' ? true : query.includeOptional === 'false' || query.includeOptional === undefined ? false : undefined;
  if (includeOptional === undefined) throw new KnowledgeError('INVALID_QUERY', 400, 'includeOptional must be true or false');
  if (query.technology !== undefined && typeof query.technology !== 'string') throw new KnowledgeError('INVALID_QUERY', 400, 'technology must be a string');
  return { ...(typeof query.technology === 'string' ? { technology: query.technology } : {}), includeOptional, ...(choices ? { choices } : {}) };
}

@Controller()
export class KnowledgeController {
  constructor(private readonly knowledge: KnowledgeService) {}

  @Get('api/public/knowledge/nodes')
  async listPublic(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
      const parentId = typeof req.query.parentId === 'string' ? req.query.parentId : undefined;
      const technology = typeof req.query.technology === 'string' ? req.query.technology : undefined;
      const language = typeof req.query.language === 'string' ? req.query.language : undefined;
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLocaleLowerCase() : undefined;
      const data = await this.knowledge.listPublic({ kind, parentId, technology, language });
      const nodes = q ? data.nodes.filter(node => [node.id, node.title, node.summary].some(value => value.toLocaleLowerCase().includes(q))) : data.nodes;
      return ok(res, traceId(req), { ...data, nodes });
    } catch (error) { return this.handleError(error, res, req); }
  }

  @Get('api/public/knowledge/nodes/:id/expand')
  async expandPublic(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const options = optionsFromQuery(req.query as Record<string, unknown>);
      const data = await this.knowledge.listPublic();
      if (!data.nodes.some(node => node.id === id)) return fail(res, traceId(req), 404, 'NOT_FOUND', 'Knowledge node not found');
      try { return ok(res, traceId(req), expandKnowledgeGraph(data.nodes, data.relationships, id, options)); }
      catch (error) { throw new KnowledgeError('INVALID_QUERY', 400, error instanceof Error ? error.message : 'Knowledge expansion selection is invalid'); }
    } catch (error) { return this.handleError(error, res, req); }
  }

  @Get('api/public/knowledge/nodes/:id')
  async getPublic(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const node = await this.knowledge.getPublicNode(id);
      return node ? ok(res, traceId(req), node) : fail(res, traceId(req), 404, 'NOT_FOUND', 'Knowledge node not found');
    } catch (error) { return this.handleError(error, res, req); }
  }

  @Get('api/admin/knowledge/state')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async getState(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try { return ok(res, traceId(req), await this.knowledge.getAdminState()); }
    catch (error) { return this.handleError(error, res, req); }
  }

  @Get('api/admin/knowledge/nodes')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async listAdmin(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
      return ok(res, traceId(req), await this.knowledge.listAdmin(status, kind));
    } catch (error) { return this.handleError(error, res, req); }
  }

  @Post('api/admin/knowledge/import')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async importDataset(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyRecord(req.body);
    if (!body || (body.expectedGraphRevision !== undefined && !Number.isSafeInteger(body.expectedGraphRevision))) return fail(res, traceId(req), 400, 'INVALID_INPUT', 'Import body or expectedGraphRevision is invalid');
    try {
      const result = await this.knowledge.importDataset(body.dataset, actorId(req), body.expectedGraphRevision as number | undefined);
      return created(res, traceId(req), result, 'Knowledge dataset imported as drafts');
    } catch (error) { return this.handleError(error, res, req); }
  }

  @Post('api/admin/knowledge/nodes')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async createNode(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyRecord(req.body);
    if (!body || !Number.isSafeInteger(body.expectedGraphRevision)) return fail(res, traceId(req), 400, 'INVALID_INPUT', 'expectedGraphRevision is required');
    try { return created(res, traceId(req), await this.knowledge.createDraft(body, actorId(req), body.expectedGraphRevision as number), 'Knowledge node draft created'); }
    catch (error) { return this.handleError(error, res, req); }
  }

  @Put('api/admin/knowledge/nodes/:id/draft')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async updateNode(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyRecord(req.body);
    if (!body || !Number.isSafeInteger(body.expectedGraphRevision)) return fail(res, traceId(req), 400, 'INVALID_INPUT', 'expectedGraphRevision is required');
    try { return ok(res, traceId(req), await this.knowledge.updateDraft(id, body.document, actorId(req), body.expectedGraphRevision as number, body.sources), 'Knowledge node draft updated'); }
    catch (error) { return this.handleError(error, res, req); }
  }

  @Post('api/admin/knowledge/relationships')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async createRelationship(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyRecord(req.body);
    if (!body || !Number.isSafeInteger(body.expectedGraphRevision)) return fail(res, traceId(req), 400, 'INVALID_INPUT', 'expectedGraphRevision is required');
    try { return created(res, traceId(req), await this.knowledge.putRelationship(body.relationship, actorId(req), body.expectedGraphRevision as number), 'Knowledge relationship created'); }
    catch (error) { return this.handleError(error, res, req); }
  }

  @Put('api/admin/knowledge/relationships/:id')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async updateRelationship(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyRecord(req.body);
    if (!body || !Number.isSafeInteger(body.expectedGraphRevision)) return fail(res, traceId(req), 400, 'INVALID_INPUT', 'expectedGraphRevision is required');
    try { return ok(res, traceId(req), await this.knowledge.putRelationship(body.relationship, actorId(req), body.expectedGraphRevision as number, id), 'Knowledge relationship updated'); }
    catch (error) { return this.handleError(error, res, req); }
  }

  @Delete('api/admin/knowledge/relationships/:id')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async deleteRelationship(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyRecord(req.body);
    if (!body || !Number.isSafeInteger(body.expectedGraphRevision)) return fail(res, traceId(req), 400, 'INVALID_INPUT', 'expectedGraphRevision is required');
    try { return ok(res, traceId(req), await this.knowledge.deleteRelationship(id, actorId(req), body.expectedGraphRevision as number), 'Knowledge relationship deleted'); }
    catch (error) { return this.handleError(error, res, req); }
  }

  @Post('api/admin/knowledge/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async reviewGraph(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyRecord(req.body);
    if (!body || !Number.isSafeInteger(body.expectedGraphRevision) || (body.decision !== 'APPROVED' && body.decision !== 'REJECTED') || typeof body.note !== 'string') {
      return fail(res, traceId(req), 400, 'INVALID_INPUT', 'Review body is invalid');
    }
    try { return ok(res, traceId(req), await this.knowledge.reviewGraph(body as any, actorId(req)), 'Knowledge graph review recorded'); }
    catch (error) { return this.handleError(error, res, req); }
  }

  @Post('api/admin/knowledge/publish')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async publishGraph(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyRecord(req.body);
    if (!body || !Number.isSafeInteger(body.expectedGraphRevision)) return fail(res, traceId(req), 400, 'INVALID_INPUT', 'expectedGraphRevision is required');
    try { return ok(res, traceId(req), await this.knowledge.publishGraph(body.expectedGraphRevision as number, actorId(req)), 'Knowledge graph published'); }
    catch (error) { return this.handleError(error, res, req); }
  }

  @Post('api/admin/knowledge/nodes/:id/archive')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async archiveNode(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyRecord(req.body);
    if (!body || !Number.isSafeInteger(body.expectedGraphRevision) || typeof body.reason !== 'string') return fail(res, traceId(req), 400, 'INVALID_INPUT', 'Archive body is invalid');
    try { return ok(res, traceId(req), await this.knowledge.archiveNode(id, body.reason, actorId(req), body.expectedGraphRevision as number), 'Knowledge node archived'); }
    catch (error) { return this.handleError(error, res, req); }
  }

  @Get('internal/knowledge/snapshot')
  @UseGuards(InternalGuard)
  async internalSnapshot(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const rawIds = req.query.nodeIds;
      const nodeIds = typeof rawIds === 'string' ? rawIds.split(',').filter(Boolean) : undefined;
      const revision = req.query.graphRevision === undefined ? undefined : Number(req.query.graphRevision);
      if (nodeIds && (nodeIds.length > 500 || nodeIds.some(id => !/^[a-z0-9][a-z0-9._-]{2,119}$/.test(id)))) return fail(res, traceId(req), 400, 'INVALID_QUERY', 'nodeIds are invalid or exceed the limit');
      if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0)) return fail(res, traceId(req), 400, 'INVALID_QUERY', 'revision must be a non-negative integer');
      return ok(res, traceId(req), await this.knowledge.getInternalSnapshot(nodeIds, revision));
    } catch (error) { return this.handleError(error, res, req); }
  }

  @Get('internal/knowledge/nodes/:id')
  @UseGuards(InternalGuard)
  async internalNode(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const revision = req.query.graphRevision === undefined ? undefined : Number(req.query.graphRevision);
      const node = await this.knowledge.getInternalNode(id, revision);
      return node ? ok(res, traceId(req), node) : fail(res, traceId(req), 404, 'NOT_FOUND', 'Published knowledge snapshot not found');
    } catch (error) { return this.handleError(error, res, req); }
  }

  private handleError(error: unknown, res: Response, req: Request): Response {
    if (error instanceof KnowledgeError) return fail(res, traceId(req), error.statusCode, error.code, error.message);
    return fail(res, traceId(req), 503, 'KNOWLEDGE_UNAVAILABLE', 'Knowledge foundation is unavailable');
  }
}
