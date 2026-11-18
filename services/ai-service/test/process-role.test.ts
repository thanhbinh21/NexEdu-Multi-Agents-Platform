import { afterEach, describe, expect, it, vi } from 'vitest';
import { canConsumeAiJobs, canDispatchAiJobs, canRunAiInlinePumps, isAiQualificationRuntime } from '../src/process-role.js';

afterEach(() => vi.unstubAllEnvs());

describe('qualification process guard', () => {
  it('suppresses background dispatch and inline pumps when qualification mode is configured', () => {
    vi.stubEnv('AI_QUALIFICATION_MODE', 'CHECK');
    expect(isAiQualificationRuntime()).toBe(true);
    expect(canDispatchAiJobs('combined')).toBe(false);
    expect(canConsumeAiJobs('combined')).toBe(false);
    expect(canRunAiInlinePumps('combined')).toBe(false);
  });

  it('preserves normal combined-role behavior without qualification mode', () => {
    expect(isAiQualificationRuntime()).toBe(false);
    expect(canDispatchAiJobs('combined')).toBe(true);
    expect(canConsumeAiJobs('combined')).toBe(true);
    expect(canRunAiInlinePumps('combined')).toBe(true);
  });
});
