import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdminAiRuntimePanel } from './ai-runtime-panel';

describe('AdminAiRuntimePanel', () => {
  it('reports a status read failure without claiming AI is unavailable', () => {
    const markup = renderToStaticMarkup(createElement(AdminAiRuntimePanel, {
      status: null,
      error: 'Chưa thể tải trạng thái vận hành AI. Hãy thử tải lại.',
    }));

    expect(markup).toContain('Không tải được trạng thái vận hành AI');
    expect(markup).toContain('Hãy thử tải lại.');
    expect(markup).toContain('role="alert"');
    expect(markup).not.toContain('AI hiện tạm thời không khả dụng');
  });

  it('keeps configuration, health, and runtime capacity distinct without exposing provider details', () => {
    const markup = renderToStaticMarkup(createElement(AdminAiRuntimePanel, {
      status: {
        providerDispatchEnabled: true,
        capabilities: [{
          capability: 'companion-text', configured: true, enabled: true,
          health: 'DEGRADED', capacity: 'UNAVAILABLE', provider: 'secret-provider',
          model: 'private-model', availabilityReason: 'raw provider failure',
        }],
      },
    }));

    expect(markup).toContain('Cấu hình');
    expect(markup).toContain('Đang bật');
    expect(markup).toContain('Sức khỏe');
    expect(markup).toContain('DEGRADED');
    expect(markup).toContain('Dung lượng khả dụng');
    expect(markup).toContain('UNAVAILABLE');
    expect(markup).toContain('Năng lực companion-text hiện tạm thời không khả dụng. Vui lòng thử lại sau.');
    expect(markup).not.toContain('AI hiện tạm thời không khả dụng');
    expect(markup).not.toContain('secret-provider');
    expect(markup).not.toContain('private-model');
    expect(markup).not.toContain('raw provider failure');
  });

  it('uses unknown labels for missing health and capacity instead of inferring from configuration', () => {
    const markup = renderToStaticMarkup(createElement(AdminAiRuntimePanel, {
      status: { providerDispatchEnabled: false, capabilities: [{
        capability: 'companion-text', configured: true, enabled: true, provider: null, model: null,
      }] },
    }));

    expect(markup).toContain('UNKNOWN');
    expect(markup).not.toContain('HEALTHY');
  });

  it('does not infer a Groq backup lane from the obsolete optional field', () => {
    const markup = renderToStaticMarkup(createElement(AdminAiRuntimePanel, {
      status: {
        providerDispatchEnabled: true,
        capabilities: [],
        backup: { provider: 'groq', model: 'openai/gpt-oss-120b', configured: true, enabled: true },
      },
    }));

    expect(markup).not.toContain('Groq backup');
    expect(markup).not.toContain('openai/gpt-oss-120b');
    expect(markup).toContain('Chưa xác định');
  });

  it('shows real Unified role counts and canonical provider slots without inferring health', () => {
    const markup = renderToStaticMarkup(createElement(AdminAiRuntimePanel, {
      status: {
        providerDispatchEnabled: true,
        capabilities: [],
        unified: {
          windowHours: 168,
          from: '2026-11-27T00:00:00.000Z',
          asOf: '2026-12-04T00:00:00.000Z',
          conversationCount: 4,
          roles: {
            MAIN: { runs: { statuses: { RUNNING: 1 }, total: 1 }, work: null },
            STUDY: { runs: { statuses: {}, total: 0 }, work: { statuses: { ACTIVE: 2 }, total: 2 } },
            ANALYSIS: { runs: { statuses: {}, total: 0 }, work: { statuses: { QUEUED: 1 }, total: 1 } },
          },
          partial: false,
        },
        unifiedRoutes: [{ slot: 'PRIMARY', provider: 'deepseek', model: 'deepseek-v4-flash', configured: true,
          enabled: true, health: 'UNKNOWN', capacity: 'AVAILABLE' }],
      },
    }));

    expect(markup).toContain('MAIN');
    expect(markup).toContain('STUDY');
    expect(markup).toContain('ANALYSIS');
    expect(markup).toContain('4');
    expect(markup).toContain('RUNNING: 1');
    expect(markup).toContain('ACTIVE: 2');
    expect(markup).toContain('QUEUED: 1');
    expect(markup).toContain('PRIMARY');
    expect(markup).toContain('deepseek-v4-flash');
    expect(markup).toContain('UNKNOWN');
    expect(markup).toContain('AVAILABLE');
    expect(markup).not.toContain('HEALTHY');
  });
});
