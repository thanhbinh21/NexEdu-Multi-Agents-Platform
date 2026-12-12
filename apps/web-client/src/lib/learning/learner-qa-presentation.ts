import type { QaBusinessState } from '@lms/types';

export const learnerQaStates: Record<QaBusinessState, { label: string; hint: string }> = {
  PENDING: { label: 'Chờ Creator phản hồi', hint: 'Câu hỏi đã được gửi đến Creator. Bạn có thể bổ sung thông tin để làm rõ điều cần giải đáp.' },
  FOLLOW_UP: { label: 'Chờ Creator giải đáp thêm', hint: 'Nội dung bạn hỏi thêm đã được gửi đến Creator.' },
  ANSWERED: { label: 'Creator đã phản hồi', hint: 'Xem phản hồi bên dưới. Nếu còn điểm chưa rõ, bạn có thể hỏi thêm trong hội thoại này.' },
  RESOLVED: { label: 'Đã giải quyết', hint: 'Hội thoại đã được giải quyết. Nếu cần hỏi thêm và vẫn có quyền trao đổi, bạn có thể tiếp tục tại đây.' },
  CLOSED: { label: 'Hội thoại đã đóng', hint: 'Bạn vẫn có thể xem lịch sử trao đổi được phép truy cập.' },
};

export function getLearnerQaComposerCopy(canFollowUp: boolean) {
  return canFollowUp
    ? { label: 'Hỏi thêm', placeholder: 'Bạn còn điểm nào chưa rõ trong phản hồi của Creator?', submitLabel: 'Gửi câu hỏi tiếp' }
    : { label: 'Bổ sung thông tin', placeholder: 'Bổ sung điều bạn đã thử, ví dụ hoặc phần chưa rõ để Creator giải đáp.', submitLabel: 'Gửi bổ sung' };
}

export function getLearnerQaContext(...titles: Array<string | null | undefined>) {
  const seen = new Set<string>();
  return titles.flatMap(title => {
    const text = title?.trim();
    const key = text?.toLocaleLowerCase('vi');
    if (!text || !key || seen.has(key)) return [];
    seen.add(key);
    return [text];
  }).join(' · ');
}
