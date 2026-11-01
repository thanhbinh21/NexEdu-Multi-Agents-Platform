import { describe, expect, it } from 'vitest';
import { newPasswordSchema } from '../../src/auth/password-policy';

describe('Auth owner password boundaries', () => {
  it('counts Unicode code points and rejects overlong bcrypt inputs without truncating', () => {
    expect(newPasswordSchema.safeParse('🧩'.repeat(8)).success).toBe(false);
    expect(newPasswordSchema.safeParse('🧩'.repeat(14)).success).toBe(false);
    const unicode = `Aa1${'🧩'.repeat(12)}`;
    expect(newPasswordSchema.parse(unicode)).toBe(unicode);
    const byteBoundary = `Aa1!${'🧩'.repeat(17)}`;
    expect(newPasswordSchema.parse(byteBoundary)).toBe(byteBoundary);
    expect(newPasswordSchema.safeParse(`${byteBoundary}a`).success).toBe(false);
    const exact = '  A private passphrase 1!  ';
    expect(newPasswordSchema.parse(exact)).toBe(exact);
  });

  it('blocks the documented service context as a whole password', () => {
    expect(newPasswordSchema.safeParse('NEXEDU LEARNING PLATFORM').success).toBe(false);
    for (const password of ['NEXEDU LEARNING PLATFORM', 'passwordpassword']) {
      const result = newPasswordSchema.safeParse(password);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.message)).toContain('Mật khẩu này nằm trong danh sách phổ biến hoặc đã bị lộ.');
      }
    }
    expect(newPasswordSchema.parse('My NexEdu Learning Platform journey1!')).toBe('My NexEdu Learning Platform journey1!');
  });

  it('requires every character class even for long passwords', () => {
    for (const password of ['PrivatePhrase1!', `Aa1${'🧩'.repeat(12)}`]) {
      expect(newPasswordSchema.safeParse(password).success).toBe(true);
    }
    for (const password of ['Aa1!', 'privatephrase1!', 'PRIVATEPHRASE1!', 'PrivatePhrase!!', 'PrivatePhrase12']) {
      expect(newPasswordSchema.safeParse(password).success).toBe(false);
    }
  });
});
