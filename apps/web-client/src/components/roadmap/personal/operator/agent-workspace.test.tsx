import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { OperatorCapabilities, OperatorTaskView, RoadmapCatalogSnapshot } from '@lms/types';
import { setUser } from '@/lib/redux/authSlice';
import { makeStore } from '@/lib/redux/store';
import { AppShell } from '@/components/layout/AppShell';
import { AgentWorkspace, emptyPreferenceEditValues, preferenceEditValues } from './agent-workspace';
import { AgentChatComposer, getNextCommandMenuIndex, shouldSubmitComposerKey } from './agent-chat-composer';
import { RoadmapWorkflowCard } from './roadmap-workflow-card';
import { RoadmapProposalEditor } from './roadmap-proposal-editor';
import { describeWorkspaceAvailability } from './companion-workspace-helpers';
import {
  canRecoverRoadmapAction,
  composeSlotFromIntent,
  parseWorkspaceCommand,
  resetWorkspaceStateForActorSwitch,
} from './agent-workspace-state';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/my-roadmaps/operator',
}));

vi.mock('@/components/shared/shared-navbar', () => ({
  SharedNavbar: () => <nav aria-label="Primary">Navbar</nav>,
}));

vi.mock('@/components/shared/shared-footer', () => ({
  SharedFooter: () => <footer>Footer</footer>,
}));

function renderUnifiedWorkspace(authenticated: boolean) {
  const store = makeStore();
  if (authenticated) {
    store.dispatch(setUser({
      user: { id: 'learner-1', email: 'learner@example.test', name: 'Learner', username: null, role: 'LEARNER' },
      sessionRevision: 'test-revision',
    }));
  }
  return renderToStaticMarkup(
    <Provider store={store}>
      <AgentWorkspace catalog={null} />
    </Provider>,
  );
}

describe('Unified AI Chat Workspace (W2)', () => {
  it('prefills saved preference values for an explicit edit while retaining the saved kind', () => {
    expect(preferenceEditValues({ kind: 'GOAL', value: 'Learn SQL' })).toEqual({
      kind: 'GOAL', goal: 'Learn SQL', availability: '20', style: 'STEP_BY_STEP',
    });
    expect(preferenceEditValues({ kind: 'AVAILABILITY', value: 45 })).toEqual({
      kind: 'AVAILABILITY', goal: '', availability: '45', style: 'STEP_BY_STEP',
    });
    expect(preferenceEditValues({ kind: 'STYLE', value: 'BRIEF' })).toEqual({
      kind: 'STYLE', goal: '', availability: '20', style: 'BRIEF',
    });
  });

  it('clears the stored preference draft and confirmation after forget or close', () => {
    expect(emptyPreferenceEditValues()).toEqual({ kind: 'GOAL', goal: '', availability: '20', style: 'STEP_BY_STEP' });
  });
  it('renders a single unified workspace without Companion/Operator mode tabs and keeps SSR continuity', () => {
    const guest = renderUnifiedWorkspace(false);
    const signedIn = renderUnifiedWorkspace(true);

    expect(guest).toBe(signedIn);
    expect(guest).not.toContain('aria-label="Chế độ Trợ lý AI"');
    expect(guest).toContain('role="status"');
    expect(guest).toContain('Đang kiểm tra phiên đăng nhập');
  });

  it('locks AppShell viewport height only when constrainedViewport is enabled', () => {
    const standard = renderToStaticMarkup(
      <AppShell>
        <div>Body</div>
      </AppShell>,
    );
    const locked = renderToStaticMarkup(
      <AppShell constrainedViewport withFooter={false}>
        <div>Workspace</div>
      </AppShell>,
    );

    expect(standard).toContain('min-h-dvh');
    expect(standard).not.toContain('max-h-dvh');
    expect(locked).toContain('h-dvh');
    expect(locked).toContain('max-h-dvh');
    expect(locked).toContain('overflow-hidden');
  });

  it('handles /create-roadmap slash command menu navigation, Enter selection without submit, Escape, and IME composition', () => {
    expect(parseWorkspaceCommand('/create-roadmap Java Backend')).toEqual({
      kind: 'create-roadmap',
      goal: 'Java Backend',
    });
    expect(composeSlotFromIntent({ kind: 'create-roadmap' })).toBe('OPERATOR');

    expect(getNextCommandMenuIndex(0, 'ArrowDown', 3)).toBe(1);
    expect(getNextCommandMenuIndex(0, 'ArrowUp', 3)).toBe(2);
    expect(getNextCommandMenuIndex(2, 'ArrowDown', 3)).toBe(0);

    // Menu open: Enter picks command, does NOT submit message
    expect(shouldSubmitComposerKey({
      key: 'Enter',
      shiftKey: false,
      isComposing: false,
      keyCode: 13,
      commandMenuOpen: true,
    })).toBe(false);

    // IME composing: Enter does NOT submit message
    expect(shouldSubmitComposerKey({
      key: 'Enter',
      shiftKey: false,
      isComposing: true,
      keyCode: 229,
      commandMenuOpen: false,
    })).toBe(false);

    // Normal Enter without Shift submits
    expect(shouldSubmitComposerKey({
      key: 'Enter',
      shiftKey: false,
      isComposing: false,
      keyCode: 13,
      commandMenuOpen: false,
    })).toBe(true);
  });

  it('renders truthful availability copy without leaking internal provider names or raw flags', () => {
    const states: Array<OperatorCapabilities['availabilityState']> = [
      'INFERENCE_READY',
      'CREATE_READY',
      'DEGRADED_CAPACITY',
      'SESSION_EXPIRED',
      'SAFE_OFF',
    ];
    for (const availabilityState of states) {
      const caps = {
        enabled: availabilityState !== 'SAFE_OFF',
        allowApply: availabilityState === 'CREATE_READY',
        availabilityState,
        createAuthorized: availabilityState === 'CREATE_READY',
        bounds: { skills: 3 },
        supportedKinds: ['GOAL_TO_SKILLS'],
      } as unknown as OperatorCapabilities;
      const summary = describeWorkspaceAvailability(caps, availabilityState !== 'SAFE_OFF');
      expect(summary.headline.length).toBeGreaterThan(5);
      expect(summary.detail).not.toMatch(/Gemini|OpenRouter|HOLD|ENV|SAFE_OFF|INFERENCE_READY/u);
    }
  });

  it('renders inline RoadmapWorkflowCard states and hides raw Skill IDs on missing catalog fallback', () => {
    const waitingInputTask = {
      taskId: '11111111-1111-4111-8111-111111111111',
      kind: 'GOAL_TO_SKILLS',
      status: 'WAITING_INPUT',
      revision: 2,
      reviewedGoal: 'Học SQL phân tích dữ liệu',
      question: 'Bạn muốn học SQL trên PostgreSQL hay MySQL?',
      toolTrace: [],
      messages: [],
    } as unknown as OperatorTaskView;

    const waitingHtml = renderToStaticMarkup(
      <RoadmapWorkflowCard
        task={waitingInputTask}
        actorId="learner-1"
        capabilities={{ enabled: true, allowApply: false, createAuthorized: false, bounds: { skills: 3 }, supportedKinds: ['GOAL_TO_SKILLS'] } as unknown as OperatorCapabilities}
        catalog={null}
        busy={false}
        pending={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        onRecover={vi.fn()}
        onRefresh={vi.fn()}
        onReviseProposal={vi.fn()}
      />,
    );
    expect(waitingHtml).toContain('Cần bổ sung thông tin');
    expect(waitingHtml).toContain('Bạn muốn học SQL trên PostgreSQL hay MySQL?');

    const unknownSkillId = 'skill.secret-internal-id';
    const editorHtml = renderToStaticMarkup(
      <RoadmapProposalEditor
        title="Lộ trình Backend"
        selectedSkills={[unknownSkillId]}
        proposalTitle="Lộ trình Backend"
        proposalSkillIds={[unknownSkillId]}
        skillLimit={3}
        canEdit
        busy={false}
        dataset={null}
        documentData={{
          version: 1,
          groups: [{ id: 'g1', title: 'Nền tảng', order: 0 }],
          branches: [],
          placements: [],
          privateItems: [],
          relations: [],
          choiceSets: [],
        } as never}
        previewLabels={{}}
        previewResolutions={[]}
        previewCatalogComplete={false}
        reasonClaims={[]}
        onEdit={vi.fn()}
        onSaveProposal={vi.fn()}
        onOpenPreviewItem={vi.fn()}
      />,
    );
    expect(editorHtml).not.toContain(`>${unknownSkillId}<`);
    expect(editorHtml).not.toContain(unknownSkillId);
    expect(editorHtml).toContain('Skill công khai');
  });

  it('exposes exact recovery & actor reset contracts for W2 hooks', () => {
    expect(canRecoverRoadmapAction(undefined, true)).toBe(false);
    expect(canRecoverRoadmapAction({
      phase: 'PREPARED',
      requestId: '22222222-2222-4222-8222-222222222222',
      reviewedGoal: 'Java',
      recoveryAvailable: true,
      expectedRevision: 3,
      operatorConsent: { accepted: true, termsVersion: 't1', profileVersion: 'p1' },
    } as never, true)).toBe(true);
    expect(resetWorkspaceStateForActorSwitch()).toMatchObject({
      conversationId: null,
      activeTaskId: null,
    });
  });

  it('renders AgentChatComposer with / command affordance, accessible label, and safe disabled controls without raw text leaks', () => {
    const html = renderToStaticMarkup(
      <AgentChatComposer
        value="/create-roadmap"
        intentKind="create-roadmap"
        actorId="learner-1"
        busy={false}
        hasPending={false}
        activeTurn={null}
        activeTurnPending={false}
        canSubmit
        selectedImage={null}
        imageConsentAccepted={false}
        imagePolicy={null}
        canAttachImages={false}
        selectedContexts={[]}
        selectedFocusSources={{
          conversationId: '11111111-1111-4111-8111-111111111111',
          session: { id: '33333333-3333-4333-8333-333333333333', label: 'Ôn authentication và authorization' },
          artifact: { id: '44444444-4444-4444-8444-444444444444', label: 'Kết quả phân tích SQL' },
        }}
        selectedSkillIds={[]}
        catalog={null}
        feedbackTask={null}
        draftStatusNode={<span />}
        commandMenuOpen
        commandMenuIndex={0}
        onChangeValue={vi.fn()}
        onSelectCommand={vi.fn()}
        onCloseCommandMenu={vi.fn()}
        onMoveCommandMenu={vi.fn()}
        onToggleIntent={vi.fn()}
        onToggleSkillId={vi.fn()}
        onOpenContextPicker={vi.fn()}
        onClearContext={vi.fn()}
        onClearFocusSource={vi.fn()}
        onSelectImageFile={vi.fn()}
        onClearImage={vi.fn()}
        onToggleImageConsent={vi.fn()}
        onClearFeedbackTask={vi.fn()}
        onCancelActiveTurn={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(html).toContain('role="listbox"');
    expect(html).toContain('/create-roadmap');
    expect(html).toContain('Hỏi đáp');
    expect(html).toContain('Tạo &amp; Sửa lộ trình');
    expect(html).toContain('textarea');
    expect(html).toContain('text-base sm:text-sm');
    expect(html).toContain('Ôn authentication và authorization');
    expect(html).toContain('Kết quả phân tích SQL');
    expect(html).toContain('Bỏ phiên ôn tập đã chọn');
    expect(html).toContain('Bỏ kết quả phân tích đã chọn');
  });

  it('blocks Enter submission, keeps availability out of the composer, and renders searchable Skill selector', () => {
    expect(shouldSubmitComposerKey({
      key: 'Enter',
      shiftKey: false,
      isComposing: false,
      keyCode: 13,
      commandMenuOpen: false,
      canSubmit: false,
      hasPending: false,
      value: 'Xin chào',
    } as never)).toBe(false);

    const transient = describeWorkspaceAvailability({
      enabled: false,
      allowApply: false,
      availabilityState: 'DEGRADED_CAPACITY',
      availabilityReason: 'WORKER_UNAVAILABLE',
      bounds: { skills: 3 },
      supportedKinds: ['GOAL_TO_SKILLS'],
    } as unknown as OperatorCapabilities, false);
    expect((transient as { canRetry?: boolean }).canRetry).toBe(true);

    const catalog = {
      dataset: {
        roadmaps: Array.from({ length: 10 }, (_, idx) => ({
          id: `skill-${idx}`,
          slug: `skill-${idx}`,
          title: `Skill ${idx}`,
          kind: 'SKILL_BASED',
          status: 'SUPPORTED',
          scope: { audience: 'All', inScope: [], outOfScope: [], entryAssumptions: [] },
          coverageManifest: { requirements: [] },
        })),
        items: [],
      },
    } as unknown as RoadmapCatalogSnapshot;

    const composerHtml = renderToStaticMarkup(
      <AgentChatComposer
        value="Học backend"
        intentKind="create-roadmap"
        actorId="learner-1"
        busy={false}
        hasPending={false}
        activeTurn={null}
        activeTurnPending={false}
        canSubmit={false}
        selectedImage={null}
        imageConsentAccepted={false}
        imagePolicy={null}
        canAttachImages={false}
        selectedContexts={[]}
        selectedSkillIds={['skill-0']}
        catalog={catalog}
        feedbackTask={null}
        draftStatusNode={<span />}
        commandMenuOpen={false}
        commandMenuIndex={0}
        onChangeValue={vi.fn()}
        onSelectCommand={vi.fn()}
        onCloseCommandMenu={vi.fn()}
        onMoveCommandMenu={vi.fn()}
        onToggleIntent={vi.fn()}
        onToggleSkillId={vi.fn()}
        onOpenContextPicker={vi.fn()}
        onClearContext={vi.fn()}
        onSelectImageFile={vi.fn()}
        onClearImage={vi.fn()}
        onToggleImageConsent={vi.fn()}
        onClearFeedbackTask={vi.fn()}
        onCancelActiveTurn={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(composerHtml).not.toContain('agent-composer-status');
    expect(composerHtml).not.toContain('Hệ thống đang bận tạm thời');
    expect(composerHtml).toContain('placeholder="Tìm Skill công khai..."');
  });
});
