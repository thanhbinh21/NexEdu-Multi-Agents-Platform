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

  it('allows the author to resolve answered questions and reopen them as follow-up', () => {
    expect(canTransitionQaState({ ...baseQuestion, state: 'ANSWERED' }, learnerAuthor, 'RESOLVED')).toBe(true);
    expect(canTransitionQaState({ ...baseQuestion, state: 'RESOLVED' }, learnerAuthor, 'FOLLOW_UP')).toBe(true);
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
});
