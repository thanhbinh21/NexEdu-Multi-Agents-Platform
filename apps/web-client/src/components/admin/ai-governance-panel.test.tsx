import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  AiGovernancePanel,
  featureTogglePatch,
  formatAiUsageMetric,
  formatEstimatedUsdMicros,
  resolveAiDashboardLoad,
} from './ai-governance-panel';

vi.mock('@/components/admin/AdminReauthDialog', () => ({ AdminReauthDialog: () => null }));

describe('Admin AI dashboard', () => {
  it('shows only usage and durable feature controls without allowlist or model management', () => {
    const html = renderToStaticMarkup(<AiGovernancePanel />);
    for (const name of ['Trợ lý học tập', 'Career AI', 'Research Advisor', 'Sử dụng AI', 'Tổng token đã ghi nhận', 'Chi phí ước tính']) {
      expect(html).toContain(name);
    }
    expect(html).not.toContain('Quyền truy cập');
    expect(html).not.toContain('Quản lý mô hình');
    expect(html).not.toContain('aria-checked="false"');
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
    const result = resolveAiDashboardLoad({ success: false }, { success: true, data: usage });
    expect(result.config).toBeNull();
    expect(result.governanceError).not.toBe('');
    expect(result.usage).toBe(usage);
    expect(result.usageError).toBe('');
  });
});
