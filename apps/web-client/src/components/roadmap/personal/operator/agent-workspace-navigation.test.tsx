import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AgentWorkspaceNavigation } from './agent-workspace-navigation';
import { AgentWorkspaceDraftStatus } from './agent-workspace-draft-status';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe('Agent workspace navigation', () => {
  it('exposes both modes with an accessible active state', () => {
    const markup = renderToStaticMarkup(<AgentWorkspaceNavigation mode="OPERATOR" onBeforeSwitch={async () => true} />);
    expect(markup).toContain('aria-label="Chế độ Trợ lý AI"');
    expect(markup).toContain('Hỏi đáp');
    expect(markup).toContain('Lập lộ trình');
    expect(markup).toMatch(/aria-current="page"[^>]*>Lập lộ trình/);
  });

  it('keeps the local draft when a conflict lookup returns no remote draft', () => {
    const markup = renderToStaticMarkup(<AgentWorkspaceDraftStatus status="conflict"
      content={{ mode: 'COMPANION', text: 'Grade-book SQL' }} remoteView={null}
      onRetry={vi.fn()} onUseRemote={vi.fn()} onOverwrite={vi.fn()} onClear={vi.fn()} />);
    expect(markup).not.toContain('Tải bản mới');
    expect(markup).toContain('Lưu nội dung này lên bản mới');
  });
});
