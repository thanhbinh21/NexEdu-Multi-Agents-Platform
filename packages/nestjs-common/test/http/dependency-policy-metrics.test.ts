import { beforeEach, describe, expect, it, vi } from 'vitest';

const recorders = vi.hoisted(() => ({
  attempt: vi.fn(),
  retry: vi.fn(),
  breakerOpen: vi.fn(),
  finish: vi.fn(),
}));

vi.mock('../../src/http/dependency-metrics', () => ({ dependencyMetrics: recorders }));

import { callDependency, DependencyCallError } from '../../src/http/dependency-policy';

describe('dependency policy metric effects', () => {
  beforeEach(() => vi.clearAllMocks());

  it('labels an execute-stage timeout NOT_SENT when the transport confirms no dispatch', async () => {
    const execute = vi.fn().mockRejectedValue(new DependencyCallError('DEADLINE_EXCEEDED', { effect: 'NOT_SENT' }));

    await expect(callDependency({
      dependency: 'auth', capability: 'user-read', operation: 'READ', deadlineAt: Date.now() + 5_000, execute,
    })).rejects.toMatchObject({ code: 'DEADLINE_EXCEEDED', effect: 'NOT_SENT' });

    expect(recorders.finish).toHaveBeenCalledWith('auth', 'timeout', expect.any(Number), 'not_sent');
  });
});
