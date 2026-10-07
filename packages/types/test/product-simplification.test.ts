import { describe, expect, it } from 'vitest';
import { creatorAllowsDedicatedQa, isCertificateEligible, isSingleVideoContent } from '../src/product-simplification.js';

describe('new content policy and legacy dispatch', () => {
  const content = { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'lesson:video', tips: [], resources: [], sources: [], support: { mode: 'NONE' } } as const;
  it('denies dedicated support for explicit NONE while preserving null legacy dispatch', () => {
    expect(creatorAllowsDedicatedQa(content)).toBe(false);
    expect(creatorAllowsDedicatedQa(null)).toBe(true);
    expect(creatorAllowsDedicatedQa({ ...content, support: { mode: 'INCLUDED', types: ['QA_QUESTION'], termsSummary: 'Questions on this topic.' } })).toBe(true);
    expect(creatorAllowsDedicatedQa({ ...content, support: { mode: 'INCLUDED', types: ['QA_QUESTION'] } })).toBe(false);
  });
  it('requires explicit eligibility on new policy and preserves historical policy default', () => {
    expect(isCertificateEligible({ schemaVersion: 1 })).toBe(true);
    expect(isCertificateEligible({ schemaVersion: 2, certificateEligible: false })).toBe(false);
    expect(isCertificateEligible({ schemaVersion: 2 })).toBe(false);
    expect(isCertificateEligible({ schemaVersion: 3, certificateEligible: true })).toBe(false);
  });
  it('does not infer new format from historical shape or malformed metadata', () => {
    expect(isSingleVideoContent(content)).toBe(true);
    expect(isSingleVideoContent({ format: 'SINGLE_VIDEO' })).toBe(false);
    expect(creatorAllowsDedicatedQa({ format: 'SINGLE_VIDEO' })).toBe(false);
  });
});
