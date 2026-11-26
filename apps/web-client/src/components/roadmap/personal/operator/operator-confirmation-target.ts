import type { OperatorTaskView } from '@lms/types';

export type OperatorConfirmationTarget = {
  actorId: string;
  taskId: string;
  taskRevision: number;
  operationId: string;
  proposalRevision: number;
  recipeHash: string;
  effectiveHash: string;
};

export function operatorConfirmationTarget(task: OperatorTaskView, actorId: string | null): OperatorConfirmationTarget | null {
  const proposal = task.proposal;
  if (!actorId || !proposal) return null;
  return {
    actorId,
    taskId: task.taskId,
    taskRevision: task.revision,
    operationId: proposal.operationId,
    proposalRevision: proposal.revision,
    recipeHash: proposal.recipeHash,
    effectiveHash: proposal.effectiveHash,
  };
}

export function isCurrentOperatorConfirmationTarget(
  target: OperatorConfirmationTarget,
  task: OperatorTaskView,
  actorId: string | null,
): boolean {
  const current = operatorConfirmationTarget(task, actorId);
  return !!current
    && current.actorId === target.actorId
    && current.taskId === target.taskId
    && current.taskRevision === target.taskRevision
    && current.operationId === target.operationId
    && current.proposalRevision === target.proposalRevision
    && current.recipeHash === target.recipeHash
    && current.effectiveHash === target.effectiveHash;
}
