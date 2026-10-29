import { z } from 'zod';
import { commonCompromisedPasswords } from './password-policy-data';

const contextPasswords = ['NexEdu Learning Platform'];
// The full phrase is guessable in this account context; only exact whole-password matches are rejected.
const normalizedCompromisedPasswords = new Set(
  [...commonCompromisedPasswords, ...contextPasswords].map((password) => password.toLowerCase()),
);

export const newPasswordSchema = z.string().superRefine((password, context) => {
  if (Array.from(password).length < 15) {
    context.addIssue({ code: 'custom', message: 'Mật khẩu mới cần ít nhất 15 ký tự Unicode (đếm theo code point).' });
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    context.addIssue({ code: 'custom', message: 'Mật khẩu không vượt quá 72 byte UTF-8 để tương thích bcrypt.' });
  }
  if (normalizedCompromisedPasswords.has(password.toLowerCase())) {
    context.addIssue({ code: 'custom', message: 'Mật khẩu này nằm trong danh sách phổ biến hoặc đã bị lộ.' });
  }
});
