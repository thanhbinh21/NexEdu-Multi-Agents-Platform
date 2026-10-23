import { describe, expect, it } from 'vitest';
import { normalizeReturnIntent } from '../src/return-intent.js';

describe('career intelligence authentication continuation', () => {
  it('preserves the feature entry without permitting unreviewed query state', () => {
    expect(normalizeReturnIntent('/my-roadmaps/intelligence')).toBe('/my-roadmaps/intelligence');
    expect(normalizeReturnIntent('/my-roadmaps/intelligence?text=private')).toBeNull();
    expect(normalizeReturnIntent('/my-roadmaps/intelligence/../new')).toBeNull();
  });
});
