import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import { callApi } from '@/lib/server/api-client';
import {
  listAdminCreatorPaths,
  moderateAdminCreatorPath,
  replyAdminCreatorPathFeedbackThread,
} from './admin/creator-paths';
import {
  createCreatorLearningPathAction,
  listCreatorLearningPathFeedbackThreadsAction,
  publishCreatorLearningPathAction,
  replyCreatorLearningPathFeedbackThreadAction,
  reviewAdminCreatorLearningPathAction,
  saveCreatorLearningPathAction,
  updateCreatorLearningPathQaConfigurationAction,
} from './creator-learning-path';

describe('Creator learning path actions', () => {
  beforeEach(() => vi.mocked(callApi).mockReset());

  it('keeps the same create command ID so an uncertain response can be retried safely', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 503, message: 'retry', data: null, trace_id: '' });
    const input = {
      commandId: '11111111-1111-4111-8111-111111111111', expectedRevision: 0 as const,
      document: { title: 'Lộ trình mới', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [] },
    };

    await createCreatorLearningPathAction(input);
    await createCreatorLearningPathAction(input);

    expect(vi.mocked(callApi).mock.calls.map((call) => JSON.parse(call[1]!.body as string).commandId)).toEqual([input.commandId, input.commandId]);
  });

  it('preserves expected revision and draft body when saving', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 409, message: 'stale', data: null, trace_id: '' });
    const input = {
      commandId: '22222222-2222-4222-8222-222222222222', expectedRevision: 7,
      document: { title: 'Lộ trình', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [] },
    };

    await saveCreatorLearningPathAction('path/id', input);

    expect(callApi).toHaveBeenCalledWith('/course/api/creator/learning-paths/path%2Fid/draft-save', expect.objectContaining({
      method: 'POST', body: JSON.stringify(input),
    }), true);
  });

  it('updates the Path Q&A override without using the draft revision', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 409, message: 'stale', data: null, trace_id: '' });
    const input = {
      commandId: '99999999-9999-4999-8999-999999999999',
      expectedQaConfigurationRevision: 4,
      enabled: null,
    } as const;

    await updateCreatorLearningPathQaConfigurationAction('path/id', input);

    expect(callApi).toHaveBeenCalledWith('/course/api/creator/learning-paths/path%2Fid/qa-configuration', expect.objectContaining({
      method: 'PATCH', body: JSON.stringify(input), cache: 'no-store',
    }), true);
  });

  it('binds an Admin decision to the exact submission fingerprint and revision', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: false, code: 503, message: 'retry', data: null, trace_id: '' });
    const input = {
      commandId: '33333333-3333-4333-8333-333333333333', submissionId: 'submission-1',
      expectedRevision: 4, expectedFingerprint: 'a'.repeat(64), decision: 'REQUEST_CHANGES' as const, reason: 'Add clearer learning outcomes',
    };

    await reviewAdminCreatorLearningPathAction('path-1', input);

    expect(callApi).toHaveBeenCalledWith('/course/api/admin/creator-learning-paths/path-1/review', expect.objectContaining({ body: JSON.stringify(input) }), true);
  });

  it('publishes the current owner draft using its revision and fingerprint without an Admin submission', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: {}, trace_id: 'test' } as never);
    const input = {
      commandId: '44444444-4444-4444-8444-444444444444',
      expectedRevision: 8,
      expectedFingerprint: 'a'.repeat(64),
    };

    await publishCreatorLearningPathAction('path/id', input);

    expect(callApi).toHaveBeenCalledWith('/course/api/creator/learning-paths/path%2Fid/publish', expect.objectContaining({
      method: 'POST', body: JSON.stringify(input), cache: 'no-store',
    }), true);
    expect(JSON.parse(vi.mocked(callApi).mock.calls[0]![1]!.body as string)).not.toHaveProperty('submissionId');
  });

  it('maps a partial Content publish blocker to safe actionable details', async () => {
    const contentId = '11111111-1111-4111-8111-111111111111';
    vi.mocked(callApi).mockResolvedValue({
      success: false, code: 400, message: `CREATOR_CONTENT_PARTIAL:${contentId}:description,mainContent`, data: null, trace_id: 'test',
    } as never);

    const result = await publishCreatorLearningPathAction('path/id', {
      commandId: '44444444-4444-4444-8444-444444444444', expectedRevision: 8, expectedFingerprint: 'a'.repeat(64),
    });

    expect(result).toMatchObject({
      success: false,
      message: 'Content đang có bản nháp chưa hoàn tất. Hãy mở nội dung để kiểm tra các mục bắt buộc.',
      data: null,
      partialContent: { contentId, missingFields: ['description', 'mainContent'] },
    });
    expect(JSON.stringify(result)).not.toContain('CREATOR_CONTENT_PARTIAL');
  });

  it('loads private feedback threads through the authenticated owner route', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: [], trace_id: 'test' } as never);

    await listCreatorLearningPathFeedbackThreadsAction('path/id');

    expect(callApi).toHaveBeenCalledWith('/course/api/creator/learning-paths/path%2Fid/feedback-threads', {
      method: 'GET', cache: 'no-store',
    }, true);
  });

  it('replies to a private feedback thread with the updated report and public revision', async () => {
    vi.mocked(callApi).mockResolvedValue({ success: true, code: 200, message: 'OK', data: {}, trace_id: 'test' } as never);
    const input = {
      commandId: '55555555-5555-4555-8555-555555555555',
      message: 'Đã cập nhật phần mô tả theo phản hồi.',
      reportUpdated: true,
      updatedPublicRevision: 9,
    };

    await replyCreatorLearningPathFeedbackThreadAction('path/id', 'thread/id', input);

    expect(callApi).toHaveBeenCalledWith('/course/api/creator/learning-paths/path%2Fid/feedback-threads/thread%2Fid/messages', expect.objectContaining({
      method: 'POST', body: JSON.stringify(input), cache: 'no-store',
    }), true);
  });

  it.each([
    { action: 'list', code: 503, message: 'Dịch vụ đang tạm thời không khả dụng. Hãy thử lại sau.' },
    { action: 'moderate', code: 409, message: 'Lộ trình vừa thay đổi. Hãy tải lại trạng thái mới trước khi thử lại.' },
    { action: 'reply', code: 418, message: 'Chưa gửi được phản hồi. Nội dung đã được giữ lại để bạn thử lại.' },
  ])('allowlists the Admin $action failure envelope for status $code', async ({ action, code, message }) => {
    vi.mocked(callApi).mockResolvedValue({
      success: false, code, message: 'Internal database diagnostic',
      data: { exception: 'Private provider payload' }, trace_id: 'admin-correlation-test',
      diagnostics: 'Private service configuration',
    } as never);

    const commandId = '88888888-8888-4888-8888-888888888888';
    const result = action === 'list'
      ? await listAdminCreatorPaths({ page: 1, limit: 10 })
      : action === 'moderate'
        ? await moderateAdminCreatorPath('path-1', {
          commandId, expectedModerationVersion: 0, action: 'HIDE', reason: 'Cần rà soát nội dung.',
        })
        : await replyAdminCreatorPathFeedbackThread('thread-1', { commandId, message: 'Đã kiểm tra.' });

    expect(result).toEqual({ success: false, code, message, data: null, trace_id: 'admin-correlation-test' });
  });

  it.each([
    { action: 'publish', code: 409, message: 'Dữ liệu vừa thay đổi. Hãy tải lại trước khi thử lại.' },
    { action: 'list-feedback', code: 400, message: 'Không tải được phản hồi riêng. Hãy thử tải lại.' },
    { action: 'reply-feedback', code: 418, message: 'Chưa gửi được phản hồi. Nội dung đang nhập vẫn được giữ lại.' },
    { action: 'reply-feedback', code: 503, message: 'Dịch vụ tạm thời chưa xử lý được yêu cầu. Hãy thử lại sau.' },
  ])('removes backend diagnostics from $action failure $code before serialization', async ({ action, code, message }) => {
    vi.mocked(callApi).mockResolvedValue({
      success: false, code, message: 'Internal database diagnostic',
      data: { exception: 'Private provider payload' }, trace_id: 'correlation-test',
      diagnostics: 'Private service configuration',
    } as never);

    const result = action === 'publish'
      ? await publishCreatorLearningPathAction('path-1', {
        commandId: '66666666-6666-4666-8666-666666666666', expectedRevision: 0, expectedFingerprint: 'a'.repeat(64),
      })
      : action === 'list-feedback'
        ? await listCreatorLearningPathFeedbackThreadsAction('path-1')
        : await replyCreatorLearningPathFeedbackThreadAction('path-1', 'thread-1', {
          commandId: '77777777-7777-4777-8777-777777777777', message: 'Đã cập nhật.',
        });

    expect(result).toEqual({ success: false, code, message, data: null, trace_id: 'correlation-test' });
  });
});
