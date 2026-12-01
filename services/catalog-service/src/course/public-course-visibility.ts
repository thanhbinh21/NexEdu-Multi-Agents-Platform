import type { Prisma } from '../generated/prisma/index.js';

/** Retain historical fixtures and pins while excluding them from public discovery. */
export function publicCourseCatalogWhere(): Prisma.CourseWhereInput {
  return { AND: [
    { creatorResourceKind: 'COURSE' },
    { NOT: { slug: { startsWith: 'p2-published-price-acceptance-' } } },
    { NOT: { slug: { startsWith: 'm3-media-delivery-acceptance-' } } },
    { NOT: { slug: 'foundation-runtime-publish-verification' } },
  ] };
}

export interface PublicCourseVisibilityState {
  slug: string;
  status: string;
  discoveryStatus: string;
  saleStatus: string;
  servingStatus: string;
}

/** Shared current-state gate for public Course cards and optional Course resources. */
export function isPublicCourseVisible(course: PublicCourseVisibilityState): boolean {
  return course.status === 'PUBLISHED'
    && course.discoveryStatus === 'VISIBLE'
    && course.saleStatus === 'OPEN'
    && course.servingStatus === 'AVAILABLE'
    && !isDevelopmentOnlyCourseSlug(course.slug);
}

export function isDevelopmentOnlyCourseSlug(slug: string): boolean {
  return slug.startsWith('p2-published-price-acceptance-')
    || slug.startsWith('m3-media-delivery-acceptance-')
    || slug === 'foundation-runtime-publish-verification';
}
