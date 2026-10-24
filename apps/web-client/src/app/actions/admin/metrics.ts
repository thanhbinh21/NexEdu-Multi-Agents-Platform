'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';

export interface PilotMetricSnapshotDto {
  key: string;
  status: 'AVAILABLE' | 'NOT_AVAILABLE';
  value: number | null;
  numerator: number | null;
  denominator: number;
  rule: string;
  capturedAt: string;
}

export interface PilotMetricsDto {
  capturedAt: string;
  cohort: { from: string; to: string; eligibleEnrollments: number };
  metrics: PilotMetricSnapshotDto[];
}

export async function getAdminPilotMetricsAction(): Promise<ApiResponse<PilotMetricsDto>> {
  return callApi<PilotMetricsDto>('/learning/api/admin/pilot-metrics', { method: 'GET' }, true);
}

export interface SupportMetricsDto {
  capturedAt: string;
  incidentsByCategory: { PAYMENT: number; COURSE: number; SYSTEM: number };
  responseTimeMinutes: number | null;
  resolutionTimeMinutes: number | null;
  ratePer100Enrollments: {
    status: 'AVAILABLE' | 'NOT_AVAILABLE';
    value: number | null;
    numerator: number | null;
    denominator: number | null;
    rule: string;
  };
}

export async function getAdminSupportMetricsAction(enrollmentDenominator?: number): Promise<ApiResponse<SupportMetricsDto>> {
  const params = new URLSearchParams();
  if (enrollmentDenominator && enrollmentDenominator > 0) params.set('enrollmentDenominator', String(enrollmentDenominator));
  const query = params.toString();
  return callApi<SupportMetricsDto>(`/auth/admin/support/metrics${query ? `?${query}` : ''}`, { method: 'GET' }, true);
}
