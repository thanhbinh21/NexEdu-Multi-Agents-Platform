import { ConflictException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import type { CreatorLearningReminderOutcome } from '@lms/types';
import { logger } from '@lms/logger';
import { internalHeaders } from '@lms/nestjs-common';
import { fetchWithTimeout } from './http.js';

const PLATFORM_SERVICE_URL = (process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004').replace(/\/$/, '');

export interface CreatorLearningReminderCommand {
  commandId: string;
  creatorId: string;
  learnerId: string;
  courseId: string;
  title: string;
  body: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isReminderOutcome(value: unknown): value is CreatorLearningReminderOutcome {
  return value === 'SENT' || value === 'OPTED_OUT' || value === 'COOLDOWN';
}

export async function sendCreatorLearningReminder(
  command: CreatorLearningReminderCommand,
  traceId = '',
): Promise<{ outcome: CreatorLearningReminderOutcome }> {
  try {
    const response = await fetchWithTimeout(`${PLATFORM_SERVICE_URL}/internal/notification/creator-learning-reminders`, {
      method: 'POST',
      headers: {
        ...internalHeaders('learning-service', traceId),
        'Content-Type': 'application/json',
        'Idempotency-Key': command.commandId,
      },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(8000),
    });

    const body: unknown = await response.json().catch(() => null);
    if (response.status === 409) {
      throw new ConflictException('Yêu cầu lời nhắc này đã được dùng với nội dung khác. Vui lòng tạo yêu cầu mới.');
    }
    if (response.status === 403 && isRecord(body) && isRecord(body.data)
      && (body.data.reason === 'REMINDER_PARTICIPANT_UNAVAILABLE' || body.data.reason === 'REMINDER_PARTICIPANT_FORBIDDEN')) {
      throw new ForbiddenException('Không thể gửi lời nhắc cho học viên này.');
    }
    if (!response.ok || !isRecord(body) || body.success !== true || body.code !== response.status
      || !isRecord(body.data) || !isReminderOutcome(body.data.outcome)) {
      throw new ServiceUnavailableException('Chưa thể xử lý lời nhắc lúc này. Vui lòng thử lại.');
    }

    return { outcome: body.data.outcome };
  } catch (error) {
    if (error instanceof ConflictException || error instanceof ForbiddenException || error instanceof ServiceUnavailableException) throw error;
    logger.warn({ event: 'creator_learning_reminder.notification_unavailable', traceId }, 'Creator learning reminder dispatch failed');
    throw new ServiceUnavailableException('Chưa thể xử lý lời nhắc lúc này. Vui lòng thử lại.');
  }
}
