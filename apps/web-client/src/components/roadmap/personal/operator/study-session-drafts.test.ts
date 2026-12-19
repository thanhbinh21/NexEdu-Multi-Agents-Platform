import { describe, expect, it } from 'vitest';
import {
  clearStudySessionAnswerDrafts,
  readStudySessionAnswerDraft,
  studySessionAnswerDraftKey,
  writeStudySessionAnswerDraft,
} from './study-session-drafts';

function makeStorage() {
  const values = new Map<string, string>();
  return {
    values,
    get length() { return values.size; },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

describe('study answer drafts', () => {
  const scope = { actorId: 'actor-a', conversationId: 'conversation-a', sessionId: 'session-a', questionId: 'question-a', revision: 3 };

  it('isolates an answer draft by actor, conversation, session, question and revision', () => {
    const storage = makeStorage();
    const key = studySessionAnswerDraftKey(scope);
    writeStudySessionAnswerDraft(storage, key, { responseText: 'Câu trả lời riêng', selectedChoice: 'B', selfExplanationText: '' });
    expect(readStudySessionAnswerDraft(storage, key)).toEqual({ responseText: 'Câu trả lời riêng', selectedChoice: 'B', selfExplanationText: '' });
    expect(readStudySessionAnswerDraft(storage, studySessionAnswerDraftKey({ ...scope, revision: 4 }))).toBeNull();
    expect(readStudySessionAnswerDraft(storage, studySessionAnswerDraftKey({ ...scope, actorId: 'actor-b' }))).toBeNull();
  });

  it('rejects malformed values and clears drafts only for the requested actor and session', () => {
    const storage = makeStorage();
    const key = studySessionAnswerDraftKey(scope);
    storage.setItem(key, JSON.stringify({ responseText: 'x'.repeat(4_001) }));
    expect(readStudySessionAnswerDraft(storage, key)).toBeNull();
    const otherSessionKey = studySessionAnswerDraftKey({ ...scope, sessionId: 'session-b' });
    const otherActorKey = studySessionAnswerDraftKey({ ...scope, actorId: 'actor-b' });
    storage.setItem(key, '{}');
    storage.setItem(otherSessionKey, '{}');
    storage.setItem(otherActorKey, '{}');
    clearStudySessionAnswerDrafts(storage, scope.actorId, scope.sessionId);
    expect(storage.values.has(key)).toBe(false);
    expect(storage.values.has(otherSessionKey)).toBe(true);
    expect(storage.values.has(otherActorKey)).toBe(true);
  });
});
