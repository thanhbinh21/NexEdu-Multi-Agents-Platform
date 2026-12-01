import { describe, expect, it } from 'vitest';
import { getAiNavItemsForPath } from './shared-navbar';

describe('SharedNavbar AI entries', () => {
  it('hides only Learning Copilot inside the Creator workspace', () => {
    expect(getAiNavItemsForPath('/creator/studio/courses').map(item => item.href)).toEqual([
      '/research',
      '/my-roadmaps/intelligence',
    ]);
    expect(getAiNavItemsForPath('/creator-content').map(item => item.href)).toEqual([
      '/my-roadmaps/operator',
      '/research',
      '/my-roadmaps/intelligence',
    ]);
  });
});
