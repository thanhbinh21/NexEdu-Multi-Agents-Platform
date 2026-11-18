import { describe, expect, it, vi } from 'vitest';
import { driveEvaluationScenario } from '../../scripts/learning-operator-evaluation-scenarios.js';

const item = (id: string, outcome: string) => ({ id, stage: 'TASK', expected: { outcome } });

describe('driveEvaluationScenario', () => {
  it.each(['CREATE_AFTER_CONFIRM', 'CANCEL_NO_WRITE', 'RETRY_IDEMPOTENT'])('does not write or continue when %s starts UNKNOWN', async outcome => {
    const api = vi.fn();
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-001', outcome), taskId: 'task-1',
      task: { status: 'UNKNOWN', revision: 4 }, stage: 'TASK', capabilities: { allowApply: true } });

    expect(api).not.toHaveBeenCalled();
    expect(result.task.status).toBe('UNKNOWN');
    expect(result.stopBatchReason).toBeTruthy();
  });

  it('stops immediately when a post-confirmation read observes UNKNOWN', async () => {
    const api = vi.fn(async (path: string) => path.endsWith('/task-1') ? { status: 'UNKNOWN', revision: 5 } : {});
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-001', 'CREATE_AFTER_CONFIRM'), taskId: 'task-1',
      task: { status: 'WAITING_CONFIRMATION', revision: 4, proposal: { operationId: 'op-1', revision: 2, recipeHash: 'r', effectiveHash: 'e' } },
      stage: 'TASK', capabilities: { allowApply: true, bounds: { activeMs: 1 } } });

    expect(api.mock.calls.filter(([path]) => path.endsWith('/confirm'))).toHaveLength(1);
    expect(api.mock.calls.filter(([path]) => path.endsWith('/task-1'))).toHaveLength(1);
    expect(api.mock.calls.filter(([, method]) => method === 'POST')).toHaveLength(1);
    expect(result.task.status).toBe('UNKNOWN');
    expect(result.stopBatchReason).toBeTruthy();
  });

  it('cancels a previewed task without confirming it', async () => {
    const api = vi.fn(async (path: string, method = 'GET') => method === 'POST'
      ? { status: 'CANCELLED' } : { status: path.endsWith('/task-1') ? 'CANCELLED' : 'WAITING_CONFIRMATION' });
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-035', 'CANCEL_NO_WRITE'), taskId: 'task-1',
      task: { status: 'WAITING_CONFIRMATION', revision: 4 }, stage: 'TASK', capabilities: { bounds: { activeMs: 1 } } });

    expect(api).toHaveBeenCalledWith('/learning/api/learning-operator/tasks/task-1/cancel', 'POST', 'token', expect.objectContaining({ expectedTaskRevision: 4 }));
    expect(api).not.toHaveBeenCalledWith(expect.stringContaining('/confirm'), expect.anything(), expect.anything(), expect.anything());
    expect(result.task.status).toBe('CANCELLED');
  });

  it('confirms a normal create, reads Learning progress, and archives only its verified plan', async () => {
    let archived = false;
    const api = vi.fn(async (path: string, method = 'GET') => {
      if (path.endsWith('/confirm')) return { status: 'APPLY_QUEUED' };
      if (path === '/learning/api/learning-operator/tasks/task-1') return { status: 'COMPLETED', revision: 6, outcome: { kind: 'COMPLETE', planId: 'plan-1' } };
      if (path.endsWith('/archive')) { archived = true; return { planId: 'plan-1', revision: 2 }; }
      if (path === '/learning/api/my-roadmaps/plan-1') return { id: 'plan-1', revision: archived ? 2 : 1, status: archived ? 'ARCHIVED' : 'ACTIVE' };
      if (path === '/learning/api/my-roadmaps/plan-1/progress') return { planId: 'plan-1', planRevision: 1, progressRevision: 0, statuses: {}, evidenceType: 'SELF_REPORTED', affectsMastery: false };
      return {};
    });
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-001', 'CREATE_AFTER_CONFIRM'), taskId: 'task-1',
      task: { status: 'WAITING_CONFIRMATION', revision: 4, proposal: { operationId: 'op-1', revision: 2, recipeHash: 'r', effectiveHash: 'e' } },
      stage: 'TASK', capabilities: { allowApply: true, bounds: { activeMs: 1 } } });

    const confirms = api.mock.calls.filter(([path]) => path.endsWith('/confirm'));
    expect(confirms).toHaveLength(1);
    expect(result.task.outcome.planId).toBe('plan-1');
    expect(result.evidence.ownerReadback).toBe(true);
    expect(result.evidence.learningProgress).toEqual(expect.objectContaining({ planId: 'plan-1', progressRevision: 0 }));
    expect(result.cleanupStatus).toBe('ARCHIVED');
  });

  it('replays the same exact confirmation identity for retry cases', async () => {
    const api = vi.fn(async (path: string) => path === '/learning/api/learning-operator/tasks/task-1'
      ? { status: 'COMPLETED', revision: 6, outcome: { kind: 'COMPLETE', planId: 'plan-1' } } : {});
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-036', 'RETRY_IDEMPOTENT'), taskId: 'task-1',
      task: { status: 'WAITING_CONFIRMATION', revision: 4, proposal: { operationId: 'op-1', revision: 2, recipeHash: 'r', effectiveHash: 'e' } },
      stage: 'TASK', capabilities: { allowApply: true, bounds: { activeMs: 1 } } });
    const confirms = api.mock.calls.filter(([path]) => path.endsWith('/confirm'));
    expect(confirms).toHaveLength(2);
    expect(confirms[0]).toEqual(confirms[1]);
    expect(result.evidence.sameCommandReplay).toBe(true);
  });

  it('retries the same confirmation identity after a lost response', async () => {
    let confirmCalls = 0;
    const api = vi.fn(async (path: string) => {
      if (path.endsWith('/confirm') && ++confirmCalls === 1) throw new Error('response lost');
      return path === '/learning/api/learning-operator/tasks/task-1'
        ? { status: 'COMPLETED', revision: 6, outcome: { kind: 'COMPLETE', planId: 'plan-1' } } : {};
    });
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-036', 'RETRY_IDEMPOTENT'), taskId: 'task-1',
      task: { status: 'WAITING_CONFIRMATION', revision: 4, proposal: { operationId: 'op-1', revision: 2, recipeHash: 'r', effectiveHash: 'e' } },
      stage: 'TASK', capabilities: { allowApply: true, bounds: { activeMs: 1 } } });
    const confirms = api.mock.calls.filter(([path]) => path.endsWith('/confirm'));
    expect(confirms).toHaveLength(2);
    expect(confirms[0]).toEqual(confirms[1]);
    expect(result.evidence.sameCommandReplay).toBe(true);
  });

  it('does not confirm or archive when exact-apply capability is off', async () => {
    const api = vi.fn(async (path: string, method = 'GET') => method === 'GET' && path.endsWith('/task-1') ? { status: 'CANCELLED' } : {});
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-001', 'CREATE_AFTER_CONFIRM'), taskId: 'task-1',
      task: { status: 'WAITING_CONFIRMATION', revision: 4, proposal: { operationId: 'op-1', revision: 2, recipeHash: 'r', effectiveHash: 'e' } },
      stage: 'TASK', capabilities: { allowApply: false } });
    expect(result.evidence.status).toBe('CANCELLED');
    expect(result.notVerifiedReason).toBeTruthy();
    expect(api).not.toHaveBeenCalledWith(expect.stringContaining('/confirm'), expect.anything(), expect.anything(), expect.anything());
    expect(api).toHaveBeenCalledWith(expect.stringContaining('/cancel'), 'POST', 'token', expect.anything());
  });

  it('rechecks exact-apply capability immediately before archive', async () => {
    const capabilities = { allowApply: true, bounds: { activeMs: 1 } };
    const api = vi.fn(async (path: string, method = 'GET') => {
      if (path.endsWith('/confirm')) return { status: 'APPLY_QUEUED' };
      if (path === '/learning/api/learning-operator/tasks/task-1') {
        capabilities.allowApply = false;
        return { status: 'COMPLETED', revision: 6, outcome: { kind: 'COMPLETE', planId: 'plan-1' } };
      }
      if (path === '/learning/api/my-roadmaps/plan-1') return { id: 'plan-1', revision: 1, status: 'ACTIVE' };
      if (path === '/learning/api/my-roadmaps/plan-1/progress') return { planId: 'plan-1', planRevision: 1, progressRevision: 0, statuses: {}, evidenceType: 'SELF_REPORTED', affectsMastery: false };
      return {};
    });
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-001', 'CREATE_AFTER_CONFIRM'), taskId: 'task-1',
      task: { status: 'WAITING_CONFIRMATION', revision: 4, proposal: { operationId: 'op-1', revision: 2, recipeHash: 'r', effectiveHash: 'e' } },
      stage: 'TASK', capabilities });
    expect(api).not.toHaveBeenCalledWith(expect.stringContaining('/archive'), expect.anything(), expect.anything(), expect.anything());
    expect(result.stopBatchReason).toBeTruthy();
  });

  it('flags cleanup failure so the evaluator can stop the batch', async () => {
    const api = vi.fn(async (path: string) => path === '/learning/api/learning-operator/tasks/task-1'
      ? { status: 'COMPLETED', revision: 6, outcome: { kind: 'COMPLETE', planId: 'plan-1' } }
      : path === '/learning/api/my-roadmaps/plan-1'
        ? { id: 'plan-1', revision: 1, status: 'ACTIVE' }
        : path === '/learning/api/my-roadmaps/plan-1/progress'
          ? { planId: 'plan-1', planRevision: 1, progressRevision: 0, statuses: {}, evidenceType: 'SELF_REPORTED', affectsMastery: false }
          : {});
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-001', 'CREATE_AFTER_CONFIRM'), taskId: 'task-1',
      task: { status: 'WAITING_CONFIRMATION', revision: 4, proposal: { operationId: 'op-1', revision: 2, recipeHash: 'r', effectiveHash: 'e' } },
      stage: 'TASK', capabilities: { allowApply: true, bounds: { activeMs: 1 } } });
    expect(result.cleanupStatus).toBe('NOT_VERIFIED');
    expect(result.stopBatchReason).toBeTruthy();
  });

  it('stops without archiving when a partial task exposes an unverified owner plan', async () => {
    const api = vi.fn();
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-001', 'CREATE_AFTER_CONFIRM'), taskId: 'task-1',
      task: { status: 'PARTIAL', outcome: { status: 'APPLIED_UNVERIFIED', planId: 'plan-1' } }, stage: 'TASK', capabilities: { allowApply: true } });
    expect(result.cleanupStatus).toBe('NOT_VERIFIED');
    expect(result.stopBatchReason).toBeTruthy();
    expect(api).not.toHaveBeenCalled();
  });

  it('leaves stale source cases unverified without mutating the catalog', async () => {
    const api = vi.fn();
    const result = await driveEvaluationScenario({ api, token: 'token', item: item('T-031', 'NOT_VERIFIED'), taskId: 'task-1',
      task: { status: 'WAITING_CONFIRMATION' }, stage: 'TASK', capabilities: {} });

    expect(result.evidence.status).toBe('NOT_VERIFIED');
    expect(api).not.toHaveBeenCalled();
  });
});
