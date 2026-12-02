import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { QaPanel } from './qa-panel';
vi.mock('@/lib/redux/hooks', () => ({ useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { user: { id: 'learner-1' } } }) }));

vi.mock('@/app/actions/qa', () => ({
  answerQuestionAction: vi.fn(),
  createQuestionAction: vi.fn(),
  listQuestionsAction: vi.fn(),
}));

vi.mock('@/app/actions/course-faq', () => ({
  listCourseFaqsAction: vi.fn(),
  reportCourseFaqAction: vi.fn(),
}));

describe('QaPanel', () => {
  it('explains when the enrolled CourseVersion does not include Creator Q&A', () => {
    const markup = renderToStaticMarkup(
      React.createElement(QaPanel, { courseId: 'course-1', lessonId: 'lesson-1', supportEnabled: false }),
    );

    expect(markup).toContain('Chức năng hỏi đáp hiện đang được tắt');
    expect(markup).not.toContain('Đặt câu hỏi');
  });

  it('waits for server permissions before exposing the question action', () => {
    const markup = renderToStaticMarkup(
      React.createElement(QaPanel, { courseId: 'course-1', lessonId: 'lesson-1', supportEnabled: true }),
    );

    expect(markup).toContain('Hỏi đáp bài học');
    expect(markup).not.toContain('Đặt câu hỏi');
    expect(markup).not.toContain('Phiên bản khóa học này chưa bao gồm Q&amp;A cùng Creator.');
  });

  it('keeps empty FAQ and disabled Q&A out of the focused Content reader', () => {
    const markup = renderToStaticMarkup(
      React.createElement(QaPanel, { courseId: 'content-1', lessonId: 'lesson-1', supportEnabled: false, contentMode: true }),
    );

    expect(markup).toBe('');
  });
});
