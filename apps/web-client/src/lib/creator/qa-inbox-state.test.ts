import { describe, expect, it } from 'vitest';
import { resolveQaInboxState } from './qa-inbox-state';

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
