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

export function formatQaResponseTime(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '—';
  const [divisor, label] = seconds >= 86400 ? [86400, 'ngày']
    : seconds >= 3600 ? [3600, 'giờ'] : seconds >= 60 ? [60, 'phút'] : [1, 'giây'];
  return `${Math.round(seconds / divisor)} ${label}`;
}

export function insertQaFormatting(text: string, start: number, end: number, marker: string) {
  return {
    text: text.slice(0, start) + marker + text.slice(start, end) + marker + text.slice(end),
    start: start + marker.length,
    end: end + marker.length,
  };
}
