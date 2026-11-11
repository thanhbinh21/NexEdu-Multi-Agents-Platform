import { HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { authException } from './auth-errors';

const avatarSchema = z.object({
  avatarUrl: z.string().trim().url().max(2_000)
    .refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), 'Avatar URL must use http or https')
    .nullable(),
});

@Injectable()
export class AccountProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async updateAvatar(req: Request, body: { avatarUrl?: string | null }, traceId: string) {
    const parsed = avatarSchema.safeParse({ avatarUrl: body?.avatarUrl ?? null });
    if (!parsed.success) {
      throw authException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid avatar URL', traceId);
    }

    const userId = (req as Request & { userId?: string }).userId || String(req.headers['x-user-id'] || '');
    if (!userId) {
      throw authException(HttpStatus.UNAUTHORIZED, 'AUTHENTICATION_REQUIRED', 'User identity is required', traceId);
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatar: parsed.data.avatarUrl || null, avatarCustomized: true },
      select: { id: true, email: true, name: true, username: true, avatar: true, role: true },
    });

    return {
      success: true,
      code: 200,
      message: parsed.data.avatarUrl ? 'Avatar updated successfully' : 'Avatar removed successfully',
      data: { user },
      trace_id: traceId,
    } as ApiResponse<{ user: typeof user }>;
  }
}
