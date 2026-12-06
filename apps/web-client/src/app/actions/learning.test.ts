import { beforeEach, describe, expect, it, vi } from 'vitest';

const callApiMock = vi.hoisted(() => vi.fn());
const readRequestAccountIdMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock, readRequestAccountId: readRequestAccountIdMock }));

import { registerCreatorPathTrialAction, registerFreeCreatorPathAction, updateLessonProgressAction } from './learning';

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

describe('registerFreeCreatorPathAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    callApiMock.mockReset();
    readRequestAccountIdMock.mockReset();
    readRequestAccountIdMock.mockResolvedValue('learner-1');
  });

  it('returns the authenticated manifest read back at the registration receipt revision', async () => {
    const manifest = {
      id: 'grant-1',
      pathId: 'path-1',
      pathRevision: 7,
      pathFingerprint: 'fingerprint-1',
      sourceOrderId: null,
      manifest: { entries: [] },
      learningMode: 'FREE',
      contentOrder: ['content-1'],
      completedContentIds: [],
      unlockedContentIds: ['content-1'],
      createdAt: '2026-11-27T00:00:00.000Z',
    };
    callApiMock
      .mockResolvedValueOnce({ success: true, code: 201, message: 'Created', data: { pathRevision: 7 }, trace_id: 'register-trace' })
      .mockResolvedValueOnce({ success: true, code: 200, message: 'OK', data: manifest, trace_id: 'manifest-trace' });

    const result = await registerFreeCreatorPathAction('path-1', 'request-key-1');

    expect(result).toEqual({ success: true, code: 200, message: 'OK', data: manifest, trace_id: 'manifest-trace' });
    expect(callApiMock).toHaveBeenNthCalledWith(
      1,
      '/learning/api/creator-paths/path-1/register',
      { method: 'POST', body: JSON.stringify({ requestKey: 'request-key-1' }) },
      true,
      undefined,
      'learner-1',
    );
    expect(callApiMock).toHaveBeenNthCalledWith(
      2,
      '/learning/api/creator-paths/path-1/manifest?pathRevision=7',
      { method: 'GET' },
      true,
      undefined,
      'learner-1',
    );
  });

  it('returns a registration failure without reading a manifest', async () => {
    const failure = { success: false, code: 409, message: 'Registration failed', data: null, trace_id: 'register-trace' };
    callApiMock.mockResolvedValueOnce(failure);

    const result = await registerFreeCreatorPathAction('path-1', 'request-key-1');

    expect(result).toEqual(failure);
    expect(callApiMock).toHaveBeenCalledTimes(1);
  });

  it('returns a readback failure without replaying registration', async () => {
    const readbackFailure = { success: false, code: 503, message: 'Unavailable', data: null, trace_id: 'manifest-trace' };
    callApiMock
      .mockResolvedValueOnce({ success: true, code: 201, message: 'Created', data: { pathRevision: 7 }, trace_id: 'register-trace' })
      .mockResolvedValueOnce(readbackFailure);

    const result = await registerFreeCreatorPathAction('path-1', 'request-key-1');

    expect(result).toEqual(readbackFailure);
    expect(callApiMock).toHaveBeenCalledTimes(2);
    expect(callApiMock.mock.calls[0][1]?.method).toBe('POST');
    expect(callApiMock.mock.calls[1][1]?.method).toBe('GET');
  });

  it('fails closed when the receipt revision is malformed', async () => {
    callApiMock.mockResolvedValueOnce({ success: true, code: 201, message: 'Created', data: { pathRevision: -1 }, trace_id: 'register-trace' });

    const result = await registerFreeCreatorPathAction('path-1', 'request-key-1');

    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
    expect(callApiMock).toHaveBeenCalledTimes(1);
  });

  it('fails closed when the readback does not match the requested path revision', async () => {
    callApiMock
      .mockResolvedValueOnce({ success: true, code: 201, message: 'Created', data: { pathRevision: 7 }, trace_id: 'register-trace' })
      .mockResolvedValueOnce({
        success: true,
        code: 200,
        message: 'OK',
        data: { id: 'grant-1', pathId: 'path-1', pathRevision: 6 },
        trace_id: 'manifest-trace',
      });

    const result = await registerFreeCreatorPathAction('path-1', 'request-key-1');

    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
    expect(callApiMock).toHaveBeenCalledTimes(2);
  });

  it('fails closed when a successful readback has no manifest data', async () => {
    callApiMock
      .mockResolvedValueOnce({ success: true, code: 201, message: 'Created', data: { pathRevision: 7 }, trace_id: 'register-trace' })
      .mockResolvedValueOnce({ success: true, code: 200, message: 'OK', data: null, trace_id: 'manifest-trace' });

    const result = await registerFreeCreatorPathAction('path-1', 'request-key-1');

    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
    expect(callApiMock).toHaveBeenCalledTimes(2);
  });
});

describe('registerCreatorPathTrialAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    callApiMock.mockReset();
    readRequestAccountIdMock.mockReset();
    readRequestAccountIdMock.mockResolvedValue('learner-1');
  });

  it('registers the server-selected Path trial without sending a Content ID', async () => {
    const trial = {
      pathId: 'path-1', pathRevision: 4, pathFingerprint: 'fingerprint-4', accessType: 'TRIAL',
      trialContentId: 'content-2', trialCourseVersionId: 'version-2',
      entries: [{ contentId: 'content-2', learnedCourseVersionId: 'version-2', requestedCourseVersionId: 'version-2', source: 'PATH_TRIAL' }],
    };
    callApiMock.mockResolvedValueOnce({ success: true, code: 201, message: 'Created', data: trial, trace_id: 'trial-trace' });

    const result = await registerCreatorPathTrialAction('path-1', 'request-key-1');

    expect(result).toEqual({ success: true, code: 201, message: 'Created', data: trial, trace_id: 'trial-trace' });
    expect(callApiMock).toHaveBeenCalledWith(
      '/learning/api/creator-paths/path-1/trial',
      { method: 'POST', body: JSON.stringify({ requestKey: 'request-key-1' }) },
      true,
      undefined,
      'learner-1',
    );
  });

  it('fails closed if the server response does not contain a selected Content version', async () => {
    callApiMock.mockResolvedValueOnce({
      success: true, code: 201, message: 'Created',
      data: { pathId: 'path-1', pathRevision: 4, pathFingerprint: 'fingerprint-4', accessType: 'TRIAL', trialContentId: 'content-2' },
      trace_id: 'trial-trace',
    });

    const result = await registerCreatorPathTrialAction('path-1', 'request-key-1');

    expect(result).toMatchObject({ success: false, code: 502, data: null });
  });
});
