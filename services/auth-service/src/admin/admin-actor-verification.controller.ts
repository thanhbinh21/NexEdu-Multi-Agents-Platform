import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, ServicePurpose, ServiceScopes, ServiceTokenGuard, TraceId } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { z } from 'zod';
import { authException } from '../auth/auth-errors';
import { AuthSessionService } from '../auth/session.service';

const adminActorProofRequestSchema = z.object({ accessToken: z.string().min(1).max(8_192) }).strict();
type AdminActorProof = { actorId: string; role: 'ADMIN'; active: true };

@Controller('internal/admin-actors')
@UseGuards(InternalGuard, ServiceTokenGuard)
export class AdminActorVerificationController {
  constructor(private readonly sessions: AuthSessionService) {}

  @Post('verify')
  @HttpCode(200)
  @InternalScopes('auth:admin-actor:verify')
  @ServiceScopes('auth:admin-actor:verify')
  @ServicePurpose('auth-admin-actor-verify')
  async verify(@Body() body: unknown, @TraceId() traceId: string): Promise<ApiResponse<AdminActorProof>> {
    const parsed = adminActorProofRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw authException(400, 'VALIDATION_ERROR', 'Admin access token is required', traceId);
    }
    const proof = await this.sessions.verifyCurrentAdminActor(parsed.data.accessToken, traceId);
    return { success: true, code: 200, message: 'Đã xác minh phiên Admin hiện tại.', data: proof, trace_id: traceId };
  }
}
