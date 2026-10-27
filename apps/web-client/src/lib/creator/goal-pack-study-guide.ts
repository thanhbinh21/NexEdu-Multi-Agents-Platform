export type StudyGuideEditorValue = Record<string, unknown> & {
  schemaVersion: number;
  coreIdeas: string[];
  deepStudyPrompts: string[];
  quizCountReason?: string;
  preservedRawValue?: unknown;
};

export function studyGuideFromDraft(value: unknown): StudyGuideEditorValue | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    return { schemaVersion: 0, coreIdeas: [], deepStudyPrompts: [], preservedRawValue: value };
  }
  const guide = value as Record<string, unknown>;
  if (guide.schemaVersion !== 1 || !Array.isArray(guide.coreIdeas) || !Array.isArray(guide.deepStudyPrompts)
    || !guide.coreIdeas.every((item) => typeof item === 'string') || !guide.deepStudyPrompts.every((item) => typeof item === 'string')) {
    return {
      schemaVersion: typeof guide.schemaVersion === 'number' ? guide.schemaVersion : 0,
      coreIdeas: [],
      deepStudyPrompts: [],
      preservedRawValue: value,
    };
  }
  return {
    ...guide,
    schemaVersion: 1,
    coreIdeas: strings(guide.coreIdeas),
    deepStudyPrompts: strings(guide.deepStudyPrompts),
    ...(typeof guide.quizCountReason === 'string' ? { quizCountReason: guide.quizCountReason } : {}),
  };
}

export function studyGuideToInput(value: StudyGuideEditorValue | null | undefined): StudyGuideEditorValue | null | undefined {
  if (value === undefined || value === null) return value;
  if (Object.prototype.hasOwnProperty.call(value, 'preservedRawValue')) return value.preservedRawValue as StudyGuideEditorValue;
  const quizCountReason = typeof value.quizCountReason === 'string' ? value.quizCountReason.trim() : '';
  return {
    ...value,
    schemaVersion: 1,
    coreIdeas: strings(value.coreIdeas).map((item) => item.trim()).filter(Boolean),
    deepStudyPrompts: strings(value.deepStudyPrompts).map((item) => item.trim()).filter(Boolean),
    ...(quizCountReason ? { quizCountReason } : { quizCountReason: undefined }),
  };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}
