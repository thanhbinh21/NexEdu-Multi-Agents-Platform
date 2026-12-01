import { describe, expect, it } from 'vitest';
import { shouldWarnCreatorNavigation } from './creator-navigation-guard';

describe('shouldWarnCreatorNavigation', () => {
  it('warns only before leaving a dirty Studio route', () => {
    const current = 'https://nexedu.test/creator/studio/contents/123?step=2';
    expect(shouldWarnCreatorNavigation(true, current, '/creator/studio/contents')).toBe(true);
    expect(shouldWarnCreatorNavigation(true, current, '/creator/studio/contents/123?step=2#curriculum')).toBe(false);
    expect(shouldWarnCreatorNavigation(true, current, 'https://docs.test/help')).toBe(false);
    expect(shouldWarnCreatorNavigation(false, current, '/creator/studio')).toBe(false);
  });
});
