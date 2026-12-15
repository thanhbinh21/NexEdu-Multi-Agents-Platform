import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn(), fetchAuthenticatedCompanionAttachment: vi.fn(), uploadAuthenticatedCompanionAttachment: vi.fn() }));
import { callApi, fetchAuthenticatedCompanionAttachment, uploadAuthenticatedCompanionAttachment } from '@/lib/server/api-client';
import {
  companionResolveContexts, companionRevealPractice, companionCommand, companionRead, companionLookupTurn, companionDelete, companionList, companionRoadmapAction, companionAttachment, companionConsent,
  companionAccountConsent, companionRevokeAccountConsent,
  companionUnifiedList, companionStudySessionStart, companionStudySessionRead, companionStudySessionCommand, companionUnifiedTaskRead, companionUnifiedTaskCancel, companionUnifiedArtifactRead, companionUnifiedArtifactDelete, companionPreferencesList, companionPreferencesConfirm, companionPreferencesForget,
} from './learning-companion-bff';

const id = '00000000-0000-4000-8000-000000000001';
const origin = 'http://localhost:3000';
const request = (body: unknown, site = origin) => new NextRequest(`${origin}/api/learning-companion/conversations`, {
  method: 'POST', headers: { origin: site, 'content-type': 'application/json', 'x-expected-user-id': 'student' }, body: JSON.stringify(body),
});
describe('Companion BFF trust boundary', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllEnvs());
  it('accepts configured HTTPS origin behind the proxy and rejects internal or foreign origins', async () => {
    vi.stubEnv('APP_ORIGIN', 'https://nexedu.click');
    const body = { requestId: id, expectedRevision: 1, text: 'HTTP 401 là gì?' };
    const proxyRequest = (site: string) => new NextRequest('https://0.0.0.0:3000/api/learning-companion/conversations', {
      method: 'POST', headers: { origin: site, 'content-type': 'application/json', 'x-expected-user-id': 'student' }, body: JSON.stringify(body),
    });
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 202, message: 'OK', data: { turnId: id }, trace_id: '' });
    expect((await companionCommand(proxyRequest('https://nexedu.click'), 'turn', id)).status).toBe(202);
    for (const site of ['https://0.0.0.0:3000', 'http://nexedu.click', 'https://foreign.example']) {
      expect((await companionCommand(proxyRequest(site), 'turn', id)).status).toBe(403);
    }
    expect(callApi).toHaveBeenCalledTimes(1);
  });
  it('recovers a turn by its original request with a strict actor-bound GET', async () => {
    const requestId = '00000000-0000-4000-8000-000000000002';
    const url = `${origin}/api/learning-companion/conversations/${id}/turns?requestId=${requestId}`;
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: { turnId: id }, trace_id: '' });
    expect((await companionLookupTurn(new NextRequest(`${url}&ownerId=other`), id)).status).toBe(400);
    expect((await companionLookupTurn(new NextRequest(url, { headers: { 'x-expected-user-id': 'student' } }), id)).status).toBe(200);
    expect(callApi).toHaveBeenCalledExactlyOnceWith(`/learning/api/learning-companion/conversations/${id}/turns?requestId=${requestId}`,
      { method: 'GET' }, true, undefined, 'student');
  });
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
  it('stores shared consent with current companion and operator claims through the authenticated BFF', async () => {
    const consent = { expectedRevision: 3, consent: {
      termsVersion: 'companion-terms-v1', profileVersion: 'companion-profile-v1', accepted: true,
      scope: 'CHAT_AND_ROADMAP_SUGGESTIONS',
      operatorConsent: { termsVersion: 'operator-terms-v1', profileVersion: 'operator-profile-v1', accepted: true },
    } };
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: { conversationId: id, revision: 3 }, trace_id: '' });
    const res = await companionConsent(new NextRequest(`${origin}/api/learning-companion/conversations/${id}/consent`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-expected-user-id': 'student' }, body: JSON.stringify(consent),
    }), id);
    expect(res.status).toBe(200);
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-companion/conversations/${id}/consent`,
      { method: 'POST', body: JSON.stringify(consent) }, true, undefined, 'student');
    expect((await companionConsent(request({ ...consent, consent: { ...consent.consent, operatorConsent: undefined } }), id)).status).toBe(400);
  });
  it('forwards account consent with bounded policy versions and blocks cross-site revocation', async () => {
    const body = { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true };
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: { accepted: true }, trace_id: '' });
    const acceptRequest = new NextRequest(`${origin}/api/learning-companion/consent`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-expected-user-id': 'student' }, body: JSON.stringify(body),
    });
    expect((await companionAccountConsent(acceptRequest)).status).toBe(200);
    expect(callApi).toHaveBeenCalledWith('/learning/api/learning-companion/consent',
      { method: 'POST', body: JSON.stringify(body) }, true, undefined, 'student');

    vi.mocked(callApi).mockClear();
    const invalid = new NextRequest(`${origin}/api/learning-companion/consent`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-expected-user-id': 'student' },
      body: JSON.stringify({ ...body, policyText: 'unbounded' }),
    });
    expect((await companionAccountConsent(invalid)).status).toBe(400);
    expect((await companionRevokeAccountConsent(new NextRequest(`${origin}/api/learning-companion/consent`, {
      method: 'DELETE', headers: { origin: 'https://foreign.test', 'x-expected-user-id': 'student' },
    }))).status).toBe(403);
    expect(callApi).not.toHaveBeenCalled();

    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: { accepted: false }, trace_id: '' });
    expect((await companionRevokeAccountConsent(new NextRequest(`${origin}/api/learning-companion/consent`, {
      method: 'DELETE', headers: { origin, 'x-expected-user-id': 'student' },
    }))).status).toBe(200);
    expect(callApi).toHaveBeenCalledWith('/learning/api/learning-companion/consent', { method: 'DELETE' }, true, undefined, 'student');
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

  it('forwards the Unified PREPARE_CREATE turn binding through the action request schema', async () => {
    const body = {
      requestId: id, expectedRevision: 3, goal: 'Learn Postgres safely', unifiedTurnId: id,
      operatorConsent: { termsVersion: 'operator-terms-v1', profileVersion: 'operator-profile-v1', accepted: true },
    };
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 202, message: 'Accepted', data: { turnId: id, taskId: id }, trace_id: '' });

    const accepted = await companionRoadmapAction(request(body), id);
    expect(accepted.status).toBe(202);
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-companion/conversations/${id}/actions/roadmap`,
      { method: 'POST', body: JSON.stringify(body) }, true, undefined, 'student');
    vi.mocked(callApi).mockClear();
    expect((await companionRoadmapAction(request({ ...body, unifiedTurnId: 'not-a-uuid' }), id)).status).toBe(400);
    expect(callApi).not.toHaveBeenCalled();
  });

  it('forwards five resolved context refs and rejects a sixth before proxying', async () => {
    const refs = ['roadmap.java', 'roadmap.python', 'roadmap.sql', 'roadmap.react', 'roadmap.node']
      .map((id) => ({ kind: 'SKILL_ROADMAP' as const, id }));
    const body = { refs };
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: { contexts: [], rejected: [] }, trace_id: '' });
    expect((await companionResolveContexts(request(body))).status).toBe(200);
    expect(callApi).toHaveBeenCalledWith('/learning/api/learning-companion/contexts/resolve',
      { method: 'POST', body: JSON.stringify(body) }, true, undefined, 'student');

    vi.mocked(callApi).mockClear();
    expect((await companionResolveContexts(request({ refs: [...refs, { kind: 'SKILL_ROADMAP', id: 'roadmap.go' }] }))).status).toBe(400);
    expect(callApi).not.toHaveBeenCalled();
  });

  it('forwards recovery without a replacement goal and rejects injected recovery fields', async () => {
    const body = { recovery: true, requestId: id, expectedRevision: 7,
      operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } };
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 202, message: 'Accepted', data: { taskId: id }, trace_id: '' });
    const accepted = await companionRoadmapAction(request(body), id);
    expect(accepted.status).toBe(202);
    expect(callApi).toHaveBeenLastCalledWith(`/learning/api/learning-companion/conversations/${id}/actions/roadmap`,
      { method: 'POST', body: JSON.stringify(body) }, true, undefined, 'student');
    vi.mocked(callApi).mockClear();
    expect((await companionRoadmapAction(request({ ...body, goal: 'Replacement goal' }), id)).status).toBe(400);
    expect((await companionRoadmapAction(request({ ...body, operatorConsent: { ...body.operatorConsent, accepted: false } }), id)).status).toBe(400);
    expect(callApi).not.toHaveBeenCalled();
  });

  it('proxies companion attachment allocation and rejects cross-site revocation', async () => {
    const attachBody = {
      requestId: id,
      filename: 'code.png',
      mimeType: 'image/png',
      size: 1024,
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
    };
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 201, message: 'Created', data: { attachmentId: id, status: 'ALLOCATED' }, trace_id: '' });
    const attachReq = new NextRequest(`${origin}/api/learning-companion/conversations/${id}/attachments`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'x-expected-user-id': 'student' },
      body: JSON.stringify(attachBody),
    });
    const attachRes = await companionAttachment(attachReq, id);
    expect(attachRes.status).toBe(201);
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-companion/conversations/${id}/attachments`, { method: 'POST', body: JSON.stringify(attachBody) }, true, undefined, 'student');

    const completeReq = new NextRequest(`${origin}/api/learning-companion/conversations/${id}/attachments/${id}/complete`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-expected-user-id': 'student' }, body: JSON.stringify({ requestId: id }),
    });
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'Ready', data: { attachmentId: id }, trace_id: '' });
    expect((await companionAttachment(completeReq, id, id, 'complete')).status).toBe(200);
    expect(callApi).toHaveBeenCalledWith(`/learning/api/learning-companion/conversations/${id}/attachments/${id}/complete`, { method: 'POST', body: JSON.stringify({ requestId: id }) }, true, undefined, 'student');

    // Cross-site delete rejected
    const delReq = new NextRequest(origin, { method: 'DELETE', headers: { origin: 'https://foreign.test' } });
    expect((await companionAttachment(delReq, id, id)).status).toBe(403);
  });

  it('streams attachment uploads as bytes and returns owner preview bytes without JSON parsing', async () => {
    const body = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    vi.mocked(uploadAuthenticatedCompanionAttachment).mockResolvedValue(new Response(null, { status: 204 }));
    const upload = new NextRequest(`${origin}/api/learning-companion/conversations/${id}/attachments/${id}/upload`, {
      method: 'PUT', headers: { origin, 'content-type': 'image/png', 'content-length': String(body.byteLength), 'x-expected-user-id': 'student' }, body,
    });
    const uploadResponse = await companionAttachment(upload, id, id, 'upload');
    expect(uploadResponse.status).toBe(204);
    expect(uploadResponse.headers.get('cache-control')).toContain('no-store');
    expect(uploadAuthenticatedCompanionAttachment).toHaveBeenCalledWith(id, id, expect.any(Request));
    const forwardedUpload = vi.mocked(uploadAuthenticatedCompanionAttachment).mock.calls[0]?.[2];
    expect(forwardedUpload?.headers.get('content-type')).toBe('application/octet-stream');

    vi.mocked(fetchAuthenticatedCompanionAttachment).mockResolvedValue(new Response(body, { status: 200, headers: { 'content-type': 'image/png' } }));
    const preview = await companionAttachment(new NextRequest(origin, { headers: { 'x-expected-user-id': 'student' } }), id, id, 'content');
    expect(preview.headers.get('content-type')).toBe('image/png');
    expect(preview.headers.get('cache-control')).toContain('no-store');
    expect(Array.from(new Uint8Array(await preview.arrayBuffer()))).toEqual(Array.from(body));
  });

  it('rejects cross-site, oversized, and unsupported binary uploads before proxying', async () => {
    const requestUpload = (headers: Record<string, string>, originHeader = origin) => new NextRequest(origin, {
      method: 'PUT', headers: { origin: originHeader, ...headers }, body: new Uint8Array([1]),
    });
    expect((await companionAttachment(requestUpload({ 'content-type': 'image/png' }, 'https://evil.test'), id, id, 'upload')).status).toBe(403);
    expect((await companionAttachment(requestUpload({ 'content-type': 'image/png', 'content-length': '5242881' }), id, id, 'upload')).status).toBe(413);
    expect((await companionAttachment(requestUpload({ 'content-type': 'application/json' }), id, id, 'upload')).status).toBe(415);
    expect(uploadAuthenticatedCompanionAttachment).not.toHaveBeenCalled();
  });

  it('enforces the upload byte ceiling while streaming chunked bodies', async () => {
    vi.mocked(uploadAuthenticatedCompanionAttachment).mockImplementation(async (_conversationId, _attachmentId, request) => {
      try { await new Response(request.body).arrayBuffer(); } catch { /* the BFF cancels an oversized stream */ }
      return new Response(null, { status: 503 });
    });
    const requestUpload = new NextRequest(origin, {
      method: 'PUT', headers: { origin, 'content-type': 'image/png', 'x-expected-user-id': 'student' },
      body: new Uint8Array(5 * 1024 * 1024 + 1),
    });
    expect((await companionAttachment(requestUpload, id, id, 'upload')).status).toBe(413);
  });
});

it('bounds context and reveal commands at the same origin boundary', async () => {
  vi.mocked(callApi).mockClear();
  expect((await companionResolveContexts(request({refs: [{kind: 'ITEM', id: 'item.test'}], text: 'private'}))).status).toBe(400);
  expect((await companionRevealPractice(request({requestId: id, expectedRevision: 1, questionId: id, stage: 'EXPLANATION'}, 'https://foreign.test'), id, id)).status).toBe(403);
  expect(callApi).not.toHaveBeenCalled();
});

it('validates and proxies unified history, tasks, sessions, artifacts, and preferences', async () => {
  vi.mocked(callApi).mockClear();
  const reqId = '00000000-0000-4000-8000-000000000012';
  const sessionId = '00000000-0000-4000-8000-000000000013';
  const taskId = '00000000-0000-4000-8000-000000000014';
  const artifactId = '00000000-0000-4000-8000-000000000015';
  const prefId = '00000000-0000-4000-8000-000000000016';

  vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: { schemaVersion: 1, items: [], nextCursor: null }, trace_id: '' });
  expect((await companionUnifiedList(new NextRequest(`${origin}/api/learning-companion/history?limit=15&kind=CONVERSATION`, { headers: { 'x-expected-user-id': 'student' } }), 'history')).status).toBe(200);
  expect(callApi).toHaveBeenLastCalledWith('/learning/api/learning-companion/history?limit=15&kind=CONVERSATION', { method: 'GET' }, true, undefined, 'student');
  expect((await companionUnifiedList(new NextRequest(`${origin}/api/learning-companion/history?kind=CONVERSATION&includeActivity=true`, { headers: { 'x-expected-user-id': 'student' } }), 'history')).status).toBe(200);
  expect(callApi).toHaveBeenLastCalledWith('/learning/api/learning-companion/history?kind=CONVERSATION&includeActivity=true', { method: 'GET' }, true, undefined, 'student');
  expect((await companionUnifiedList(new NextRequest(`${origin}/api/learning-companion/history?ownerId=other`), 'history')).status).toBe(400);
  expect((await companionUnifiedList(new NextRequest(`${origin}/api/learning-companion/tasks?limit=abc`), 'tasks')).status).toBe(400);

  vi.mocked(callApi).mockResolvedValueOnce({ success: true, code: 202, message: 'Accepted', data: { id: sessionId }, trace_id: '' });
  const startBody = { schemaVersion: 1, requestId: reqId, expectedRevision: 1, goal: 'Ôn SQL' };
  expect((await companionStudySessionStart(request(startBody), id)).status).toBe(202);
  expect((await companionStudySessionStart(request(startBody, 'https://evil.test'), id)).status).toBe(403);
  expect((await companionStudySessionRead(new NextRequest(`${origin}/api/learning-companion/conversations/${id}/sessions/${sessionId}`, { headers: { 'x-expected-user-id': 'student' } }), id, sessionId)).status).toBe(200);
  expect((await companionStudySessionCommand(request({ schemaVersion: 1, requestId: reqId, expectedRevision: 1, response: 'JOIN' }), id, sessionId, 'responses')).status).toBe(200);
  expect((await companionStudySessionCommand(request({ schemaVersion: 1, requestId: reqId, expectedRevision: 1 }), id, sessionId, 'hints')).status).toBe(200);
  expect((await companionStudySessionCommand(request({ schemaVersion: 1, requestId: reqId, expectedRevision: 1 }), id, sessionId, 'reveal')).status).toBe(200);
  expect((await companionStudySessionCommand(request({ schemaVersion: 1, requestId: reqId, expectedRevision: 1 }), id, sessionId, 'cancel')).status).toBe(200);

  expect((await companionUnifiedTaskRead(new NextRequest(origin), id, taskId)).status).toBe(200);
  expect((await companionUnifiedTaskCancel(request({ schemaVersion: 1, requestId: reqId, expectedRevision: 1 }), id, taskId)).status).toBe(200);

  expect((await companionUnifiedArtifactRead(new NextRequest(origin), id, artifactId)).status).toBe(200);
  const delArtReq = new NextRequest(`${origin}/api/learning-companion/conversations/${id}/artifacts/${artifactId}`, {
    method: 'DELETE', headers: { origin, 'content-type': 'application/json', 'x-expected-user-id': 'student' },
    body: JSON.stringify({ schemaVersion: 1, requestId: reqId, expectedRevision: 1 }),
  });
  expect((await companionUnifiedArtifactDelete(delArtReq, id, artifactId)).status).toBe(200);
  expect(callApi).toHaveBeenLastCalledWith(`/learning/api/learning-companion/conversations/${id}/artifacts/${artifactId}`,
    { method: 'DELETE', body: JSON.stringify({ schemaVersion: 1, requestId: reqId, expectedRevision: 1 }) }, true, undefined, 'student');

  expect((await companionPreferencesList(new NextRequest(origin))).status).toBe(200);
  expect((await companionPreferencesConfirm(request({ schemaVersion: 1, requestId: reqId, expectedRevision: 0, confirmed: true, preference: { kind: 'AVAILABILITY', value: 20 } }))).status).toBe(200);
  const delPrefReq = new NextRequest(`${origin}/api/learning-companion/preferences/${prefId}`, {
    method: 'DELETE', headers: { origin, 'content-type': 'application/json', 'x-expected-user-id': 'student' },
    body: JSON.stringify({ schemaVersion: 1, requestId: reqId, expectedRevision: 1 }),
  });
  expect((await companionPreferencesForget(delPrefReq, prefId)).status).toBe(200);
});
