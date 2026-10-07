import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { getCatalogSelectionSnapshot, getCourseById, getCourseCurriculum, getCourseVersionById, getGoalPackVersionLifecycle } from '../../src/lib/course-client.js';

function response(status: number, data?: unknown) {
  return new Response(JSON.stringify({ success: status < 400, code: status, message: 'test response', data, trace_id: 'trace-course-test' }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Course client availability semantics', () => {
  afterEach(() => vi.unstubAllGlobals());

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
      .mockResolvedValueOnce(response(200, { id: 'course-7', title: 'Course', totalLessons: 2, instructorId: 'creator-1' }));
    vi.stubGlobal('fetch', fetchMock);

    for (const courseId of ['course-1', 'course-2', 'course-3', 'course-4', 'course-5', 'course-6']) {
      const error = await getCourseById(courseId, { throwOnUnavailable: true }).catch((reason) => reason);
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect(error.getStatus()).toBe(503);
    }
    await expect(getCourseById('course-7', { throwOnUnavailable: true })).resolves.toMatchObject({
      id: 'course-7',
      title: 'Course',
      totalLessons: 2,
      instructorId: 'creator-1',
    });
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
