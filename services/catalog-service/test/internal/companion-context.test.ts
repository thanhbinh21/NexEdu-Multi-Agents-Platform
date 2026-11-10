import { describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller.js';
import { TranscriptQueryService } from '../../src/modules/transcription/application/transcript-query.service.js';

function response() {
  const res = { statusCode: 200, body: undefined as unknown, status(code: number) { this.statusCode = code; return this; }, json(body: unknown) { this.body = body; return this; } };
  return res;
}

const article = {
  id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', title: 'Pinned article', type: 'ARTICLE', content: 'Article body',
  sectionVersion: { courseVersionId: 'version-1', courseVersion: { courseId: 'course-1' } },
};

describe('Course exact Companion lesson context', () => {
  it('returns article content from the exact published version with provider use denied', async () => {
    const prisma = {
      lessonVersion: { findFirst: vi.fn().mockResolvedValue(article) },
      lessonTranscript: { findFirst: vi.fn() },
    };
    const res = response();

    await new InternalController(prisma as never, undefined as never, new TranscriptQueryService(prisma as never), undefined as never, undefined as never, undefined as never).getLessonCompanionContext({
      headers: {}, params: { courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1' },
    } as never, res as never);

    expect(prisma.lessonVersion.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: {
      id: 'lesson-version-1', sectionVersion: { courseVersionId: 'version-1', courseVersion: { status: { in: ['PUBLISHED', 'RETIRED'] }, course: { servingStatus: 'AVAILABLE' } } },
    } }));
    expect(prisma.lessonTranscript.findFirst).not.toHaveBeenCalled();
    expect((res.body as any).data).toMatchObject({
      courseId: 'course-1', courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1',
      stableLessonKey: 'lesson:lesson-1', kind: 'ARTICLE', providerUse: { eligible: false, basisIds: [] },
      fragments: [{ text: 'Article body', sourceKind: 'ARTICLE', artifactId: 'lesson-version-1' }],
    });
  });

  it('selects only an approved verbatim transcript bound to the exact LessonVersion', async () => {
    const prisma = {
      lessonVersion: { findFirst: vi.fn().mockResolvedValue({ ...article, type: 'VIDEO', content: null }) },
      lessonTranscript: { findFirst: vi.fn().mockResolvedValue({ id: 'transcript-1', fullText: 'Approved words', contentHash: 'b'.repeat(64) }) },
    };
    const res = response();

    await new InternalController(prisma as never, undefined as never, new TranscriptQueryService(prisma as never), undefined as never, undefined as never, undefined as never).getLessonCompanionContext({
      headers: {}, params: { courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1' },
    } as never, res as never);

    expect(prisma.lessonTranscript.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: {
      lessonVersionId: 'lesson-version-1', contentKind: 'VERBATIM_TRANSCRIPT', status: 'READY',
      reviewStatus: 'APPROVED', sourceType: { not: 'AUTO_CONTEXT' }, fullText: { not: null },
    } }));
    expect((res.body as any).data.fragments).toEqual([expect.objectContaining({
      text: 'Approved words', sourceKind: 'APPROVED_TRANSCRIPT', artifactId: 'transcript-1', contentHash: 'b'.repeat(64),
    })]);
    expect((res.body as any).data.providerUse).toEqual({ eligible: false, basisIds: [] });
  });

  it('returns no content for an unapproved, wrong-version, or missing transcript', async () => {
    const prisma = {
      lessonVersion: { findFirst: vi.fn().mockResolvedValue({ ...article, type: 'VIDEO', content: null }) },
      lessonTranscript: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    const res = response();

    await new InternalController(prisma as never, undefined as never, new TranscriptQueryService(prisma as never), undefined as never, undefined as never, undefined as never).getLessonCompanionContext({
      headers: {}, params: { courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1' },
    } as never, res as never);

    expect((res.body as any).data.fragments).toEqual([]);
  });

  it('does not return mutable or foreign lesson content', async () => {
    const prisma = { lessonVersion: { findFirst: vi.fn().mockResolvedValue(null) }, lessonTranscript: { findFirst: vi.fn() } };
    const res = response();

    await new InternalController(prisma as never, undefined as never, new TranscriptQueryService(prisma as never), undefined as never, undefined as never, undefined as never).getLessonCompanionContext({
      headers: {}, params: { courseVersionId: 'version-1', lessonVersionId: 'foreign-lesson' },
    } as never, res as never);

    expect(res.statusCode).toBe(404);
    expect(prisma.lessonTranscript.findFirst).not.toHaveBeenCalled();
  });
});
