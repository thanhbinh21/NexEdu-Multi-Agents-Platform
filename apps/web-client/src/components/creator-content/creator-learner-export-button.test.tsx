import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CreatorLearnerExportButton } from './creator-learner-export-button';

describe('CreatorLearnerExportButton', () => {
  it('labels a page-only export precisely and disables it for stale results', () => {
    const stale = renderToStaticMarkup(createElement(CreatorLearnerExportButton, { page: 2, hasCurrentPageData: false, onClick: vi.fn() }));
    expect(stale).toContain('Xuất CSV trang hiện tại');
    expect(stale).toContain('trang 2');
    expect(stale).toContain('disabled=""');

    const current = renderToStaticMarkup(createElement(CreatorLearnerExportButton, { page: 2, hasCurrentPageData: true, onClick: vi.fn() }));
    expect(current).not.toContain('disabled=""');
  });
});
