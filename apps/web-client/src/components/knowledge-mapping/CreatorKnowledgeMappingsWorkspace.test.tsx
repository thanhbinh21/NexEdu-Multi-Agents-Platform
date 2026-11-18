import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CreatorKnowledgeMappingsWorkspace } from './CreatorKnowledgeMappingsWorkspace';

function mapping(id: string, courseId: string, courseVersionId: string, status: string, context: string) {
  return {
    id,
    creatorId: 'creator-1',
    courseId,
    courseVersionId,
    source: { kind: 'COURSE', courseVersionId },
    targetNodeId: 'unit.sql',
    targetKind: 'UNIT',
    coverage: 'PARTIAL',
    context,
    revision: 1,
    status,
    reviewReason: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: '2026-10-09T00:00:00.000Z',
    updatedAt: '2026-10-09T00:00:00.000Z',
  };
}

function buttonFor(html: string, label: string) {
  return html.split('<button').map((button) => button.split('</button>')[0] ?? '').find((button) => button.includes(`>${label}`));
}

function mappingArticle(html: string, course: string, version: string, context: string) {
  const label = `aria-label="Mapping ${course} · Course version ${version} · ${context}"`;
  return html.split('<article').map((article) => article.split('</article>')[0] ?? '').find((article) => article.includes(label)) ?? '';
}

describe('Creator Knowledge mapping history', () => {
  it('keeps archived and retired-version mappings visible, withdrawable, and read-only', () => {
    const html = renderToStaticMarkup(<CreatorKnowledgeMappingsWorkspace
      coursesResult={{
        success: true,
        code: 200,
        message: 'OK',
        data: [
          { id: 'course-current', title: 'Current SQL', status: 'PUBLISHED', activeVersionId: 'course-v2', activeVersionNumber: 2 },
          { id: 'course-archived', title: 'Archived SQL', status: 'ARCHIVED', activeVersionId: 'archived-v1', activeVersionNumber: 1 },
        ],
        trace_id: 'test',
      } as never}
      mappingsResult={{
        success: true,
        code: 200,
        message: 'OK',
        data: [
          mapping('mapping-retired', 'course-current', 'course-v1', 'APPROVED', 'Retired version mapping'),
          mapping('mapping-archived', 'course-archived', 'archived-v1', 'PROPOSED', 'Archived Course mapping'),
          mapping('mapping-current', 'course-current', 'course-v2', 'APPROVED', 'Current version mapping'),
          mapping('mapping-withdrawn', 'course-current', 'course-v1', 'WITHDRAWN', 'Withdrawn historical mapping'),
        ],
        trace_id: 'test',
      } as never}
      graphResult={{ success: true, code: 200, message: 'OK', data: { graphRevision: 4, nodes: [], relationships: [] }, trace_id: 'test' } as never}
    />);

    expect(html).toContain('Retired version mapping');
    expect(html).toContain('Archived Course mapping');
    expect(html).toContain('Current version mapping');
    expect(html).toContain('Archived SQL');
    expect(html).toContain('course-v1');

    const sourceCourseSelect = html.match(/<select\b[^>]*aria-label="Khóa học Creator"[^>]*>([\s\S]*?)<\/select>/)?.[1] ?? '';
    expect(sourceCourseSelect).toContain('Current SQL');
    expect(sourceCourseSelect).not.toContain('Archived SQL');

    const retired = mappingArticle(html, 'Current SQL', 'course-v1', 'Retired version mapping');
    const archived = mappingArticle(html, 'Archived SQL', 'archived-v1', 'Archived Course mapping');
    const current = mappingArticle(html, 'Current SQL', 'course-v2', 'Current version mapping');
    const withdrawn = mappingArticle(html, 'Current SQL', 'course-v1', 'Withdrawn historical mapping');

    expect(buttonFor(retired, 'Sửa đề xuất')).toContain(' disabled=""');
    expect(buttonFor(retired, 'Rút đề xuất')).not.toContain(' disabled=""');
    expect(buttonFor(archived, 'Sửa đề xuất')).toContain(' disabled=""');
    expect(buttonFor(archived, 'Rút đề xuất')).not.toContain(' disabled=""');
    expect(buttonFor(current, 'Sửa đề xuất')).not.toContain(' disabled=""');
    expect(buttonFor(current, 'Rút đề xuất')).not.toContain(' disabled=""');
    expect(buttonFor(withdrawn, 'Đề xuất lại')).toContain(' disabled=""');
    expect(buttonFor(withdrawn, 'Rút đề xuất')).toBeUndefined();
  });
});
