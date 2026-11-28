import { describe, expect, it } from 'vitest';
import { publicCreatorResourceKind } from './course-query.service.js';

describe('publicCreatorResourceKind', () => {
  it('accepts only published catalog discriminator values', () => {
    expect(publicCreatorResourceKind('CONTENT')).toBe('CONTENT');
    expect(publicCreatorResourceKind('SKILL')).toBe('SKILL');
    expect(publicCreatorResourceKind('COURSE')).toBe('COURSE');
    expect(publicCreatorResourceKind('DRAFT')).toBeUndefined();
    expect(publicCreatorResourceKind(undefined)).toBeUndefined();
  });
});
