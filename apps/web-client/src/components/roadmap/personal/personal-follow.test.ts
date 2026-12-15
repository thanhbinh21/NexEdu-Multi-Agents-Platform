import { describe, expect, it, vi } from 'vitest';
import { buildPersonalFollowHref, buildPersonalFollowLoginHref, sameSourcePersonalRoadmaps } from './personal-follow';
import { legacyRoadmapSlug } from '../legacy-roadmap';
import { ROADMAP_DATASET } from '../../../../../../data/canonical/dataset';

vi.mock('@/app/actions/roadmap', () => ({
  getRoadmapProgressHistory: async () => ({ success: true, data: { entries: [{ slug: 'frontend-vue' }, { slug: 'cloud-engineer-multicloud' }] } }),
  getRoadmapCatalog: async () => ({ success: true, data: { dataset: ROADMAP_DATASET } }),
}));

describe('legacy roadmap links', () => {
  it('resumes the migrated roadmap unless an explicit old link selects another', async () => {
    expect(await legacyRoadmapSlug('frontend', {})).toBe('frontend-vue');
    expect(await legacyRoadmapSlug('cloud-engineer', {})).toBe('cloud-engineer-multicloud');
    expect(await legacyRoadmapSlug('frontend', { 'choice.frontend.framework-track': 'track-react' })).toBe('frontend-react');
    expect(await legacyRoadmapSlug('cloud-engineer', { 'choice.cloud.provider-choice': 'choice-aws' })).toBe('cloud-engineer-aws');
    expect(await legacyRoadmapSlug('backend', {})).toBeUndefined();
  });

  it('keeps every old item reachable even when history or a query points elsewhere', async () => {
    for (const roadmap of ROADMAP_DATASET.roadmaps) {
      if (!['frontend-react', 'frontend-vue', 'cloud-engineer-aws', 'cloud-engineer-multicloud'].includes(roadmap.slug)) continue;
      const slug = roadmap.slug.startsWith('frontend') ? 'frontend' : 'cloud-engineer';
      for (const { itemId } of roadmap.placements) {
        const target = await legacyRoadmapSlug(slug, { 'choice.frontend.framework-track': 'track-react', 'choice.cloud.provider-choice': 'choice-aws' }, itemId);
        expect(ROADMAP_DATASET.roadmaps.find(r => r.slug === target)?.placements.some(p => p.itemId === itemId)).toBe(true);
      }
    }
  });
});

describe('personal roadmap Follow helpers', () => {
  it('builds a clean Follow URL without choice params', () => {
    const href = buildPersonalFollowHref('roadmap/java-backend');
    const url = new URL(href, 'https://nexedu.test');

    expect(url.pathname).toBe('/my-roadmaps/new');
    expect(url.searchParams.get('source')).toBe('roadmap/java-backend');
    expect([...url.searchParams.keys()]).toEqual(['source']);
  });

  it('preserves the Follow source through login returnTo without branch query', () => {
    const login = new URL(buildPersonalFollowLoginHref('roadmap-a'), 'https://nexedu.test');
    const returnTo = new URL(login.searchParams.get('returnTo')!, 'https://nexedu.test');

    expect(login.pathname).toBe('/login');
    expect(returnTo.pathname).toBe('/my-roadmaps/new');
    expect(returnTo.searchParams.get('source')).toBe('roadmap-a');
    expect(returnTo.searchParams.has('choice.backend')).toBe(false);
  });

  it('shows only existing plans cloned from the selected canonical roadmap', () => {
    const entries = [
      { id: 'active', sourceRoadmapId: 'roadmap-a' },
      { id: 'archived', sourceRoadmapId: 'roadmap-a' },
      { id: 'other', sourceRoadmapId: 'roadmap-b' },
      { id: 'blank', sourceRoadmapId: null },
    ];
    expect(sameSourcePersonalRoadmaps('roadmap-a', entries).map((entry) => entry.id)).toEqual(['active', 'archived']);
  });
});
