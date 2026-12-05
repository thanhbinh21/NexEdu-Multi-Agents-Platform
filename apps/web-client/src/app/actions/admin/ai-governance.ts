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
