import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { callApi } from '@/lib/server/api-client';
import { GET as lookupOperatorTask } from '@/app/api/learning-operator/tasks/route';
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
