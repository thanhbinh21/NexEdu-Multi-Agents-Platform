import { describe, expect, it } from 'vitest';
import { isPhase5CourseFaultInjectionEnabled } from '../../../src/common/middleware/fault-injection.middleware.js';

describe('Phase 5 course fault injection guard', () => {
  it('requires explicit disposable mode and the Course owner stage', () => {
    expect(isPhase5CourseFaultInjectionEnabled({ FAULT_INJECTION_ENABLED: 'true', COURSE_FAULT_DELAY_MS: '50' })).toBe(false);
    expect(isPhase5CourseFaultInjectionEnabled({ FAULT_INJECTION_ENABLED: 'true', PHASE5_DISPOSABLE_MODE: 'true', PHASE5_FAULT_STAGE: 'PAYMENT_OUTBOX_BEFORE_PUBLISH', COURSE_FAULT_DELAY_MS: '50' })).toBe(false);
    expect(isPhase5CourseFaultInjectionEnabled({ FAULT_INJECTION_ENABLED: 'true', PHASE5_DISPOSABLE_MODE: 'true', PHASE5_FAULT_STAGE: 'COURSE_DEPENDENCY_BEFORE_SIGNAL', COURSE_FAULT_DELAY_MS: '50' })).toBe(true);
  });

  it('cannot activate in production even when all test flags are present', () => {
    expect(isPhase5CourseFaultInjectionEnabled({
      NODE_ENV: 'production', FAULT_INJECTION_ENABLED: 'true', PHASE5_DISPOSABLE_MODE: 'true',
      PHASE5_FAULT_STAGE: 'COURSE_DEPENDENCY_BEFORE_SIGNAL', COURSE_FAULT_DELAY_MS: '50',
    })).toBe(false);
  });
});
