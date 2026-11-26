import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { RESEARCH_GRAPH_V2_BOUNDS, researchExecutionJournalV2Schema } from '@lms/types';

describe('Vibi Research checkpoint routing', () => {
  it('accepts and preserves a Vibi provider pin in the durable step intent', () => {
    const journal = researchExecutionJournalV2Schema.parse({
      version: 2,
      engine: 'LANGGRAPH_V2',
      boundsVersion: RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
      taskWorkflowEpoch: 3,
      cursor: 'PLAN',
      asOf: '2026-11-26T00:00:00.000Z',
      steps: {
        'plan-1': {
          stepId: 'plan-1',
          phase: 'PLAN',
          status: 'CLAIMED',
          logicalRevision: 1,
          basisHash: 'a'.repeat(64),
          attemptIds: [randomUUID()],
          currentIntent: {
            requestId: randomUUID(),
            stepId: 'plan-1',
            phase: 'PLAN',
            logicalRevision: 1,
            attemptOrdinal: 1,
            basisHash: 'a'.repeat(64),
            taskWorkflowEpoch: 3,
            resourceRevision: 1,
            asOf: '2026-11-26T00:00:00.000Z',
            effectiveDeadlineAt: '2026-11-26T00:00:45.000Z',
            inputHash: 'b'.repeat(64),
            sourcePolicyVersion: 'publisher-index-v1',
            providerPin: 'vibi',
          },
        },
      },
    });

    expect(journal.steps['plan-1']?.currentIntent?.providerPin).toBe('vibi');
  });
});
