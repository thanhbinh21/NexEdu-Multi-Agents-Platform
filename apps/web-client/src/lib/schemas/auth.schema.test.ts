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

  it('requires new passwords to be at least 15 characters and no more than 72 UTF-8 bytes', () => {
    const valid = { name: 'Example', email: 'user@example.test', confirmPassword: 'abcdefghijklmno', accountType: 'LEARNER' };
    expect(registerSchema.safeParse({ ...valid, password: 'abcdefghijklmno' }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: 'abcdefghijklmn' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'é'.repeat(37), confirmPassword: 'é'.repeat(37) }).success).toBe(false);
  });
});
