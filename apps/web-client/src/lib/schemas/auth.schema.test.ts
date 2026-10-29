import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from './auth.schema';

describe('authentication password policy', () => {
  it('keeps legacy login passwords usable and defaults Remember Me to unchecked', () => {
    expect(loginSchema.parse({ email: '  USER@example.test ', password: 'legacy' })).toEqual({
      email: 'user@example.test',
      password: 'legacy',
      rememberMe: false,
    });
  });

  it('requires uppercase, lowercase, a number, a special character, and no more than 72 UTF-8 bytes', () => {
    const valid = { name: 'Example', email: 'user@example.test', confirmPassword: 'Aa1!', accountType: 'LEARNER' };
    expect(registerSchema.safeParse({ ...valid, password: 'Aa1!' }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: 'aa1!' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'AA1!' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'Aa!' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'Aa1' }).success).toBe(false);
    const tooLong = `A${'é'.repeat(35)}1!`;
    expect(registerSchema.safeParse({ ...valid, password: tooLong, confirmPassword: tooLong }).success).toBe(false);
  });
});
