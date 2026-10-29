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

  it('counts new-password length by Unicode code point and preserves the 72-byte UTF-8 cap', () => {
    const valid = { name: 'Example', email: 'user@example.test', confirmPassword: 'abcdefghijklmno', accountType: 'LEARNER' };
    expect(registerSchema.safeParse({ ...valid, password: 'abcdefghijklmno' }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: 'abcdefghijklmn' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: '😀'.repeat(8), confirmPassword: '😀'.repeat(8) }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: '😀'.repeat(15), confirmPassword: '😀'.repeat(15) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: '😀'.repeat(18), confirmPassword: '😀'.repeat(18) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: '😀'.repeat(19), confirmPassword: '😀'.repeat(19) }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'é'.repeat(37), confirmPassword: 'é'.repeat(37) }).success).toBe(false);
  });
});
