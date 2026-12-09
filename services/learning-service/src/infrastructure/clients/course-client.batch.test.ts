import { ServiceUnavailableException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetchWithTimeout: vi.fn() }));
vi.mock('./http.js', () => ({ fetchWithTimeout: mocks.fetchWithTimeout }));

import { getCoursesAndVersionsBatch, getCreatorPathsMetadataBatch } from './course-client.js';

describe('getCoursesAndVersionsBatch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches courses and versions in a single READ-mode batch call and deduplicates IDs', async () => {
    mocks.fetchWithTimeout.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        code: 200,
        message: 'OK',
        trace_id: 't1',
        data: {
          courses: [{
            id: 'course-1', title: 'Course One', slug: 'course-one', price: 0, status: 'PUBLISHED',
            thumbnail: null, totalLessons: 1, totalDuration: 60, level: 'BEGINNER',
            instructorId: 'inst-1', creatorResourceKind: 'CONTENT', servingStatus: 'AVAILABLE',
          }],
          versions: [{
            id: 'ver-1', courseId: 'course-1', versionNumber: 1, status: 'PUBLISHED',
            title: 'Course One', description: null,
            completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v1', requiredLessonKeys: ['lesson:1'], requiredAssessmentKeys: [] },
            sections: [{ id: 'sec-1', stableSectionKey: 's1', title: 'Sec', order: 1, lessons: [{ id: 'les-1', stableLessonKey: 'lesson:1', title: 'L1', order: 1, type: 'VIDEO', videoSource: 'UPLOAD', mediaAssetId: 'm1', videoUrl: null, content: null, duration: 60, isRequired: true, isFree: true, completionRule: { type: 'WATCH_THRESHOLD', thresholdPercent: 80 } }] }],
          }],
        },
      }),
    });

    const result = await getCoursesAndVersionsBatch(['course-1', 'course-1'], ['ver-1'], { throwOnUnavailable: true });

    expect(mocks.fetchWithTimeout).toHaveBeenCalledTimes(1);
    expect(mocks.fetchWithTimeout.mock.calls[0][3]).toBe('READ');
    expect(JSON.parse(mocks.fetchWithTimeout.mock.calls[0][1].body)).toEqual({
      courseIds: ['course-1'],
      versionIds: ['ver-1'],
    });
    expect(result.courses['course-1']?.title).toBe('Course One');
    expect(result.versions['ver-1']?.id).toBe('ver-1');
  });

  it('throws ServiceUnavailableException when the batch endpoint returns 503', async () => {
    mocks.fetchWithTimeout.mockResolvedValue({ ok: false, status: 503 });

    await expect(
      getCoursesAndVersionsBatch(['course-1'], ['ver-1'], { throwOnUnavailable: true }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('getCreatorPathsMetadataBatch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches creator path metadata in one READ-mode batch call and returns empty map on non-throwing failure', async () => {
    mocks.fetchWithTimeout.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        code: 200,
        message: 'OK',
        trace_id: 't-path',
        data: {
          paths: [{
            id: 'path-1',
            slug: 'python-core',
            title: 'Python nền tảng',
            description: 'Mô tả lộ trình',
            thumbnailUrl: 'https://cdn.example.com/path.jpg',
            estimatedHours: 10,
            learningMode: 'SEQUENTIAL',
            status: 'PUBLISHED',
          }],
        },
      }),
    });

    const result = await getCreatorPathsMetadataBatch(['path-1', 'path-1']);
    expect(mocks.fetchWithTimeout).toHaveBeenCalledTimes(1);
    expect(mocks.fetchWithTimeout.mock.calls[0][3]).toBe('READ');
    expect(JSON.parse(mocks.fetchWithTimeout.mock.calls[0][1].body)).toEqual({ pathIds: ['path-1'] });
    expect(result['path-1']).toMatchObject({
      id: 'path-1',
      title: 'Python nền tảng',
      thumbnailUrl: 'https://cdn.example.com/path.jpg',
      estimatedHours: 10,
    });

    mocks.fetchWithTimeout.mockResolvedValue({ ok: false, status: 503 });
    const graceful = await getCreatorPathsMetadataBatch(['path-1']);
    expect(graceful).toEqual({});
  });
});
