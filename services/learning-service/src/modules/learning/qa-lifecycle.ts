import type { QaBusinessState, QaPermissions } from '@lms/types';

export type { QaBusinessState } from '@lms/types';

export interface QaLifecycleQuestion {
  state: QaBusinessState;
  lockedAt: Date | null;
  isHidden: boolean;
  deletedAt: Date | null;
}

export interface QaLifecycleActor {
  isQuestionAuthor: boolean;
  canManage: boolean;
  isAdmin: boolean;
  canParticipate: boolean;
  effectiveQaEnabled: boolean;
}

export function stateAfterPublicAnswer(
  currentState: QaBusinessState,
  input: { isOfficialAnswer: boolean; isQuestionAuthor: boolean },
): QaBusinessState {
  if (input.isOfficialAnswer) return 'ANSWERED';
  if (input.isQuestionAuthor && (currentState === 'ANSWERED' || currentState === 'RESOLVED')) return 'FOLLOW_UP';
  return currentState;
}

export function stateAfterOfficialAnswerChange(
  currentState: QaBusinessState,
  hasVisibleOfficialAnswer: boolean,
): QaBusinessState {
  if (currentState === 'CLOSED' || currentState === 'RESOLVED' || currentState === 'FOLLOW_UP') return currentState;
  if (hasVisibleOfficialAnswer) return 'ANSWERED';
  return 'PENDING';
}

function publicWritesAllowed(question: QaLifecycleQuestion, actor: QaLifecycleActor): boolean {
  return actor.effectiveQaEnabled
    && question.lockedAt === null
    && !question.isHidden
    && question.deletedAt === null
    && question.state !== 'CLOSED';
}

export function canTransitionQaState(
  question: QaLifecycleQuestion,
  actor: QaLifecycleActor,
  nextState: QaBusinessState,
): boolean {
  if (question.deletedAt !== null) return false;
  const canManageLifecycle = actor.canManage || actor.isAdmin;
  if (nextState === 'CLOSED') return canManageLifecycle && (!question.isHidden || actor.isAdmin || actor.canManage);
  if (nextState === 'ANSWERED') return false;
  if (question.state === 'CLOSED') {
    return canManageLifecycle
      && (nextState === 'PENDING' || nextState === 'FOLLOW_UP')
      && actor.effectiveQaEnabled
      && question.lockedAt === null
      && !question.isHidden;
  }
  if (!publicWritesAllowed(question, actor)) return false;

  if (nextState === 'RESOLVED') {
    return actor.canManage && (question.state === 'ANSWERED' || question.state === 'FOLLOW_UP');
  }
  if (nextState === 'FOLLOW_UP') {
    return actor.canManage && question.state === 'RESOLVED';
  }
  if (nextState === 'PENDING') {
    return false;
  }
  return false;
}

export function getQaPermissions(question: QaLifecycleQuestion, actor: QaLifecycleActor): QaPermissions {
  const canView = question.deletedAt === null
    && (actor.canManage || actor.isAdmin || (actor.isQuestionAuthor && actor.canParticipate))
    && (!question.isHidden || actor.canManage || actor.isAdmin);
  const writesAllowed = canView && publicWritesAllowed(question, actor);
  const canManageLifecycle = actor.canManage || actor.isAdmin;
  const canReply = writesAllowed && (actor.canManage || (actor.isQuestionAuthor && actor.canParticipate));
  const canFollowUp = canReply && actor.isQuestionAuthor
    && (question.state === 'ANSWERED' || question.state === 'RESOLVED');
  const canResolve = writesAllowed && actor.canManage
    && (question.state === 'ANSWERED' || question.state === 'FOLLOW_UP');
  const canReopen = canView && canManageLifecycle && actor.effectiveQaEnabled
    && question.lockedAt === null && !question.isHidden
    && ((actor.canManage && question.state === 'RESOLVED') || question.state === 'CLOSED');
  const canClose = canView && canManageLifecycle && question.state !== 'CLOSED';

  return {
    canView,
    canAsk: actor.canParticipate && actor.effectiveQaEnabled,
    canReply,
    canFollowUp,
    canResolve,
    canReopen,
    canClose,
    canModerate: actor.isAdmin,
    canCreateOfficialAnswer: writesAllowed && actor.canManage,
    canManagePrivateNotes: canView && actor.canManage,
    canCreateFaq: canView && actor.canManage,
    canReadHistory: canView && actor.canManage,
  };
}
