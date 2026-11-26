import { describe, expect, it } from 'vitest';
import type { OperatorTaskView } from '@lms/types';
import { isCurrentOperatorConfirmationTarget, operatorConfirmationTarget } from './operator-confirmation-target';

const task = {
  taskId: 'task-1', revision: 4, proposal: {
    operationId: 'operation-1', revision: 2, recipeHash: 'recipe-a', effectiveHash: 'effective-a',
  },
} as OperatorTaskView;

describe('operator confirmation target', () => {
  it('binds confirmation to the actor and exact task proposal snapshot', () => {
    const target = operatorConfirmationTarget(task, 'learner-1');
    expect(target).toMatchObject({ actorId: 'learner-1', taskRevision: 4, proposalRevision: 2, recipeHash: 'recipe-a' });
    expect(target && isCurrentOperatorConfirmationTarget(target, task, 'learner-1')).toBe(true);
    expect(target && isCurrentOperatorConfirmationTarget(target, task, 'learner-2')).toBe(false);
    expect(target && isCurrentOperatorConfirmationTarget(target, { ...task, revision: 5 }, 'learner-1')).toBe(false);
    expect(target && isCurrentOperatorConfirmationTarget(target, {
      ...task, proposal: { ...task.proposal!, effectiveHash: 'effective-b' },
    }, 'learner-1')).toBe(false);
  });
});
