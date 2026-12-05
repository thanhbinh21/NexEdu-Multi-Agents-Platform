import { describe, expect, it } from 'vitest';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { getCreatorPathListedPrice } from './creator-path-pricing';

function createPath(overrides: Partial<CreatorLearningPathPublicDto> = {}): CreatorLearningPathPublicDto {
  return {
    id: 'path', slug: 'path', revision: 1, creatorId: 'creator', creatorName: 'Creator',
    schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 12_500, trialContentId: 'content-a',
    learningMode: 'FREE', title: 'Lộ trình', description: '', goal: '', targetAudience: '',
    prerequisites: [], estimatedHours: null, publishedAt: '2026-12-06T00:00:00.000Z', fingerprint: 'path-v1',
    stages: [{ id: 'stage', title: 'Chặng', entries: [
      { id: 'a', kind: 'CONTENT', contentId: 'content-a', title: 'A', context: '', href: '/courses/a', availability: 'AVAILABLE', access: 'FREE', price: 0, reason: null },
      { id: 'b', kind: 'CONTENT', contentId: 'content-b', title: 'B', context: '', href: '/courses/b', availability: 'AVAILABLE', access: 'FREE', price: 0, reason: null },
    ] }],
    ...overrides,
  };
}

describe('Creator Path fixed pricing', () => {
  it('uses the one fixed Path price even when Content compatibility prices are zero', () => {
    expect(getCreatorPathListedPrice(createPath())).toBe(12_500);
  });

  it('keeps the fixed Path price when an individual Content is already owned', () => {
    const path = createPath({
      stages: [{ id: 'stage', title: 'Chặng', entries: [
        { id: 'a', kind: 'CONTENT', contentId: 'content-a', title: 'A', context: '', href: '/courses/a', availability: 'AVAILABLE', access: 'FREE', price: 0, reason: null },
        { id: 'b', kind: 'CONTENT', contentId: 'content-b', title: 'B', context: '', href: '/courses/b', availability: 'AVAILABLE', access: 'UNKNOWN', price: null, reason: null },
      ] }],
    });

    expect(getCreatorPathListedPrice(path)).toBe(12_500);
  });

  it('returns no offer price when a fixed Path price is malformed or absent', () => {
    expect(getCreatorPathListedPrice(createPath({ priceVnd: null }))).toBeNull();
    expect(getCreatorPathListedPrice(createPath({ priceVnd: 1.5 }))).toBeNull();
  });
});
