import { beforeEach, describe, expect, it, vi } from 'vitest';

const callApiMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));

import { updateLessonProgressAction } from './learning';

describe('updateLessonProgressAction', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends the player-reported duration with video progress', async () => {
    callApiMock.mockResolvedValue({ success: true, code: 200, message: 'OK', data: {}, trace_id: 'trace' });

    await updateLessonProgressAction('lesson-1', {
      lastPosition: 5,
      courseId: 'course-1',
      mediaDurationSec: 5.9,
    });

    expect(callApiMock).toHaveBeenCalledWith(
      '/learning/api/lessons/lesson-1/progress',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ lastWatched: 5, courseId: 'course-1', mediaDurationSec: 5 }),
      }),
      true,
    );
  });
});
