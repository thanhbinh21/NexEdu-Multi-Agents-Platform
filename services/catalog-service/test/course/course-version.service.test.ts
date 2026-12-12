import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { buildPublishedSnapshot, CourseVersionService, type PublishCourseVersionInput } from '../../src/modules/course/application/course-version.service.js';

const mocks = vi.hoisted(() => ({
  fetchInternalAssessmentVersion: vi.fn(),
  fetchInternalMediaReadiness: vi.fn(),
}));

vi.mock('../../src/infrastructure/clients/learning-client.js', () => ({ fetchInternalAssessmentVersion: mocks.fetchInternalAssessmentVersion }));
vi.mock('../../src/infrastructure/clients/media-client.js', () => ({ fetchInternalMediaReadiness: mocks.fetchInternalMediaReadiness }));

const course = {
  id: 'course-1', title: 'Retry foundations', description: 'Short course', thumbnail: 'https://example.test/cover.png',
  price: 0, level: 'BEGINNER' as const, draftRevision: 1,
  chapters: [{ id: 'chapter-1', title: 'Core', order: 0, lessons: [{
    id: 'lesson-1', title: 'Retry safely', order: 0, sourceType: 'UPLOAD' as const, videoUrl: null,
    mediaAssetId: null, content: '<p>Explain retry budgets with one concrete example.</p>', duration: 0, isFree: true, transcripts: [],
  }] }],
};

const input: PublishCourseVersionInput = {
  promise: {
    outcomes: ['Explain bounded retries'], targetLearners: ['Web developers'], prerequisites: [],
    workload: 'One short lesson', language: 'vi', completionSummary: 'Read the lesson and pass the check.',
  },
  requiredAssessmentKeys: ['assessment-1'],
  outcomeMappings: [{
    outcome: 'Explain bounded retries', lessonKeys: ['lesson:lesson-1'], assessmentVersionIds: ['assessment-1'],
    assessmentEvidence: [{ assessmentVersionId: 'assessment-1', itemKeys: ['Q1'] }],
  }],
};

function prismaMock() {
  return {
    course: { findUnique: vi.fn().mockResolvedValue(course) },
    $transaction: vi.fn(),
  };
}

describe('Course publish preflight', () => {
  it('requires Q&A for paid Creator Courses while keeping it optional for free Courses', () => {
    const creatorCourse = { ...course, creatorResourceKind: 'COURSE', price: 99000, draftPrice: 99000 };
    const creatorInput = { ...input, requirePaidCreatorQa: true };

    expect(() => buildPublishedSnapshot(creatorCourse as any, creatorInput))
      .toThrow('Paid Creator courses must include Q&A support');
    expect(() => buildPublishedSnapshot({ ...creatorCourse, price: 0, draftPrice: 0 } as any, creatorInput))
      .not.toThrow();
    expect(() => buildPublishedSnapshot({ ...creatorCourse, creatorResourceKind: 'SKILL' } as any, creatorInput))
      .not.toThrow();
    expect(() => buildPublishedSnapshot(creatorCourse as any, input))
      .not.toThrow();

    const paidWithQa = {
      ...creatorInput,
      promise: {
        ...creatorInput.promise,
        supportPromise: {
          hasDirectSupport: true,
          supportedTypes: ['QA_QUESTION'],
          supportTermsSummary: 'Questions about course lessons.',
        },
      },
    };
    expect(() => buildPublishedSnapshot(creatorCourse as any, paidWithQa)).not.toThrow();
    expect(() => buildPublishedSnapshot({ ...creatorCourse, price: 0, draftPrice: 0 } as any, paidWithQa)).not.toThrow();
  });

  it('uses the paid Creator Q&A rule in both preflight and publish', async () => {
    const paidCreatorCourse = { ...course, creatorResourceKind: 'COURSE', price: 99000, draftPrice: 99000 };
    const prisma = prismaMock();
    prisma.course.findUnique.mockResolvedValue(paidCreatorCourse);
    const service = new CourseVersionService(prisma as any);
    const creatorInput = { ...input, requirePaidCreatorQa: true };

    await expect(service.preflight('course-1', creatorInput)).rejects.toThrow('Paid Creator courses must include Q&A support');
    await expect(service.publish('course-1', creatorInput)).rejects.toThrow('Paid Creator courses must include Q&A support');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('freezes the effective category in the version fingerprint', () => {
    const categorizedCourse = {
      ...course,
      categoryId: 'category-original',
      status: 'PUBLISHED',
      authoringDraft: { metadata: { categoryId: 'category-review' } },
    };
    const snapshot = buildPublishedSnapshot(categorizedCourse as any, input);

    expect(snapshot.categoryId).toBe('category-review');
    expect(snapshot.sourceFingerprint).not.toBe(
      buildPublishedSnapshot({ ...categorizedCourse, authoringDraft: { metadata: { categoryId: 'category-other' } } } as any, input).sourceFingerprint,
    );
  });

  it('allows an explicit free content-first policy and keeps paid assessment authority', () => {
    const contentOnly = { ...input, completionMode: 'CONTENT_ONLY' as const, requiredAssessmentKeys: [], outcomeMappings: [{ outcome: input.promise.outcomes[0], lessonKeys: ['lesson:lesson-1'], assessmentVersionIds: [], assessmentEvidence: [] }] };
    expect(buildPublishedSnapshot(course as any, contentOnly).completionPolicy).toMatchObject({ completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [] });
    expect(() => buildPublishedSnapshot(course as any, {
      ...contentOnly,
      outcomeMappings: [{ ...contentOnly.outcomeMappings[0], assessmentEvidence: [{ assessmentVersionId: 'unlisted-assessment', itemKeys: ['Q1'] }] }],
    })).toThrow('Content-first policy cannot declare required assessment evidence');
    expect(() => buildPublishedSnapshot({ ...course, price: 100000 } as any, contentOnly)).toThrow('Content-first completion is only available for free courses');
    expect(() => buildPublishedSnapshot(course as any, { ...contentOnly, completionMode: 'ASSESSED' })).toThrow('Every outcome requires');
  });

  it('allows paid content-only only for an explicit single-video draft and binds its bundle', () => {
    const singleVideo = {
      ...course,
      price: 0,
      draftPrice: 100000,
      chapters: [{ ...course.chapters[0], lessons: [{
        ...course.chapters[0].lessons[0], content: null, mediaAssetId: 'asset-1',
        transcripts: [{ id: 'transcript-1', sourceType: 'MANUAL', contentKind: 'VERBATIM_TRANSCRIPT', provider: null,
          language: 'vi', status: 'READY', reviewStatus: 'APPROVED', reviewedBy: 'creator-1', reviewedAt: new Date(),
          fullText: 'Approved transcript.', segments: null, durationSec: 30, fileSizeMb: null, confidence: null,
          contentHash: null, videoHash: null, jobId: null, generatedAt: null }],
      }] }],
      authoringDraft: {
        creatorContent: {
          schemaVersion: 1,
          format: 'SINGLE_VIDEO',
          primaryLessonKey: 'lesson:lesson-1',
          tips: ['Check the retry budget before increasing it.'],
          resources: [{ key: 'code-sample', title: 'Example', kind: 'CODE', uri: 'https://example.test/retry' }],
          sources: [{ title: 'Retry guide', uri: 'https://example.test/source', owner: 'Example' }],
          support: { mode: 'NONE' },
        },
      },
    };
    const paidContentOnly = { ...input, promise: { ...input.promise, outcomes: [] }, completionMode: 'CONTENT_ONLY' as const, requiredAssessmentKeys: [], outcomeMappings: [] };

    const snapshot = buildPublishedSnapshot(singleVideo as any, paidContentOnly);

    expect(snapshot.completionPolicy).toMatchObject({
      schemaVersion: 2,
      completionMode: 'CONTENT_ONLY',
      certificateEligible: false,
      requiredAssessmentKeys: [],
    });
    expect(snapshot.creatorContent).toMatchObject({
      format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', support: { mode: 'NONE' },
    });
    expect(snapshot.sections.flatMap((section) => section.lessons)).toHaveLength(1);
    expect(snapshot.sections.flatMap((section) => section.lessons)[0]).toMatchObject({ isFree: false });

    const includedPromise = {
      ...paidContentOnly.promise,
      supportPromise: { hasDirectSupport: true, supportedTypes: ['QA_QUESTION'], supportTermsSummary: 'Hỏi đáp về nội dung khóa học.' },
    };
    const includedContent = {
      ...singleVideo,
      authoringDraft: {
        creatorContent: {
          ...singleVideo.authoringDraft.creatorContent,
          support: { mode: 'INCLUDED', types: ['QA_QUESTION'], termsSummary: 'Hỏi đáp về nội dung khóa học.' },
        },
      },
    };
    const includedSnapshot = buildPublishedSnapshot(includedContent as any, { ...paidContentOnly, promise: includedPromise });
    expect(includedSnapshot.creatorContent).toMatchObject({ support: { mode: 'INCLUDED', types: ['QA_QUESTION'] } });
    expect(includedSnapshot.completionPolicy.supportPromise).toMatchObject({ hasDirectSupport: true, supportedTypes: ['QA_QUESTION'] });
    expect(() => buildPublishedSnapshot(singleVideo as any, { ...paidContentOnly, promise: includedPromise }))
      .toThrow('Single-video Q&A policy must match the Course support promise');

    const freeSnapshot = buildPublishedSnapshot({ ...singleVideo, price: 100000, draftPrice: 0 } as any, paidContentOnly);
    expect(freeSnapshot.sections.flatMap((section) => section.lessons)[0]).toMatchObject({ isFree: true });

    const changedBundle = {
      ...singleVideo,
      authoringDraft: {
        creatorContent: {
          ...singleVideo.authoringDraft.creatorContent,
          tips: ['Use a bounded retry budget.'],
        },
      },
    };
    expect(buildPublishedSnapshot(changedBundle as any, paidContentOnly).sourceFingerprint).not.toBe(snapshot.sourceFingerprint);
  });

  it('does not infer the new policy for a legacy one-lesson paid course', () => {
    const paidContentOnly = { ...input, completionMode: 'CONTENT_ONLY' as const, requiredAssessmentKeys: [], outcomeMappings: [] };
    expect(() => buildPublishedSnapshot({ ...course, price: 100000 } as any, paidContentOnly))
      .toThrow('Content-first completion is only available for free courses');
  });

  it('publishes paid Creator Content with one article lesson and no certificate eligibility', () => {
    const content = {
      ...course,
      creatorResourceKind: 'CONTENT',
      price: 49000,
      draftPrice: 49000,
      authoringDraft: { creatorContentFormat: 'ARTICLE' },
      chapters: [{
        ...course.chapters[0],
        lessons: [{ ...course.chapters[0].lessons[0], type: 'ARTICLE', isFree: false }],
      }],
    };
    const contentOnly = {
      ...input,
      promise: { ...input.promise, outcomes: [] },
      completionMode: 'CONTENT_ONLY' as const,
      requiredAssessmentKeys: [],
      outcomeMappings: [],
    };

    const snapshot = buildPublishedSnapshot(content as any, contentOnly);

    expect(snapshot.sections).toHaveLength(1);
    expect(snapshot.sections[0].lessons).toMatchObject([{ type: 'ARTICLE', isFree: false, completionRule: { type: 'ACKNOWLEDGE' } }]);
    expect(snapshot.completionPolicy).toMatchObject({
      schemaVersion: 2,
      completionMode: 'CONTENT_ONLY',
      certificateEligible: false,
    });
  });

  it('pins a private PDF primary lesson and its practice in the published Content version', () => {
    const contentDocument = {
      title: 'Retry foundations',
      description: 'Read the private PDF and check the practical steps.',
      priceVnd: 49000,
      lesson: {
        stableLessonKey: 'lesson:stale-creator-key', title: 'Retry safely', format: 'ARTICLE',
        source: { kind: 'PDF', mediaAssetId: '11111111-1111-4111-8111-111111111111', filename: 'retry-guide.pdf' },
      },
      practice: [{
        key: 'practice-retry', title: 'Bounded retry', prompt: 'Choose a retry limit for this request.',
        successCriteria: ['Set a maximum number of attempts'], hint: 'Consider the request deadline.', solution: 'Use a small fixed cap.', order: 0,
      }],
    };
    const content = {
      ...course,
      creatorResourceKind: 'CONTENT',
      price: 49000,
      draftPrice: 49000,
      authoringDraft: { creatorContentFormat: 'ARTICLE', creatorContentDocument: contentDocument },
      chapters: [{ ...course.chapters[0], lessons: [{ ...course.chapters[0].lessons[0], content: null, isFree: false }] }],
    };
    const contentOnly = { ...input, promise: { ...input.promise, outcomes: [] }, completionMode: 'CONTENT_ONLY' as const, requiredAssessmentKeys: [], outcomeMappings: [] };

    const snapshot = buildPublishedSnapshot(content as any, contentOnly);

    expect(snapshot.creatorContentDocument).toMatchObject({
      title: contentDocument.title,
      description: course.description,
      priceVnd: contentDocument.priceVnd,
      lesson: {
        stableLessonKey: 'lesson:lesson-1',
        title: contentDocument.lesson.title,
        source: { kind: 'PDF', mediaAssetId: contentDocument.lesson.source.mediaAssetId, filename: 'retry-guide.pdf' },
      },
      practice: [{
        key: 'practice-retry',
        prompt: contentDocument.practice[0].prompt,
        successCriteria: contentDocument.practice[0].successCriteria,
        hint: contentDocument.practice[0].hint,
        solution: contentDocument.practice[0].solution,
        order: 0,
      }],
    });
    expect(snapshot.sections[0].lessons[0]).toMatchObject({ type: 'ARTICLE', isFree: false, content: null });
  });

  it('publishes edited Content metadata from the current draft overlay', () => {
    const contentDocument = {
      title: 'HTTP nâng cao',
      description: 'Bản mô tả mới cho bài học HTTP.',
      lesson: {
        stableLessonKey: 'lesson:lesson-1', title: 'Đọc response HTTP', format: 'ARTICLE' as const,
        source: { kind: 'TEXT' as const, body: 'HTTP truyền dữ liệu giữa client và server.' },
      },
      attachments: [], practice: [],
    };
    const publishedContent = {
      ...course,
      status: 'PUBLISHED',
      creatorResourceKind: 'CONTENT',
      authoringDraft: {
        creatorContentFormat: 'ARTICLE',
        creatorContentDocument: contentDocument,
        metadata: { title: 'HTTP nâng cao', description: 'Bản mô tả mới cho bài học HTTP.' },
      },
    };
    const contentOnly = { ...input, promise: { ...input.promise, outcomes: [] }, completionMode: 'CONTENT_ONLY' as const, requiredAssessmentKeys: [], outcomeMappings: [] };

    const snapshot = buildPublishedSnapshot(publishedContent as any, contentOnly);

    expect(snapshot.title).toBe(contentDocument.title);
    expect(snapshot.description).toBe(contentDocument.description);
    expect(snapshot.creatorContentDocument).toMatchObject({
      title: contentDocument.title,
      description: contentDocument.description,
    });
  });

  it.each(['ARTICLE', 'VIDEO'] as const)('snapshots optional PDF attachments alongside %s Content', (format) => {
    const videoId = '33333333-3333-4333-8333-333333333333';
    const attachment = {
      title: 'Reference checklist', filename: 'checklist.pdf',
      mediaAssetId: '44444444-4444-4444-8444-444444444444',
    };
    const contentDocument = {
      title: 'Retry foundations', description: 'A versioned Content document.', priceVnd: 0,
      lesson: {
        stableLessonKey: 'lesson:lesson-1', title: 'Retry safely', format,
        source: format === 'VIDEO'
          ? { kind: 'MEDIA', mediaAssetId: videoId }
          : { kind: 'TEXT', body: 'Read the retry guide.' },
      },
      attachments: [attachment], practice: [],
    };
    const content = {
      ...course,
      creatorResourceKind: 'CONTENT',
      price: 0,
      draftPrice: 0,
      authoringDraft: { creatorContentFormat: format, creatorContentDocument: contentDocument },
      chapters: [{ ...course.chapters[0], lessons: [{
        ...course.chapters[0].lessons[0], type: format, content: null,
        mediaAssetId: format === 'VIDEO' ? videoId : null, isFree: true,
      }] }],
    };
    const contentOnly = {
      ...input,
      promise: { ...input.promise, outcomes: [] },
      completionMode: 'CONTENT_ONLY' as const,
      requiredAssessmentKeys: [],
      outcomeMappings: [],
    };

    const snapshot = buildPublishedSnapshot(content as any, contentOnly);
    const unchangedSnapshot = buildPublishedSnapshot({
      ...content,
      authoringDraft: { creatorContentFormat: format, creatorContentDocument: structuredClone(contentDocument) },
    } as any, contentOnly);
    const updatedAttachmentSnapshot = buildPublishedSnapshot({
      ...content,
      authoringDraft: {
        creatorContentFormat: format,
        creatorContentDocument: {
          ...contentDocument,
          attachments: [{ ...attachment, mediaAssetId: '55555555-5555-4555-8555-555555555555' }],
        },
      },
    } as any, contentOnly);

    expect(snapshot.creatorContentDocument?.attachments).toEqual([attachment]);
    expect(unchangedSnapshot.sourceFingerprint).toBe(snapshot.sourceFingerprint);
    expect(updatedAttachmentSnapshot.sourceFingerprint).not.toBe(snapshot.sourceFingerprint);
    expect(snapshot.sections[0].lessons).toHaveLength(1);
  });

  it('keeps a legacy one-lesson paid course on its assessed policy and assessment binding', () => {
    const snapshot = buildPublishedSnapshot({ ...course, price: 100000 } as any, input);
    expect(snapshot.completionPolicy).toMatchObject({ schemaVersion: 1, requiredAssessmentKeys: ['assessment-1'] });
    expect(snapshot.completionPolicy).not.toHaveProperty('certificateEligible');
    expect(snapshot).not.toHaveProperty('creatorContent');
    expect(snapshot.sections.flatMap((section) => section.lessons)[0]).toMatchObject({ isFree: true });
  });

  it('rejects a single-video draft whose primary key does not bind its sole video lesson', () => {
    const singleVideo = {
      ...course,
      chapters: [{ ...course.chapters[0], lessons: [{
        ...course.chapters[0].lessons[0], content: null, mediaAssetId: 'asset-1',
      }] }],
      authoringDraft: {
        creatorContent: {
          schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:foreign', tips: [], resources: [], sources: [], support: { mode: 'NONE' },
        },
      },
    };
    const contentOnly = { ...input, promise: { ...input.promise, outcomes: [] }, completionMode: 'CONTENT_ONLY' as const, requiredAssessmentKeys: [], outcomeMappings: [] };
    expect(() => buildPublishedSnapshot(singleVideo as any, contentOnly)).toThrow('primary video lesson');
  });

  it('rejects a single-video draft with additional article or video lessons', () => {
    const singleVideo = {
      ...course,
      chapters: [{ ...course.chapters[0], lessons: [
        { ...course.chapters[0].lessons[0], content: null, mediaAssetId: 'asset-1' },
        { ...course.chapters[0].lessons[0], id: 'lesson-2', title: 'Extra lesson' },
      ] }],
      authoringDraft: {
        creatorContent: {
          schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:lesson-1', tips: [], resources: [], sources: [], support: { mode: 'NONE' },
        },
      },
    };
    const contentOnly = { ...input, promise: { ...input.promise, outcomes: [] }, completionMode: 'CONTENT_ONLY' as const, requiredAssessmentKeys: [], outcomeMappings: [] };
    expect(() => buildPublishedSnapshot(singleVideo as any, contentOnly)).toThrow('exactly one primary VIDEO');
  });
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchInternalMediaReadiness.mockResolvedValue(new Map());
    mocks.fetchInternalAssessmentVersion.mockResolvedValue({
      courseId: 'course-1', status: 'PUBLISHED', purpose: 'COURSE_COMPLETION', itemKeys: ['Q1'],
    });
  });

  it('uses the same read-only validation contract as publish', async () => {
    const prisma = prismaMock();
    const service = new CourseVersionService(prisma as any);

    const result = await service.preflight('course-1', input);

    expect(result).toMatchObject({ ready: true, lessonCount: 1, assessmentCount: 1 });
    expect(result.sourceFingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('requires a ready private Course-bound DOCUMENT before publishing a PDF Content lesson', async () => {
    const pdfId = '11111111-1111-4111-8111-111111111111';
    const attachmentId = '22222222-2222-4222-8222-222222222222';
    const content = {
      ...course,
      creatorResourceKind: 'CONTENT',
      price: 49000,
      draftPrice: 49000,
      instructorId: 'creator-1',
      authoringDraft: {
        creatorContentFormat: 'ARTICLE',
        creatorContentDocument: {
          title: course.title, description: 'Read this PDF and apply the example.', priceVnd: 49000,
          lesson: { stableLessonKey: 'lesson:lesson-1', title: 'Retry safely', format: 'ARTICLE', source: { kind: 'PDF', mediaAssetId: pdfId, filename: 'guide.pdf' } },
          attachments: [{ title: 'Checklist', filename: 'checklist.pdf', mediaAssetId: attachmentId }],
          practice: [],
        },
      },
      chapters: [{ ...course.chapters[0], lessons: [{ ...course.chapters[0].lessons[0], content: null, isFree: false }] }],
    };
    const prisma = prismaMock();
    prisma.course.findUnique.mockResolvedValue(content);
    mocks.fetchInternalMediaReadiness.mockResolvedValueOnce(new Map([pdfId, attachmentId].map((id) => [id, {
      id, type: 'DOCUMENT', status: 'UPLOADED', courseId: 'course-1', lessonId: null,
      uploaderId: 'creator-1', accessClass: 'COURSE_CONTENT',
    }])));
    const contentOnly = { ...input, promise: { ...input.promise, outcomes: [] }, completionMode: 'CONTENT_ONLY' as const, requiredAssessmentKeys: [], outcomeMappings: [] };

    const result = await new CourseVersionService(prisma as any).preflight('course-1', contentOnly);

    expect(result.ready).toBe(true);
    expect(mocks.fetchInternalMediaReadiness).toHaveBeenCalledWith([pdfId, attachmentId], undefined);
  });

  it('blocks the same missing assessment item in preflight and publish without creating a version', async () => {
    mocks.fetchInternalAssessmentVersion.mockResolvedValue({
      courseId: 'course-1', status: 'PUBLISHED', purpose: 'COURSE_COMPLETION', itemKeys: ['Q1'],
    });
    const prisma = prismaMock();
    const service = new CourseVersionService(prisma as any);
    const invalidInput = {
      ...input,
      outcomeMappings: [{ ...input.outcomeMappings![0], assessmentEvidence: [{ assessmentVersionId: 'assessment-1', itemKeys: ['Q2'] }] }],
    };

    await expect(service.preflight('course-1', invalidInput)).rejects.toThrow('references missing assessment items: Q2');
    await expect(service.publish('course-1', invalidInput)).rejects.toThrow('references missing assessment items: Q2');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('Course serving fingerprint', () => {
  const transcript = {
    id: 'transcript-a', sourceType: 'STT', contentKind: 'VERBATIM_TRANSCRIPT', provider: 'DEEPGRAM', language: 'en',
    status: 'READY', reviewStatus: 'APPROVED', reviewedBy: 'admin-1', reviewedAt: new Date('2026-09-20T00:00:00Z'),
    fullText: 'A retry is bounded by a deadline.', segments: [{ startSec: 0, endSec: 2, text: 'A retry is bounded.' }],
    durationSec: 2, fileSizeMb: 0.1, confidence: 0.95, contentHash: 'caption-a', videoHash: 'video-1',
    jobId: 'job-a', generatedAt: new Date('2026-09-19T00:00:00Z'),
  };

  const videoCourse = {
    ...course,
    chapters: [{ ...course.chapters[0], lessons: [{
      ...course.chapters[0].lessons[0], sourceType: 'YOUTUBE' as const, videoUrl: 'https://youtu.be/retry', duration: 2, transcripts: [transcript],
    }] }],
  };

  it('allows missing or unapproved video transcripts without including them in the serving fingerprint', () => {
    const withTranscripts = (transcripts: unknown[]) => ({
      ...videoCourse,
      chapters: [{ ...videoCourse.chapters[0], lessons: [{ ...videoCourse.chapters[0].lessons[0], transcripts }] }],
    });
    const missing = buildPublishedSnapshot(withTranscripts([]) as any, input);
    for (const reviewStatus of ['PENDING', 'REJECTED']) {
      const unapproved = buildPublishedSnapshot(withTranscripts([{ ...transcript, reviewStatus }]) as any, input);
      expect(unapproved.servingTranscripts).toEqual([]);
      expect(unapproved.sourceFingerprint).toBe(missing.sourceFingerprint);
    }
    expect(missing.sections[0].lessons[0].type).toBe('VIDEO');
    expect(missing.servingTranscripts).toEqual([]);
    expect(buildPublishedSnapshot(videoCourse as any, input).sourceFingerprint).not.toBe(missing.sourceFingerprint);
  });

  it('revises when approved transcript content changes but ignores review-job identity', () => {
    const firstFingerprint = buildPublishedSnapshot(videoCourse as any, input).sourceFingerprint;
    const changedCaption = {
      ...videoCourse,
      chapters: [{ ...videoCourse.chapters[0], lessons: [{
        ...videoCourse.chapters[0].lessons[0], transcripts: [{ ...transcript, fullText: 'A retry is bounded by a shared deadline.' }],
      }] }],
    };
    const reprocessedSameCaption = {
      ...videoCourse,
      chapters: [{ ...videoCourse.chapters[0], lessons: [{
        ...videoCourse.chapters[0].lessons[0], transcripts: [{ ...transcript, id: 'transcript-b', jobId: 'job-b', provider: 'OPENAI', reviewedAt: new Date('2026-09-21T00:00:00Z') }],
      }] }],
    };

    expect(buildPublishedSnapshot(changedCaption as any, input).sourceFingerprint).not.toBe(firstFingerprint);
    expect(buildPublishedSnapshot(reprocessedSameCaption as any, input).sourceFingerprint).toBe(firstFingerprint);
  });

  it('keeps the currently served version on the first identical transcript-aware republish', async () => {
    const snapshot = buildPublishedSnapshot(videoCourse as any, input);
    const servingVersion = {
      id: 'version-1', status: 'PUBLISHED', sourceFingerprint: (snapshot as any).legacySourceFingerprint,
      sections: [{ lessons: [{ id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' }] }],
    };
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'course-1', draft_revision: videoCourse.draftRevision }]),
      courseVersion: {
        findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(servingVersion),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        aggregate: vi.fn(),
        create: vi.fn().mockResolvedValue({ id: 'unexpected-new-version' }),
      },
      lessonTranscript: { findMany: vi.fn().mockResolvedValue([{
        sourceType: transcript.sourceType,
        contentKind: transcript.contentKind,
        language: transcript.language,
        status: transcript.status,
        reviewStatus: transcript.reviewStatus,
        fullText: transcript.fullText,
        segments: transcript.segments,
        durationSec: transcript.durationSec,
        lessonVersionId: 'lesson-version-1',
      }]) },
      course: { update: vi.fn() },
      chapter: { updateMany: vi.fn() },
      lesson: { updateMany: vi.fn() },
    };
    const prisma = {
      course: { findUnique: vi.fn().mockResolvedValue(videoCourse) },
      $transaction: vi.fn(async (callback: (tx: typeof tx) => unknown) => callback(tx)),
    };
    const service = new CourseVersionService(prisma as any);

    const result = await service.publish('course-1', input);

    expect(result).toMatchObject({ id: 'version-1', status: 'PUBLISHED' });
    expect(tx.courseVersion.create).not.toHaveBeenCalled();
    expect(tx.lessonTranscript.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { lessonVersionId: { in: ['lesson-version-1'] } },
    }));
  });

  it.each([
    { name: 'a Content tombstone', creatorDeletedAt: new Date('2026-11-30T00:00:00.000Z'), expectedError: NotFoundException },
    { name: 'a concurrent draft edit', creatorDeletedAt: null, expectedError: ConflictException },
  ])('checks $name against the same locked row before publishing', async ({ creatorDeletedAt, expectedError }) => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{
        id: 'course-1', creator_resource_kind: 'CONTENT', creator_deleted_at: creatorDeletedAt, draft_revision: 2,
      }]),
    };
    const prisma = { $transaction: vi.fn(async (operation: (value: typeof tx) => unknown) => operation(tx)) };
    const service = new CourseVersionService(prisma as any);
    vi.spyOn(service as any, 'preparePublishSnapshot').mockResolvedValue({
      course: { id: 'course-1', creatorResourceKind: 'CONTENT', creatorDeletedAt: null, draftRevision: 1 },
      snapshot: { sourceFingerprint: 'snapshot-fingerprint', servingTranscripts: [] },
    });

    await expect(service.publish('course-1', { expectedDraftRevision: 1 })).rejects.toBeInstanceOf(expectedError);

    const sql = tx.$queryRaw.mock.calls[0][0].join('');
    expect(sql).toContain('creator_resource_kind');
    expect(sql).toContain('creator_deleted_at');
    expect(sql).toContain('draft_revision');
  });
});
