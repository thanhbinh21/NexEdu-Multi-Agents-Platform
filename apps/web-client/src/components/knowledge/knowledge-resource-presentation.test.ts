import { describe, expect, it } from 'vitest';
import type { PublicKnowledgeResourceMapping } from '@lms/types';
import { knowledgeResourceCoverageLabel, mappedKnowledgeResourceHref } from './knowledge-resource-presentation';

const resource = {
  id: 'mapping-1', courseId: 'course-1', courseSlug: 'pinned-course', courseTitle: 'Pinned Course',
  source: { kind: 'RESOURCE', courseVersionId: 'course-version-v3', resourceKey: 'handout' },
  title: 'Query guide', summary: null, kind: 'FILE', coverage: 'FULL', context: 'Covers the Unit', access: 'ENROLLMENT_REQUIRED',
} satisfies PublicKnowledgeResourceMapping;

describe('public Knowledge Creator resource presentation', () => {
  it('uses distinct labels for full, partial, context-only and legacy comprehensive rows', () => {
    expect(knowledgeResourceCoverageLabel('FULL')).toBe('Bao phủ toàn diện');
    expect(knowledgeResourceCoverageLabel('COMPREHENSIVE')).toBe('Bao phủ toàn diện');
    expect(knowledgeResourceCoverageLabel('PARTIAL')).toBe('Bao phủ một phần');
    expect(knowledgeResourceCoverageLabel('CONTEXT')).toBe('Bổ sung ngữ cảnh');
  });

  it('pins the mapped CourseVersion, resource focus and return anchor in the public link', () => {
    const href = mappedKnowledgeResourceHref(resource, 'unit.sql');
    const url = new URL(href, 'http://localhost');
    expect(url.pathname).toBe('/courses/pinned-course');
    expect(url.searchParams.get('resourceVersionId')).toBe('course-version-v3');
    expect(url.searchParams.get('resourceKey')).toBe('handout');
    expect(url.searchParams.get('returnTo')).toBe('/knowledge/unit.sql');
  });

  it('does not create a resource focus for a mapped whole Course', () => {
    const href = mappedKnowledgeResourceHref({
      ...resource,
      source: { kind: 'COURSE', courseVersionId: 'course-version-v3' },
    }, 'unit.sql');
    const url = new URL(href, 'http://localhost');
    expect(url.searchParams.get('resourceVersionId')).toBe('course-version-v3');
    expect(url.searchParams.has('resourceKey')).toBe(false);
  });
});
