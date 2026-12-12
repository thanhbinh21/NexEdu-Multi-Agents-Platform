import { beforeEach, describe, expect, it, vi } from 'vitest';

const { callApiMock } = vi.hoisted(() => ({ callApiMock: vi.fn() }));

vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));

import {
  changeQaQuestionStateAction,
  getCreatorQaInboxAction,
  getCreatorQaLessonPreviewAction,
  getQaQuestionNoteAction,
  getQaQuestionHistoryAction,
  listQaReplyTemplatesAction,
  markQaQuestionReadAction,
  saveQaQuestionNoteAction,
} from './qa';

const ok = { success: true, code: 200, message: 'OK', data: {}, trace_id: 'trace-1' };

describe('Q&A server actions', () => {
  beforeEach(() => {
    callApiMock.mockReset();
    callApiMock.mockResolvedValue(ok);
  });

  it('sends Creator inbox filters using the established API parameter names', async () => {
    await getCreatorQaInboxAction({
      q: 'api design',
      bucket: 'replied',
      learner: 'Nguyễn',
      status: 'unanswered',
      sort: 'activity',
      unread: true,
      moderation: 'locked',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      creatorPathId: 'path-1',
      lessonId: 'lesson-1',
      from: '2026-11-01',
      to: '2026-12-01',
      page: 2,
      limit: 25,
    });

    const [url] = callApiMock.mock.calls[0] as [string];
    const query = new URLSearchParams(url.slice(url.indexOf('?') + 1));
    expect(url).toContain('/learning/api/creator/qa-inbox?');
    expect(Object.fromEntries(query)).toEqual({
      q: 'api design',
      bucket: 'replied',
      learner: 'Nguyễn',
      status: 'unanswered',
      sort: 'activity',
      unread: 'true',
      moderation: 'locked',
      courseId: 'course-1',
      courseVersionId: 'version-1',
      creatorPathId: 'path-1',
      lessonId: 'lesson-1',
      from: '2026-11-01',
      to: '2026-12-01',
      page: '2',
      limit: '25',
    });
  });

  it('loads the owner lesson preview by question id without accepting client context', async () => {
    callApiMock.mockResolvedValueOnce({
      success: false,
      code: 409,
      message: 'Raw internal version error',
      data: null,
      trace_id: 'trace-preview',
    });

    const result = await getCreatorQaLessonPreviewAction('question/1');

    expect(callApiMock).toHaveBeenCalledWith(
      '/learning/api/creator/qa/question%2F1/lesson-preview',
      { method: 'GET' },
      true,
      undefined,
      undefined,
    );
    expect(result.message).not.toContain('Raw internal version error');
    expect(result.trace_id).toBe('trace-preview');
  });

  it('uses the backend state transition endpoint and never forwards raw failure text', async () => {
    callApiMock.mockResolvedValueOnce({
      success: false,
      code: 409,
      message: 'Prisma conflict from internal query',
      data: null,
      trace_id: 'trace-2',
    });

    const result = await changeQaQuestionStateAction('question-1', 'RESOLVED');

    expect(callApiMock).toHaveBeenCalledWith(
      '/learning/api/qa/question-1/state',
      { method: 'PATCH', body: JSON.stringify({ state: 'RESOLVED' }) },
      true,
      undefined,
      undefined,
    );
    expect(result.message).not.toContain('Prisma');
    expect(result.trace_id).toBe('trace-2');
  });

  it('loads Creator notes and history only when requested', async () => {
    callApiMock.mockResolvedValue({ ...ok, data: { questionId: 'question/1', items: [] } });
    await getQaQuestionNoteAction('question/1');
    await getQaQuestionHistoryAction('question/1');

    expect(callApiMock.mock.calls[0]?.[0]).toBe('/learning/api/creator/questions/question%2F1/note');
    expect(callApiMock.mock.calls[0]?.[1]).toEqual({ method: 'GET' });
    expect(callApiMock.mock.calls[1]?.[0]).toBe('/learning/api/creator/questions/question%2F1/history');
    expect(callApiMock.mock.calls[1]?.[1]).toEqual({ method: 'GET' });
  });

  it('marks a selected Creator conversation as read', async () => {
    await markQaQuestionReadAction('question-1');

    expect(callApiMock).toHaveBeenCalledWith(
      '/learning/api/creator/questions/question-1/read',
      { method: 'POST' },
      true,
      undefined,
      undefined,
    );
  });

  it('keeps Creator note writes and template lists on their owner endpoints', async () => {
    await saveQaQuestionNoteAction('question-1', 'Internal reminder');
    await listQaReplyTemplatesAction();

    expect(callApiMock.mock.calls[0]?.[0]).toBe('/learning/api/creator/questions/question-1/note');
    expect(callApiMock.mock.calls[0]?.[1]).toEqual({ method: 'PUT', body: JSON.stringify({ note: 'Internal reminder' }) });
    expect(callApiMock.mock.calls[1]?.[0]).toBe('/learning/api/creator/qa-templates');
    expect(callApiMock.mock.calls[1]?.[1]).toEqual({ method: 'GET' });
  });
});
