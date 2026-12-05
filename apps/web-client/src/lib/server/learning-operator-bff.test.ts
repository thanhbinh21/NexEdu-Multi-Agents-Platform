import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { callApi } from '@/lib/server/api-client';
import { GET as lookupOperatorTask, POST as startOperatorTask } from '@/app/api/learning-operator/tasks/route';
import { GET as loadOperatorTask } from '@/app/api/learning-operator/tasks/[taskId]/route';
import { POST as sendOperatorMessage } from '@/app/api/learning-operator/tasks/[taskId]/messages/route';
import { POST as recoverOperatorTask } from '@/app/api/learning-operator/tasks/[taskId]/recover/route';
import { invalidOperatorTaskId, operatorSchemas, parseOperatorBody, proxyOperator, validateOperatorTaskId } from './learning-operator-bff';

vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn() }));
const origin = 'http://localhost:3000';
const headers = { Origin: origin, 'Content-Type': 'application/json' };
const request = (body = '{}', requestHeaders: Record<string, string> = headers) => new NextRequest(`${origin}/api/learning-operator/tasks`, { method: 'POST', headers: requestHeaders, body });
const uuid = 'a65f9638-b8f5-4a4f-a6bb-cd888f5abda1';

beforeEach(() => vi.clearAllMocks());

describe('Learning Operator BFF boundary', () => {
  it('allows bounded Owner control phases and propagates command cancellation', async () => {
    const abort = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 202, message: 'Accepted', data: null, trace_id: '' });
    const command = new NextRequest(`${origin}/api/learning-operator/tasks`, { signal: abort.signal });
    await proxyOperator(command, '/learning/api/learning-operator/tasks', 'POST', {});
    const signal = vi.mocked(callApi).mock.calls.at(-1)?.[1]?.signal;
    expect(timeout).toHaveBeenCalledWith(45_000);
    expect(signal?.aborted).toBe(false);
    abort.abort();
    expect(signal?.aborted).toBe(true);
    timeout.mockRestore();
  });
  it('validates task UUIDs and rejects malformed or non-strict command bodies', async () => {
    expect(validateOperatorTaskId(uuid)).toBe(true);
    expect(validateOperatorTaskId('task-1')).toBe(false);
    const invalidTaskId = await invalidOperatorTaskId().json();
    expect(invalidTaskId.code).toBe(400);
    expect(invalidTaskId.message).toBe('Yêu cầu không hợp lệ. Vui lòng kiểm tra lại và thử lại.');
    const noOrigin = await parseOperatorBody(request('{"requestId":"' + uuid + '","kind":"ARCHIVE_CREATED_PLAN","sourceTaskId":"' + uuid + '"}', { 'Content-Type': 'application/json' }), operatorSchemas.start);
    expect('response' in noOrigin ? noOrigin.response.status : undefined).toBe(403);
    const extra = await parseOperatorBody(request(JSON.stringify({ requestId: uuid, kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId: uuid, actorId: 'forged' })), operatorSchemas.start);
    expect('response' in extra ? extra.response.status : undefined).toBe(400);
    if ('response' in extra) {
      const json = await extra.response.json();
      expect(json.message).toBe('Yêu cầu không hợp lệ. Vui lòng kiểm tra lại và thử lại.');
    }
    expect(callApi).not.toHaveBeenCalled();
  });

  it('uses the 16 KiB streamed cap and forwards valid parsed commands through the authenticated gateway', async () => {
    const tooLarge = await parseOperatorBody(request(JSON.stringify({ requestId: uuid, kind: 'GOAL_TO_SKILLS', goal: 'x'.repeat(17_000), consent: { accepted: true, profileVersion: 'p', termsVersion: 't' } })), operatorSchemas.start);
    expect('response' in tooLarge ? tooLarge.response.status : undefined).toBe(413);
    const parsed = await parseOperatorBody(request(JSON.stringify({ requestId: uuid, kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId: uuid })), operatorSchemas.start);
    expect(parsed).toEqual({ data: { requestId: uuid, kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId: uuid } });
    if (!('data' in parsed)) throw new Error('Expected a valid Operator command.');

    const upstream = { success: false, code: 429, message: 'Busy', data: { reason: 'BUSY' }, trace_id: 'trace' };
    vi.mocked(callApi).mockResolvedValue(upstream);
    const result = await proxyOperator(new NextRequest(`${origin}/api/learning-operator/tasks`, { headers: { 'x-expected-user-id': 'actor-1' } }), '/learning/api/learning-operator/tasks', 'POST', parsed.data);
    expect(callApi).toHaveBeenCalledWith('/learning/api/learning-operator/tasks', { method: 'POST', body: JSON.stringify(parsed.data), signal: expect.any(AbortSignal) }, true, undefined, 'actor-1');
    expect(result.status).toBe(429);
    expect(result.headers.get('cache-control')).toBe('no-store, private');
    expect(await result.json()).toEqual(upstream);
  });

  it('forwards a strict V2 item action through the authenticated owner task boundary', async () => {
    const recipe = { schemaVersion: 2, mode: 'ITEM_ADD', planId: uuid, expectedRevision: 4, itemId: 'item.docker',
      sourceRoadmapId: 'roadmap.backend', sourcePlacementId: 'placement.docker', groupId: 'group.backend', importance: 'RECOMMENDED' };
    const body = { requestId: 'f159aa8a-56e8-4493-844c-ce4736133e56', kind: 'EDIT_OWNED_ROADMAP', operations: ['ITEM_ADD'], recipe,
      consent: { accepted: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1' } };
    const upstream = { success: true, code: 202, message: 'Accepted', data: { taskId: uuid, status: 'QUEUED' }, trace_id: 'trace' };
    vi.mocked(callApi).mockResolvedValue(upstream);
    const result = await startOperatorTask(request(JSON.stringify(body), { ...headers, 'x-expected-user-id': 'learner-1' }));

    const call = vi.mocked(callApi).mock.calls[0]!;
    expect(call[0]).toBe('/learning/api/learning-operator/tasks');
    expect(JSON.parse(call[1]?.body as string)).toEqual(body);
    expect(call[1]).toMatchObject({ method: 'POST' });
    expect(call[1]?.signal).toBeInstanceOf(AbortSignal);
    expect([call[2], call[4]]).toEqual([true, 'learner-1']);
    expect(result.status).toBe(202);
    expect(result.headers.get('cache-control')).toBe('no-store, private');

    vi.clearAllMocks();
    for (const invalidBody of [
      { ...body, recipe: { ...recipe, commandId: uuid } },
      { ...body, recipe: { ...recipe, actorId: 'learner-2' } },
      { ...body, operations: ['ITEM_REMOVE'] },
    ]) {
      expect((await startOperatorTask(request(JSON.stringify(invalidBody)))).status).toBe(400);
    }
    expect(callApi).not.toHaveBeenCalled();
  });

  it('returns the V2 owner preview and readback from an authenticated private task read', async () => {
    const data = { taskId: uuid, kind: 'EDIT_OWNED_ROADMAP', revision: 5, status: 'COMPLETED',
      proposal: { operationId: '22222222-2222-4222-8222-222222222222', revision: 2, recipeHash: 'a'.repeat(64),
        effectiveHash: 'b'.repeat(64), operationStatus: 'COMMITTED', edit: {
          kind: 'EDIT_OWNED_ROADMAP', planId: '33333333-3333-4333-8333-333333333333', title: 'Backend', status: 'ACTIVE', revision: 4,
          operation: { kind: 'ITEM_ADD', noOp: false, addedPlacement: { placementId: 'placement.docker', itemId: 'item.docker',
            groupId: 'group.backend', order: 2, importance: 'RECOMMENDED', context: '' } },
        } },
      outcome: { kind: 'COMPLETE', reason: 'COMMITTED', planId: '33333333-3333-4333-8333-333333333333', committedRevision: 4, currentRevision: 4 },
    };
    const upstream = { success: true, code: 200, message: 'OK', data, trace_id: 'trace' };
    vi.mocked(callApi).mockResolvedValue(upstream);
    const result = await loadOperatorTask(
      new NextRequest(`${origin}/api/learning-operator/tasks/${uuid}`, { headers: { 'x-expected-user-id': 'learner-1' } }),
      { params: Promise.resolve({ taskId: uuid }) },
    );

    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-operator/tasks/${uuid}`, { method: 'GET' }, true, undefined, 'learner-1');
    expect(result.status).toBe(200);
    expect(result.headers.get('cache-control')).toBe('no-store, private');
    expect(await result.json()).toEqual(upstream);
  });

  it('validates request-ID recovery queries and proxies them as owner-authenticated no-store reads', async () => {
    const upstream = { success: true, code: 200, message: 'OK', data: { taskId: uuid }, trace_id: 'trace' };
    vi.mocked(callApi).mockResolvedValue(upstream);
    const result = await lookupOperatorTask(new NextRequest(`${origin}/api/learning-operator/tasks?requestId=${uuid}`, {
      headers: { 'x-expected-user-id': 'actor-1' },
    }));
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-operator/tasks?requestId=${uuid}`, { method: 'GET' }, true, undefined, 'actor-1');
    expect(result.status).toBe(200);
    expect(result.headers.get('cache-control')).toBe('no-store, private');
    expect(await result.json()).toEqual(upstream);

    vi.clearAllMocks();
    const invalidRequestId = await lookupOperatorTask(new NextRequest(`${origin}/api/learning-operator/tasks?requestId=bad`));
    expect(invalidRequestId.status).toBe(400);
    expect((await invalidRequestId.json()).message).toBe('Yêu cầu không hợp lệ. Vui lòng kiểm tra lại và thử lại.');
    for (const query of [`requestId=${uuid}&requestId=${uuid}`, `requestId=${uuid}&unexpected=1`]) {
      const invalid = await lookupOperatorTask(new NextRequest(`${origin}/api/learning-operator/tasks?${query}`));
      expect(invalid.status).toBe(400);
    }
    expect(callApi).not.toHaveBeenCalled();
  });

  it('allows the owner-filtered active-task index while rejecting mixed or unknown queries', async () => {
    const upstream = { success: true, code: 200, message: 'OK', data: { items: [], nextCursor: null }, trace_id: 'trace' };
    vi.mocked(callApi).mockResolvedValue(upstream);
    const response = await lookupOperatorTask(new NextRequest(`${origin}/api/learning-operator/tasks?active=true&cursor=eyJpZCI6IjEifQ`, {
      headers: { 'x-expected-user-id': 'actor-1' },
    }));
    expect(callApi).toHaveBeenCalledWith('/learning/api/learning-operator/tasks?active=true&cursor=eyJpZCI6IjEifQ', { method: 'GET' }, true, undefined, 'actor-1');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store, private');
    expect(await response.json()).toEqual(upstream);

    vi.clearAllMocks();
    for (const query of ['active=false', 'active=true&requestId=' + uuid, 'active=true&unexpected=1', 'active=true&active=true']) {
      expect((await lookupOperatorTask(new NextRequest(`${origin}/api/learning-operator/tasks?${query}`))).status).toBe(400);
    }
    expect(callApi).not.toHaveBeenCalled();
  });

  it('posts bounded chat messages through the authenticated no-store task route', async () => {
    const upstream = { success: true, code: 202, message: 'Accepted', data: { taskId: uuid, revision: 3, status: 'QUEUED', acceptedMessageId: uuid }, trace_id: 'trace' };
    vi.mocked(callApi).mockResolvedValue(upstream);
    const body = { requestId: uuid, expectedTaskRevision: 2, text: 'Keep SQL and remove Python.' };
    const result = await sendOperatorMessage(request(JSON.stringify(body)), { params: Promise.resolve({ taskId: uuid }) });
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-operator/tasks/${uuid}/messages`, { method: 'POST', body: JSON.stringify(body), signal: expect.any(AbortSignal) }, true, undefined, undefined);
    expect(result.status).toBe(202);
    expect(result.headers.get('cache-control')).toBe('no-store, private');
    expect(await result.json()).toEqual(upstream);

    vi.clearAllMocks();
    const invalid = await sendOperatorMessage(request(JSON.stringify({ ...body, actorId: 'forged' })), { params: Promise.resolve({ taskId: uuid }) });
    expect(invalid.status).toBe(400);
    expect(callApi).not.toHaveBeenCalled();
  });

  it('routes recovery requests through the same authenticated task boundary', async () => {
    const upstream = { success: true, code: 202, message: 'Checked', data: { taskId: uuid, revision: 3, status: 'QUEUED', action: 'RESUMED' }, trace_id: 'trace' };
    vi.mocked(callApi).mockResolvedValue(upstream);
    const body = { requestId: uuid, expectedTaskRevision: 2 };
    const result = await recoverOperatorTask(request(JSON.stringify(body)), { params: Promise.resolve({ taskId: uuid }) });
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-operator/tasks/${uuid}/recover`, { method: 'POST', body: JSON.stringify(body), signal: expect.any(AbortSignal) }, true, undefined, undefined);
    expect(result.status).toBe(202);
    expect(result.headers.get('cache-control')).toBe('no-store, private');
  });
});
