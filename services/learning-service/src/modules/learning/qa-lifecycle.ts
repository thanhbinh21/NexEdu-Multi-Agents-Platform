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
  if (nextState === 'CLOSED') return (actor.canManage || actor.isAdmin) && (!question.isHidden || actor.isAdmin || actor.canManage);
  if (nextState === 'ANSWERED') return false;
  if (question.state === 'CLOSED') {
    return (actor.canManage || actor.isAdmin)
      && (nextState === 'PENDING' || nextState === 'FOLLOW_UP')
      && actor.effectiveQaEnabled
      && question.lockedAt === null
      && !question.isHidden;
  }
  if (!publicWritesAllowed(question, actor)) return false;

  if (nextState === 'RESOLVED') {
    return actor.isQuestionAuthor && (question.state === 'ANSWERED' || question.state === 'FOLLOW_UP');
  }
  if (nextState === 'FOLLOW_UP') {
    if (actor.isQuestionAuthor && (question.state === 'ANSWERED' || question.state === 'RESOLVED')) return true;
    return false;
  }
  if (nextState === 'PENDING') {
    return false;
  }
  return false;
}

export function getQaPermissions(question: QaLifecycleQuestion, actor: QaLifecycleActor): QaPermissions {
  const canView = question.deletedAt === null && (!question.isHidden || actor.canManage || actor.isAdmin);
  const writesAllowed = canView && publicWritesAllowed(question, actor);
  const canReply = writesAllowed && (actor.canManage || actor.canParticipate);
  const canFollowUp = canReply && actor.isQuestionAuthor
    && (question.state === 'ANSWERED' || question.state === 'RESOLVED');
  const canResolve = canView && actor.isQuestionAuthor && actor.effectiveQaEnabled
    && question.lockedAt === null && (question.state === 'ANSWERED' || question.state === 'FOLLOW_UP');
  const canReopen = canView && actor.effectiveQaEnabled && question.lockedAt === null
    && ((actor.isQuestionAuthor && question.state === 'RESOLVED')
      || ((actor.canManage || actor.isAdmin) && question.state === 'CLOSED'));
  const canClose = canView && (actor.canManage || actor.isAdmin) && question.state !== 'CLOSED';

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
