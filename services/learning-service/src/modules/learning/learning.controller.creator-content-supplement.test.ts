import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreatorContentDocument } from '@lms/types';

const courseClient = vi.hoisted(() => ({
  getCourseById: vi.fn(),
  getCourseVersionById: vi.fn(),
}));

vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCourseById: courseClient.getCourseById,
  getCourseVersionById: courseClient.getCourseVersionById,
  getLessonById: vi.fn(),
  getCreatorPathPurchaseManifest: vi.fn(),
  getCreatorPathQaContext: vi.fn(),
  getCreatorContentCatalog: vi.fn(),
  getCreatorCourseCatalog: vi.fn(),
}));

import { LearningController } from './learning.controller.js';

const userId = 'learner-1';
const courseId = 'content-1';
const pinnedVersionId = 'content-version-1';
const latestVersionId = 'content-version-2';
const stableLessonKey = 'lesson:bubble-sort';

function contentDocument(input: {
  title: string;
  body: string;
  attachmentId: string;
  practicePrompt: string;
}): CreatorContentDocument {
  return {
    title: input.title,
    description: 'A complete lesson about sorting.',
    priceVnd: 0,
    lesson: {
      stableLessonKey,
      title: input.title,
      format: 'ARTICLE' as const,
      source: { kind: 'TEXT' as const, body: input.body },
    },
    attachments: [{ title: 'Reference PDF', filename: 'reference.pdf', mediaAssetId: input.attachmentId }],
    practice: [{
      key: 'practice:sort',
      title: 'Check the algorithm',
      prompt: input.practicePrompt,
      successCriteria: ['The explanation is correct.'],
      starterMaterials: [],
      solution: 'The solution stays pinned.',
      order: 0,
    }],
  };
}

const pinnedDocument = contentDocument({
  title: 'Bubble Sort pinned',
  body: 'Pinned primary reading.',
  attachmentId: '11111111-1111-4111-8111-111111111111',
  practicePrompt: 'Explain the pinned practice.',
});
const latestDocument = contentDocument({
  title: 'Bubble Sort updated',
  body: 'Latest primary reading must not replace the pin.',
  attachmentId: '22222222-2222-4222-8222-222222222222',
  practicePrompt: 'Latest practice must not replace the pin.',
});

function courseVersion(id: string, document: CreatorContentDocument, status: 'PUBLISHED' | 'RETIRED' = 'PUBLISHED') {
  return {
    id,
    courseId,
    versionNumber: id === pinnedVersionId ? 1 : 2,
    status,
    title: document.title,
    description: document.description,
    creatorContent: null,
    creatorContentDocument: document,
    completionPolicy: {
      schemaVersion: 1,
      evaluatorVersion: 'v1',
      requiredLessonKeys: [stableLessonKey],
      requiredAssessmentKeys: [],
    },
    sections: [{
      id: `section-${id}`,
      stableSectionKey: 'section:main',
      title: 'Main section',
      order: 0,
      lessons: [{
        id: `lesson-version-${id}`,
        stableLessonKey,
        title: document.lesson.title,
        order: 0,
        type: document.lesson.format,
        videoSource: document.lesson.format === 'VIDEO'
          ? document.lesson.source.kind === 'MEDIA' ? 'UPLOAD' : 'YOUTUBE'
          : null,
        mediaAssetId: document.lesson.format === 'VIDEO' && document.lesson.source.kind === 'MEDIA'
          ? document.lesson.source.mediaAssetId
          : null,
        videoUrl: document.lesson.format === 'VIDEO' && document.lesson.source.kind === 'YOUTUBE'
          ? document.lesson.source.url
          : null,
        content: document.lesson.format === 'ARTICLE' && document.lesson.source.kind === 'TEXT'
          ? document.lesson.source.body
          : null,
        duration: 60,
        isRequired: true,
        isFree: false,
        completionRule: { type: 'ACKNOWLEDGE' as const },
      }],
    }],
  };
}

function createRequest() {
  return {
    headers: { 'x-trace-id': 'creator-content-supplement-test' },
    params: { courseId },
    query: {},
    method: 'GET',
    url: `/api/learn/${courseId}`,
    user: { userId, userRole: 'LEARNER' },
  } as any;
}

function createController() {
  const enrollment = {
    id: 'enrollment-1', userId, courseId, courseVersionId: pinnedVersionId, revokedAt: null,
  };
  const prisma = {
    enrollment: { findUnique: vi.fn().mockResolvedValue(enrollment) },
    lessonResumeState: { findMany: vi.fn().mockResolvedValue([{
      lessonVersionId: `lesson-version-${pinnedVersionId}`,
      positionSec: 42,
      revision: 3,
      updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    }]) },
    lessonCompletionEvidence: { findMany: vi.fn().mockResolvedValue([{
      lessonVersionId: `lesson-version-${pinnedVersionId}`,
      stableLessonKey,
      completedAt: new Date('2026-12-01T00:01:00.000Z'),
    }]) },
    completionDecision: { findFirst: vi.fn().mockResolvedValue(null) },
    creatorPracticeSelfCheck: { findMany: vi.fn().mockResolvedValue([{
      lessonVersionId: `lesson-version-${pinnedVersionId}`,
      practiceKey: 'practice:sort',
      selfChecked: true,
      solutionViewedAt: null,
    }]) },
  };
  return { controller: new LearningController(prisma as never, {} as never), prisma };
}

describe('LearningController Creator Content supplementary attachments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    courseClient.getCourseById.mockReset();
    courseClient.getCourseVersionById.mockReset();
    courseClient.getCourseById.mockResolvedValue({
      id: courseId,
      title: 'Bubble Sort',
      slug: 'bubble-sort',
      thumbnail: null,
      totalLessons: 1,
      totalDuration: 60,
      level: 'BEGINNER',
      instructorId: 'creator-1',
      creatorResourceKind: 'CONTENT',
      status: 'PUBLISHED',
      servingStatus: 'AVAILABLE',
      activeVersionId: latestVersionId,
      qaEnabled: false,
    });
    courseClient.getCourseVersionById.mockImplementation(async (id: string) => (
      id === pinnedVersionId ? courseVersion(pinnedVersionId, pinnedDocument) : courseVersion(latestVersionId, latestDocument)
    ));
  });

  it('updates published attachments and practices while preserving the pinned primary lesson', async () => {
    const { controller } = createController();
    const req = createRequest();

    const response = await controller.getLearnData(req);

    expect(req.responseStatusCode).toBe(200);
    expect(response).toMatchObject({
      success: true,
      data: {
        course: {
          courseVersionId: pinnedVersionId,
          creatorContentDocument: {
            title: 'Bubble Sort pinned',
            lesson: { title: 'Bubble Sort pinned', source: { body: 'Pinned primary reading.' } },
            attachments: [{ mediaAssetId: '22222222-2222-4222-8222-222222222222' }],
            practice: [{ prompt: 'Latest practice must not replace the pin.', selfChecked: false, solutionAvailable: true, sourceCourseVersionId: latestVersionId, sourceLessonVersionId: `lesson-version-${latestVersionId}` }],
          },
        },
        chapters: [{ lessons: [{
          lessonVersionId: `lesson-version-${pinnedVersionId}`,
          content: 'Pinned primary reading.',
          creatorContentDocument: {
            attachments: [{ mediaAssetId: '22222222-2222-4222-8222-222222222222' }],
            lesson: { source: { body: 'Pinned primary reading.' } },
          },
          progress: { isCompleted: true, lastWatched: 42, revision: 3 },
        }] }],
        progressPercent: 100,
        completedLessons: 1,
        totalLessons: 1,
      },
    });
    expect(courseClient.getCourseVersionById).toHaveBeenNthCalledWith(1, pinnedVersionId, { throwOnUnavailable: true });
    expect(courseClient.getCourseVersionById).toHaveBeenNthCalledWith(2, latestVersionId);
  });

  it.each([
    { label: 'an unavailable version lookup', version: null },
    { label: 'a retired version', version: courseVersion(latestVersionId, latestDocument, 'RETIRED') },
    { label: 'a version with an unexpected id', version: { ...courseVersion('unexpected-version', latestDocument), id: 'unexpected-version' } },
    { label: 'a version for another Content', version: { ...courseVersion(latestVersionId, latestDocument), courseId: 'other-content' } },
    { label: 'a different stable lesson', version: courseVersion(latestVersionId, { ...latestDocument, lesson: { ...latestDocument.lesson, stableLessonKey: 'lesson:other' } }) },
    { label: 'a non-published version', version: { ...courseVersion(latestVersionId, latestDocument), status: 'DRAFT' } },
  ])('keeps pinned attachments when the supplemental source is invalid: $label', async ({ version }) => {
    courseClient.getCourseVersionById.mockResolvedValueOnce(courseVersion(pinnedVersionId, pinnedDocument)).mockResolvedValueOnce(version);
    const { controller } = createController();

    const response = await controller.getLearnData(createRequest());

    expect(response).toMatchObject({
      success: true,
      data: {
        course: { creatorContentDocument: { attachments: [{ mediaAssetId: '11111111-1111-4111-8111-111111111111' }] } },
      },
    });
  });

  it('keeps the pinned video source while overlaying only the latest PDF attachments', async () => {
    const pinnedVideoDocument: CreatorContentDocument = {
      ...pinnedDocument,
      title: 'Pinned Bubble Sort video',
      lesson: {
        stableLessonKey,
        title: 'Pinned Bubble Sort video',
        format: 'VIDEO',
        source: { kind: 'MEDIA', mediaAssetId: '33333333-3333-4333-8333-333333333333' },
      },
    };
    const latestVideoDocument: CreatorContentDocument = {
      ...latestDocument,
      title: 'Updated Bubble Sort video',
      lesson: {
        stableLessonKey,
        title: 'Updated Bubble Sort video',
        format: 'VIDEO',
        source: { kind: 'MEDIA', mediaAssetId: '44444444-4444-4444-8444-444444444444' },
      },
    };
    courseClient.getCourseVersionById.mockImplementation(async (id: string) => (
      id === pinnedVersionId
        ? courseVersion(pinnedVersionId, pinnedVideoDocument)
        : courseVersion(latestVersionId, latestVideoDocument)
    ));
    const { controller } = createController();

    const response = await controller.getLearnData(createRequest());

    expect(response).toMatchObject({
      success: true,
      data: {
        course: {
          courseVersionId: pinnedVersionId,
          creatorContentDocument: {
            lesson: { title: 'Pinned Bubble Sort video', source: { mediaAssetId: '33333333-3333-4333-8333-333333333333' } },
            attachments: [{ mediaAssetId: '22222222-2222-4222-8222-222222222222' }],
            practice: [{ prompt: 'Latest practice must not replace the pin.', selfChecked: false }],
          },
        },
        chapters: [{ lessons: [{
          mediaAssetId: '33333333-3333-4333-8333-333333333333',
          lessonVersionId: `lesson-version-${pinnedVersionId}`,
        }] }],
        progressPercent: 100,
      },
    });
  });
});
