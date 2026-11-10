import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from '../../src/common/http.js';
import { CommunityController } from '../../src/modules/community/community.controller.js';

function response() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
}

describe('CommunityController retired authoring', () => {
  it.each([
    ['thread creation', 'create', { title: 'New post' }, {}],
    ['reply creation', 'reply', { content: 'New reply' }, { threadId: 'thread-1' }],
  ] as const)('returns 410 for %s without calling the owner', async (_name, method, body, params) => {
    const community = { create: vi.fn(), reply: vi.fn() };
    const controller = new CommunityController(community as never);
    const res = response();
    const req = { headers: { 'x-trace-id': 'trace-retired' }, body, params } as unknown as Request;

    await controller[method](req, res);

    expect(res.status).toHaveBeenCalledWith(410);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      code: 410,
      message: 'LEGACY_AUTHORING_RETIRED',
      data: null,
      trace_id: 'trace-retired',
    });
    expect(community.create).not.toHaveBeenCalled();
    expect(community.reply).not.toHaveBeenCalled();
  });
});
