import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CreatorOverviewMetrics } from './creator-overview-metrics';

const course = (id: string, status: 'PUBLISHED' | 'DRAFT', enrollmentCount?: number) => ({
  id, status, ...(enrollmentCount === undefined ? {} : { enrollmentCount }),
});

describe('CreatorOverviewMetrics', () => {
  it('renders a verified zero, marks partial counts, and leaves unavailable facts unknown', () => {
    const zero = renderToStaticMarkup(createElement(CreatorOverviewMetrics, {
      courses: [course('c1', 'PUBLISHED', 0)], loading: false, asOf: 'hôm nay',
    }));
    expect(zero).toContain('0');
    expect(zero).toContain('hôm nay');
    expect(zero).toContain('Tổng khóa học');

    const partial = renderToStaticMarkup(createElement(CreatorOverviewMetrics, {
      courses: [course('c1', 'PUBLISHED'), course('c2', 'DRAFT', 2)], loading: false, asOf: 'hôm nay',
    }));
    expect(partial).toContain('≥ 2');

    const unavailable = renderToStaticMarkup(createElement(CreatorOverviewMetrics, { courses: null, loading: false, asOf: '' }));
    expect(unavailable).toContain('—');
    expect(unavailable).not.toContain('0 lượt');
  });
});
