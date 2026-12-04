import { describe, expect, it, vi } from 'vitest';
import * as contracts from '../src/index.js';

const job = { schemaVersion: 2, jobId: '11111111-1111-4111-8111-111111111111',
  kind: 'RUN_OPERATOR', targetId: '22222222-2222-4222-8222-222222222222', targetRevision: 1,
  deliveryRevision: 1, writerGeneration: 1, profileVersion: 'operator-v1', expiresAt: '2026-11-12T12:00:00.000Z' };
const envelope = { event_id: `${job.jobId}:1`, event_type: 'ai.background.jobs.v2', schema_version: 1,
  timestamp: '2026-11-11T12:00:00.000Z', trace_id: 'fixture', data: job };

describe('AI background job v2 contract', () => {
  it('routes only reference-bound RUN_CHILD and JOIN_CHILD events through v4', () => {
    for (const kind of ['RUN_CHILD', 'JOIN_CHILD']) {
      const data = { ...job, schemaVersion: 4, kind, workflowEpoch: 2 };
      expect(contracts.aiBackgroundJobAnySchema.safeParse(data).success).toBe(true);
      expect(contracts.parseAiBackgroundJobEnvelope(JSON.stringify({ ...envelope, data })).data).toEqual(data);
      for (const patch of [{ schemaVersion: 2 }, { schemaVersion: 3 }, { kind: 'RUN_RESEARCH' },
        { workflowEpoch: 0 }, { messages: [] }, { sourceText: 'private' }]) {
        expect(contracts.aiBackgroundJobAnySchema.safeParse({ ...data, ...patch }).success).toBe(false);
      }
    }
  });
  it('exports a strict reference-only schema for both runnable targets', () => {
    expect(contracts).toHaveProperty('aiBackgroundJobSchema');
    const schema = contracts.aiBackgroundJobSchema;
    expect(schema.parse(job)).toEqual(job);
    expect(schema.parse({ ...job, kind: 'RUN_COMPANION' }).kind).toBe('RUN_COMPANION');
    for (const patch of [{ schemaVersion: 1 }, { kind: 'RECONCILE_OWNER' }, { targetId: 'not-uuid' },
      { targetRevision: 0 }, { deliveryRevision: 0 }, { writerGeneration: 0 }, { targetRevision: 1.5 },
      { targetRevision: Number.MAX_SAFE_INTEGER + 1 }, { profileVersion: '' }, { profileVersion: 'x'.repeat(257) },
      { expiresAt: 'tomorrow' }, { prompt: 'private' }, { ownerRequest: {} }, { token: 'private' }]) {
      expect(schema.safeParse({ ...job, ...patch }).success).toBe(false);
    }
  });

  it('checks the entire encoded envelope byte cap before JSON parsing', () => {
    expect(contracts).toHaveProperty('parseAiBackgroundJobEnvelope');
    const parse = contracts.parseAiBackgroundJobEnvelope;
    expect(parse(JSON.stringify(envelope)).data).toEqual(job);
    const prefix = JSON.stringify({ ...envelope, trace_id: '' });
    const atLimit = JSON.stringify({ ...envelope, trace_id: 'x'.repeat(16_384 - new TextEncoder().encode(prefix).length) });
    expect(new TextEncoder().encode(atLimit).length).toBe(16_384);
    expect(parse(atLimit).data.jobId).toBe(job.jobId);
    const spy = vi.spyOn(JSON, 'parse');
    try {
      expect(() => parse(`${atLimit} `)).toThrow('AI_BACKGROUND_ENVELOPE_TOO_LARGE');
      expect(() => parse(JSON.stringify({ ...envelope, trace_id: '界'.repeat(6_000) }))).toThrow('AI_BACKGROUND_ENVELOPE_TOO_LARGE');
      expect(spy).not.toHaveBeenCalled();
    } finally { spy.mockRestore(); }
  });

  it('binds deterministic event identity and rejects extra authority fields', () => {
    expect(contracts).toHaveProperty('parseAiBackgroundJobEnvelope');
    const parse = contracts.parseAiBackgroundJobEnvelope;
    for (const patch of [{ event_id: job.jobId }, { event_id: `${job.jobId}:2` },
      { event_type: 'ai.agent.jobs.v1' }, { actorId: job.targetId }]) {
      expect(() => parse(JSON.stringify({ ...envelope, ...patch }))).toThrow();
    }
    expect(() => parse('{')).toThrow('INVALID_AI_BACKGROUND_ENVELOPE');
    expect(parse(JSON.stringify({ ...envelope, event_type: 'ai.background.jobs.v2.retry-30s' })).data).toEqual(job);
  });

  it('keeps V3 Research RUN_RESEARCH and JOIN_RESEARCH wire contract unchanged and locator-only', () => {
    const runJob = {
      schemaVersion: 3,
      jobId: '33333333-3333-4333-8333-333333333333',
      kind: 'RUN_RESEARCH',
      targetId: '44444444-4444-4444-8444-444444444444',
      targetRevision: 1,
      deliveryRevision: 1,
      writerGeneration: 5,
      workflowEpoch: 1,
      profileVersion: 'deepseek-v4-flash-v1',
      expiresAt: '2026-12-01T12:00:00.000Z',
    };
    const joinJob = { ...runJob, kind: 'JOIN_RESEARCH', targetRevision: 4 };
    expect(contracts.aiBackgroundJobV3Schema.parse(runJob)).toEqual(runJob);
    expect(contracts.aiBackgroundJobV3Schema.parse(joinJob)).toEqual(joinJob);
    expect(contracts.aiBackgroundJobV3Schema.safeParse({ ...runJob, reportText: 'forbidden' }).success).toBe(false);
    expect(contracts.aiBackgroundJobV3Schema.safeParse({ ...runJob, ownerId: 'forbidden' }).success).toBe(false);
  });
});
