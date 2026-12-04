import { describe, expect, it } from 'vitest';
import { getAiNavItemsForPath } from './shared-navbar';

describe('SharedNavbar AI entries', () => {
  it('keeps Unified AI available inside the Creator workspace', () => {
    expect(getAiNavItemsForPath('/creator/studio/courses').map(item => item.href)).toEqual([
      '/ai',
      '/my-roadmaps/intelligence',
    ]);
    expect(getAiNavItemsForPath('/creator-paths').map(item => item.href)).toEqual([
      '/ai',
      '/my-roadmaps/intelligence',
    ]);
  });
});
