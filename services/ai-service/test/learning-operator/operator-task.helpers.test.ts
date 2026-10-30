import { describe, expect, it, vi } from 'vitest';
import { operatorError, operatorRequestHash, maskOperatorGoal, OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';

describe('AI Operator task helpers', () => {
  it('uses the shared canonical hash and keeps safe error codes stable', () => {
    expect(operatorRequestHash({ b: 2, a: 1 })).toBe('43258cff783fe7036d8a43033f830adfc60ec037382473548ac742b888292777');
    expect(operatorError('UNKNOWN_OUTCOME').code).toBe('UNKNOWN_OUTCOME');
    expect(operatorError('UNKNOWN_OUTCOME').statusCode).toBe(409);
  });

  it('masks sensitive goal text before it enters persisted operator summaries', () => {
    expect(maskOperatorGoal('use email person@example.com with api_key=superSecret')).toBe('use email [email] with [credential]');
  });

  it('fails closed before persistence when the Learning owner admission task id does not match the actor/request pair', async () => {
    const transaction = vi.fn();
    const service = new OperatorTaskService({ $transaction: transaction } as never, {} as never);
    const input = { requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21', kind: 'GOAL_TO_SKILLS', goal: 'Learn TypeScript',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } };

    await expect(service.start({ userId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', userRole: 'learner', traceId: 'trace-1' }, input,
      undefined, { taskId: '11111111-1111-4111-8111-111111111111', requestId: input.requestId, status: 'QUEUED',
        controlEpoch: 1, expiresAt: '2026-10-30T12:00:00.000Z', replayed: false }))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    expect(transaction).not.toHaveBeenCalled();
  });
});
