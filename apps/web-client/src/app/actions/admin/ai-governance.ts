'use server';

import { callApi } from '@/lib/server/api-client';

export interface AiGovernanceView {
  revision: number;
  config: { features: Record<string, { enabled: boolean }> };
}
export interface AiUsageMetrics {
  logicalRequests: number;
  inputTokens: number | null;
  outputTokens: number | null;
  knownInputTokens?: number;
  knownOutputTokens?: number;
  knownTotalTokens?: number;
  knownPhysicalGenerateAttempts?: number;
  physicalUnknownAttempts?: number;
  usageKnownAttempts?: number;
  usageUnknownAttempts?: number;
  succeeded?: number;
  failed?: number;
  pending?: number;
  unknown?: number;
  estimatedCostUsdMicros?: number | null;
  pricedAttempts?: number;
  unpricedAttempts?: number;
  incomplete: boolean;
  unmeteredRequests: number;
}
export interface AiUsageOverview extends AiUsageMetrics {
  outcomeBasis?: 'PROVIDER_INFERENCE';
  asOf?: string;
  groups: (AiUsageMetrics & { day: string; userKey: string | null; capability: string; purpose?: string; logicalModel: string | null; model: string | null })[];
  historical?: AiHistoricalUsageOverview;
}
export interface AiHistoricalUsageOverview extends AiUsageMetrics {
  source: string;
  sources?: string[];
  accountingAuthority: 'REPORT_ONLY';
  providerRequests: number;
  physicalGenerateAttempts: number | null;
  countTokenAttempts: number;
  costKnownAttempts: number;
  costMissingAttempts: number;
  observedCostUsdMicros: number | null;
  reportedLatencyCount: number;
  averageLatencyMs: number | null;
  groups: (AiUsageMetrics & {
    day: string; capability: string; purpose: string; provider: string | null;
    logicalModel: string | null; model: string | null; source?: string; costKnownAttempts: number;
    costMissingAttempts: number; observedCostUsdMicros: number | null;
    reportedLatencyCount: number; averageLatencyMs: number | null;
  })[];
}

export type AiOperationRequestStatus = 'SUCCEEDED' | 'FAILED' | 'UNKNOWN' | 'PENDING';
export type AiOperationsCostBasis = 'PROVIDER_REPORTED' | 'ESTIMATED_CONFIGURED' | 'MIXED' | 'UNPRICED';

export interface AiOperationsRequestItem {
  id: string;
  requestId: string;
  createdAt: string;
  capability: string;
  purpose: 'MAIN' | 'STUDY' | 'ANALYSIS' | null;
  provider: string | null;
  model: string | null;
  logicalModel: string | null;
  status: AiOperationRequestStatus;
  rawStatus: string;
  attemptCount: number;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  estimatedCostUsdMicros: number | null;
  costBasis: AiOperationsCostBasis;
  errorSummary: string | null;
}

export interface AiOperationsOverview {
  summary: {
    totalRequests: number;
    succeeded: number;
    failed: number;
    unknown: number;
    pending: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCostUsdMicros: number | null;
    costBasis: AiOperationsCostBasis;
    pricedRequests: number;
    missingUsageRequests: number;
  };
  items: AiOperationsRequestItem[];
  range: { from: string; to: string; basis?: string };
  asOf: string;
}

export async function getAiGovernanceAction() {
  return callApi<AiGovernanceView>('/ai/api/admin/ai-governance', { method: 'GET' }, true);
}
export async function updateAiGovernanceAction(mutation: Record<string, unknown>, reauthToken: string) {
  return callApi<AiGovernanceView & { receiptId: string }>('/ai/api/admin/ai-governance/features',
    { method: 'PATCH', body: JSON.stringify({ mutation, reauthToken }) }, true);
}
export async function getAiUsageOverviewAction(params: { from: string; to: string; capability?: string; model?: string }) {
  const query = new URLSearchParams({ view: 'summary', from: params.from, to: params.to });
  if (params.capability) query.set('capability', params.capability);
  if (params.model) query.set('model', params.model);
  query.set('groupBy', 'user,capability,model,day');
  return callApi<AiUsageOverview>(`/ai/api/admin/usage?${query}`, { method: 'GET' }, true);
}
export async function getAiOperationsUsageAction(params: {
  from: string;
  to: string;
  capability?: string;
  model?: string;
  status?: string;
  limit?: number;
}) {
  const query = new URLSearchParams({ view: 'operations', from: params.from, to: params.to });
  if (params.capability) query.set('capability', params.capability);
  if (params.model) query.set('model', params.model);
  if (params.status) query.set('status', params.status);
  if (params.limit) query.set('limit', String(params.limit));
  return callApi<AiOperationsOverview>(`/ai/api/admin/usage?${query}`, { method: 'GET' }, true);
}
