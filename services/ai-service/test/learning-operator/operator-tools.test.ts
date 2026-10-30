import { describe, expect, it } from 'vitest';
import { stableOwnerOperationId } from '../../src/learning-operator/operator-tools.js';

describe('OperatorTools owner request identity', () => {
  it('reuses one owner operation id for the same task proposal revision', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const first = stableOwnerOperationId(taskId, 2);
    expect(first).toBe(stableOwnerOperationId(taskId, 2));
    expect(first).not.toBe(stableOwnerOperationId(taskId, 3));
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  });
});
