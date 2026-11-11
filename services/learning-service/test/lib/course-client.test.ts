import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { resetDependencyBreakers } from '@lms/nestjs-common';
vi.mock('@lms/logger', () => ({ logger: { warn: vi.fn() } }));
let scenario = 0;
let { getCatalogSelectionSnapshot, getCourseById, getCourseCurriculum, getCourseVersionById, getCreatorResourceManifest, getGoalPackVersionLifecycle, getLessonCompanionContext } = await import('../../src/infrastructure/clients/course-client.js');
beforeEach(async () => {
  resetDependencyBreakers();
  vi.stubEnv('COURSE_SERVICE_URL', `http://course-scenario-${++scenario}.test`);
  vi.resetModules();
  ({ getCatalogSelectionSnapshot, getCourseById, getCourseCurriculum, getCourseVersionById, getCreatorResourceManifest, getGoalPackVersionLifecycle, getLessonCompanionContext } = await import('../../src/infrastructure/clients/course-client.js'));
});

function response(status: number, data?: unknown) {
  return new Response(JSON.stringify({ success: status < 400, code: status, message: 'test response', data, trace_id: 'trace-course-test' }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Course client availability semantics', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('reads a strict exact Creator manifest and distinguishes missing, legacy-unsupported and owner failure', async () => {
    const manifest = {
      courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 3,
      publicationStatus: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', discoveryStatus: 'VISIBLE', price: 0,
      access: 'FREE', newSelectable: true, retainedDeliverable: true, selectionReason: null,
      resources: [{ resourceKey: 'guide', kind: 'FILE', title: 'Recovery guide', summary: 'A bounded recovery example.' }],
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, manifest))
      .mockResolvedValueOnce(response(404, null))
      .mockResolvedValueOnce(response(409, null))
      .mockResolvedValueOnce(response(503, null));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCreatorResourceManifest('course-1', 'version-1')).resolves.toEqual({ status: 'AVAILABLE', manifest });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/internal/courses/course-1/creator-resources/version-1');
    expect(Object.fromEntries(new Headers(fetchMock.mock.calls[0]?.[1]?.headers))).toMatchObject({ 'x-internal-call': 'learning-service' });
    await expect(getCreatorResourceManifest('course-1', 'missing')).resolves.toEqual({ status: 'MISSING' });
    await expect(getCreatorResourceManifest('course-1', 'legacy')).resolves.toEqual({ status: 'UNSUPPORTED' });
    await expect(getCreatorResourceManifest('course-1', 'version-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('fails closed on malformed lifecycle and rejects delivery identifiers in Creator manifests', async () => {
    const valid = {
      courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 3,
      publicationStatus: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', discoveryStatus: 'VISIBLE', price: 0,
      access: 'FREE', newSelectable: true, retainedDeliverable: true, selectionReason: null,
      resources: [{ resourceKey: 'guide', kind: 'FILE', title: 'Recovery guide', summary: null }],
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, { ...valid, servingStatus: 'UNKNOWN' }))
      .mockResolvedValueOnce(response(200, { ...valid, resources: [{ ...valid.resources[0], uri: 'https://invalid.test/resource' }] }))
      .mockResolvedValueOnce(response(200, { ...valid, resources: [{ ...valid.resources[0], downloadUrl: 'https://invalid.test/resource' }] }));
    vi.stubGlobal('fetch', fetchMock);

    for (let index = 0; index < 3; index += 1) {
      await expect(getCreatorResourceManifest('course-1', 'version-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
    }
  });

  it('loads one exact catalog version and keeps missing distinct from owner outage', async () => {
    const snapshot = {
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java-backend', catalogVersion: 1,
      title: 'Java Backend', mode: 'INTERVIEW', roleKey: 'java-backend', compositionHash: 'a'.repeat(64),
      status: 'PUBLISHED', notice: null, modules: [],
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, snapshot))
      .mockResolvedValueOnce(response(404, null))
      .mockResolvedValueOnce(response(503, null));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCatalogSelectionSnapshot('catalog-v1', { throwOnUnavailable: true })).resolves.toEqual(snapshot);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/internal/learning-path-catalog/versions/catalog-v1/snapshot');
    await expect(getCatalogSelectionSnapshot('missing')).resolves.toBeNull();
    await expect(getCatalogSelectionSnapshot('catalog-v1', { throwOnUnavailable: true })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('loads bounded context for one exact CourseVersion and LessonVersion', async () => {
    const data = {
      courseId: 'course-1', courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1',
      stableLessonKey: 'lesson:lesson-1', title: 'Pinned lesson', kind: 'ARTICLE', contentHash: 'a'.repeat(64),
      fragments: [{ locator: 'article:body', text: 'Exact pinned text', sourceKind: 'ARTICLE', artifactId: 'lesson-version-1', contentHash: 'a'.repeat(64) }],
      providerUse: { eligible: false, basisIds: [] },
    };
    const signal = new AbortController().signal;
    const fetchMock = vi.fn().mockResolvedValue(response(200, data));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getLessonCompanionContext('version-1', 'lesson-version-1', signal)).resolves.toEqual(data);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/internal/course-versions/version-1/lessons/lesson-version-1/companion-context');
    expect(Object.fromEntries(new Headers(fetchMock.mock.calls[0]?.[1]?.headers))).toMatchObject({ 'x-internal-call': 'learning-service' });
    expect((fetchMock.mock.calls[0]?.[1]?.signal as AbortSignal).aborted).toBe(false);
  });

  it('rejects a Course context payload with mismatched exact identifiers', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(200, {
      courseId: 'course-1', courseVersionId: 'other-version', lessonVersionId: 'lesson-version-1',
      stableLessonKey: 'lesson:lesson-1', title: 'Pinned lesson', kind: 'ARTICLE', contentHash: 'a'.repeat(64),
      fragments: [], providerUse: { eligible: false, basisIds: [] },
    })));

    await expect(getLessonCompanionContext('version-1', 'lesson-version-1', new AbortController().signal))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects unexpected resource URLs and provider-eligibility fields in context data', async () => {
    const safe = {
      courseId: 'course-1', courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1',
      stableLessonKey: 'lesson:lesson-1', title: 'Pinned lesson', kind: 'ARTICLE', contentHash: 'a'.repeat(64),
      fragments: [], providerUse: { eligible: false, basisIds: [] },
      videoUrl: 'https://signed.example/token',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(200, safe)));

    await expect(getLessonCompanionContext('version-1', 'lesson-version-1', new AbortController().signal))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('keeps lifecycle missing distinct from an owner outage or a foreign version', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(response(404, null))
      .mockResolvedValueOnce(response(503, null))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: {
        id: 'other-version', packKey: 'PACK', title: 'Pack', version: 2, status: 'WITHDRAWN', contentAvailable: false,
        reason: 'Withdrawn', replacement: null,
      } }))));
    await expect(getGoalPackVersionLifecycle('version-1')).resolves.toBeNull();
    await expect(getGoalPackVersionLifecycle('version-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(getGoalPackVersionLifecycle('version-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('reads a withdrawn lifecycle without requiring or returning its content', async () => {
    const data = { id: 'version-1', packKey: 'PACK', title: 'Pack', version: 1, status: 'WITHDRAWN', contentAvailable: false,
      reason: 'Correction required', replacement: { id: 'version-2', version: 2, title: 'Corrected Pack', packKey: 'PACK', status: 'WITHDRAWN', contentAvailable: false } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data }))));
    await expect(getGoalPackVersionLifecycle('version-1')).resolves.toEqual(data);
  });

  it('rejects lifecycle payloads that omit replacement status or availability', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: {
      id: 'version-1', packKey: 'PACK', title: 'Pack', version: 1, status: 'WITHDRAWN', contentAvailable: false,
      reason: 'Correction required', replacement: { id: 'version-2', version: 2, title: 'Corrected Pack', packKey: 'PACK' },
    } }))));
    await expect(getGoalPackVersionLifecycle('version-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('keeps a Course 404 as missing and exposes a Course 5xx as unavailable', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(404, null))
      .mockResolvedValueOnce(response(503, null));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCourseById('missing-course')).resolves.toBeNull();
    const error = await getCourseById('course-1', { throwOnUnavailable: true }).catch((reason) => reason);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(error.getStatus()).toBe(503);
  });

  it('aborts an in-flight Course lookup when its caller deadline expires', async () => {
    let requestSignal: AbortSignal | undefined;
    let resolveStarted!: () => void;
    const started = new Promise<void>((r) => { resolveStarted = r; });
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      requestSignal = init?.signal as AbortSignal;
      resolveStarted();
      requestSignal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    })));
    const controller = new AbortController();
    const lookup = getCourseById('course-1', { throwOnUnavailable: true, signal: controller.signal });
    await started;

    expect(requestSignal?.aborted).toBe(false);
    controller.abort();
    expect(requestSignal?.aborted).toBe(true);
    await expect(lookup).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('requires the current Course error envelope to confirm a strict-mode 404', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, data: { id: 'course-1', title: 'Course', totalLessons: 2 },
    }), { status: 404 })));

    const error = await getCourseById('course-1', { throwOnUnavailable: true }).catch((reason) => reason);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(error.getStatus()).toBe(503);
  });

  it('rejects malformed or mismatched Course payloads in strict mode', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, {}))
      .mockResolvedValueOnce(response(200, {
        id: 'other-course',
        title: 'Other course',
        totalLessons: 1,
      }))
      .mockResolvedValueOnce(response(200, { id: 'course-3', totalLessons: 0 }))
      .mockResolvedValueOnce(response(200, { id: 'course-4', title: 'Course', totalLessons: -1 }))
      .mockResolvedValueOnce(new Response(
        '{"data":{"id":"course-5","title":"Course","totalLessons":1e400}}',
        { status: 200, headers: { 'content-type': 'application/json' } },
      ))
      .mockResolvedValueOnce(response(200, { id: 'course-6', title: 'Course', totalLessons: 2 }))
      .mockResolvedValueOnce(response(200, { id: 'course-7', title: 'Course', totalLessons: 2, instructorId: 'creator-1', creatorResourceKind: 'COURSE', servingStatus: 'AVAILABLE' }));
    vi.stubGlobal('fetch', fetchMock);

    for (const courseId of ['course-1', 'course-2', 'course-3', 'course-4', 'course-5', 'course-6']) {
      const error = await getCourseById(courseId, { throwOnUnavailable: true }).catch((reason) => reason);
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect(error.getStatus()).toBe(503);
    }
    resetDependencyBreakers();
    await expect(getCourseById('course-7', { throwOnUnavailable: true })).resolves.toMatchObject({
      id: 'course-7',
      title: 'Course',
      totalLessons: 2,
      instructorId: 'creator-1',
      creatorResourceKind: 'COURSE',
      servingStatus: 'AVAILABLE',
    });
  });

  it('rejects an unknown Course serving state in strict mode', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(200, {
      id: 'course-1', title: 'Course', totalLessons: 2, instructorId: 'creator-1', servingStatus: 'QUARANTINED',
    })));

    await expect(getCourseById('course-1', { throwOnUnavailable: true }))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects Course data under an unsuccessful or mismatched ApiResponse envelope in strict mode', async () => {
    const validData = { id: 'course-1', title: 'Course', totalLessons: 2, instructorId: 'creator-1' };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: false, code: 200, data: validData }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 503, data: validData }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: validData }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    for (const courseId of ['course-1', 'course-1', 'course-1']) {
      const error = await getCourseById(courseId, { throwOnUnavailable: true }).catch((reason) => reason);
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect(error.getStatus()).toBe(503);
    }
  });

  it('keeps a missing pinned version distinct from a version-service outage', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(404, null))
      .mockResolvedValueOnce(response(502, null));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCourseVersionById('missing-version')).resolves.toBeNull();
    const error = await getCourseVersionById('version-1', { throwOnUnavailable: true }).catch((reason) => reason);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(error.getStatus()).toBe(503);
  });

  it('rejects mismatched CourseVersion IDs and malformed nested lessons', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, {
        id: 'other-version',
        sections: [],
        completionPolicy: { requiredLessonKeys: [], requiredAssessmentKeys: [] },
      }))
      .mockResolvedValueOnce(response(200, {
        id: 'version-2',
        sections: [{}],
        completionPolicy: { requiredLessonKeys: [], requiredAssessmentKeys: [] },
      }));
    vi.stubGlobal('fetch', fetchMock);

    for (const versionId of ['version-1', 'version-2']) {
      const error = await getCourseVersionById(versionId, { throwOnUnavailable: true }).catch((reason) => reason);
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect(error.getStatus()).toBe(503);
    }
  });

  it('does not turn an unavailable curriculum response into an empty curriculum', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(500, null)));

    const error = await getCourseCurriculum('course-1').catch((reason) => reason);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(error.getStatus()).toBe(503);
  });
});
