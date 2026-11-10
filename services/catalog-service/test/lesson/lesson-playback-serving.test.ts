import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LessonController } from '../../src/modules/curriculum/api/lesson.controller.js';

const auth = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(),
  checkCurrentAccountAccess: vi.fn(),
}));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => auth);

function responseMock() {
  const response: any = { status: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  return response;
}

describe('Course lesson playback serving gate', () => {
  const previousInternalSecret = process.env.INTERNAL_SERVICE_SECRET;
  const prisma = { lessonVersion: { findUnique: vi.fn() } };

  beforeEach(() => {
    vi.clearAllMocks();
    auth.checkCurrentAccountAccess.mockResolvedValue({ allowed: true });
    auth.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true });
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
    prisma.lessonVersion.findUnique.mockResolvedValue({
      id: 'lesson-version-1', videoUrl: null, mediaAssetId: 'asset-private-1', isFree: false,
      sectionVersion: { courseVersion: {
        id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED',
        course: { instructorId: 'creator-1', servingStatus: 'UNAVAILABLE' },
      } },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (previousInternalSecret === undefined) delete process.env.INTERNAL_SERVICE_SECRET;
    else process.env.INTERNAL_SERVICE_SECRET = previousInternalSecret;
  });

  it('does not return exact pinned media playback metadata while Course serving is unavailable', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, data: {
      enrolled: true, courseVersionId: 'course-version-1', reason: 'ACTIVE',
    } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'learner-1', 'x-user-role': 'STUDENT', 'x-trace-id': 'trace-unavailable-playback' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('asset-private-1');
  });

  it('preserves playback for an active enrollment pinned to this exact CourseVersion', async () => {
    prisma.lessonVersion.findUnique.mockResolvedValue({
      id: 'lesson-version-1', videoUrl: null, mediaAssetId: 'asset-private-1', isFree: false,
      sectionVersion: { courseVersion: {
        id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED',
        course: { instructorId: 'creator-1', servingStatus: 'AVAILABLE' },
      } },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, data: {
      enrolled: true, courseVersionId: 'course-version-1', reason: 'ACTIVE',
    } }), { status: 200 })));
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'learner-1', 'x-user-role': 'STUDENT', 'x-trace-id': 'trace-exact-pin' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(JSON.stringify(res.json.mock.calls)).toContain('asset-private-1');
  });

  it('preserves an active Admin playback preview when Course serving is unavailable', async () => {
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-admin-preview' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(auth.checkCurrentAccountAccess).toHaveBeenCalledWith('admin-1', 'ADMIN', 'trace-admin-preview');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(JSON.stringify(res.json.mock.calls)).toContain('asset-private-1');
  });

  it('preserves eligible Creator preview when Course serving is unavailable', async () => {
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'creator-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-creator-preview' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(auth.checkCurrentAccountAccess).toHaveBeenCalledWith('creator-1', 'CREATOR', 'trace-creator-preview');
    expect(auth.checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR', 'trace-creator-preview');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(JSON.stringify(res.json.mock.calls)).toContain('asset-private-1');
  });

  it('rejects an enrolled response pinned to a different CourseVersion', async () => {
    prisma.lessonVersion.findUnique.mockResolvedValue({
      id: 'lesson-version-1', videoUrl: null, mediaAssetId: 'asset-private-1', isFree: false,
      sectionVersion: { courseVersion: {
        id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED',
        course: { instructorId: 'creator-1', servingStatus: 'AVAILABLE' },
      } },
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, data: {
      enrolled: true, courseVersionId: 'other-course-version', reason: 'ACTIVE',
    } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'learner-1', 'x-user-role': 'STUDENT', 'x-trace-id': 'trace-mismatched-pin' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('asset-private-1');
  });

  it('rejects an Admin preview when the current Auth role no longer matches the gateway role', async () => {
    prisma.lessonVersion.findUnique.mockResolvedValue({
      id: 'lesson-version-1', videoUrl: null, mediaAssetId: 'asset-private-1', isFree: false,
      sectionVersion: { courseVersion: {
        id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED',
        course: { instructorId: 'creator-1', servingStatus: 'AVAILABLE' },
      } },
    });
    auth.checkCurrentAccountAccess.mockResolvedValueOnce({
      allowed: false, statusCode: 403, message: 'Account role changed; Course access is restricted',
    });
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'former-admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-stale-admin' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(auth.checkCurrentAccountAccess).toHaveBeenCalledWith('former-admin-1', 'ADMIN', 'trace-stale-admin');
    expect(res.status).toHaveBeenCalledWith(403);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('asset-private-1');
  });

  it('does not grant Admin preview from a role header without an account identity', async () => {
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-admin-without-id' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(auth.checkCurrentAccountAccess).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('asset-private-1');
  });

  it('denies playback for a suspended current account before checking paid enrollment', async () => {
    prisma.lessonVersion.findUnique.mockResolvedValue({
      id: 'lesson-version-1', videoUrl: null, mediaAssetId: 'asset-private-1', isFree: false,
      sectionVersion: { courseVersion: {
        id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED',
        course: { instructorId: 'creator-1', servingStatus: 'AVAILABLE' },
      } },
    });
    auth.checkCurrentAccountAccess.mockResolvedValue({
      allowed: false, statusCode: 403, message: 'Account restricted; Course access is unavailable',
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'suspended-learner', 'x-user-role': 'STUDENT', 'x-trace-id': 'trace-suspended-account' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('asset-private-1');
  });

  it('preserves anonymous free teaser playback without requiring an Auth lookup', async () => {
    prisma.lessonVersion.findUnique.mockResolvedValue({
      id: 'lesson-version-1', videoUrl: 'https://video.example.test/teaser.mp4', mediaAssetId: null, isFree: true,
      sectionVersion: { courseVersion: {
        id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED',
        course: { instructorId: 'creator-1', servingStatus: 'AVAILABLE' },
      } },
    });
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-trace-id': 'trace-public-teaser' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(auth.checkCurrentAccountAccess).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(JSON.stringify(res.json.mock.calls)).toContain('https://video.example.test/teaser.mp4');
  });

  it('keeps an AVAILABLE free teaser public when an attached account is restricted', async () => {
    prisma.lessonVersion.findUnique.mockResolvedValue({
      id: 'lesson-version-1', videoUrl: 'https://video.example.test/teaser.mp4', mediaAssetId: null, isFree: true,
      sectionVersion: { courseVersion: {
        id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED',
        course: { instructorId: 'creator-1', servingStatus: 'AVAILABLE' },
      } },
    });
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'suspended-learner', 'x-user-role': 'STUDENT', 'x-trace-id': 'trace-public-restricted' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(auth.checkCurrentAccountAccess).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(JSON.stringify(res.json.mock.calls)).toContain('https://video.example.test/teaser.mp4');
  });

  it('returns 503 when current account authorization is unavailable', async () => {
    prisma.lessonVersion.findUnique.mockResolvedValue({
      id: 'lesson-version-1', videoUrl: null, mediaAssetId: 'asset-private-1', isFree: false,
      sectionVersion: { courseVersion: {
        id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED',
        course: { instructorId: 'creator-1', servingStatus: 'AVAILABLE' },
      } },
    });
    auth.checkCurrentAccountAccess.mockResolvedValueOnce({
      allowed: false, statusCode: 503, message: 'Account authorization is unavailable',
    });
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'learner-1', 'x-user-role': 'STUDENT', 'x-trace-id': 'trace-auth-outage' },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('asset-private-1');
  });

  it.each([
    ['not enrolled', false, null, 'NOT_ENROLLED'],
    ['revoked', false, 'course-version-1', 'REVOKED'],
    ['a different version', false, 'other-course-version', 'COURSE_VERSION_MISMATCH'],
  ])('does not return paid playback for an enrollment that is %s', async (_label, enrolled, courseVersionId, reason) => {
    prisma.lessonVersion.findUnique.mockResolvedValue({
      id: 'lesson-version-1', videoUrl: null, mediaAssetId: 'asset-private-1', isFree: false,
      sectionVersion: { courseVersion: {
        id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED',
        course: { instructorId: 'creator-1', servingStatus: 'AVAILABLE' },
      } },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, data: {
      enrolled, courseVersionId, reason,
    } }), { status: 200 })));
    const res = responseMock();

    await new LessonController(prisma as never).getLessonPlayback({
      headers: { 'x-user-id': 'learner-1', 'x-user-role': 'STUDENT', 'x-trace-id': `trace-${reason.toLowerCase()}` },
      params: { courseVersionId: 'course-version-1', lessonVersionId: 'lesson-version-1' },
    } as any, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('asset-private-1');
  });
});
