export type QaInboxState = 'loading' | 'error' | 'no-courses' | 'empty' | 'questions';

export function resolveQaInboxState(input: {
  loading: boolean;
  errorMessage: string;
  courseCount: number;
  questionCount: number;
}): QaInboxState {
  if (input.loading) return 'loading';
  if (input.errorMessage.trim()) return 'error';
  if (input.courseCount === 0) return 'no-courses';
  if (input.questionCount === 0) return 'empty';
  return 'questions';
}
