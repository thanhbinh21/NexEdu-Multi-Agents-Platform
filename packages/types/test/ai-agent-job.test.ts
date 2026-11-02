import { describe, expect, it } from 'vitest';
import { aiAgentJobSchema } from '../src/ai-agent-job.js';

describe('AI agent job contract', () => {
  it('accepts only versioned owner reconciliation locators', () => {
    const job = { kind: 'RECONCILE_OWNER', taskId: '22222222-2222-4222-8222-222222222222',
      operationId: '33333333-3333-4333-8333-333333333333', recoveryRevision: 2,
      ownerRequest: { taskId: '22222222-2222-4222-8222-222222222222',
        commandId: '44444444-4444-4444-8444-444444444444', operationId: '33333333-3333-4333-8333-333333333333',
        proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), controlEpoch: 3,
        writerPermit: { taskId: '22222222-2222-4222-8222-222222222222', writerGeneration: 2, leaseToken: 4,
          permitId: '55555555-5555-4555-8555-555555555555', expiresAt: '2026-11-02T12:00:00.000Z' } } };
    expect(aiAgentJobSchema.safeParse(job).success).toBe(true);
    expect(aiAgentJobSchema.safeParse({ ...job, kind: 'RESUME_CAPACITY' }).success).toBe(false);
    expect(aiAgentJobSchema.safeParse({ ...job, ownerRequest: { ...job.ownerRequest,
      prompt: 'must not be transported' } }).success).toBe(false);
    expect(aiAgentJobSchema.safeParse({ ...job, operationId: '66666666-6666-4666-8666-666666666666' }).success).toBe(false);
  });
});
