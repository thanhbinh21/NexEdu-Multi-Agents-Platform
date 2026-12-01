import { cacheInvalidate, cacheInvalidatePattern } from '@lms/cache';

export interface CourseCacheInvalidationOptions {
  includePriceRange?: boolean;
  includeCategories?: boolean;
}

export async function invalidateCourseDiscoveryCaches(options: CourseCacheInvalidationOptions = {}): Promise<void> {
  const staticKeys: string[] = [];
  if (options.includePriceRange) {
    staticKeys.push('cache:courses:price-range', 'cache:courses:price-range:public-v2');
  }
  if (options.includeCategories) {
    staticKeys.push('cache:categories:all', 'cache:categories:public-v2');
  }

  await Promise.all([
    cacheInvalidatePattern('cache:courses:list:*'),
    ...(staticKeys.length > 0 ? [cacheInvalidate(...staticKeys)] : []),
  ]);
}
