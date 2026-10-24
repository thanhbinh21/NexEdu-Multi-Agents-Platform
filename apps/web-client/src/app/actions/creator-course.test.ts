import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import { callApi } from '@/lib/server/api-client';
import { publishApprovedCourseSubmissionAction, reviewAdminCourseSubmissionAction, reviewAdminRoadmapMappingAction, submitCourseForReviewAction, saveSingleVideoCourseDraftAction, withdrawCourseSubmissionAction } from './creator-course';

describe('Creator editorial command contracts', () => {
  beforeEach(() => vi.mocked(callApi).mockReset());
  it('retains the caller save identity for an uncertain draft write', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 503, message: 'retry', data: null, trace_id: '' });
    const input: Parameters<typeof saveSingleVideoCourseDraftAction>[1] = { commandId: 'save-retry', title: 'Draft', description: 'Description', price: 0, creatorContent: { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson', resources: [], tips: [], sources: [], support: { mode: 'NONE' } }, promise: { outcomes: [], targetLearners: [], prerequisites: [], workload: '', guidedLearningMinutes: null, optionalPracticeMinutes: null, language: 'vi', completionSummary: '' }, expectedRevision: 4 };
    await saveSingleVideoCourseDraftAction('course', input);
    expect(JSON.parse(vi.mocked(callApi).mock.calls[0][1]!.body as string).commandId).toBe('save-retry');
  });

  it('binds approval to the frozen fingerprint the Admin inspected', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 409, message: 'stale', data: null, trace_id: '' });
    await reviewAdminCourseSubmissionAction('submission', {
      commandId: 'review-retry', decision: 'APPROVE', reason: 'Reviewed frozen snapshot',
      expectedRevision: 3, sourceFingerprint: 'a'.repeat(64),
    });
    expect(JSON.parse(vi.mocked(callApi).mock.calls[0][1]!.body as string)).toEqual({
      commandId: 'review-retry', decision: 'APPROVE', reason: 'Reviewed frozen snapshot',
      expectedRevision: 3, sourceFingerprint: 'a'.repeat(64),
    });
  });

  it('keeps exact command identity and revision on publish replay', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 503, message: 'retry', data: null, trace_id: '' });
    const input = { commandId: 'publish-retry', expectedRevision: 4, expectedSourceFingerprint: 'b'.repeat(64) };
    await publishApprovedCourseSubmissionAction('course', 'submission', input);
    await publishApprovedCourseSubmissionAction('course', 'submission', input);
    for (const call of vi.mocked(callApi).mock.calls) {
      expect(JSON.parse(call[1]!.body as string)).toEqual({ submissionId: 'submission', ...input });
    }
  });

  it('keeps submit command identity provided by the editor for ACK-loss retry', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 503, message: 'retry', data: null, trace_id: '' });
    const input = { commandId: 'submit-retry', expectedRevision: 7, publishInput: {
      promise: { outcomes: [], targetLearners: ['Learner'], prerequisites: [], workload: '10 minutes', language: 'vi', completionSummary: 'Read' },
    } };
    await submitCourseForReviewAction('course', input);
    await submitCourseForReviewAction('course', input);
    expect(vi.mocked(callApi).mock.calls.map(call => JSON.parse(call[1]!.body as string).commandId)).toEqual(['submit-retry', 'submit-retry']);
  });

  it('replays the exact Admin roadmap mapping review command after an uncertain result', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 503, message: 'retry', data: null, trace_id: '' });
    const input = {
      commandId: 'mapping-review-retry', decision: 'REQUEST_CHANGES' as const,
      reason: 'Add provenance', expectedRevision: 8, expectedCatalogRevision: 12,
    };
    await reviewAdminRoadmapMappingAction('mapping-1', input);
    await reviewAdminRoadmapMappingAction('mapping-1', input);
    expect(vi.mocked(callApi).mock.calls.map(call => JSON.parse(call[1]!.body as string))).toEqual([
      { ...input }, { ...input },
    ]);
  });

  it('replays a Creator withdrawal with the caller-owned command ID', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 503, message: 'retry', data: null, trace_id: '' });
    const input = { commandId: 'withdraw-retry', reason: 'Need to update lesson', expectedRevision: 8 };
    await withdrawCourseSubmissionAction('submission-1', input);
    await withdrawCourseSubmissionAction('submission-1', input);
    expect(vi.mocked(callApi).mock.calls.map(call => JSON.parse(call[1]!.body as string))).toEqual([
      input, input,
    ]);
  });
});
