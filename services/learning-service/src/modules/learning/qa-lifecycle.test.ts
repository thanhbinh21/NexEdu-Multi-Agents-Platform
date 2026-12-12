import { describe, expect, it } from 'vitest';
import {
  canTransitionQaState,
  getQaPermissions,
  stateAfterOfficialAnswerChange,
  stateAfterPublicAnswer,
  type QaLifecycleActor,
  type QaLifecycleQuestion,
} from './qa-lifecycle.js';

const baseQuestion: QaLifecycleQuestion = {
  state: 'PENDING',
  lockedAt: null,
  isHidden: false,
  deletedAt: null,
};

const learnerAuthor: QaLifecycleActor = {
  isQuestionAuthor: true,
  canManage: false,
  isAdmin: false,
  canParticipate: true,
  effectiveQaEnabled: true,
};

describe('Q&A lifecycle rules', () => {
  it('keeps another enrolled learner outside the private question', () => {
    const otherLearner = { ...learnerAuthor, isQuestionAuthor: false };
    expect(getQaPermissions(baseQuestion, otherLearner)).toMatchObject({ canView: false, canReply: false, canFollowUp: false });
    expect(getQaPermissions(baseQuestion, learnerAuthor)).toMatchObject({ canView: true, canReply: true });
    expect(getQaPermissions(baseQuestion, { ...otherLearner, canManage: true })).toMatchObject({ canView: true, canReply: true });
  });

  it('does not treat a learner answer as an official answer', () => {
    expect(stateAfterPublicAnswer('PENDING', { isOfficialAnswer: false, isQuestionAuthor: false }))
      .toBe('PENDING');
  });

  it('moves an answered question to follow-up when its author asks again', () => {
    expect(stateAfterPublicAnswer('ANSWERED', { isOfficialAnswer: false, isQuestionAuthor: true }))
      .toBe('FOLLOW_UP');
  });

  it('moves a question to answered only for an authorized official answer', () => {
    expect(stateAfterPublicAnswer('FOLLOW_UP', { isOfficialAnswer: true, isQuestionAuthor: false }))
      .toBe('ANSWERED');
  });

  it('recalculates answered state when the final official answer is hidden', () => {
    expect(stateAfterOfficialAnswerChange('ANSWERED', false)).toBe('PENDING');
  });

  it('preserves resolved state when an official answer is later hidden', () => {
    expect(stateAfterOfficialAnswerChange('RESOLVED', false)).toBe('RESOLVED');
  });

  it('preserves follow-up state while any older official answer remains visible', () => {
    expect(stateAfterOfficialAnswerChange('FOLLOW_UP', true)).toBe('FOLLOW_UP');
  });

  it('rejects reply and reopen when the question is locked', () => {
    const lockedQuestion = { ...baseQuestion, state: 'RESOLVED' as const, lockedAt: new Date() };
    expect(canTransitionQaState(lockedQuestion, learnerAuthor, 'FOLLOW_UP')).toBe(false);
    expect(canTransitionQaState({ ...baseQuestion, lockedAt: new Date() }, { ...learnerAuthor, canParticipate: true }, 'ANSWERED')).toBe(false);
  });

  it('rejects public transitions while Q&A is disabled', () => {
    expect(canTransitionQaState(
      { ...baseQuestion, state: 'ANSWERED' },
      { ...learnerAuthor, effectiveQaEnabled: false },
      'RESOLVED',
    )).toBe(false);
  });

  it('keeps learner follow-up reply semantics but rejects manual lifecycle transitions', () => {
    expect(stateAfterPublicAnswer('RESOLVED', { isOfficialAnswer: false, isQuestionAuthor: true })).toBe('FOLLOW_UP');

    expect(canTransitionQaState({ ...baseQuestion, state: 'ANSWERED' }, learnerAuthor, 'RESOLVED')).toBe(false);
    expect(canTransitionQaState({ ...baseQuestion, state: 'RESOLVED' }, learnerAuthor, 'FOLLOW_UP')).toBe(false);
    expect(canTransitionQaState({ ...baseQuestion, state: 'RESOLVED' }, learnerAuthor, 'PENDING')).toBe(false);
  });

  it('allows owners to manage lifecycle states and preserves Admin moderation transitions', () => {
    const owner = { ...learnerAuthor, isQuestionAuthor: false, canManage: true };
    const admin = { ...learnerAuthor, isQuestionAuthor: false, canManage: false, isAdmin: true };

    expect(canTransitionQaState({ ...baseQuestion, state: 'ANSWERED' }, owner, 'RESOLVED')).toBe(true);
    expect(canTransitionQaState({ ...baseQuestion, state: 'RESOLVED' }, owner, 'FOLLOW_UP')).toBe(true);
    expect(canTransitionQaState({ ...baseQuestion, state: 'ANSWERED' }, admin, 'RESOLVED')).toBe(false);
    expect(canTransitionQaState({ ...baseQuestion, state: 'CLOSED' }, admin, 'PENDING')).toBe(true);
  });

  it('allows only a manager or admin to close a question', () => {
    expect(canTransitionQaState(baseQuestion, learnerAuthor, 'CLOSED')).toBe(false);
    expect(canTransitionQaState(baseQuestion, { ...learnerAuthor, canManage: true }, 'CLOSED')).toBe(true);
    expect(canTransitionQaState(baseQuestion, { ...learnerAuthor, canManage: false, isAdmin: true }, 'CLOSED')).toBe(true);
  });

  it('allows a manager to reopen a closed question when Q&A is enabled and it is unlocked', () => {
    expect(canTransitionQaState({ ...baseQuestion, state: 'CLOSED' }, { ...learnerAuthor, canManage: true }, 'PENDING')).toBe(true);
  });

  it('exposes Creator activity history only to the thread manager', () => {
    expect(getQaPermissions(baseQuestion, learnerAuthor).canReadHistory).toBe(false);
    expect(getQaPermissions(baseQuestion, { ...learnerAuthor, canManage: true }).canReadHistory).toBe(true);
  });

  it('does not expose manual lifecycle permissions to the question author', () => {
    const answered = { ...baseQuestion, state: 'ANSWERED' as const };
    const resolved = { ...baseQuestion, state: 'RESOLVED' as const };

    expect(getQaPermissions(answered, learnerAuthor)).toMatchObject({
      canResolve: false,
      canReopen: false,
      canClose: false,
      canFollowUp: true,
    });
    expect(getQaPermissions(resolved, learnerAuthor)).toMatchObject({
      canResolve: false,
      canReopen: false,
      canClose: false,
      canFollowUp: true,
    });
  });

  it('exposes manual lifecycle permissions to resource owners and admins', () => {
    const owner = { ...learnerAuthor, isQuestionAuthor: false, canManage: true };
    const admin = { ...learnerAuthor, isQuestionAuthor: false, canManage: false, isAdmin: true };
    const answered = { ...baseQuestion, state: 'ANSWERED' as const };
    const resolved = { ...baseQuestion, state: 'RESOLVED' as const };

    expect(getQaPermissions(answered, owner)).toMatchObject({ canResolve: true, canClose: true });
    expect(getQaPermissions(resolved, owner)).toMatchObject({ canReopen: true, canClose: true });
    expect(getQaPermissions(answered, admin)).toMatchObject({ canResolve: false, canClose: true });
    expect(getQaPermissions(resolved, admin)).toMatchObject({ canReopen: false, canClose: true });
    expect(getQaPermissions({ ...baseQuestion, state: 'CLOSED' }, admin)).toMatchObject({ canReopen: true });
  });

  it('keeps owner lifecycle transitions blocked for hidden, locked, or disabled questions', () => {
    const owner = { ...learnerAuthor, isQuestionAuthor: false, canManage: true };

    expect(canTransitionQaState({ ...baseQuestion, state: 'ANSWERED', lockedAt: new Date() }, owner, 'RESOLVED')).toBe(false);
    expect(canTransitionQaState({ ...baseQuestion, state: 'RESOLVED', isHidden: true }, owner, 'FOLLOW_UP')).toBe(false);
    expect(canTransitionQaState({ ...baseQuestion, state: 'ANSWERED' }, { ...owner, effectiveQaEnabled: false }, 'RESOLVED')).toBe(false);
    expect(getQaPermissions({ ...baseQuestion, state: 'ANSWERED', lockedAt: new Date() }, owner).canResolve).toBe(false);
  });
});
