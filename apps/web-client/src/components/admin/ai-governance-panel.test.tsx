import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  AiGovernancePanel,
  featureTogglePatch,
  formatAiRequestStatusLabel,
  formatAiUsageMetric,
  formatEstimatedUsdMicros,
  formatOperationsRequestTime,
  formatUnifiedPurpose,
  mergeDashboardRefreshState,
  resolveAiDashboardLoad,
  resolveAiUsageDateRange,
  shouldForceAiUsageRefresh,
} from './ai-governance-panel';

vi.mock('@/components/admin/AdminReauthDialog', () => ({ AdminReauthDialog: () => null }));

describe('Admin AI dashboard', () => {
  it('shows simplified operational KPIs, feature toggles, and recent requests table without historical Neon/demo blocks or duplicate runtime panels', () => {
    const html = renderToStaticMarkup(<AiGovernancePanel />);
    for (const name of [
      'NexEdu AI',
      'Career AI',
      'Hỗ trợ Creator',
      'Tạo ảnh bằng AI',
      'Transcript và dịch thuật',
      'Tổng yêu cầu AI',
      'Kết quả xử lý',
      'Tổng token',
      'Chi phí ước tính (USD)',
      'Yêu cầu AI gần đây',
    ]) {
      expect(html).toContain(name);
    }
    expect(html).not.toContain('Nghiên cứu lịch sử');
    expect(html).not.toContain('Báo cáo sử dụng AI lịch sử');
    expect(html).not.toContain('Dữ liệu demo synthetic');
    expect(html).not.toContain('Lịch sử Neon');
    expect(html).not.toContain('Physical GENERATE attempts');
    expect(html).not.toContain('Quản lý mô hình');
    expect(html).toMatch(/Khoảng đã chọn: \d{4}-\d{2}-\d{2} – \d{4}-\d{2}-\d{2} \(ICT\)/);
  });

  it('shows the selected date range for usage, token, and cost totals', () => {
    const html = renderToStaticMarkup(<AiGovernancePanel />);
    expect(html).toMatch(/Khoảng đã chọn: \d{4}-\d{2}-\d{2} – \d{4}-\d{2}-\d{2} \(ICT\)/);
  });

  it('labels only known Unified purposes and request statuses cleanly', () => {
    expect(formatUnifiedPurpose('MAIN')).toBe('Hỏi đáp');
    expect(formatUnifiedPurpose('STUDY')).toBe('Ôn tập');
    expect(formatUnifiedPurpose('ANALYSIS')).toBe('Phân tích');
    expect(formatUnifiedPurpose('UNATTRIBUTED')).toBe('Chưa phân loại');
    expect(formatAiRequestStatusLabel('SUCCEEDED')).toBe('Thành công');
    expect(formatAiRequestStatusLabel('FAILED')).toBe('Thất bại');
    expect(formatAiRequestStatusLabel('UNKNOWN')).toBe('Chưa xác định');
    expect(formatAiRequestStatusLabel('PENDING')).toBe('Đang xử lý');
    expect(formatOperationsRequestTime('2026-12-10T01:02:03.000Z')).toContain('10/12');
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
    const filters = { from: '2026-11-28', to: '2026-12-04', capability: '', model: '', status: '' };
    expect(shouldForceAiUsageRefresh(filters, filters)).toBe(true);
    expect(shouldForceAiUsageRefresh(filters, { ...filters, to: '2026-12-03' })).toBe(false);
  });

  it('patches one durable feature group at a time', () => {
    for (const key of ['learning-assistant', 'career-intelligence', 'creator-assistance', 'image-generation', 'transcription'] as const) {
      expect(featureTogglePatch(key, false)).toEqual({ features: { [key]: { enabled: false } } });
    }
  });

  it('distinguishes unknown usage from a proven zero and formats estimated cost honestly', () => {
    expect(formatAiUsageMetric(null)).toBe('Chưa đủ dữ liệu');
    expect(formatAiUsageMetric(undefined)).toBe('Chưa đủ dữ liệu');
    expect(formatAiUsageMetric(0)).toBe('0');
    expect(formatEstimatedUsdMicros(null)).toBe('Chưa ghi nhận');
    expect(formatEstimatedUsdMicros(0)).toBe('$0.0000');
    expect(formatEstimatedUsdMicros(1500)).toBe('~$0.0015');
  });

  it('keeps successful feature state when operations usage fails independently', () => {
    const config = { revision: 12, config: { features: { 'learning-assistant': { enabled: true } } } };
    const result = resolveAiDashboardLoad({ success: true, data: config }, { success: false });
    expect(result.config).toBe(config);
    expect(result.governanceError).toBe('');
    expect(result.usage).toBeNull();
    expect(result.usageError).not.toBe('');
  });

  it('keeps successful operations usage when feature configuration fails independently', () => {
    const usage = {
      summary: {
        totalRequests: 3,
        succeeded: 2,
        failed: 1,
        unknown: 0,
        pending: 0,
        inputTokens: 100,
        outputTokens: 50,
        totalTokens: 150,
        estimatedCostUsdMicros: 28,
        pricedRequests: 2,
        missingUsageRequests: 1,
        costBasis: 'ESTIMATED_CONFIGURED' as const,
      },
      items: [],
      range: { from: '2026-12-09T17:00:00.000Z', to: '2026-12-10T17:00:00.000Z' },
      asOf: '2026-12-10T08:00:00.000Z',
    };
    const result = resolveAiDashboardLoad({ success: false }, { success: true, data: usage });
    expect(result.config).toBeNull();
    expect(result.governanceError).not.toBe('');
    expect(result.usage).toBe(usage);
    expect(result.usageError).toBe('');
  });

  it('preserves previously loaded config and usage when a background refresh fails transiently', () => {
    const prevConfig = { revision: 3, config: { features: { 'learning-assistant': { enabled: true } } } };
    const prevUsage = {
      summary: {
        totalRequests: 2,
        succeeded: 2,
        failed: 0,
        unknown: 0,
        pending: 0,
        inputTokens: 10,
        outputTokens: 20,
        totalTokens: 30,
        estimatedCostUsdMicros: 5,
        costBasis: 'ESTIMATED_CONFIGURED' as const,
        pricedRequests: 2,
        missingUsageRequests: 0,
      },
      items: [],
      range: { from: '2026-12-09T17:00:00.000Z', to: '2026-12-10T17:00:00.000Z' },
      asOf: '2026-12-10T08:00:00.000Z',
    };
    const failedIncoming = resolveAiDashboardLoad({ success: false }, { success: false });
    const preserved = mergeDashboardRefreshState({ config: prevConfig, usage: prevUsage }, failedIncoming, true);
    expect(preserved.config).toBe(prevConfig);
    expect(preserved.usage).toBe(prevUsage);
    expect(preserved.usageError).not.toBe('');

    const cleared = mergeDashboardRefreshState({ config: prevConfig, usage: prevUsage }, failedIncoming, false);
    expect(cleared.config).toBeNull();
    expect(cleared.usage).toBeNull();
  });
});
