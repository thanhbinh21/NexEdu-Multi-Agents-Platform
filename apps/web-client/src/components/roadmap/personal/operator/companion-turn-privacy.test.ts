import { describe, expect, it } from 'vitest';
import { isTaintedCompanionTurn } from './companion-turn-privacy';

describe('companion roadmap turn privacy', () => {
  it('treats LOCAL_ONLY context turns as tainted', () => {
    expect(isTaintedCompanionTurn({ contextSummary: [{ providerDisposition: 'LOCAL_ONLY' }] })).toBe(true);
  });
});
