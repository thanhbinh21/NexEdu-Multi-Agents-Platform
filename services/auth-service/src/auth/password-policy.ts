import { z } from 'zod';
import { commonCompromisedPasswords } from './password-policy-data';

export const PASSWORD_POLICY_MESSAGE = 'Mật khẩu cần có ít nhất 1 chữ hoa, 1 chữ thường, 1 chữ số và 1 ký tự đặc biệt.';
export const PASSWORD_MAX_UTF8_BYTES = 72;

const hasRequiredCharacterClasses = (value: string): boolean =>
  /\p{Lu}/u.test(value)
  && /\p{Ll}/u.test(value)
  && /\p{N}/u.test(value)
  && /[\p{P}\p{S}]/u.test(value);

const contextPasswords = ['NexEdu Learning Platform'];
// The full phrase is guessable in this account context; only exact whole-password matches are rejected.
const normalizedCompromisedPasswords = new Set(
  [...commonCompromisedPasswords, ...contextPasswords].map((password) => password.toLowerCase()),
);

export const newPasswordSchema = z.string().superRefine((password, context) => {
  if (Array.from(password).length < 15) {
    context.addIssue({ code: 'custom', message: 'Mật khẩu mới cần ít nhất 15 ký tự Unicode (đếm theo code point).' });
  }
  if (!hasRequiredCharacterClasses(password)) {
    context.addIssue({ code: 'custom', message: PASSWORD_POLICY_MESSAGE });
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_UTF8_BYTES) {
    context.addIssue({ code: 'custom', message: 'Mật khẩu không vượt quá 72 byte UTF-8 để tương thích bcrypt.' });
  }
  if (normalizedCompromisedPasswords.has(password.toLowerCase())) {
    context.addIssue({ code: 'custom', message: 'Mật khẩu này nằm trong danh sách phổ biến hoặc đã bị lộ.' });
  }
});
