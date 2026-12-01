import { describe, expect, it } from 'vitest';
import { publicCourseCatalogWhere } from '../../src/course/public-course-visibility.js';

describe('publicCourseCatalogWhere', () => {
  it('exposes only public Course products while retaining existing exclusions', () => {
    expect(publicCourseCatalogWhere()).toEqual({ AND: [
      { creatorResourceKind: 'COURSE' },
      { NOT: { slug: { startsWith: 'p2-published-price-acceptance-' } } },
      { NOT: { slug: { startsWith: 'm3-media-delivery-acceptance-' } } },
      { NOT: { slug: 'foundation-runtime-publish-verification' } },
    ] });
  });
});
