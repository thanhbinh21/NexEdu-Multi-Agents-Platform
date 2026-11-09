import { describe, expect, it } from 'vitest';
import { buildLessonAiContext } from '../../src/lib/lesson-ai-context.js';

const baseLesson = {
  id: 'lesson-1',
  title: 'Bai hoc ve phan so',
  content: 'Giai thich cach quy dong mau so.',
  videoUrl: 'https://example.test/video.mp4',
  sourceType: 'UPLOAD',
  duration: 120,
  chapterTitle: 'Co ban',
  courseId: 'course-1',
  courseTitle: 'Toan lop 6',
  courseDescription: 'Nen tang phan so.',
  courseLevel: 'BEGINNER',
  courseCategory: 'Toan',
  transcripts: [],
} as const;

describe('Lesson AI Context boundary', () => {
  it('uses a clearly-labelled context fallback instead of representing metadata as a transcript', () => {
    const context = buildLessonAiContext(baseLesson);

    expect(context.resolution).toBe('CONTEXT_FALLBACK');
    expect(context.fallbackUsed).toBe(true);
    expect(context.verbatimTranscript).toBeNull();
    expect(context.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'INSTRUCTOR_CONTENT', provenance: 'INSTRUCTOR_CONTENT', qualityState: 'HUMAN_AUTHORED' }),
      expect.objectContaining({ kind: 'COURSE_METADATA', provenance: 'COURSE_METADATA', qualityState: 'DERIVED_METADATA' }),
    ]));
    expect(context.textContent).toContain('Khong phai transcript');
    expect(context.textContent).not.toContain('mo rong kien thuc nen tang');
  });

  it('uses a ready verbatim artifact with provenance while retaining instructor content as a distinct source', () => {
    const context = buildLessonAiContext({
      ...baseLesson,
      transcripts: [{
        id: 'manual-1',
        sourceType: 'MANUAL',
        contentKind: 'VERBATIM_TRANSCRIPT',
        status: 'READY',
        reviewStatus: 'APPROVED',
        fullText: 'Giang vien doc noi dung bai hoc.',
        language: 'vi',
        contentHash: 'hash-1',
        updatedAt: new Date('2026-08-20T00:00:00Z'),
      }],
    });

    expect(context.resolution).toBe('VERBATIM_TRANSCRIPT');
    expect(context.fallbackUsed).toBe(false);
    expect(context.verbatimTranscript).toEqual(expect.objectContaining({
      id: 'manual-1',
      provenance: 'INSTRUCTOR_MANUAL',
      qualityState: 'HUMAN_REVIEWED',
    }));
    expect(context.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'TRANSCRIPT', artifactId: 'manual-1' }),
      expect.objectContaining({ kind: 'INSTRUCTOR_CONTENT' }),
    ]));
  });

  it('does not select legacy AUTO_CONTEXT as a verbatim transcript or context source', () => {
    const context = buildLessonAiContext({
      ...baseLesson,
      transcripts: [{
        id: 'legacy-auto-context',
        sourceType: 'AUTO_CONTEXT',
        contentKind: 'AI_CONTEXT',
        status: 'READY',
        fullText: 'Keyword expansion from the previous implementation.',
        updatedAt: new Date('2026-08-20T00:00:00Z'),
      }],
    });

    expect(context.resolution).toBe('CONTEXT_FALLBACK');
    expect(context.verbatimTranscript).toBeNull();
    expect(context.sources).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ artifactId: 'legacy-auto-context' }),
    ]));
  });
});
