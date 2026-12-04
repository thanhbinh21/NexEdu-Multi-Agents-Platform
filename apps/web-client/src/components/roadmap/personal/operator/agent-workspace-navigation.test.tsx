import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { renderToStaticMarkup } from 'react-dom/server';
import { makeStore } from '@/lib/redux/store';
import { AgentWorkspace } from './agent-workspace';
import { AgentWorkspaceDraftStatus } from './agent-workspace-draft-status';
import { isDeepLinkWorkspaceDraftDetached } from './use-agent-workspace-draft';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/my-roadmaps/operator',
}));

describe('Agent unified workspace navigation and draft continuity', () => {
  it('links account settings to the existing Unified AI preferences view', () => {
    const profileSource = readFileSync(new URL('../../../../app/(account)/profile/ProfileSettings.tsx', import.meta.url), 'utf8');
    expect(profileSource).toContain('/ai?view=preferences');
  });
  it('fences old preferences loads and closes the deep-linked view from every close control', () => {
    const source = readFileSync(new URL('./agent-workspace.tsx', import.meta.url), 'utf8');
    expect(source).toContain('requestGeneration !== prefsLoadGeneration.current');
    expect(source).toContain('onOpenChange={(open) => {');
    expect(source).toContain('if (open) setPrefsDialogOpen(true);');
    expect(source).toContain('onClick={closePreferencesDialog}');
    expect(source).toContain('clearPreferenceDraft();');
  });
  it('replaces dual Companion/Operator tabs with a unified workspace shell', () => {
    const store = makeStore();
    const markup = renderToStaticMarkup(<Provider store={store}><AgentWorkspace catalog={null} /></Provider>);
    expect(markup).not.toContain('aria-label="Chế độ Trợ lý AI"');
    expect(markup).toContain('Đang kiểm tra phiên đăng nhập');
  });

  it('keeps the local draft when a conflict lookup returns no remote draft', () => {
    const markup = renderToStaticMarkup(<AgentWorkspaceDraftStatus status="conflict"
      content={{ mode: 'COMPANION', text: 'Grade-book SQL' }} remoteView={null}
      onRetry={vi.fn()} onUseRemote={vi.fn()} onOverwrite={vi.fn()} onClear={vi.fn()} />);
    expect(markup).not.toContain('Tải bản mới');
    expect(markup).toContain('Lưu nội dung này lên bản mới');
  });

  it('prevents deep links to a different task or conversation from autosaving over an unrelated saved draft before local edit', () => {
    expect(isDeepLinkWorkspaceDraftDetached({
      loaded: true, targetId: 'task-B', draftTargetId: 'task-A', hasLocalEdit: false,
    })).toBe(true);
    expect(isDeepLinkWorkspaceDraftDetached({
      loaded: true, targetId: 'task-B', draftTargetId: 'task-A', hasLocalEdit: true,
    })).toBe(false);
    expect(isDeepLinkWorkspaceDraftDetached({
      loaded: true, targetId: 'task-A', draftTargetId: 'task-A', hasLocalEdit: false,
    })).toBe(false);
    expect(isDeepLinkWorkspaceDraftDetached({
      loaded: true, targetId: 'task-B', draftTargetId: undefined, hasSavedDraft: true, hasLocalEdit: false,
    })).toBe(true);
    expect(isDeepLinkWorkspaceDraftDetached({
      loaded: true, targetId: 'task-B', draftTargetId: undefined, hasSavedDraft: false, hasLocalEdit: false,
    })).toBe(false);

    const operatorSource = readFileSync(new URL('./use-operator-workflow.ts', import.meta.url), 'utf8');
    const companionSource = readFileSync(new URL('./use-companion-session.ts', import.meta.url), 'utf8');
    expect(operatorSource).toContain('isDeepLinkWorkspaceDraftDetached');
    expect(companionSource).toContain('isDeepLinkWorkspaceDraftDetached');
  });

  it('marks workspace draft as locally edited when selecting a quick prompt', () => {
    const sessionSource = readFileSync(new URL('./use-companion-session.ts', import.meta.url), 'utf8');
    const workspaceSource = readFileSync(new URL('./agent-workspace.tsx', import.meta.url), 'utf8');
    expect(sessionSource).toContain('setDraft: (value: string) => { workspaceDraft.markEdited(); setDraft(value); }');
    expect(workspaceSource).toContain('onQuickPrompt=');
    expect(workspaceSource).toContain('composerRef.current?.focus()');
  });
});
