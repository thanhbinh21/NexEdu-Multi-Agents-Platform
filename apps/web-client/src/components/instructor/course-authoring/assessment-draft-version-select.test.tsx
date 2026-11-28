import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AssessmentDraftVersionSelect } from './assessment-draft-version-select';

describe('AssessmentDraftVersionSelect', () => {
  it('uses version IDs as option values while keeping assessment identity separate', () => {
    const html = renderToStaticMarkup(createElement(AssessmentDraftVersionSelect, {
      versions: [
        { versionId: 'assessment-1-version-1', title: 'Bản một', updatedAt: '2026-01-01T00:00:00Z' },
        { versionId: 'assessment-1-version-2', title: 'Bản hai', updatedAt: '2026-01-02T00:00:00Z' },
      ],
      selectedVersionId: 'assessment-1-version-1',
      onSelect: vi.fn(),
    }));
    expect(html).toContain('value="assessment-1-version-1"');
    expect(html).toContain('value="assessment-1-version-2"');
    expect(html).not.toContain('value="assessment-1"');
  });
});
