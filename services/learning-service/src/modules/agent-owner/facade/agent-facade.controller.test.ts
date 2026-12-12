import { describe, expect, it } from 'vitest';
import { buildUnifiedQueryString } from './agent-facade.controller';

describe('buildUnifiedQueryString', () => {
  it('preserves the opt-in activity projection through the Learning facade', () => {
    expect(buildUnifiedQueryString({ kind: 'CONVERSATION', includeActivity: 'true', limit: '25' }))
      .toBe('?limit=25&kind=CONVERSATION&includeActivity=true');
  });

  it('keeps activity projection opt-in for legacy history callers', () => {
    expect(buildUnifiedQueryString({ kind: 'CONVERSATION', limit: '25' }))
      .toBe('?limit=25&kind=CONVERSATION');
  });
});
