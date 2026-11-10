import { describe, expect, it } from 'vitest';
import { isCourseFaultInjectionEnabled } from '../../../src/common/middleware/fault-injection.middleware.js';

describe('Course fault injection guard', () => {
  it('requires the normal development fault-injection flags', () => {
    expect(isCourseFaultInjectionEnabled({ FAULT_INJECTION_ENABLED: 'true', COURSE_FAULT_DELAY_MS: '0' })).toBe(false);
    expect(isCourseFaultInjectionEnabled({ FAULT_INJECTION_ENABLED: 'false', COURSE_FAULT_DELAY_MS: '50' })).toBe(false);
    expect(isCourseFaultInjectionEnabled({ FAULT_INJECTION_ENABLED: 'true', COURSE_FAULT_DELAY_MS: '50' })).toBe(true);
  });

  it('cannot activate in production', () => {
    expect(isCourseFaultInjectionEnabled({
      NODE_ENV: 'production', FAULT_INJECTION_ENABLED: 'true', COURSE_FAULT_DELAY_MS: '50',
    })).toBe(false);
  });
});
