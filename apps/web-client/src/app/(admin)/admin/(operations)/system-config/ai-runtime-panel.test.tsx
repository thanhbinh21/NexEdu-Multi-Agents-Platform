import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdminAiRuntimePanel } from './ai-runtime-panel';

describe('AdminAiRuntimePanel', () => {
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
    expect(markup).toContain('AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.');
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

  it('shows the qualified backup lane separately and keeps optional runtime fields unknown', () => {
    const markup = renderToStaticMarkup(createElement(AdminAiRuntimePanel, {
      status: {
        providerDispatchEnabled: true,
        capabilities: [],
        backup: { provider: 'groq', model: 'openai/gpt-oss-120b', configured: true, enabled: true },
      },
    }));

    expect(markup).toContain('Groq backup');
    expect(markup).toContain('openai/gpt-oss-120b');
    expect(markup).toContain('UNKNOWN');
  });
});
