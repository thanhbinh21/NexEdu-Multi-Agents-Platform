import crypto from 'node:crypto';
import type { LessonCompletionRule } from '@lms/types';

export interface RecordLessonEvidenceInput {
  enrollmentId: string;
  lessonVersionId: string;
  stableLessonKey: string;
  rule: LessonCompletionRule;
  evidencePayload: Record<string, unknown>;
}

export function computeEvidenceHash(
  enrollmentId: string,
  lessonVersionId: string,
  ruleType: string,
  payload: Record<string, unknown>,
): string {
  const serialized = JSON.stringify({ enrollmentId, lessonVersionId, ruleType, payload });
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

export function validateLessonCompletionEvidence(
  rule: LessonCompletionRule,
  evidence: { watchedSeconds?: number; totalDuration?: number; acknowledged?: boolean },
): { isSatisfied: boolean; reason?: string } {
  if (rule.type === 'WATCH_THRESHOLD') {
    const threshold = rule.thresholdPercent ?? 80;
    const watched = evidence.watchedSeconds ?? 0;
    const total = evidence.totalDuration && evidence.totalDuration > 0 ? evidence.totalDuration : 1;
    const percent = Math.round((watched / total) * 100);
    if (percent < threshold) {
      return {
        isSatisfied: false,
        reason: `Watch threshold not met. Watched ${percent}%, required ${threshold}%`,
      };
    }
    return { isSatisfied: true };
  }

  if (rule.type === 'ACKNOWLEDGE') {
    if (!evidence.acknowledged) {
      return {
        isSatisfied: false,
        reason: 'Article / reading acknowledgment required',
      };
    }
    return { isSatisfied: true };
  }

  return { isSatisfied: true };
}
