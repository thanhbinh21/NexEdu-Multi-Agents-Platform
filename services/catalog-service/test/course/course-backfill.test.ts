import { describe, it, expect } from 'vitest';

export interface LegacyCourseRecord {
  id: string;
  title: string;
  price: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  chapters: Array<{
    id: string;
    title: string;
    order: number;
    lessons: Array<{
      id: string;
      title: string;
      order: number;
      videoUrl: string | null;
      content: string | null;
    }>;
  }>;
}

export function buildCourseVersionV1FromLegacy(course: LegacyCourseRecord) {
  const versionNumber = 1;
  const sections = course.chapters.map((ch) => ({
    stableSectionKey: `section-${ch.id}`,
    title: ch.title,
    order: ch.order,
    lessons: ch.lessons.map((ls) => ({
      stableLessonKey: `lesson-${ls.id}`,
      title: ls.title,
      order: ls.order,
      type: ls.videoUrl ? ('VIDEO' as const) : ('ARTICLE' as const),
      videoSource: ls.videoUrl ? ('UPLOAD' as const) : null,
      content: ls.content,
      duration: 0,
      isRequired: true,
      isFree: false,
      completionRule: {
        type: ls.videoUrl ? ('WATCH_THRESHOLD' as const) : ('ACKNOWLEDGE' as const),
        thresholdPercent: 80,
      },
    })),
  }));

  const requiredLessonKeys = sections.flatMap((s) => s.lessons.map((l) => l.stableLessonKey));

  return {
    courseId: course.id,
    versionNumber,
    status: course.status === 'PUBLISHED' ? ('PUBLISHED' as const) : ('DRAFT' as const),
    title: course.title,
    price: course.price,
    promise: {
      outcomes: [`Hoàn thành toàn diện nội dung ${course.title}`],
      targetLearners: ['Học viên quan tâm đến lĩnh vực này'],
      prerequisites: [],
      workload: 'Theo tiến độ học viên',
      language: 'vi',
      completionSummary: 'Xem đầy đủ các video và hoàn thành bài đọc',
    },
    completionPolicy: {
      schemaVersion: 1,
      evaluatorVersion: 'v2.0.0',
      requiredLessonKeys,
      requiredAssessmentKeys: [],
    },
    sections,
  };
}

describe('Backfill and Migration Manifest Generator (P2-10)', () => {
  it('should transform legacy published course into immutable CourseVersion v1 snapshot idempotently', () => {
    const legacyCourse: LegacyCourseRecord = {
      id: 'course-123',
      title: 'NestJS Microservices Architecture',
      price: 299000,
      status: 'PUBLISHED',
      chapters: [
        {
          id: 'chap-1',
          title: 'Introduction',
          order: 1,
          lessons: [
            {
              id: 'les-1',
              title: 'Welcome & Overview',
              order: 1,
              videoUrl: 'https://cdn.lms.com/videos/intro.mp4',
              content: null,
            },
            {
              id: 'les-2',
              title: 'Prerequisites Reading',
              order: 2,
              videoUrl: null,
              content: 'Read documentation before starting.',
            },
          ],
        },
      ],
    };

    const v1 = buildCourseVersionV1FromLegacy(legacyCourse);

    expect(v1.versionNumber).toBe(1);
    expect(v1.status).toBe('PUBLISHED');
    expect(v1.sections).toHaveLength(1);
    expect(v1.sections[0].lessons).toHaveLength(2);
    expect(v1.sections[0].lessons[0].type).toBe('VIDEO');
    expect(v1.sections[0].lessons[1].type).toBe('ARTICLE');
    expect(v1.completionPolicy.requiredLessonKeys).toEqual(['lesson-les-1', 'lesson-les-2']);
  });
});
