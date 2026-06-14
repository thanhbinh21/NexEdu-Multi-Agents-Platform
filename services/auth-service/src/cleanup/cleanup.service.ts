import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CleanupService {
  constructor(private readonly prisma: PrismaService) {}

  /** Xoa refresh token het han moi ngay luc 3:00 AM. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupExpiredRefreshTokens() {
    try {
      const result = await this.prisma.refreshToken.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
      logger.info({ deletedCount: result.count }, '[CLEANUP] Expired refresh tokens cleaned up');
    } catch (error) {
      logger.error({ error }, '[CLEANUP] Failed to clean up expired refresh tokens');
    }
  }
}
