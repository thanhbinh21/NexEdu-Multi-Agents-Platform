import { describe, expect, it } from 'vitest';
import { newPasswordSchema } from '../../src/auth/password-policy';

describe('Auth owner password boundaries', () => {
  it('counts Unicode code points and rejects overlong bcrypt inputs without truncating', () => {
    expect(newPasswordSchema.safeParse('🧩'.repeat(8)).success).toBe(false);
    expect(newPasswordSchema.safeParse('🧩'.repeat(14)).success).toBe(false);
    expect(newPasswordSchema.parse('🧩'.repeat(15))).toBe('🧩'.repeat(15));
    expect(newPasswordSchema.parse('🧩'.repeat(18))).toBe('🧩'.repeat(18));
    expect(newPasswordSchema.safeParse(`${'🧩'.repeat(18)}a`).success).toBe(false);
    const exact = '  A private passphrase  ';
    expect(newPasswordSchema.parse(exact)).toBe(exact);
  });

  it('blocks the documented service context as a whole password', () => {
    expect(newPasswordSchema.safeParse('NEXEDU LEARNING PLATFORM').success).toBe(false);
    expect(newPasswordSchema.parse('My NexEdu Learning Platform journey!')).toBe('My NexEdu Learning Platform journey!');
  });
});
