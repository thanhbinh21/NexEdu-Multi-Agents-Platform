import { describe, expect, it } from 'vitest';
import { practicalReviewMessage } from './practical-review-message';

describe('practicalReviewMessage', () => {
  it('uses a recoverable message and never exposes owner error text', () => {
    expect(practicalReviewMessage('load', 503, 'SQL host timeout')).toBe('Chưa tải được hàng chờ review. Hãy thử tải lại.');
    expect(practicalReviewMessage('submit', 409, 'internal conflict details')).toBe('Bài nộp đã thay đổi. Hãy tải lại hàng chờ để tiếp tục review.');
    expect(practicalReviewMessage('submit', 500, 'stack trace')).toBe('Chưa lưu được review. Ghi chú đang mở được giữ lại; hãy thử lại.');
  });
});
