'use server';

import { callApi, type ApiResponse } from '@/lib/api-client';

export type AnomalyQueueItem = {
  id: string; code: string; detectorVersion: string; businessKey: string; state: 'OPEN' | 'RESOLVED';
  firstSeenAt: string; lastSeenAt: string; evidenceQuality: 'FRESH' | 'STALE' | 'PARTIAL' | 'UNKNOWN';
  assignedToUserId: string | null;
};
export type AnomalyTimeline = { anomalyId: string; businessKey: string; evidence: Array<{ id: string; sourceService: string; evidenceType: string; eventId: string; occurredAt: string; observedAt: string; quality: string; freshUntil: string | null }> };
export type RepairPreview = { anomalyId: string; businessKey: string; expectedFingerprint: string; status: 'READY' | 'BLOCKED'; operation: string | null; executionEnabled: false; blockedReasons: string[] };

export async function getAdminAnomaliesAction(state: 'OPEN' | 'RESOLVED' = 'OPEN'): Promise<ApiResponse<{ anomalies: AnomalyQueueItem[] }>> {
  return callApi(`/ops/api/anomalies?state=${state}&page=1&limit=100`, { method: 'GET' }, true);
}
export async function getAdminAnomalyTimelineAction(anomalyId: string): Promise<ApiResponse<AnomalyTimeline>> {
  return callApi(`/ops/api/anomalies/${encodeURIComponent(anomalyId)}/timeline`, { method: 'GET' }, true);
}
export async function createAdminRepairPreviewAction(anomalyId: string): Promise<ApiResponse<RepairPreview>> {
  return callApi(`/ops/api/anomalies/${encodeURIComponent(anomalyId)}/repair-preview`, { method: 'POST' }, true);
}
