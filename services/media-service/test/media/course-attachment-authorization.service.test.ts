import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseAttachmentAuthorizationService } from '../../src/media/course-attachment-authorization.service.js';

describe('CourseAttachmentAuthorizationService private media account status', () => {
  const previousAuthUrl = process.env.AUTH_SERVICE_URL;
  const previousCourseUrl = process.env.COURSE_SERVICE_URL;
  const previousLearningUrl = process.env.LEARNING_SERVICE_URL;
  const previousSecret = process.env.INTERNAL_SERVICE_SECRET;
  const service = new CourseAttachmentAuthorizationService();

  beforeEach(() => {
    process.env.AUTH_SERVICE_URL = 'http://auth.test';
    process.env.COURSE_SERVICE_URL = 'http://course.test';
    process.env.LEARNING_SERVICE_URL = 'http://learning.test';
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (previousAuthUrl === undefined) delete process.env.AUTH_SERVICE_URL;
    else process.env.AUTH_SERVICE_URL = previousAuthUrl;
    if (previousCourseUrl === undefined) delete process.env.COURSE_SERVICE_URL;
    else process.env.COURSE_SERVICE_URL = previousCourseUrl;
    if (previousLearningUrl === undefined) delete process.env.LEARNING_SERVICE_URL;
    else process.env.LEARNING_SERVICE_URL = previousLearningUrl;
    if (previousSecret === undefined) delete process.env.INTERNAL_SERVICE_SECRET;
    else process.env.INTERNAL_SERVICE_SECRET = previousSecret;
  });

  it('checks Auth owner status before granting an admin or uploader private-media access', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, data: { id: 'owner-1', role: 'ADMIN', status: 'ACTIVE' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'owner-1', actorRole: 'ADMIN', uploaderId: 'owner-1', mediaAssetId: 'asset-1',
      mediaType: 'VIDEO', accessClass: 'PRIVATE', traceId: 'trace-media-1',
    })).resolves.toEqual({ allowed: true });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('http://auth.test/internal/users/owner-1');
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({ 'x-internal-call': 'media-service', 'x-trace-id': 'trace-media-1' });
  });

  it('denies private-media access when Auth has demoted a claimed Admin', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: { id: 'admin-1', role: 'LEARNER', status: 'ACTIVE' },
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'admin-1', actorRole: 'ADMIN', uploaderId: 'creator-1', mediaAssetId: 'asset-private',
      mediaType: 'VIDEO', accessClass: 'PRIVATE', traceId: 'trace-demoted-admin',
    })).resolves.toMatchObject({ allowed: false, status: 403 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('denies suspended users before admin, uploader, course-owner, or enrollment shortcuts', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, code: 200, data: { id: 'suspended-1', role: 'ADMIN', status: 'SUSPENDED' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'suspended-1', actorRole: 'ADMIN', uploaderId: 'suspended-1', mediaAssetId: 'asset-1',
      mediaType: 'VIDEO', courseId: 'course-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-media-2',
    })).resolves.toMatchObject({ allowed: false, status: 403 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails closed with 503 when Auth owner status cannot be read', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('Auth unavailable'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'asset-1',
      mediaType: 'VIDEO', accessClass: 'COURSE_CONTENT', traceId: 'trace-media-3',
    })).resolves.toMatchObject({ allowed: false, status: 503 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails closed when Auth returns another account or an unknown status', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, data: { id: 'different-user', role: 'ADMIN', status: 'ACTIVE' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, data: { id: 'owner-1', role: 'ADMIN', status: 'UNKNOWN' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeActiveAccount('owner-1', 'ADMIN', 'trace-wrong-auth-owner'))
      .resolves.toMatchObject({ allowed: false, status: 503 });
    await expect(service.authorizeActiveAccount('owner-1', 'ADMIN', 'trace-unknown-auth-status'))
      .resolves.toMatchObject({ allowed: false, status: 503 });
  });

  it('fails closed for unrecognized Auth roles while preserving canonical role aliases', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, data: { id: 'owner-1', role: 'UNRECOGNIZED', status: 'ACTIVE' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, data: { id: 'owner-1', role: 'student', status: 'ACTIVE' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeActiveAccount('owner-1', 'UNRECOGNIZED', 'trace-unrecognized-auth-role'))
      .resolves.toMatchObject({ allowed: false, status: 503 });
    await expect(service.authorizeActiveAccount('owner-1', 'LEARNER', 'trace-student-role-alias'))
      .resolves.toEqual({ allowed: true });
  });

  it('keeps public catalog delivery independent of private account status', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'suspended-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'asset-1',
      mediaType: 'IMAGE', accessClass: 'PUBLIC_CATALOG', traceId: 'trace-media-4',
    })).resolves.toEqual({ allowed: true });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses live Creator eligibility for private-draft preview on each request', async () => {
    let eligible = true;
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/') ? { id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' } : { eligible };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const request = {
      actorId: 'creator-1', actorRole: 'CREATOR', uploaderId: 'creator-1', mediaAssetId: 'asset-1',
      mediaType: 'DOCUMENT', accessClass: 'PRIVATE_DRAFT', traceId: 'trace-creator-preview',
    };

    await expect(service.authorizeRead(request)).resolves.toEqual({ allowed: true });
    eligible = false;
    await expect(service.authorizeRead(request)).resolves.toMatchObject({ allowed: false, status: 403 });
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/internal/creators/'))).toHaveLength(2);
  });

  it('requires current Creator eligibility for private upload and confirm while permitting the Admin path', async () => {
    let eligible = true;
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, data: { eligible } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizePrivateCreatorUpload('learner-1', 'LEARNER', 'trace-private-upload'))
      .resolves.toMatchObject({ allowed: false, status: 403 });
    expect(fetchMock).not.toHaveBeenCalled();

    await expect(service.authorizePrivateCreatorUpload('creator-1', 'CREATOR', 'trace-private-upload'))
      .resolves.toEqual({ allowed: true });
    await expect(service.authorizePrivateCreatorUpload('creator-1', 'INSTRUCTOR', 'trace-legacy-upload'))
      .resolves.toEqual({ allowed: true });
    eligible = false;
    await expect(service.authorizePrivateCreatorUpload('creator-1', 'CREATOR', 'trace-private-confirm'))
      .resolves.toMatchObject({ allowed: false, status: 403 });
    await expect(service.authorizePrivateCreatorUpload('creator-1', 'INSTRUCTOR', 'trace-legacy-revoked'))
      .resolves.toMatchObject({ allowed: false, status: 403 });
    await expect(service.authorizePrivateCreatorUpload('admin-1', 'ADMIN', 'trace-private-admin'))
      .resolves.toEqual({ allowed: true });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      'http://auth.test/internal/creators/creator-1/eligibility',
      'http://auth.test/internal/creators/creator-1/eligibility',
      'http://auth.test/internal/creators/creator-1/eligibility',
      'http://auth.test/internal/creators/creator-1/eligibility',
    ]);
  });

  it('denies a revoked course entitlement for a private document, then allows a restored exact-version entitlement', async () => {
    let enrolled = false;
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'course-1', instructorId: 'creator-1', servingStatus: 'AVAILABLE' }
          : value.includes('/course-versions')
            ? { versions: [{ courseId: 'course-1', courseVersionId: 'version-6' }] }
            : { enrolled, courseVersionId: 'version-6', reason: enrolled ? 'ACTIVE' : 'REVOKED' };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const request = {
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'asset-doc-1',
      mediaType: 'DOCUMENT', courseId: 'course-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-document-entitlement',
    };

    await expect(service.authorizeRead(request)).resolves.toMatchObject({ allowed: false, status: 403 });
    enrolled = true;
    await expect(service.authorizeRead(request)).resolves.toEqual({ allowed: true });
  });

  it('denies exact-version private delivery while the Course is unavailable to serve', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'course-1', instructorId: 'creator-1', servingStatus: 'UNAVAILABLE' }
          : value.includes('/course-versions')
            ? { versions: [{ courseId: 'course-1', courseVersionId: 'version-6' }] }
            : { enrolled: true, courseVersionId: 'version-6', reason: 'ACTIVE' };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'asset-doc-1',
      mediaType: 'DOCUMENT', courseId: 'course-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-course-serving',
    })).resolves.toMatchObject({ allowed: false, status: 403 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      'http://auth.test/internal/users/learner-1',
      'http://course.test/internal/courses/course-1',
    ]);
  });

  it('fails closed when the enrollment owner returns a truthy non-boolean decision', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'course-1', instructorId: 'creator-1', servingStatus: 'AVAILABLE' }
          : value.includes('/course-versions')
            ? { versions: [{ courseId: 'course-1', courseVersionId: 'version-6' }] }
            : { enrolled: 'true', courseVersionId: 'version-6', reason: 'ACTIVE' };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'asset-doc-1',
      mediaType: 'DOCUMENT', courseId: 'course-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-invalid-entitlement',
    })).resolves.toMatchObject({ allowed: false, status: 503 });
  });

  it.each(['mismatched', 'course-outage', 'learning-outage'])('does not deliver a resource with %s authorization', async (condition) => {
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      if ((condition === 'course-outage' && value.includes('/course-versions'))
        || (condition === 'learning-outage' && value.includes('/enrollment/check'))) return new Response('', { status: 503 });
      const data = value.includes('/internal/users/') ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/') ? { id: 'course-1', instructorId: 'creator-1', servingStatus: 'AVAILABLE' }
        : value.includes('/course-versions') ? { versions: [{ courseId: 'course-1', courseVersionId: 'resource-v2' }] }
        : { enrolled: true, courseVersionId: 'pinned-v1', reason: 'ACTIVE' };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    }));
    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'v2-only-document',
      mediaType: 'DOCUMENT', courseId: 'course-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-resource-pin',
    })).resolves.toMatchObject({ allowed: false, status: condition === 'mismatched' ? 403 : 503 });
  });
});
