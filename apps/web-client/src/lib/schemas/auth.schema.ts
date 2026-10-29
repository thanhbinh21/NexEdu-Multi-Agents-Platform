import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1, 'Nhập mật khẩu.'),
  rememberMe: z.boolean().default(false),
});

export const newPasswordSchema = z.string()
  .refine((password) => Array.from(password).length >= 15, 'Mật khẩu mới cần ít nhất 15 ký tự Unicode (đếm theo code point).')
  .refine((password) => new TextEncoder().encode(password).byteLength <= 72, 'Mật khẩu không vượt quá 72 byte UTF-8.');

export const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: newPasswordSchema,
  confirmPassword: z.string(),
  accountType: z.enum(['LEARNER', 'CREATOR']).optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

export type LoginInput = z.infer<typeof loginSchema>;
export type LoginFormInput = z.input<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
