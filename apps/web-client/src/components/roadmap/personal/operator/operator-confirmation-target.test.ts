import { describe, expect, it } from 'vitest';
import type { OperatorTaskView } from '@lms/types';
import { isCurrentOperatorConfirmationTarget, operatorConfirmationTarget } from './operator-confirmation-target';
import { canConfirmOperatorTask, operatorConfirmationBody } from './learning-operator-state';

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

  it('confirms a V2 item preview with the exact operation and recipe hashes', () => {
    const taskView = {
      taskId: '11111111-1111-4111-8111-111111111111', revision: 7, kind: 'EDIT_OWNED_ROADMAP',
      status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR', toolTrace: [],
      proposal: { operationId: '22222222-2222-4222-8222-222222222222', revision: 2, recipeHash: 'a'.repeat(64),
        effectiveHash: 'b'.repeat(64), operationStatus: 'DRAFT', title: 'Backend', skillRoadmapIds: [],
        edit: { kind: 'EDIT_OWNED_ROADMAP', planId: '33333333-3333-4333-8333-333333333333', title: 'Backend',
          status: 'ACTIVE', revision: 4, operation: { kind: 'ITEM_UPDATE', noOp: false, placementId: 'placement.java',
            importanceChanged: true, contextChanged: false,
            before: { importance: 'RECOMMENDED', contextLength: 0, privateTitleChanged: false, privateDescriptionLength: 0 },
            after: { importance: 'OPTIONAL', contextLength: 0, privateTitleChanged: false, privateDescriptionLength: 0 } } },
      },
    } as unknown as OperatorTaskView;
    const target = operatorConfirmationTarget(taskView, 'learner-1');

    expect(canConfirmOperatorTask(taskView, true)).toBe(true);
    expect(target && isCurrentOperatorConfirmationTarget(target, taskView, 'learner-1')).toBe(true);
    expect(operatorConfirmationBody(taskView, '44444444-4444-4444-8444-444444444444')).toEqual({
      requestId: '44444444-4444-4444-8444-444444444444', expectedTaskRevision: 7,
      operationId: '22222222-2222-4222-8222-222222222222', proposalRevision: 2,
      recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64),
    });
  });
});
