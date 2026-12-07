import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  AiGovernancePanel,
  HistoricalAiUsageSection,
  featureTogglePatch,
  formatAiUsageMetric,
  formatEstimatedUsdMicros,
  formatHistoricalAiCost,
  formatUnifiedPurpose,
  resolveAiUsageDateRange,
  shouldForceAiUsageRefresh,
  aiUsageGroupKey,
  resolveAiDashboardLoad,
} from './ai-governance-panel';

vi.mock('@/components/admin/AdminReauthDialog', () => ({ AdminReauthDialog: () => null }));

describe('Admin AI dashboard', () => {
  it('shows only usage and durable feature controls without allowlist or model management', () => {
    const html = renderToStaticMarkup(<AiGovernancePanel />);
    for (const name of ['NexEdu AI', 'Career AI', 'Nghiên cứu lịch sử', 'Sử dụng AI', 'Nhóm cấu hình AI đang bật', 'Tổng token đã ghi nhận', 'Chi phí ước tính']) {
      expect(html).toContain(name);
    }
    expect(html).not.toContain('Nhóm AI đang hoạt động');
    expect(html).toMatch(/Khoảng đã chọn: \d{4}-\d{2}-\d{2} – \d{4}-\d{2}-\d{2} \(ICT\)/);
    expect(html).toContain('Trạng thái AI');
    expect(html).not.toContain('Quyền truy cập');
    expect(html).not.toContain('Quản lý mô hình');
    expect(html).not.toContain('aria-checked="false"');
  });

  it('shows the selected date range for usage, token, and cost totals', () => {
    const html = renderToStaticMarkup(<AiGovernancePanel />);

    expect(html).toMatch(/Khoảng đã chọn: \d{4}-\d{2}-\d{2} – \d{4}-\d{2}-\d{2} \(ICT\)/);
  });

  it('labels only known Unified purposes and keeps legacy rows unattributed', () => {
    expect(formatUnifiedPurpose('MAIN')).toBe('Hỏi đáp');
    expect(formatUnifiedPurpose('STUDY')).toBe('Ôn tập');
    expect(formatUnifiedPurpose('ANALYSIS')).toBe('Phân tích');
    expect(formatUnifiedPurpose('UNATTRIBUTED')).toBe('Lịch sử / chưa phân loại');
    expect(formatUnifiedPurpose('unexpected-private-value')).toBe('Lịch sử / chưa phân loại');
  });

  it('rejects empty or invalid date ranges before ISO conversion', () => {
    expect(resolveAiUsageDateRange('', '2026-12-04')).toBeNull();
    expect(resolveAiUsageDateRange('2026-12-04', '')).toBeNull();
    expect(resolveAiUsageDateRange('not-a-date', '2026-12-04')).toBeNull();
    expect(resolveAiUsageDateRange('2026-12-04', '2026-12-04')).toEqual({
      from: expect.any(String), to: expect.any(String),
    });
  });

  it('forces a reload when selecting the already-active preset or resetting empty filters', () => {
    const filters = { from: '2026-11-28', to: '2026-12-04', capability: '', model: '' };
    expect(shouldForceAiUsageRefresh(filters, filters)).toBe(true);
    expect(shouldForceAiUsageRefresh(filters, { ...filters, to: '2026-12-03' })).toBe(false);
  });

  it('keeps usage rows distinct by purpose and concrete model', () => {
    const base = { day: '2026-12-04', userKey: 'u_1', capability: 'companion-text', logicalModel: 'deepseek', model: 'deepseek-v4-flash' };
    expect(aiUsageGroupKey({ ...base, purpose: 'MAIN' }, 0)).not.toBe(aiUsageGroupKey({ ...base, purpose: 'STUDY' }, 0));
    expect(aiUsageGroupKey(base, 0)).not.toBe(aiUsageGroupKey({ ...base, model: 'other-model' }, 0));
  });

  it('patches one durable feature group at a time', () => {
    for (const key of ['learning-assistant', 'career-intelligence', 'research-advisor'] as const) {
      expect(featureTogglePatch(key, false)).toEqual({ features: { [key]: { enabled: false } } });
    }
  });

  it('distinguishes unknown usage from a proven zero and formats estimated cost honestly', () => {
    expect(formatAiUsageMetric(null)).toBe('Chưa đủ dữ liệu');
    expect(formatAiUsageMetric(undefined)).toBe('Chưa đủ dữ liệu');
    expect(formatAiUsageMetric(0)).toBe('0');
    expect(formatEstimatedUsdMicros(null)).toBe('Chưa có đơn giá');
    expect(formatEstimatedUsdMicros(1500)).toBe('~$0.0015');
  });

  it('keeps historical unknown cost distinct from observed zero cost', () => {
    expect(formatHistoricalAiCost(null, 4)).toBe('Chưa có chi phí được ghi nhận · 4 lượt thiếu dữ liệu');
    expect(formatHistoricalAiCost(0, 4)).toBe('$0.0000 · 4 lượt thiếu dữ liệu');
  });

  it('keeps successful feature state when usage metrics fail independently', () => {
    const config = { revision: 12, config: { features: { 'learning-assistant': { enabled: true } } } };
    const result = resolveAiDashboardLoad({ success: true, data: config }, { success: false });
    expect(result.config).toBe(config);
    expect(result.governanceError).toBe('');
    expect(result.usage).toBeNull();
    expect(result.usageError).not.toBe('');
  });

  it('keeps successful usage when feature configuration fails independently', () => {
    const usage = { logicalRequests: 3, inputTokens: 4, outputTokens: 5, incomplete: false, unmeteredRequests: 0, groups: [] };
    const runtime = { providerDispatchEnabled: true, capabilities: [], unifiedRoutes: [] };
    const result = resolveAiDashboardLoad({ success: false }, { success: true, data: usage }, { success: true, data: runtime });
    expect(result.config).toBeNull();
    expect(result.governanceError).not.toBe('');
    expect(result.usage).toBe(usage);
    expect(result.usageError).toBe('');
    expect(result.runtime).toBe(runtime);
    expect(result.runtimeError).toBe('');
  });

  it('keeps runtime and usage visible when a different admin data source fails', () => {
    const runtime = { providerDispatchEnabled: true, capabilities: [], unifiedRoutes: [] };
    const result = resolveAiDashboardLoad({ success: false }, { success: false }, { success: true, data: runtime });
    expect(result.runtime).toBe(runtime);
    expect(result.runtimeError).toBe('');
    expect(result.usage).toBeNull();
    expect(result.usageError).not.toBe('');
  });

  it('LNK-04: shows provenance distinction for synthetic demo vs Neon and hides empty historical table header', () => {
    const emptyHtml = renderToStaticMarkup(
      <HistoricalAiUsageSection
        history={{
          source: 'SYNTHETIC_DEMO_REPORT_ONLY',
          sources: ['SYNTHETIC_DEMO_REPORT_ONLY'],
          accountingAuthority: 'REPORT_ONLY',
          providerRequests: 0,
          logicalRequests: 0,
          inputTokens: 0,
          outputTokens: 0,
          knownTotalTokens: 0,
          physicalGenerateAttempts: 0,
          countTokenAttempts: 0,
          costKnownAttempts: 0,
          costMissingAttempts: 0,
          observedCostUsdMicros: null,
          reportedLatencyCount: 0,
          averageLatencyMs: null,
          incomplete: false,
          unmeteredRequests: 0,
          groups: [],
        }}
      />,
    );
    expect(emptyHtml).toContain('Dữ liệu demo synthetic');
    expect(emptyHtml).not.toContain('Nguồn: Neon');
    expect(emptyHtml).not.toContain('<thead');
  });
});
