import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CleanupService {
  constructor(private readonly prisma: PrismaService) {}

  /** Expired proofs retain at most one extra day for bounded recovery diagnostics. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupExpiredRefreshTokens() {
    try {
      const expiredProofs = { expiresAt: { lt: new Date(Date.now() - 24 * 60 * 60_000) } };
      const results = await Promise.all([
        this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
        this.prisma.passwordResetToken.deleteMany({ where: expiredProofs }),
        this.prisma.authChallenge.deleteMany({ where: expiredProofs }),
        this.prisma.googleOAuthState.deleteMany({ where: expiredProofs }),
        this.prisma.googleOAuthHandoff.deleteMany({ where: expiredProofs }),
      ]);
      logger.info({ deletedCounts: results.map(result => result.count) }, '[CLEANUP] Expired Auth proofs cleaned up');
    } catch (error) {
      logger.error({ error }, '[CLEANUP] Failed to clean up expired Auth proofs');
    }
  }
}
