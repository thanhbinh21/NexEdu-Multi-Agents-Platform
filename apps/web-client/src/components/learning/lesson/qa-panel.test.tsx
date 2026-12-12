import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getQaAnswerBadgeLabel, getQaQuestionListState, getQaReplyCopy, QaPanel } from './qa-panel';
vi.mock('@/lib/redux/hooks', () => ({ useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { user: { id: 'learner-1' } } }) }));

vi.mock('@/app/actions/qa', () => ({
  answerQuestionAction: vi.fn(),
  createQuestionAction: vi.fn(),
  listQuestionsAction: vi.fn(),
}));

vi.mock('@/app/actions/course-faq', () => ({
  listCreatorPathFaqsAction: vi.fn(),
  reportCreatorPathFaqAction: vi.fn(),
}));

describe('QaPanel', () => {
  it('keeps an empty personal question response without permissions read-only rather than crashing', () => {
    expect(getQaQuestionListState({}, true)).toEqual({ availability: 'enabled', effectiveQaEnabled: true, canAsk: false });
    expect(getQaQuestionListState(null, false)).toEqual({ availability: 'unknown', effectiveQaEnabled: false, canAsk: false });
  });

  it('requires fresh server permission data before enabling writes and confirms disabled only from server state', () => {
    const permissions = { canAsk: true } as import('@/app/actions/qa').QaQuestionList['permissions'];
    const enabledList = { permissions, effectiveQaEnabled: true };

    expect(getQaQuestionListState(enabledList, false, false)).toEqual({
      availability: 'enabled',
      effectiveQaEnabled: true,
      canAsk: false,
    });
    expect(getQaQuestionListState({ permissions, effectiveQaEnabled: false }, true, true)).toEqual({
      availability: 'disabled',
      effectiveQaEnabled: false,
      canAsk: false,
    });
  });

  it('requires server permission and enabled Q&A before allowing a question', () => {
    const permissions = { canAsk: true } as import('@/app/actions/qa').QaQuestionList['permissions'];
    expect(getQaQuestionListState({ permissions, effectiveQaEnabled: true }, false).canAsk).toBe(true);
    expect(getQaQuestionListState({ permissions, effectiveQaEnabled: false }, true).canAsk).toBe(false);
    expect(getQaQuestionListState({ permissions: { ...permissions, canAsk: false }, effectiveQaEnabled: true }, true).canAsk).toBe(false);
  });

  it('uses official-answer permission and Q&A context for composer copy while preserving follow-up wording', () => {
    expect(getQaReplyCopy({ permissions: { canFollowUp: false, canCreateOfficialAnswer: false }, contentMode: false })).toEqual({
      label: 'Bổ sung thông tin',
      placeholder: 'Bổ sung điều bạn đã thử, ví dụ hoặc phần chưa rõ để Creator giải đáp.',
      submitLabel: 'Gửi bổ sung',
    });
    expect(getQaReplyCopy({ permissions: { canFollowUp: false, canCreateOfficialAnswer: true }, creatorPathId: 'path-1', contentMode: false })).toEqual({
      label: 'Phản hồi chính thức · Chủ lộ trình',
      placeholder: 'Viết phản hồi chính thức cho học viên...',
      submitLabel: 'Gửi phản hồi chính thức',
    });
    expect(getQaReplyCopy({ permissions: { canFollowUp: false, canCreateOfficialAnswer: true }, contentMode: true }).label).toContain('Chủ nội dung');
    expect(getQaReplyCopy({ permissions: { canFollowUp: true, canCreateOfficialAnswer: false }, contentMode: false })).toEqual({
      label: 'Hỏi thêm',
      placeholder: 'Bạn còn điểm nào chưa rõ trong phản hồi của Creator?',
      submitLabel: 'Gửi câu hỏi tiếp',
    });
  });

  it('distinguishes official owner answers, learner follow-ups, and private learner replies', () => {
    expect(getQaAnswerBadgeLabel({ isOfficialAnswer: true }, { creatorPathId: 'path-1', contentMode: false })).toBe('Chủ lộ trình · Phản hồi chính thức');
    expect(getQaAnswerBadgeLabel({ isOfficialAnswer: true }, { contentMode: true })).toBe('Chủ nội dung · Phản hồi chính thức');
    expect(getQaAnswerBadgeLabel({ isOfficialAnswer: false, isQuestionAuthor: true }, { contentMode: false })).toBe('Hỏi tiếp');
    expect(getQaAnswerBadgeLabel({ isOfficialAnswer: false, isQuestionAuthor: false }, { contentMode: false })).toBe('Phản hồi');
  });

  it('does not claim Q&A is disabled before the server confirms availability', () => {
    const markup = renderToStaticMarkup(
      React.createElement(QaPanel, { courseId: 'course-1', lessonId: 'lesson-1', supportEnabled: false }),
    );

    expect(markup).not.toContain('Chức năng hỏi đáp hiện đang được tắt');
    expect(markup).toContain('Đang tải câu hỏi');
    expect(markup).not.toContain('Đặt câu hỏi');
  });

  it('waits for server permissions before exposing the question action', () => {
    const markup = renderToStaticMarkup(
      React.createElement(QaPanel, { courseId: 'course-1', lessonId: 'lesson-1', supportEnabled: true }),
    );

    expect(markup).toContain('Hỏi đáp bài học');
    expect(markup).toContain('Trao đổi riêng với Creator về bài học của bạn và xem câu hỏi thường gặp.');
    expect(markup).not.toContain('học viên khác');
    expect(markup).not.toContain('Đặt câu hỏi');
    expect(markup).not.toContain('Phiên bản khóa học này chưa bao gồm Q&amp;A cùng Creator.');
  });

  it('keeps Content Q&A availability unknown until the server confirms it is disabled', () => {
    const markup = renderToStaticMarkup(
      React.createElement(QaPanel, { courseId: 'content-1', lessonId: 'lesson-1', supportEnabled: false, contentMode: true }),
    );

    expect(markup).toContain('Hỏi đáp và FAQ');
    expect(markup).toContain('Đang tải câu hỏi');
    expect(markup).not.toContain('Chức năng hỏi đáp hiện đang được tắt');
  });
});
