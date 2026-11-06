import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1, 'Nhập mật khẩu.'),
  rememberMe: z.boolean().default(false),
});

export const PASSWORD_POLICY_MESSAGE = 'Mật khẩu cần có ít nhất 1 chữ hoa, 1 chữ thường, 1 chữ số và 1 ký tự đặc biệt.';
export const PASSWORD_POLICY_HELP_TEXT = `Ít nhất 15 ký tự. ${PASSWORD_POLICY_MESSAGE} Tối đa 72 byte UTF-8.`;

const hasRequiredPasswordCharacterClasses = (value: string): boolean =>
  /\p{Lu}/u.test(value)
  && /\p{Ll}/u.test(value)
  && /\p{N}/u.test(value)
  && /[\p{P}\p{S}]/u.test(value);

export const newPasswordSchema = z.string()
  .refine((password) => Array.from(password).length >= 15, 'Mật khẩu mới cần ít nhất 15 ký tự Unicode (đếm theo code point).')
  .refine(hasRequiredPasswordCharacterClasses, PASSWORD_POLICY_MESSAGE)
  .refine((password) => new TextEncoder().encode(password).byteLength <= 72, 'Mật khẩu không vượt quá 72 byte UTF-8.');

export const registerSchema = z.object({
  name: z.string().trim()
    .min(2, 'Họ và tên cần ít nhất 2 ký tự.')
    .max(200, 'Họ và tên không được vượt quá 200 ký tự.'),
  email: z.string().trim().toLowerCase()
    .email('Email không hợp lệ.')
    .max(320, 'Email không hợp lệ.'),
  password: newPasswordSchema,
  confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu.'),
  accountType: z.enum(['LEARNER', 'CREATOR']).optional(),
}).superRefine((data, context) => {
  if (data.confirmPassword && data.password !== data.confirmPassword) {
    context.addIssue({
      code: 'custom',
      message: 'Mật khẩu xác nhận không khớp.',
      path: ['confirmPassword'],
    });
  }
});

export type LoginInput = z.infer<typeof loginSchema>;
export type LoginFormInput = z.input<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
