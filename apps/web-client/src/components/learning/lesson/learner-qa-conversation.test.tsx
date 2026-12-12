import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { QaQuestion } from '@/app/actions/qa';
import { LearnerQaConversation } from './learner-qa-conversation';
import { getLearnerQaContext } from '@/lib/learning/learner-qa-presentation';

const question: QaQuestion = {
  id: 'question', userId: 'learner', courseId: 'content', courseVersionId: 'version', creatorPathId: 'path', creatorPathRevision: 1,
  lessonId: 'lesson', courseTitle: 'HTTP', lessonTitle: 'HTTP', title: 'Retry safely', content: 'How should I keep the request key?',
  createdAt: '2026-12-12T02:00:00Z', lastActivityAt: '2026-12-12T02:00:00Z', state: 'PENDING', effectiveQaEnabled: true,
  lockedAt: null, isUnread: false, answerCount: 0, videoTimestampSeconds: null, isAnswered: false, answers: [],
  permissions: { canView: true, canAsk: true, canReply: true, canFollowUp: false, canResolve: false, canReopen: false, canClose: false,
    canModerate: false, canCreateOfficialAnswer: false, canManagePrivateNotes: false, canCreateFaq: false, canReadHistory: false },
};
function markup(overrides: Partial<QaQuestion> = {}, fresh = true) {
  return renderToStaticMarkup(createElement(LearnerQaConversation, { question: { ...question, ...overrides }, draft: 'My draft', busy: false,
    permissionsFresh: fresh, onDraftChange() {}, onSubmit() {}, onLoadMore() {} }));
}
describe('Learner private Q&A conversation', () => {
  it('lets the author supplement a pending question without presenting a self-answer action', () => {
    const html = markup();
    expect(html).toContain('Chờ Creator phản hồi');
    expect(html).toContain('Bổ sung thông tin');
    expect(html).toContain('Gửi bổ sung');
    expect(html).not.toContain('Gửi trả lời');
    expect(html).not.toContain('Cần xử lý');
    expect(html).toContain('creatorPathRevision=1');
  });
  it('separates the original question and Creator response and offers a follow-up', () => {
    const html = markup({ state: 'ANSWERED', permissions: { ...question.permissions, canFollowUp: true }, answers: [
      { id: 'reply', content: 'Reuse the original key.', isOfficialAnswer: true, userRole: 'CREATOR', userName: 'Creator An', createdAt: question.createdAt },
    ] });
    expect(html).toContain('Câu hỏi ban đầu');
    expect(html).toContain('Creator An · Creator');
    expect(html).toContain('Hỏi thêm');
    expect(html).toContain('Gửi câu hỏi tiếp');
    expect(html).not.toContain('Gửi bổ sung');
  });
  it.each([{ lockedAt: question.createdAt }, { effectiveQaEnabled: false }, { state: 'CLOSED' as const }])('keeps restricted conversations read-only: %j', overrides => {
    expect(markup(overrides)).not.toContain('<textarea');
  });
  it('blocks the composer when current permissions could not be refreshed and preserves its draft', () => {
    const html = markup({}, false);
    expect(html).toMatch(/<textarea[^>]*disabled=""/);
    expect(html).toContain('My draft');
    expect(html).toContain('Cần cập nhật quyền trao đổi trước khi gửi.');
  });
  it('deduplicates lesson and Content titles without losing the path context', () => {
    expect(getLearnerQaContext('Backend', 'Raising exception', ' Raising exception ')).toBe('Backend · Raising exception');
  });
});
