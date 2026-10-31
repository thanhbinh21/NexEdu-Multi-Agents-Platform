import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from './auth.schema';

describe('authentication password policy', () => {
  it('keeps legacy login passwords usable and defaults Remember Me to unchecked', () => {
    expect(loginSchema.parse({ email: '  USER@example.test ', password: 'legacy' })).toEqual({
      email: 'user@example.test', password: 'legacy', rememberMe: false,
    });
  });

  it('requires 15 Unicode code points, all character classes and at most 72 UTF-8 bytes', () => {
    const valid = { name: 'Example', email: 'user@example.test', accountType: 'LEARNER' };
    const accepts = (password: string) => registerSchema.safeParse({ ...valid, password, confirmPassword: password }).success;
    expect(accepts('PrivatePhrase1!')).toBe(true);
    for (const password of ['Aa1!', 'privatephrase1!', 'PRIVATEPHRASE1!', 'PrivatePhrase!!', 'PrivatePhrase12']) {
      expect(accepts(password)).toBe(false);
    }
    expect(accepts('Aa1' + '😀'.repeat(8))).toBe(false);
    expect(accepts('Aa1' + '😀'.repeat(12))).toBe(true);
    expect(accepts('Aa1!' + '😀'.repeat(17))).toBe(true);
    expect(accepts('Aa1!' + '😀'.repeat(17) + 'a')).toBe(false);
    expect(accepts('A' + 'é'.repeat(35) + '1!')).toBe(false);
  });
});
