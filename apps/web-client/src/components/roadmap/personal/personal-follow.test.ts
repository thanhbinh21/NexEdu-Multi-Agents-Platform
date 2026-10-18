import { describe, expect, it } from 'vitest';
import { buildPersonalFollowHref, buildPersonalFollowLoginHref, readPersonalFollowChoices, sameSourcePersonalRoadmaps, validatePersonalFollowChoices, withPersonalFollowChoices } from './personal-follow';

const choiceSets = [
  { id: 'backend', candidates: [{ id: 'java' }, { id: 'node' }] },
  { id: 'frontend', candidates: [{ id: 'react' }, { id: 'vue' }] },
];

describe('personal roadmap Follow choices', () => {
  it('keeps only candidate choices that still exist in the selected roadmap', () => {
    const result = readPersonalFollowChoices(
      new URLSearchParams('choice.backend=java&choice.frontend=retired&choice.removed=old'),
      choiceSets,
    );

    expect(result).toEqual({
      selectedChoices: { backend: 'java' },
      invalidChoiceIds: ['frontend', 'removed'],
    });
  });

  it('carries only valid choices into the Follow URL', () => {
    const href = buildPersonalFollowHref('roadmap/java-backend', choiceSets, {
      backend: 'java',
      frontend: 'retired',
      removed: 'old',
    });
    const url = new URL(href, 'https://nexedu.test');

    expect(url.pathname).toBe('/my-roadmaps/new');
    expect(url.searchParams.get('source')).toBe('roadmap/java-backend');
    expect(url.searchParams.get('choice.backend')).toBe('java');
    expect(url.searchParams.has('choice.frontend')).toBe(false);
    expect(url.searchParams.has('choice.removed')).toBe(false);
  });

  it('preserves the Follow source and branch query through login returnTo', () => {
    const login = new URL(buildPersonalFollowLoginHref('roadmap-a', { 'choice.backend': 'java', 'choice.retired': 'old' }), 'https://nexedu.test');
    const returnTo = new URL(login.searchParams.get('returnTo')!, 'https://nexedu.test');

    expect(login.pathname).toBe('/login');
    expect(returnTo.pathname).toBe('/my-roadmaps/new');
    expect(returnTo.searchParams.get('source')).toBe('roadmap-a');
    expect(returnTo.searchParams.get('choice.backend')).toBe('java');
    expect(returnTo.searchParams.get('choice.retired')).toBe('old');
  });

  it('marks removed choice sets and retired candidates so the learner can reselect', () => {
    expect(validatePersonalFollowChoices(choiceSets, { removed: 'old', backend: 'retired' })).toEqual({
      selectedChoices: {},
      invalidChoiceIds: ['removed', 'backend'],
    });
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

  it('uses the same selected-choice payload for preview and clone, omitting empty selections', () => {
    expect(withPersonalFollowChoices({ backend: 'java' })).toEqual({ selectedChoices: { backend: 'java' } });
    expect(withPersonalFollowChoices({})).toEqual({});
  });
});
