import { describe, expect, it, vi } from 'vitest';
import { UnitExplanationController } from '../../src/draft-assistance/unit-explanation.controller.js';

function response() {
  const res: any = {
    statusCode: 200,
    body: undefined,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return body; },
  };
  return res;
}

describe('UnitExplanationController', () => {
  it('returns generated Unit assistance and its canonical question in the standard API envelope', async () => {
    const result = {
      intent: 'SUMMARY', question: 'What are the key ideas in this Unit?',
      answer: 'A generated factual summary.',
      claims: [{ text: 'A generated factual summary.', supports: [{ sourceId: 'a'.repeat(64), version: 'v1', locator: 'Section 2', quote: 'Exact source passage' }] }],
      label: 'Generated from reviewed Unit sources', status: 'PROPOSED',
      provider: 'gemini', model: 'gemini-3.8-flash', fallback: { kind: 'READ_UNIT', unitId: 'unit-1' },
    };
    const service = { assist: vi.fn(async () => result) };
    const controller = new UnitExplanationController(service as never);
    const res = response();

    await controller.assist('unit-1', { intent: 'SUMMARY' }, {
      headers: { 'x-trace-id': 'trace-unit-ai', 'x-user-id': 'learner-1', 'x-user-role': 'LEARNER' },
      params: { unitId: 'unit-1' }, query: {}, method: 'POST', url: '/api/learning-units/unit-1/assistance',
    } as never, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      success: true, code: 200, message: 'Unit assistance loaded', data: result, trace_id: 'trace-unit-ai',
    });
    expect(service.assist).toHaveBeenCalledWith('unit-1', { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });
  });

  it('maps only typed safe service errors to the standard failure envelope', async () => {
    const service = { assist: vi.fn(async () => { throw new Error('raw provider body must not escape'); }) };
    const controller = new UnitExplanationController(service as never);
    const res = response();

    await controller.assist('unit-1', { intent: 'EXPLAIN' }, {
      headers: { 'x-trace-id': 'trace-unit-error' }, params: { unitId: 'unit-1' }, query: {}, method: 'POST', url: '/api/learning-units/unit-1/assistance',
      user: { userId: 'learner-1', userRole: 'LEARNER' },
    } as never, res);

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({
      success: false, code: 500, message: 'Unit assistance request failed', data: null, trace_id: 'trace-unit-error',
    });
    expect(JSON.stringify(res.body)).not.toContain('raw provider body');
  });
});
