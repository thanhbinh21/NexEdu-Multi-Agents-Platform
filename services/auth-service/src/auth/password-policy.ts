import { z } from 'zod';

export const PASSWORD_POLICY_MESSAGE = 'Mật khẩu cần có ít nhất 1 chữ hoa, 1 chữ thường, 1 chữ số và 1 ký tự đặc biệt.';
export const PASSWORD_MAX_UTF8_BYTES = 72;

const hasRequiredCharacterClasses = (value: string): boolean =>
  /\p{Lu}/u.test(value)
  && /\p{Ll}/u.test(value)
  && /\p{N}/u.test(value)
  && /[\p{P}\p{S}]/u.test(value);

export const newPasswordSchema = z.string()
  .refine(hasRequiredCharacterClasses, PASSWORD_POLICY_MESSAGE)
  .refine(
    (value) => Buffer.byteLength(value, 'utf8') <= PASSWORD_MAX_UTF8_BYTES,
    'Mật khẩu không được vượt quá 72 byte UTF-8.',
  );
