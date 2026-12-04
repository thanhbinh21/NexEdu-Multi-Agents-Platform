import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDependencyBreakers } from '@lms/nestjs-common';
import { CourseAttachmentAuthorizationService } from '../../src/media/course-attachment-authorization.service.js';

describe('CourseAttachmentAuthorizationService private media account status', () => {
  const previousAuthUrl = process.env.AUTH_SERVICE_URL;
  const previousCourseUrl = process.env.COURSE_SERVICE_URL;
  const previousLearningUrl = process.env.LEARNING_SERVICE_URL;
  const previousSecret = process.env.INTERNAL_SERVICE_SECRET;
  const service = new CourseAttachmentAuthorizationService();

  beforeEach(() => {
    resetDependencyBreakers();
    process.env.AUTH_SERVICE_URL = 'http://auth.test';
    process.env.COURSE_SERVICE_URL = 'http://course.test';
    process.env.LEARNING_SERVICE_URL = 'http://learning.test';
    process.env.INTERNAL_SERVICE_SECRET = 'test-internal-secret';
  });

  afterEach(() => {
    resetDependencyBreakers();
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
    expect(Object.fromEntries(new Headers(fetchMock.mock.calls[0][1].headers))).toMatchObject({ 'x-internal-call': 'platform-media', 'x-trace-id': 'trace-media-1' });
  });

  it('keeps Companion attachments out of generic public and Creator media reads', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(service.authorizeRead({
      actorId: 'owner-1', actorRole: 'ADMIN', uploaderId: 'owner-1', mediaAssetId: 'companion-asset',
      mediaType: 'IMAGE', accessClass: 'COMPANION_PRIVATE', traceId: 'trace-generic-companion-read',
    })).resolves.toEqual({ allowed: false, status: 404, message: 'Media asset not found' });
    expect(fetchMock).not.toHaveBeenCalled();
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

  it('preserves an Auth permission denial as restricted private-media access', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: false, code: 403, message: 'Admin account is not authorized', data: null,
    }), { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeActiveAccount('admin-1', 'ADMIN', 'trace-admin-allowlist-denied'))
      .resolves.toMatchObject({ allowed: false, status: 403 });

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

    expect(fetchMock).toHaveBeenCalledTimes(2);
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

  it('allows an active Creator to upload application evidence without granting authoring preview', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => String(url).includes('/internal/users/')
      ? new Response(JSON.stringify({ success: true, code: 200, data: { id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' } }), { status: 200 })
      : new Response(JSON.stringify({ success: true, code: 200, data: { eligible: false } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeCreatorApplicationEvidence('creator-1', 'CREATOR', 'trace-evidence-upload'))
      .resolves.toEqual({ allowed: true });
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://auth.test/internal/users/creator-1');

    await expect(service.authorizeRead({
      actorId: 'creator-1', actorRole: 'CREATOR', uploaderId: 'creator-1', mediaAssetId: 'evidence-1',
      mediaType: 'DOCUMENT', accessClass: 'PRIVATE_DRAFT', traceId: 'trace-authoring-still-locked',
    })).resolves.toMatchObject({ allowed: false, status: 403 });
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/internal/creators/'))).toHaveLength(1);
  });

  it('allows an active Learner to upload evidence for the separate Creator application identity', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' },
    }), { status: 200 })));

    await expect(service.authorizeCreatorApplicationEvidence('learner-1', 'LEARNER', 'trace-learner-evidence'))
      .resolves.toEqual({ allowed: true });
  });

  it('allows a pending Creator to read only their own application evidence after current account verification', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, data: { id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, data: { id: 'creator-2', role: 'CREATOR', status: 'ACTIVE' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'creator-1', actorRole: 'CREATOR', uploaderId: 'creator-1', mediaAssetId: 'evidence-1',
      mediaType: 'DOCUMENT', accessClass: 'CREATOR_APPLICATION_EVIDENCE', traceId: 'trace-own-evidence',
    })).resolves.toEqual({ allowed: true });
    await expect(service.authorizeRead({
      actorId: 'creator-2', actorRole: 'CREATOR', uploaderId: 'creator-1', mediaAssetId: 'evidence-1',
      mediaType: 'DOCUMENT', accessClass: 'CREATOR_APPLICATION_EVIDENCE', traceId: 'trace-foreign-evidence',
    })).resolves.toMatchObject({ allowed: false, status: 403 });
  });

  it('requires exact CourseVersion-bound free proof before authorizing a lesson preview', async () => {
    const proof = {
      courseVersionId: 'version-v2',
      courseId: 'course-1',
      selectorType: 'LESSON',
      selectorId: 'lesson-v2',
      access: 'FREE',
      publicationStatus: 'PUBLISHED',
      servingStatus: 'AVAILABLE',
      mediaAssetId: 'asset-v2',
      mediaType: 'VIDEO',
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: proof,
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeLessonPreview('version-v2', 'lesson-v2', 'trace-free-preview'))
      .resolves.toEqual({ allowed: true, mediaAssetId: 'asset-v2', type: 'VIDEO' });
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://course.test/internal/course-versions/version-v2/free-preview-proof?selectorType=LESSON&selectorId=lesson-v2',
    );
    expect(Object.fromEntries(new Headers(fetchMock.mock.calls[0][1].headers))).toMatchObject({
      'x-internal-call': 'platform-media',
      'x-trace-id': 'trace-free-preview',
      'x-internal-secret': 'test-internal-secret',
    });
  });

  it.each([
    ['wrong version', { courseVersionId: 'version-v1' }],
    ['wrong selector', { selectorId: 'other-lesson' }],
    ['premium selector', { access: 'PREMIUM' }],
    ['withdrawn version', { publicationStatus: 'WITHDRAWN' }],
    ['unavailable serving', { servingStatus: 'UNAVAILABLE' }],
  ])('fails closed when Course free preview proof has %s', async (_case, changed) => {
    const proof = {
      courseVersionId: 'version-v2',
      courseId: 'course-1',
      selectorType: 'LESSON',
      selectorId: 'lesson-v2',
      access: 'FREE',
      publicationStatus: 'PUBLISHED',
      servingStatus: 'AVAILABLE',
      mediaAssetId: 'asset-v2',
      mediaType: 'VIDEO',
      ...changed,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: proof,
    }), { status: 200 })));

    await expect(service.authorizeLessonPreview('version-v2', 'lesson-v2', 'trace-free-preview'))
      .resolves.toMatchObject({ allowed: false, status: 503 });
  });

  it('preserves an explicit Course 403 denial for an exact lesson selector', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: false, code: 403, message: 'Internal Course detail must not escape', data: null,
    }), { status: 403 })));

    await expect(service.authorizeLessonPreview('premium-version', 'premium-lesson', 'trace-premium-lesson'))
      .resolves.toEqual({ allowed: false, status: 403, message: 'Course authorization denied' });
  });

  it.each([
    [404, 404, 'Course or lesson not found'],
    [500, 503, 'Course authorization is unavailable'],
  ])('keeps bounded Course status handling for lesson proof HTTP %i', async (httpStatus, expectedStatus, expectedMessage) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: false, code: httpStatus, message: 'Untrusted upstream detail', data: null,
    }), { status: httpStatus })));

    await expect(service.authorizeLessonPreview('version-v2', 'lesson-v2', 'trace-bounded-course-denial'))
      .resolves.toEqual({ allowed: false, status: expectedStatus, message: expectedMessage });
  });

  it('binds resource preview proof to the requested CourseVersion and resource key', async () => {
    const proof = {
      courseVersionId: 'version-v3',
      courseId: 'course-1',
      selectorType: 'RESOURCE',
      selectorId: 'handout/a.pdf',
      access: 'FREE',
      publicationStatus: 'PUBLISHED',
      servingStatus: 'AVAILABLE',
      mediaAssetId: 'asset-resource-v3',
      mediaType: 'DOCUMENT',
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: proof,
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeResourcePreview('version-v3', 'handout/a.pdf', 'trace-resource-preview'))
      .resolves.toEqual({ allowed: true, mediaAssetId: 'asset-resource-v3', kind: 'DOCUMENT' });
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/internal/course-versions/version-v3/free-preview-proof?selectorType=RESOURCE&selectorId=handout%2Fa.pdf',
    );
  });

  it('accepts an exact free selector with no Media asset so the public route can return not found', async () => {
    const proof = {
      courseVersionId: 'version-v4',
      courseId: 'course-1',
      selectorType: 'RESOURCE',
      selectorId: 'external-link',
      access: 'FREE',
      publicationStatus: 'PUBLISHED',
      servingStatus: 'AVAILABLE',
      mediaAssetId: null,
      mediaType: null,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: proof,
    }), { status: 200 })));

    await expect(service.authorizeResourcePreview('version-v4', 'external-link', 'trace-no-media'))
      .resolves.toEqual({ allowed: true, mediaAssetId: null, kind: null });
  });

  it('preserves an explicit Course 403 denial for an exact resource selector', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: false, code: 403, message: 'Internal Course detail must not escape', data: null,
    }), { status: 403 })));

    await expect(service.authorizeResourcePreview('premium-version', 'premium-resource', 'trace-premium-resource'))
      .resolves.toEqual({ allowed: false, status: 403, message: 'Course authorization denied' });
  });

  it('requires CourseVersion and LessonVersion to match the approved caption response', async () => {
    const transcript = {
      courseVersionId: 'version-v2',
      lessonVersionId: 'lesson-v2',
      language: 'en',
      fullText: 'Approved transcript',
      segments: [{ start: 0, end: 1, text: 'Approved transcript' }],
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: transcript,
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.getLessonPreviewCaptions('version-v2', 'lesson-v2', 'en', 'trace-captions'))
      .resolves.toEqual({ ok: true, transcript: { fullText: 'Approved transcript', segments: transcript.segments } });
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://course.test/internal/course-versions/version-v2/lessons/lesson-v2/free-preview-captions/en',
    );

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: { ...transcript, courseVersionId: 'version-v1' },
    }), { status: 200 })));
    await expect(service.getLessonPreviewCaptions('version-v2', 'lesson-v2', 'en', 'trace-wrong-caption-version'))
      .resolves.toMatchObject({ ok: false, status: 503 });
  });

  it('preserves an explicit Course 403 denial for exact-version captions', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: false, code: 403, message: 'Internal Course detail must not escape', data: null,
    }), { status: 403 })));

    await expect(service.getLessonPreviewCaptions('premium-version', 'premium-lesson', 'vi', 'trace-premium-caption'))
      .resolves.toEqual({ ok: false, status: 403, message: 'Course authorization denied' });
  });

  it('requires the current Creator role and eligibility for private upload while permitting the Admin path', async () => {
    let eligible = true;
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true, code: 200, data: { eligible } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizePrivateCreatorUpload('learner-1', 'LEARNER', 'trace-private-upload'))
      .resolves.toMatchObject({ allowed: false, status: 403 });
    expect(fetchMock).not.toHaveBeenCalled();

    await expect(service.authorizePrivateCreatorUpload('creator-1', 'CREATOR', 'trace-private-upload'))
      .resolves.toEqual({ allowed: true });
    await expect(service.authorizePrivateCreatorUpload('creator-1', 'INSTRUCTOR', 'trace-legacy-upload'))
      .resolves.toMatchObject({ allowed: false, status: 403 });
    eligible = false;
    await expect(service.authorizePrivateCreatorUpload('creator-1', 'CREATOR', 'trace-private-confirm'))
      .resolves.toMatchObject({ allowed: false, status: 403 });
    await expect(service.authorizePrivateCreatorUpload('creator-1', 'INSTRUCTOR', 'trace-legacy-revoked'))
      .resolves.toMatchObject({ allowed: false, status: 403 });
    await expect(service.authorizePrivateCreatorUpload('admin-1', 'ADMIN', 'trace-private-admin'))
      .resolves.toEqual({ allowed: true });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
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
            ? { versions: [{ courseId: 'course-1', courseVersionId: 'version-6', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED' }] }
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
            ? { versions: [{ courseId: 'course-1', courseVersionId: 'version-6', servingStatus: 'UNAVAILABLE', publicationStatus: 'PUBLISHED' }] }
            : { enrolled: true, courseVersionId: 'version-6', reason: 'ACTIVE' };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'asset-doc-1',
      mediaType: 'DOCUMENT', courseId: 'course-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-course-serving',
    })).resolves.toMatchObject({ allowed: false, status: 403 });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      'http://auth.test/internal/users/learner-1',
      'http://course.test/internal/courses/course-1',
      'http://course.test/internal/media-assets/asset-doc-1/course-versions',
    ]);
  });

  it('serves a Skill video through an available Course snapshot after the source Skill becomes unavailable', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'skill-1', instructorId: 'creator-1', servingStatus: 'UNAVAILABLE' }
          : value.includes('/course-versions')
            ? { versions: [
                { courseId: 'skill-1', courseVersionId: 'skill-v1', servingStatus: 'UNAVAILABLE', publicationStatus: 'PUBLISHED' },
                { courseId: 'course-1', courseVersionId: 'course-v3', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED', isFree: true },
              ] }
            : null;
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'skill-video-1',
      mediaType: 'VIDEO', courseId: 'skill-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-skill-snapshot',
    })).resolves.toEqual({ allowed: true });
  });

  it('fails closed when the enrollment owner returns a truthy non-boolean decision', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'course-1', instructorId: 'creator-1', servingStatus: 'AVAILABLE' }
          : value.includes('/course-versions')
            ? { versions: [{ courseId: 'course-1', courseVersionId: 'version-6', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED' }] }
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
        : value.includes('/course-versions') ? { versions: [{ courseId: 'course-1', courseVersionId: 'resource-v2', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED' }] }
        : { enrolled: true, courseVersionId: 'pinned-v1', reason: 'ACTIVE' };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    }));
    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'v2-only-document',
      mediaType: 'DOCUMENT', courseId: 'course-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-resource-pin',
    })).resolves.toMatchObject({ allowed: false, status: condition === 'mismatched' ? 403 : 503 });
  });

  it('allows access to free lesson media in published course version without paid enrollment check (WP08)', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'course-1', instructorId: 'creator-1', servingStatus: 'AVAILABLE' }
          : value.includes('/course-versions')
            ? { versions: [{ courseId: 'course-1', courseVersionId: 'version-free-1', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED', isFree: true }] }
            : null;
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'asset-free-1',
      mediaType: 'VIDEO', courseId: 'course-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-free-media',
    })).resolves.toEqual({ allowed: true });

    // Verify learning-service enrollment check was bypassed
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/enrollment/check'))).toBe(false);
  });

  it('requires entitlement when a lesson is marked free only in a retired version', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'course-1', instructorId: 'creator-1', servingStatus: 'AVAILABLE' }
          : value.includes('/course-versions')
            ? { versions: [{ courseId: 'course-1', courseVersionId: 'version-retired', servingStatus: 'AVAILABLE', publicationStatus: 'RETIRED', isFree: true }] }
            : { enrolled: false, courseVersionId: 'version-retired', reason: 'NOT_ENROLLED' };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'asset-retired-free',
      mediaType: 'VIDEO', courseId: 'course-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-retired-free',
    })).resolves.toMatchObject({ allowed: false, status: 403 });

    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/enrollment/check'))).toBe(true);
  });

  it('requires an exact active enrollment for a supplementary PDF even when its free Content version is marked free', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'content-1', instructorId: 'creator-1', servingStatus: 'AVAILABLE' }
          : value.includes('/course-versions')
            ? { versions: [
                { courseId: 'content-1', courseVersionId: 'content-v2', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED', enrollmentOnly: true },
                { courseId: 'content-1', courseVersionId: 'content-v1', servingStatus: 'AVAILABLE', publicationStatus: 'RETIRED', enrollmentOnly: true },
              ] }
            : { enrolled: false, courseVersionId: new URL(value).searchParams.get('courseVersionId'), reason: 'NOT_ENROLLED' };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'supplemental-pdf',
      mediaType: 'DOCUMENT', courseId: 'content-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-free-supplemental-outsider',
    })).resolves.toMatchObject({ allowed: false, status: 403 });

    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/enrollment/check')).map(([url]) => new URL(String(url)).searchParams.get('courseVersionId')))
      .toEqual(expect.arrayContaining(['content-v1', 'content-v2']));
  });

  it('fails closed when a supplementary reference is inconsistently marked free', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'content-1', instructorId: 'creator-1', servingStatus: 'AVAILABLE' }
          : { versions: [{ courseId: 'content-1', courseVersionId: 'content-v2', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED', isFree: true, enrollmentOnly: true }] };
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'supplemental-pdf',
      mediaType: 'DOCUMENT', courseId: 'content-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-invalid-free-supplement',
    })).resolves.toMatchObject({ allowed: false, status: 503 });

    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/enrollment/check'))).toBe(false);
  });

  it('allows a prior pinned Content enrollment to read its matching supplementary PDF after republication', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const value = String(url);
      const data = value.includes('/internal/users/')
        ? { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }
        : value.includes('/internal/courses/')
          ? { id: 'content-1', instructorId: 'creator-1', servingStatus: 'AVAILABLE' }
          : value.includes('/course-versions')
            ? { versions: [
                { courseId: 'content-1', courseVersionId: 'content-v2', servingStatus: 'AVAILABLE', publicationStatus: 'PUBLISHED', enrollmentOnly: true },
                { courseId: 'content-1', courseVersionId: 'content-v1', servingStatus: 'AVAILABLE', publicationStatus: 'RETIRED', enrollmentOnly: true },
              ] }
            : (() => {
                const courseVersionId = new URL(value).searchParams.get('courseVersionId');
                return { enrolled: courseVersionId === 'content-v1', courseVersionId, reason: courseVersionId === 'content-v1' ? 'ACTIVE' : 'NOT_ENROLLED' };
              })();
      return new Response(JSON.stringify({ success: true, code: 200, data }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.authorizeRead({
      actorId: 'learner-1', actorRole: 'LEARNER', uploaderId: 'creator-1', mediaAssetId: 'supplemental-pdf',
      mediaType: 'DOCUMENT', courseId: 'content-1', accessClass: 'COURSE_CONTENT', traceId: 'trace-prior-content-pin',
    })).resolves.toEqual({ allowed: true });

    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/enrollment/check')).map(([url]) => new URL(String(url)).searchParams.get('courseVersionId')))
      .toEqual(expect.arrayContaining(['content-v1', 'content-v2']));
  });
});
