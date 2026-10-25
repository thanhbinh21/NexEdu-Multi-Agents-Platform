import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn() }));
import { callApi } from '@/lib/server/api-client';
import { companionResolveContexts, companionRevealPractice, companionCommand, companionRead, companionDelete, companionList, companionRoadmapAction } from './learning-companion-bff';

const id = '00000000-0000-4000-8000-000000000001';
const origin = 'http://localhost:3000';
const request = (body: unknown, site = origin) => new NextRequest(`${origin}/api/learning-companion/conversations`, {
  method: 'POST', headers: { origin: site, 'content-type': 'application/json', 'x-expected-user-id': 'student' }, body: JSON.stringify(body),
});
describe('Companion BFF trust boundary', () => {
  beforeEach(() => vi.clearAllMocks());
  it('rejects cross-origin, future private context, and UTF-8 oversized bodies before proxying', async () => {
    for (const req of [request({}, 'https://foreign.test'), request({ requestId: id, expectedRevision: 1, text: 'Java', context: {} }), request({ text: 'ế'.repeat(6000) })]) {
      const res = await companionCommand(req, 'turn', id);
      expect(res.status).toBeGreaterThanOrEqual(400);
    }
    expect(callApi).not.toHaveBeenCalled();
  });
  it('proxies a strict turn with actor binding and no-store', async () => {
    const body = { requestId: id, expectedRevision: 1, text: 'Java là gì?' };
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 202, message: 'OK', data: { turnId: id }, trace_id: '' });
    const res = await companionCommand(request(body), 'turn', id);
    expect(res.status).toBe(202);
    expect(res.headers.get('cache-control')).toBe('no-store, private');
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-companion/conversations/${id}/turns`, { method: 'POST', body: JSON.stringify(body) }, true, undefined, 'student');
  });
  it('validates path IDs and bounded pagination instead of forwarding arbitrary query strings', async () => {
    expect((await companionRead(new NextRequest(`${origin}/?limit=51`), id)).status).toBe(400);
    expect((await companionRead(new NextRequest(`${origin}/?private=1`), id)).status).toBe(400);
    expect((await companionRead(new NextRequest(origin), '../foreign')).status).toBe(400);
    expect(callApi).not.toHaveBeenCalled();
  });
  it('keeps delete owner-authenticated and rejects cross-site deletion', async () => {
    expect((await companionDelete(new NextRequest(origin, { method: 'DELETE', headers: { origin: 'https://foreign.test' } }), id)).status).toBe(403);
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'Deleted', data: null, trace_id: '' });
    const res = await companionDelete(new NextRequest(origin, { method: 'DELETE', headers: { origin, 'x-expected-user-id': 'student' } }), id);
    expect(res.status).toBe(200);
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-companion/conversations/${id}`, { method: 'DELETE' }, true, undefined, 'student');
  });
  it('proxies conversation list and roadmap action with strict schema validation', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: { items: [], nextCursor: null }, trace_id: '' });
    const listRes = await companionList(new NextRequest(`${origin}/api/learning-companion/conversations?limit=10`, { headers: { 'x-expected-user-id': 'student' } }));
    expect(listRes.status).toBe(200);
    expect(callApi).toHaveBeenCalledWith('/learning/api/learning-companion/conversations?limit=10', { method: 'GET' }, true, undefined, 'student');

    const roadmapBody = {
      requestId: id,
      expectedRevision: 1,
      goal: 'Lộ trình Frontend',
      operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
    };
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 202, message: 'Accepted', data: { turnId: id, taskId: id }, trace_id: '' });
    const actionReq = new NextRequest(`${origin}/api/learning-companion/conversations/${id}/actions/roadmap`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'x-expected-user-id': 'student' },
      body: JSON.stringify(roadmapBody),
    });
    const actionRes = await companionRoadmapAction(actionReq, id);
    expect(actionRes.status).toBe(202);
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-companion/conversations/${id}/actions/roadmap`, { method: 'POST', body: JSON.stringify(roadmapBody) }, true, undefined, 'student');
  });
});

it('bounds context and reveal commands at the same origin boundary', async () => {
  vi.mocked(callApi).mockClear();
  expect((await companionResolveContexts(request({refs: [{kind: 'ITEM', id: 'item.test'}], text: 'private'}))).status).toBe(400);
  expect((await companionRevealPractice(request({requestId: id, expectedRevision: 1, questionId: id, stage: 'EXPLANATION'}, 'https://foreign.test'), id, id)).status).toBe(403);
  expect(callApi).not.toHaveBeenCalled();
});
