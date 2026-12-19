const draftSchema = {
  parse(value: unknown): StudySessionAnswerDraft | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    const fields = ['responseText', 'selectedChoice', 'selfExplanationText'] as const;
    if (Object.keys(record).some((key) => !fields.includes(key as (typeof fields)[number]))) return null;
    for (const field of fields) {
      if (record[field] !== undefined && (typeof record[field] !== 'string' || record[field].length > 4_000)) return null;
    }
    return {
      responseText: (record.responseText as string | undefined) ?? '',
      selectedChoice: (record.selectedChoice as string | undefined) ?? '',
      selfExplanationText: (record.selfExplanationText as string | undefined) ?? '',
    };
  },
};

export type StudySessionAnswerDraft = {
  responseText: string;
  selectedChoice: string;
  selfExplanationText: string;
};

export type StudySessionDraftScope = {
  actorId: string;
  conversationId: string;
  sessionId: string;
  questionId: string;
  revision: number;
};

export function studySessionAnswerDraftKey(scope: StudySessionDraftScope): string {
  return `nexedu.study-answer.v1:${encodeURIComponent(scope.actorId)}:${encodeURIComponent(scope.conversationId)}:${encodeURIComponent(scope.sessionId)}:${encodeURIComponent(scope.questionId)}:${scope.revision}`;
}

export function readStudySessionAnswerDraft(storage: Pick<Storage, 'getItem'>, key: string): StudySessionAnswerDraft | null {
  try {
    const raw = storage.getItem(key);
    return raw ? draftSchema.parse(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeStudySessionAnswerDraft(
  storage: Pick<Storage, 'setItem' | 'removeItem'>,
  key: string,
  draft: StudySessionAnswerDraft,
): void {
  try {
    if (!draft.responseText && !draft.selectedChoice && !draft.selfExplanationText) {
      storage.removeItem(key);
      return;
    }
    storage.setItem(key, JSON.stringify(draft));
  } catch {
    // The in-memory editor remains usable when browser storage is unavailable.
  }
}

export function clearStudySessionAnswerDrafts(storage: Pick<Storage, 'length' | 'key' | 'removeItem'>, actorId: string, sessionId: string): void {
  const prefix = `nexedu.study-answer.v1:${encodeURIComponent(actorId)}:`;
  const sessionMarker = `:${encodeURIComponent(sessionId)}:`;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(prefix) && key.includes(sessionMarker)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  } catch {
    // Drafts are disposable; storage failure must not block session recovery.
  }
}
