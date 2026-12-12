import { describe, expect, it } from 'vitest';
import { resolveCourseCheckoutOutcome } from './CourseCheckoutModal';

describe('course checkout payment and access outcomes', () => {
  it('does not infer successful payment from ACTIVE access when the order is pending or unreadable', () => {
    expect(resolveCourseCheckoutOutcome('PENDING', 'ACTIVE')).toBe('ACCESS_ACTIVE');
    expect(resolveCourseCheckoutOutcome(null, 'ACTIVE')).toBe('ACCESS_ACTIVE');
  });

  it('reports payment only after the exact order is COMPLETED and keeps pending access in a waiting state', () => {
    expect(resolveCourseCheckoutOutcome('COMPLETED', 'ACTIVE')).toBe('PAYMENT_AND_ACCESS_ACTIVE');
    expect(resolveCourseCheckoutOutcome('COMPLETED', 'NOT_ENROLLED')).toBe('PAYMENT_PENDING_ACCESS');
  });
});
