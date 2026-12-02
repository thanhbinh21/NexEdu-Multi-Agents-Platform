import { describe, expect, it } from 'vitest';
import { formatQaResponseTime, insertQaFormatting, resolveQaInboxState } from './qa-inbox-state';

describe('resolveQaInboxState', () => {
  it('shows a service error instead of claiming the inbox is empty', () => {
    expect(resolveQaInboxState({
      loading: false,
      errorMessage: 'Dịch vụ đang tạm thời không khả dụng. Vui lòng thử lại.',
      courseCount: 1,
      questionCount: 0,
    })).toBe('error');
  });

  it('shows the empty state after a successful empty response', () => {
    expect(resolveQaInboxState({
      loading: false,
      errorMessage: '',
      courseCount: 1,
      questionCount: 0,
    })).toBe('empty');
  });
});

describe('Q&A reply composition', () => {
  it('wraps only the selected text and preserves surrounding draft', () => {
    expect(insertQaFormatting('Xin chào bạn', 4, 8, '**')).toEqual({ text: 'Xin **chào** bạn', start: 6, end: 10 });
  });

  it('places the caret between markers when nothing is selected', () => {
    expect(insertQaFormatting('abc', 3, 3, '`')).toEqual({ text: 'abc``', start: 4, end: 4 });
  });
});

describe('official response duration', () => {
  it('distinguishes unavailable data from a zero-second response', () => {
    expect(formatQaResponseTime(null)).toBe('—');
    expect(formatQaResponseTime(0)).toBe('0 giây');
  });

  it('chooses the appropriate duration unit', () => {
    expect(formatQaResponseTime(14 * 60)).toBe('14 phút');
    expect(formatQaResponseTime(7200)).toBe('2 giờ');
    expect(formatQaResponseTime(172800)).toBe('2 ngày');
  });
});
