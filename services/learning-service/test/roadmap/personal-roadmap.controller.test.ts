import { describe, expect, it, vi } from 'vitest';
import { personalRoadmapCloneProposalViewSchema } from '@lms/types';
import { PersonalRoadmapController } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.controller.js';
import { PersonalRoadmapError } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';

function http() {
  const req: any = { headers: { 'x-user-id': 'learner-a', 'x-trace-id': 'trace-1' }, params: {}, query: {}, method: 'GET', url: '/' };
  const res: any = { locals: {}, status: vi.fn(function (this: any, status: number) { this.statusCode = status; return this; }), json: vi.fn(function (this: any, body: unknown) { this.body = body; return this; }) };
  return { req, res };
}

describe('PersonalRoadmapController', () => {
  it('returns the owner-bound original clone receipt through the originating-turn lookup', async () => {
    const view = {
      proposalId: 'f229aa8a-56e8-4493-844c-ce4736133e56', status: 'CONFIRMED' as const,
      expiresAt: '2026-11-02T12:00:00.000Z', originatingTurnId: 'f159aa8a-56e8-4493-844c-ce4736133e56',
      planId: '1682db3a-7e53-4b86-b55c-11706c35e9b6',
      receipt: { status: 'COMMITTED' as const, ack: {
        planId: '1682db3a-7e53-4b86-b55c-11706c35e9b6', revision: 1,
        commandId: 'f159aa8a-56e8-4493-844c-ce4736133e56', replayed: false,
      } },
    };
    const service: any = { getCloneProposalForTurn: vi.fn(async () => view) };
    const controller = new PersonalRoadmapController(service);
    const { req, res } = http();
    await controller.cloneProposalForTurn(view.originatingTurnId, req, res);

    expect(service.getCloneProposalForTurn).toHaveBeenCalledWith('learner-a', view.originatingTurnId);
    expect(res.statusCode).toBe(200);
    expect(personalRoadmapCloneProposalViewSchema.safeParse(res.body.data).success).toBe(true);
    expect(res.body.data.receipt).toEqual(view.receipt);
  });

  it('keeps the shared response envelope, trace, numeric status and actor from gateway identity', async () => {
    const service: any = { list: vi.fn(async (actor: string, query: unknown) => ({ actor, query })) };
    const controller = new PersonalRoadmapController(service);
    const { req, res } = http();
    await controller.list(req, res, 'ARCHIVED', '2', '10');
    expect(service.list).toHaveBeenCalledWith('learner-a', { status: 'ARCHIVED', page: 2, pageSize: 10 });
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, code: 200, trace_id: 'trace-1', data: { actor: 'learner-a' } });
  });

  it('passes the CV/JD origin selector with the existing list filters', async () => {
    const service: any = { list: vi.fn(async (actor: string, query: unknown) => ({ actor, query })) };
    const controller = new PersonalRoadmapController(service);
    const { req, res } = http();
    await controller.list(req, res, 'ACTIVE', '1', '5', undefined, 'CV_JD');

    expect(service.list).toHaveBeenCalledWith('learner-a', expect.objectContaining({ status: 'ACTIVE', page: 1, pageSize: 5, origin: 'CV_JD' }));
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

  it('routes owner support lookup by label and wraps a missing result', async () => {
    const service: any = { getSkillSupportRequestByLabel: vi.fn(async () => null) };
    const controller = new PersonalRoadmapController(service);
    const { req, res } = http();
    await controller.lookupSkillSupportRequest(req, res, 'Spring   Boot');

    expect(service.getSkillSupportRequestByLabel).toHaveBeenCalledWith('learner-a', 'Spring   Boot');
    expect(res.body).toMatchObject({ success: true, code: 200, data: null });
  });

  it('passes bounded Admin search and pagination to the support queue', async () => {
    const service: any = { listAdminSkillSupportRequests: vi.fn(async () => ({ entries: [], total: 0, page: 2, pageSize: 25 })) };
    const controller = new PersonalRoadmapController(service);
    const { req, res } = http();
    req.headers['x-user-role'] = 'ADMIN';
    await controller.adminSkillSupportRequests(req, res, 'OPEN', '2', '25', 'Spring Boot');

    expect(service.listAdminSkillSupportRequests).toHaveBeenCalledWith('learner-a', 'ADMIN', { status: 'OPEN', page: 2, pageSize: 25, search: 'Spring Boot' });
    expect(res.body).toMatchObject({ success: true, data: { entries: [], total: 0, page: 2, pageSize: 25 } });
  });

  it('passes triage CAS timestamps and returns stale-write conflicts as 409', async () => {
    const service: any = { triageSkillSupportRequest: vi.fn(async () => { throw new PersonalRoadmapError('SUPPORT_REQUEST_CONFLICT', 409, 'Refresh before saving'); }) };
    const controller = new PersonalRoadmapController(service);
    const { req, res } = http();
    req.headers['x-user-role'] = 'ADMIN';
    const body = { status: 'CLOSED', expectedUpdatedAt: '2026-10-16T10:00:00.000Z' };
    await controller.triageSkillSupportRequest('00000000-0000-4000-8000-000000000001', req, res, body);

    expect(service.triageSkillSupportRequest).toHaveBeenCalledWith('learner-a', 'ADMIN', '00000000-0000-4000-8000-000000000001', body);
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ success: false, code: 409, data: null });
  });
});
