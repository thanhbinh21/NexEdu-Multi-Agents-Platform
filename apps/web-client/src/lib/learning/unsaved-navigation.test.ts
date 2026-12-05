import { describe, expect, it } from 'vitest';
import { getUnsavedNavigationTarget } from './unsaved-navigation';

describe('getUnsavedNavigationTarget', () => {
  const currentUrl = 'https://nexedu.test/dashboard?tab=goal';

  it('returns a same-origin target for same-tab links that can leave a dirty page', () => {
    expect(getUnsavedNavigationTarget('/profile?tab=notifications', '', false, currentUrl))
      .toBe('/profile?tab=notifications');
    expect(getUnsavedNavigationTarget('/my-roadmaps/career-plan-1', '', false, currentUrl))
      .toBe('/my-roadmaps/career-plan-1');
  });

  it('ignores external, new-tab, download, and current-page links', () => {
    expect(getUnsavedNavigationTarget('https://example.test/', '', false, currentUrl)).toBeNull();
    expect(getUnsavedNavigationTarget('/profile', '_blank', false, currentUrl)).toBeNull();
    expect(getUnsavedNavigationTarget('/download', '', true, currentUrl)).toBeNull();
    expect(getUnsavedNavigationTarget('/dashboard?tab=goal', '', false, currentUrl)).toBeNull();
    expect(getUnsavedNavigationTarget('#section', '', false, currentUrl)).toBeNull();
  });
});
