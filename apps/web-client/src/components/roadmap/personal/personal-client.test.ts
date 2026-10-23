import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifyPersonalRoadmapMutation, personalApi } from './personal-client';

afterEach(() => vi.unstubAllGlobals());

describe('personal API response normalization', () => {
  it('publishes an explicit verified Operator receipt hint to the same actor channel', () => {
    const messages: unknown[] = [];
    vi.stubGlobal('BroadcastChannel', class {
      constructor(readonly name: string) {}
      postMessage(message: unknown) { messages.push({ name: this.name, message }); }
      close() {}
    });
    notifyPersonalRoadmapMutation('actor-a', { kind: 'lifecycle', planId: 'verified-plan' });
    expect(messages).toEqual([{ name: 'nexedu-personal-roadmaps:actor-a', message: { kind: 'lifecycle', planId: 'verified-plan' } }]);
  });
  it('marks malformed successful responses as uncertain so callers keep the command for an exact retry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>proxy error</html>', { status: 200 })));
    const result = await personalApi('/api/my-roadmaps', { method: 'POST', body: '{"commandId":"stable"}' }, 'actor-a');
    expect(result.success).toBe(false);
    expect(result.code).toBeGreaterThanOrEqual(500);
  });

  it('broadcasts only a successful canonical progress mutation to the actor-scoped channel', async () => {
    const messages: unknown[] = [];
    class TestBroadcastChannel {
      constructor(readonly name: string) {}
      postMessage(message: unknown) { messages.push({ name: this.name, message }); }
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', TestBroadcastChannel);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: { planId: 'plan-a' }, trace_id: '' }), { status: 200 })));

    await personalApi('/api/my-roadmaps/plan-a/progress', { method: 'PUT', body: '{"statusChange":{"placementId":"canonical.a","status":"LEARNING"}}' }, 'actor-a');

    expect(messages).toEqual([{ name: 'nexedu-personal-roadmaps:actor-a', message: { kind: 'progress', planId: 'plan-a' } }]);
  });

  it('does not broadcast reads or unsuccessful mutations', async () => {
    const messages: unknown[] = [];
    class TestBroadcastChannel {
      constructor(readonly name: string) {}
      postMessage(message: unknown) { messages.push(message); }
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', TestBroadcastChannel);
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, message: 'ok', data: null, trace_id: '' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: false, code: 409, message: 'conflict', data: null, trace_id: '' }), { status: 409 })));

    await personalApi('/api/my-roadmaps/plan-a/progress', undefined, 'actor-a');
    await personalApi('/api/my-roadmaps/plan-a/progress', { method: 'PUT', body: '{}' }, 'actor-a');

    expect(messages).toEqual([]);
  });
});
