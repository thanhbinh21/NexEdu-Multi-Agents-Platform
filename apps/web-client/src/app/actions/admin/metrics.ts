'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';

export interface AdminDashboardTrendsDto {
  from: string;
  to: string;
  capturedAt: string;
  timeZone: 'Asia/Ho_Chi_Minh';
  interval: 'hour' | 'day' | 'week' | 'month';
  /** New Course enrollments and distinct accounts per bucket in Vietnam time, clipped to from/to. */
  series: Array<{ bucketKey: string; enrollments: number; activeAccounts: number }>;
}

export async function getAdminDashboardTrendsAction(range: { from: string; to: string; interval?: 'hour' | 'day' | 'week' | 'month' }): Promise<ApiResponse<AdminDashboardTrendsDto>> {
  const params = new URLSearchParams({ from: range.from, to: range.to });
  if (range.interval) params.set('interval', range.interval);
  return callApi<AdminDashboardTrendsDto>(`/learning/api/admin/dashboard-trends?${params}`, { method: 'GET' }, true);
}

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
