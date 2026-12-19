import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ session: vi.fn(), qa: vi.fn(), paths: vi.fn(), feedback: vi.fn(), courses: vi.fn(), practice: vi.fn(), rubric: vi.fn() }));
vi.mock('@/lib/server/api-client', () => ({ callApi: mocks.session }));
vi.mock('./qa', () => ({ getCreatorQaInboxAction: mocks.qa }));
vi.mock('./creator-learning-path', () => ({ listCreatorLearningPathsAction: mocks.paths, listCreatorLearningPathFeedbackThreadsAction: mocks.feedback }));
vi.mock('./instructor/courses', () => ({ getInstructorCoursesAction: mocks.courses }));
vi.mock('./creator-practice', () => ({ getCreatorPracticeSubmissionQueueAction: mocks.practice }));
vi.mock('./learning', () => ({ getPracticalReviewQueueAction: mocks.rubric }));
import { getCreatorWorkInboxAction } from './creator-work';
const ok = (data: unknown) => ({ success: true, data });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue(ok({ user: { id: 'creator', role: 'CREATOR' } }));
  mocks.qa.mockResolvedValue(ok({ questions: [], pagination: { total: 0 } }));
  mocks.paths.mockResolvedValue(ok([])); mocks.courses.mockResolvedValue(ok([]));
  mocks.practice.mockResolvedValue(ok({ items: [], nextCursor: null })); mocks.rubric.mockResolvedValue(ok([]));
});
describe('Creator work aggregation', () => {
  it('rejects other roles before loading any owner data', async () => {
    mocks.session.mockResolvedValue(ok({ user: { id: 'learner', role: 'STUDENT' } }));
    expect(await getCreatorWorkInboxAction()).toEqual({ success: false });
    expect(mocks.qa).not.toHaveBeenCalled(); expect(mocks.paths).not.toHaveBeenCalled();
  });
  it('includes only actionable owner work, paginates practice and excludes ordinary drafts', async () => {
    const date = '2026-12-12T00:00:00Z';
    mocks.paths.mockResolvedValue(ok([{ id: 'path', creatorId: 'creator', status: 'PUBLISHED', document: { title: 'My path' }, pendingFeedback: [{ id: 'feedback', subject: 'Clarify', updatedAt: date }] }, { id: 'other', creatorId: 'someone', status: 'PUBLISHED' }]));
    mocks.feedback.mockResolvedValue(ok([{ id: 'feedback', creatorId: 'creator', status: 'WAITING_CREATOR', subject: 'Clarify', updatedAt: date }, { id: 'done', creatorId: 'creator', status: 'WAITING_ADMIN' }]));
    mocks.courses.mockResolvedValue(ok([{ id: 'draft', instructorId: 'creator', status: 'DRAFT', reviewStatus: null }, { id: 'fix', instructorId: 'creator', status: 'DRAFT', reviewStatus: 'CHANGES_REQUESTED', creatorResourceKind: 'CONTENT', title: 'Fix', createdAt: date }, { id: 'other', instructorId: 'someone', reviewStatus: 'REJECTED' }]));
    mocks.practice.mockResolvedValueOnce(ok({ items: [{ id: 's1', practiceTitle: 'Practice', submittedAt: date }], nextCursor: 'next' })).mockResolvedValueOnce(ok({ items: [{ id: 's2', practiceTitle: 'Practice 2', submittedAt: date }], nextCursor: null }));
    const result = await getCreatorWorkInboxAction();
    expect(result.data?.items.map(item => item.id)).toEqual(['feedback:feedback', 'content:fix', 'practice:s1', 'practice:s2']);
    expect(mocks.feedback).not.toHaveBeenCalled();
    expect(mocks.practice).toHaveBeenLastCalledWith({ status: 'SUBMITTED', limit: 50, cursor: 'next' });
    expect(result.data?.sources.filter(source => source.ok)).toHaveLength(5);
  });
  it('keeps independent groups when one source fails and marks its count unavailable', async () => {
    mocks.qa.mockRejectedValue(new Error('Unavailable'));
    const result = await getCreatorWorkInboxAction();
    expect(result.success).toBe(true);
    expect(result.data?.sources.find(source => source.group === 'qa')).toMatchObject({ ok: false });
    expect(result.data?.sources.filter(source => source.ok)).toHaveLength(4);
  });
});
