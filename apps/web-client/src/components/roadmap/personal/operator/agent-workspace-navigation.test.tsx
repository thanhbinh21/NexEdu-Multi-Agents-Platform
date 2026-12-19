import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { renderToStaticMarkup } from 'react-dom/server';
import { makeStore } from '@/lib/redux/store';
import { AgentWorkspace } from './agent-workspace';
import { AgentWorkspaceDraftStatus } from './agent-workspace-draft-status';
import { InlineAgentActivityCard } from './inline-agent-activity-card';
import { UnifiedWorkspaceHistory } from './unified-workspace-projections';
import { isDeepLinkWorkspaceDraftDetached } from './use-agent-workspace-draft';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/my-roadmaps/operator',
}));

describe('Agent unified workspace navigation and draft continuity', () => {
  it('makes similar conversation titles scannable and keeps the full title accessible', () => {
    const title = 'Hãy dùng Knowledge Analyst để phân tích và ôn tập HTTP cache';
    const history = {
      items: [{
        kind: 'CONVERSATION', id: 'conversation-a', conversationId: 'conversation-a',
        title, status: 'ACTIVE', activity: { state: 'IDLE' }, createdAt: '2026-12-19T06:35:00.000Z', activityAt: '2026-12-19T06:35:00.000Z',
      }],
      loading: false, error: false, nextCursor: null,
      refreshLoadedPages: vi.fn(), loadPage: vi.fn(),
    } as unknown as Parameters<typeof UnifiedWorkspaceHistory>[0]['history'];
    const markup = renderToStaticMarkup(<UnifiedWorkspaceHistory
      history={history} conversations={[]} currentConversationId="conversation-a" canDelete={false}
      onOpen={vi.fn()} onDelete={vi.fn()}
    />);

    expect(markup).toContain(`aria-label="${title}"`);
    expect(markup).toContain(`title="${title}"`);
    expect(markup).toContain('line-clamp-2');
    expect(markup).toContain('aria-current="page"');
  });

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
    expect(source).toContain('key={actorId ?? \'guest\'}');
    expect(source).not.toContain('navigation.mount');
  });

  it('hides prior-actor projections synchronously and fences late page results', () => {
    const source = readFileSync(new URL('./unified-workspace-projections.tsx', import.meta.url), 'utf8');
    expect(source).toContain('projectWorkspaceProjectionState(storedState, projectionOwner.current)');
    expect(source).toContain('commitWorkspaceProjectionState(previous, owner, projectionOwner.current, update)');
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
    expect(sessionSource).toContain('workspaceDraft.markEdited();');
    expect(sessionSource).toContain('setDraft(value);');
    expect(workspaceSource).toContain('onQuickPrompt=');
    expect(workspaceSource).toContain('composerRef.current?.focus()');
  });

  it('restores a session-local composer draft without waiting for the workspace draft API read', () => {
    const sessionSource = readFileSync(new URL('./use-companion-session.ts', import.meta.url), 'utf8');
    const browserRestore = sessionSource.indexOf('const restoreBrowserDraftFromSession =');
    const workspaceDraftRead = sessionSource.indexOf('const workspaceDraft = useAgentWorkspaceDraft(');
    expect(browserRestore).toBeGreaterThan(workspaceDraftRead);
    const browserRestoreBlock = sessionSource.slice(browserRestore, sessionSource.indexOf('const selectedPublicContextRefs =', browserRestore));
    expect(browserRestoreBlock).toContain('readBrowserCompanionDraftSnapshot(actorId, targetConversationId)');
    expect(browserRestoreBlock).toContain('pendingBrowserDraftRestore.current');
    expect(browserRestoreBlock).not.toContain('workspaceDraft.loaded');
  });

  it('keeps the finished analysis accessible when the quiz could not open', () => {
    const now = '2026-12-06T12:00:00.000Z';
    const html = renderToStaticMarkup(<InlineAgentActivityCard activity={{ overallStatus: 'FAILED', agents: [{
      taskId: '11111111-1111-4111-8111-111111111111', kind: 'KNOWLEDGE_ANALYST', status: 'COMPLETED',
      goal: 'So sánh rồi ôn tập', followUpPlanned: true, artifactId: '22222222-2222-4222-8222-222222222222',
      startedAt: now, updatedAt: now, completedAt: now,
    }] }} onOpenArtifact={vi.fn()} />);
    expect(html).toContain('Chưa mở được phiên ôn tập');
    expect(html).toContain('Xem kết quả phân tích');
    expect(html).not.toContain('sẽ tự động chuyển giao');
  });

  it('omits routine saving/saved draft status banners and renders inline Multi-Agent activity cleanly', () => {
    for (const routineStatus of ['loading', 'saving', 'saved', 'unsaved'] as const) {
      const html = renderToStaticMarkup(<AgentWorkspaceDraftStatus status={routineStatus}
        content={{ mode: 'COMPANION', text: 'Draft text' }} remoteView={null}
        onRetry={vi.fn()} onUseRemote={vi.fn()} onOverwrite={vi.fn()} onClear={vi.fn()} />);
      expect(html).toBe('');
      expect(html).not.toContain('Đã lưu bản nháp trong NexEdu');
      expect(html).not.toContain('Đang lưu bản nháp');
    }

    const now = '2026-12-06T12:00:00.000Z';
    const activityHtml = renderToStaticMarkup(
      <InlineAgentActivityCard
        activity={{
          overallStatus: 'COMPLETED',
          agents: [
            {
              taskId: '11111111-1111-4111-8111-111111111111',
              kind: 'KNOWLEDGE_ANALYST',
              status: 'COMPLETED',
              goal: 'Phân tích chuyên sâu SQL JOIN',
              artifactId: '22222222-2222-4222-8222-222222222222',
              artifactTitle: 'Tổng hợp SQL JOIN',
              artifactSummary: 'So sánh INNER JOIN và LEFT JOIN',
              startedAt: now,
              updatedAt: now,
              completedAt: now,
            },
            {
              taskId: '33333333-3333-4333-8333-333333333333',
              kind: 'STUDY_COACH',
              status: 'ACTIVE',
              goal: 'Ôn tập SQL JOIN',
              sessionId: '44444444-4444-4444-8444-444444444444',
              sessionStage: 'QUESTION',
              handoffFromTaskId: '11111111-1111-4111-8111-111111111111',
              startedAt: now,
              updatedAt: now,
              completedAt: now,
            },
          ],
        }}
        onOpenArtifact={vi.fn()}
        onOpenSession={vi.fn()}
      />,
    );
    expect(activityHtml).toContain('Hoạt động trong yêu cầu');
    expect(activityHtml).toContain('>Phân tích<');
    expect(activityHtml).toContain('lucide-file-search');
    expect(activityHtml).toContain('>Ôn tập<');
    expect(activityHtml).toContain('lucide-graduation-cap');
    expect(activityHtml).toContain('Đã dùng kết quả phân tích để ôn tập');
    expect(activityHtml).toContain('Xem kết quả phân tích');
    expect(activityHtml).toContain('Mở phiên ôn tập');
  });
});
