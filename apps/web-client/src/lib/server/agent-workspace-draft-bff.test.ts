import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { callApi } from '@/lib/server/api-client';
import { DELETE, GET, POST } from '@/app/api/agent-workspace/drafts/[mode]/route';

vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn() }));
const origin = 'http://localhost:3000';
const actorHeaders = { Origin: origin, 'Content-Type': 'application/json', 'x-expected-user-id': 'actor-1' };
const id = 'a65f9638-b8f5-4a4f-a6bb-cd888f5abda1';
const context = (mode: string) => ({ params: Promise.resolve({ mode }) });

beforeEach(() => vi.clearAllMocks());

describe('Agent workspace draft BFF', () => {
  it('reads only the authenticated actor draft with private no-store headers', async () => {
    const upstream = { success: true, code: 200, message: 'OK', data: null, trace_id: '' };
    vi.mocked(callApi).mockResolvedValue(upstream);
    const response = await GET(new NextRequest(`${origin}/api/agent-workspace/drafts/operator`, { headers: actorHeaders }), context('operator'));
    expect(callApi).toHaveBeenCalledWith('/learning/api/agent-workspace/drafts/operator', { method: 'GET' }, true, undefined, 'actor-1');
    expect(response.headers.get('cache-control')).toBe('no-store, private');
    expect(await response.json()).toEqual(upstream);
  });

  it('validates strict mode content and CSRF before saving or clearing', async () => {
    const save = { expectedDraftId: null, expectedRevision: 0, requestId: id, content: { mode: 'OPERATOR', text: 'Learn SQL' } };
    const upstream = { success: true, code: 200, message: 'Saved', data: { id, mode: 'OPERATOR', revision: 1, content: save.content, expiresAt: '2026-11-19T00:00:00.000Z' }, trace_id: '' };
    vi.mocked(callApi).mockResolvedValue(upstream);
    const response = await POST(new NextRequest(`${origin}/api/agent-workspace/drafts/operator`, { method: 'POST', headers: actorHeaders, body: JSON.stringify(save) }), context('operator'));
    expect(callApi).toHaveBeenCalledWith('/learning/api/agent-workspace/drafts/operator', { method: 'POST', body: JSON.stringify(save) }, true, undefined, 'actor-1');
    expect(response.status).toBe(200);

    vi.clearAllMocks();
    const foreignContent = await POST(new NextRequest(`${origin}/api/agent-workspace/drafts/operator`, { method: 'POST', headers: actorHeaders, body: JSON.stringify({ ...save, content: { ...save.content, actorId: 'forged' } }) }), context('operator'));
    const wrongMode = await POST(new NextRequest(`${origin}/api/agent-workspace/drafts/operator`, { method: 'POST', headers: actorHeaders, body: JSON.stringify({ ...save, content: { mode: 'COMPANION', text: 'Hello' } }) }), context('operator'));
    const noOrigin = await DELETE(new NextRequest(`${origin}/api/agent-workspace/drafts/operator`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedDraftId: null, expectedRevision: 0, requestId: id }) }), context('operator'));
    expect([foreignContent.status, wrongMode.status, noOrigin.status]).toEqual([400, 400, 403]);
    expect(callApi).not.toHaveBeenCalled();
  });
});
