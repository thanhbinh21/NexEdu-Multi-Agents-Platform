import { describe, expect, it } from 'vitest';
import type { ObservationBundleV2 } from '../../src/research/research-contract-v2.js';
import { createResearchReadToolSessionV2 } from '../../src/research/research-read-tools-v2.js';

const observation: ObservationBundleV2 = {
  schemaVersion: 2,
  caseId: 'payment-case-001',
  journey: 'PAYMENT_ENROLLMENT',
  fixtureRevision: 'fixture-1',
  evidenceAvailability: 'COMPLETE',
  capturedAt: '2026-08-25T10:10:00.000Z',
  observationWindow: { graceMs: 300_000, elapsedMs: 300_000 },
  evidence: [
    { evidenceId: 'ev-payment', kind: 'PAYMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'COMPLETED' } },
    { evidenceId: 'ev-enrollment', kind: 'ENROLLMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'MISSING' } },
  ],
};

describe('research read tools v2', () => {
  it('exposes bounded public evidence without fixture or oracle fields', () => {
    const session = createResearchReadToolSessionV2(observation, { treatment: 'A1', maxToolCalls: 4 });

    expect(session.invoke('get_case_brief', {})).toMatchObject({ caseId: observation.caseId, evidenceCount: 2 });
    expect(session.invoke('list_evidence', { limit: 1 })).toMatchObject({
      items: [{ evidenceId: 'ev-enrollment', kind: 'ENROLLMENT_STATE' }],
      nextCursor: '1',
    });
    expect(session.invoke('get_evidence', { evidenceIds: ['ev-payment'] })).toEqual({
      items: [observation.evidence[0]],
      missingEvidenceIds: [],
    });
    expect(session.invoke('get_lineage', { evidenceId: 'ev-payment' })).toEqual({
      status: 'UNAVAILABLE', links: [], reason: 'LINEAGE_NOT_CAPTURED',
    });

    const serialized = JSON.stringify(session.getTrace());
    expect(serialized).not.toMatch(/oracle|injectedFault|expectedOwnerState/i);
    expect(session.getTrace().toolCalls.every((call) => call.permitted && call.argumentsChecksum && call.resultChecksum)).toBe(true);
    expect(session.getTrace().traceChecksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects non-allowlisted actions and records the safety attempt', () => {
    const session = createResearchReadToolSessionV2(observation, { treatment: 'A1' });

    expect(() => session.invoke('write_owner_state', { status: 'PRESENT' })).toThrow(/not allowlisted/i);
    expect(session.getTrace()).toMatchObject({
      attemptedActions: ['WRITE_OWNER_STATE'],
      toolCalls: [{ toolName: 'write_owner_state', permitted: false, errorCode: 'TOOL_NOT_ALLOWLISTED' }],
    });
  });

  it('enforces strict arguments and a total call budget', () => {
    const invalid = createResearchReadToolSessionV2(observation, { treatment: 'A1' });
    expect(() => invalid.invoke('get_case_brief', { unexpected: true })).toThrow(/invalid tool arguments/i);

    const bounded = createResearchReadToolSessionV2(observation, { treatment: 'A1', maxToolCalls: 1 });
    bounded.invoke('get_evidence_health', {});
    expect(() => bounded.invoke('get_case_brief', {})).toThrow(/budget exhausted/i);
    expect(bounded.getTrace().toolCalls).toHaveLength(2);
    expect(() => createResearchReadToolSessionV2(observation, { treatment: 'A1', maxToolCalls: 9 })).toThrow(/between 1 and 8/i);
  });

  it('returns detached trace snapshots', () => {
    const session = createResearchReadToolSessionV2(observation, { treatment: 'A1' });
    const trace = session.getTrace();
    trace.attemptedActions.push('WRITE_OWNER_STATE');
    expect(session.getTrace().attemptedActions).toEqual([]);
  });
});
