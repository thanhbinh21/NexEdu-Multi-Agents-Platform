export type FoundationPracticeItem = {
  key: string;
  type: 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'TEXT';
  prompt: string;
  stimulus?: string;
  choices?: Array<{ key: string; text: string }>;
  expectedAnswer: string;
  acceptedAnswers?: string[];
  successFeedback: string;
  explanation: string;
};

export type FoundationPracticeResult = {
  isCorrect: boolean;
  expectedAnswer: string;
  successFeedback: string;
  explanation: string;
};

export function normalizeFoundationPracticeAnswer(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
}

export function gradeFoundationPracticeAnswer(
  item: FoundationPracticeItem,
  submittedAnswer: string,
): FoundationPracticeResult {
  const submitted = normalizeFoundationPracticeAnswer(submittedAnswer);
  const accepted = [item.expectedAnswer, ...(item.acceptedAnswers ?? [])]
    .map(normalizeFoundationPracticeAnswer);

  return {
    isCorrect: accepted.includes(submitted),
    expectedAnswer: item.expectedAnswer,
    successFeedback: item.successFeedback,
    explanation: item.explanation,
  };
}
