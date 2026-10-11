import { describe, expect, it, vi } from 'vitest';
import { PersonalRoadmapController } from '../../src/roadmap/personal-roadmap.controller.js';
import { PersonalRoadmapError } from '../../src/roadmap/personal-roadmap-command.js';

function http() {
  const req: any = { headers: { 'x-user-id': 'learner-a', 'x-trace-id': 'trace-1' }, params: {}, query: {}, method: 'GET', url: '/' };
  const res: any = { locals: {}, status: vi.fn(function (this: any, status: number) { this.statusCode = status; return this; }), json: vi.fn(function (this: any, body: unknown) { this.body = body; return this; }) };
  return { req, res };
}

describe('PersonalRoadmapController', () => {
  it('keeps the shared response envelope, trace, numeric status and actor from gateway identity', async () => {
    const service: any = { list: vi.fn(async (actor: string, query: unknown) => ({ actor, query })) };
    const controller = new PersonalRoadmapController(service);
    const { req, res } = http();
    await controller.list(req, res, 'ARCHIVED', '2', '10');
    expect(service.list).toHaveBeenCalledWith('learner-a', { status: 'ARCHIVED', page: 2, pageSize: 10 });
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, code: 200, trace_id: 'trace-1', data: { actor: 'learner-a' } });
  });

  it('returns the same owner not-found API error without leaking private details', async () => {
    const service: any = { get: vi.fn(async () => { throw new PersonalRoadmapError('PLAN_NOT_FOUND', 404, 'not owned'); }) };
    const controller = new PersonalRoadmapController(service);
    const { req, res } = http();
    await controller.get('49fc2a77-a448-4a7e-b011-00bbd9599364', req, res);
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ success: false, code: 404, message: 'PLAN_NOT_FOUND: not owned', data: null, trace_id: 'trace-1' });
  });

  it('uses 201 for first create and 200 for idempotent replay', async () => {
    const service: any = { create: vi.fn().mockResolvedValueOnce({ commandId: 'c', revision: 1, replayed: false }).mockResolvedValueOnce({ commandId: 'c', revision: 1, replayed: true }) };
    const controller = new PersonalRoadmapController(service);
    const first = http(); const retry = http();
    await controller.create(first.req, first.res, {});
    await controller.create(retry.req, retry.res, {});
    expect(first.res.statusCode).toBe(201);
    expect(retry.res.statusCode).toBe(200);
  });
});
