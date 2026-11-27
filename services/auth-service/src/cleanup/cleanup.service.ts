import { Injectable, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { logger } from '@lms/logger';
import { DrainTracker, internalHeaders } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service';
import { getEnv } from '../lib/env';
import { fetchWithTimeout } from '../lib/http';

const AUTH_SECURITY_ACTIONS = [
  'USER_LOGIN', 'USER_LOGOUT', 'USER_GOOGLE_LINKED', 'USER_SESSION_REVOKED', 'USER_SESSIONS_REVOKED',
  'USER_REFRESH_REUSE', 'USER_PASSWORD_CHANGED', 'USER_PASSWORD_RESET', 'USER_EMAIL_VERIFIED',
] as const;
const AUTH_NOTIFICATION_TYPES = ['PASSWORD_CHANGED', 'PASSWORD_SET', 'PASSWORD_RESET', 'GOOGLE_LINKED', 'REFRESH_REUSE'] as const;

@Injectable()
export class CleanupService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly drain?: DrainTracker) {}

  /** Expired proofs retain at most one extra day for bounded recovery diagnostics. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupExpiredRefreshTokens() {
    if (this.drain?.isDraining()) return;
    const work = this.cleanup();
    await (this.drain ? this.drain.track(work) : work);
  }

  private async cleanup() {
    try {
      const now = new Date();
      const expiredProofs = { expiresAt: { lt: new Date(now.getTime() - 24 * 60 * 60_000) } };
      const eventCutoff = new Date(now.getTime() - 90 * 24 * 60 * 60_000);
      const failureCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60_000);
      const sessionCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60_000);
      const results = await Promise.all([
        this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: now } } }),
        this.prisma.passwordResetToken.deleteMany({ where: expiredProofs }),
        this.prisma.authChallenge.deleteMany({ where: expiredProofs }),
        this.prisma.googleOAuthState.deleteMany({ where: expiredProofs }),
        this.prisma.googleOAuthHandoff.deleteMany({ where: expiredProofs }),
        this.prisma.auditLog.deleteMany({
          where: {
            resourceType: 'USER', action: { in: [...AUTH_SECURITY_ACTIONS] }, createdAt: { lt: eventCutoff },
            payload: { path: ['authSecurityEventVersion'], equals: 1 },
          },
        }),
        this.prisma.auditLog.deleteMany({
          where: { resourceType: 'AUTH_DIAGNOSTIC', action: { in: ['AUTH_LOGIN_FAILURE', 'AUTH_GOOGLE_CALLBACK_FAILURE'] }, createdAt: { lt: failureCutoff } },
        }),
        this.prisma.authSession.deleteMany({
          where: { OR: [{ revokedAt: { lt: sessionCutoff } }, { expiresAt: { lt: sessionCutoff } }] },
        }),
        ...AUTH_NOTIFICATION_TYPES.map((securityEventType) => this.prisma.notificationOutbox.deleteMany({
          where: {
            sourceService: 'auth-service', sourceResourceType: 'USER', type: 'SYSTEM', createdAt: { lt: eventCutoff },
            metadata: { path: ['securityEventType'], equals: securityEventType },
          },
        })),
      ]);
      const env = getEnv();
      if (!env.INTERNAL_SERVICE_SECRET) throw new Error('Auth internal service credential is unavailable');
      const notificationUrl = (env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '');
      const response = await fetchWithTimeout(`${notificationUrl}/internal/notification/auth-security/cleanup`, {
        method: 'POST', body: '{}',
        headers: { ...internalHeaders('auth-service', `auth-cleanup-${randomUUID()}`, env.INTERNAL_SERVICE_SECRET), 'Content-Type': 'application/json' },
      }, 5_000);
      if (!response.ok) throw { code: `HTTP_${response.status}`, response: { status: response.status } };
      logger.info({ deletedCounts: results.map(result => result.count) }, '[CLEANUP] Expired Auth proofs cleaned up');
    } catch (error) {
      const failure = error && typeof error === 'object'
        ? error as { code?: unknown; response?: { status?: unknown } }
        : {};
      const errorCode = typeof failure.code === 'string' && /^[A-Z0-9_]{1,64}$/.test(failure.code)
        ? failure.code
        : undefined;
      const responseStatus = typeof failure.response?.status === 'number' ? failure.response.status : undefined;
      logger.error({ errorCode, responseStatus }, '[CLEANUP] Failed to clean up expired Auth proofs');
    }
  }
}
