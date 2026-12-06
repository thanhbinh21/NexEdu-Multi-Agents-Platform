import type { CreatorLearningPathPublicDto } from '@lms/types';

export function getCreatorPathListedPrice(
  path: Pick<CreatorLearningPathPublicDto, 'schemaVersion' | 'pricingModel' | 'priceVnd' | 'stages'>,
): number | null {
  if (path.schemaVersion !== 2) return null;
  if (path.pricingModel === 'PATH_FIXED') {
    return typeof path.priceVnd === 'number'
      && Number.isSafeInteger(path.priceVnd)
      && path.priceVnd >= 0
      ? path.priceVnd
      : null;
  }

  const pricesByContentId = new Map<string, number>();
  for (const stage of path.stages) {
    for (const entry of stage.entries) {
      if (entry.kind === 'COURSE') return null;
      if (entry.kind !== 'CONTENT') continue;
      if (entry.availability !== 'AVAILABLE' || !entry.contentId || entry.price === null
        || !Number.isSafeInteger(entry.price) || entry.price < 0
        || (entry.access !== 'FREE' && entry.access !== 'PAID')
        || (entry.access === 'FREE' && entry.price !== 0)) return null;

      const existingPrice = pricesByContentId.get(entry.contentId);
      if (existingPrice !== undefined && existingPrice !== entry.price) return null;
      pricesByContentId.set(entry.contentId, entry.price);
    }
  }

  const total = [...pricesByContentId.values()].reduce((sum, price) => sum + price, 0);
  return Number.isSafeInteger(total) ? total : null;
}
