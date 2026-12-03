import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  researchViewV1Schema,
  type CompanionTurnPresentationV1,
  type ResearchDelegationViewV1,
  type ResearchViewV1,
} from '@lms/types';
import {
  AI_WORKSPACE_THEME_LABELS,
  AI_WORKSPACE_THEME_STORAGE_KEY,
  AiWorkspaceThemeProvider,
} from './ai-workspace-theme';
import {
  computeIncomingTaskDiff,
  getNextResearchPollDelay,
  isEligibleResearchActorRole,
  mergeDelegationMonotonic,
  mergeTaskMonotonic,
  pruneExpiredDelegationTasks,
  shouldPollResearchTask,
  synthesizeTaskFromDelegation,
} from './research-activity-provider';
import { ResearchDelegationCard, isDelegationProposalExpired } from './research-delegation-card';
import { ResearchCompletionMessage } from './research-completion-message';
import { isIndicatorRouteHidden } from './floating-research-indicator';

const CONV_A = '11111111-1111-4111-8111-111111111111';
const TURN_1 = '22222222-2222-4222-8222-222222222222';
const DEL_1 = '33333333-3333-4333-8333-333333333333';
const TASK_1 = '44444444-4444-4444-8444-444444444444';

function makeTask(overrides: Partial<ResearchViewV1> = {}): ResearchViewV1 {
  return {
    id: TASK_1,
    requestId: '55555555-5555-4555-8555-555555555555',
    conversationId: CONV_A,
    status: 'COLLECTING',
    phase: 'COLLECTING',
    revision: 2,
    workflowEpoch: 1,
    handoffStatus: 'PENDING',
    handoffRevision: 0,
    goal: 'Nghiên cứu kiến trúc backend cho nền tảng học TOEIC',
    language: 'vi',
    inputSnapshot: { researchMode: 'APP_BLUEPRINT', seeds: [] },
    canCancel: true,
    stale: false,
    limitations: [],
    progress: {
      completedSteps: 2,
      totalSteps: 5,
      verifiedSources: 4,
      verifiedSections: 1,
    },
    result: null,
    handoff: null,
    acceptedAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:01:00.000Z',
    deadlineAt: '2026-12-01T10:30:00.000Z',
    ...overrides,
  };
}

function makeDelegation(overrides: Partial<ResearchDelegationViewV1> = {}): ResearchDelegationViewV1 {
  return {
    id: DEL_1,
    conversationId: CONV_A,
    originTurnId: TURN_1,
    capability: 'research.advisor',
    capabilityVersion: 1,
    proposalRevision: 1,
    revision: 1,
    state: 'PROPOSED',
    proposalHash: 'a'.repeat(64),
    packetHash: 'b'.repeat(64),
    brief: {
      goal: 'Nghiên cứu kiến trúc backend cho nền tảng học TOEIC',
      deliverable: 'TECH_RESEARCH_REPORT',
      language: 'vi',
      focusQuestions: ['Nên chọn NestJS hay FastAPI?', 'Cấu trúc lưu trữ đề thi TOEIC?'],
      constraints: [{ text: 'Ngân sách Free-tier cho nhóm 2 người', basis: 'USER_PROVIDED' }],
      selectedContext: [
        {
          id: 'ctx-1',
          type: 'PUBLIC_ROADMAP',
          title: 'Backend Developer Roadmap',
          revisionOrFingerprint: 'rev-1',
          fetchedAt: '2026-12-01T09:59:00.000Z',
          rightsRef: 'NEXEDU_PUBLIC_CATALOG',
          exportClass: 'PUBLIC_CATALOG',
          sourceLocator: '/roadmaps/backend',
          excerpt: 'Tổng quan lộ trình học REST API và PostgreSQL.',
        },
      ],
      omissions: [{ category: 'PRIVATE_CONTEXT', reason: 'Không gửi dữ liệu cá nhân chưa được chọn.' }],
    },
    consentPreview: {
      purpose: 'research-text',
      profileVersion: 'deepseek-v4-flash-v1',
      termsVersion: 'research-terms-v1',
      disclosure: 'Dữ liệu phạm vi nghiên cứu sẽ được gửi sang dịch vụ AI để đối chiếu tài liệu chính thức.',
      payloadRetentionDays: 7,
      metadataRetentionDays: 30,
    },
    researchTaskId: null,
    taskSummary: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    expiresAt: '2026-12-01T10:30:00.000Z',
    payloadExpiresAt: '2026-12-08T10:00:00.000Z',
    payloadExpired: false,
    ...overrides,
  };
}

function makeTaskSummary(
  overrides: Partial<NonNullable<ResearchDelegationViewV1['taskSummary']>> = {},
): NonNullable<ResearchDelegationViewV1['taskSummary']> {
  return {
    id: TASK_1,
    conversationId: CONV_A,
    originTurnId: TURN_1,
    displayTitle: 'NghiÃªn cá»©u cÃ´ng nghá»‡',
    delegationId: DEL_1,
    revision: 1,
    workflowEpoch: 1,
    status: 'QUEUED',
    executionState: 'ACTIVE',
    displayState: 'QUEUED',
    deliveryState: 'PENDING',
    payloadExpiresAt: '2026-12-08T10:00:00.000Z',
    reportAvailable: false,
    acceptedAt: '2026-12-01T10:01:00.000Z',
    updatedAt: '2026-12-01T10:01:00.000Z',
    canCancel: true,
    safeMessageCode: 'RESEARCH_QUEUED',
    ...overrides,
  };
}

describe('WP6 Multi-Agent Collaboration UI & Scoped Theme', () => {
  it('merges task and delegation revisions monotonically so stale A->B->A responses never regress state', () => {
    const newer = makeTask({ status: 'VERIFYING', phase: 'VERIFYING', revision: 4 });
    const stale = makeTask({ status: 'PLANNING', phase: 'PLANNING', revision: 2 });
    expect(mergeTaskMonotonic(newer, stale).revision).toBe(4);
    expect(mergeTaskMonotonic(newer, stale).status).toBe('VERIFYING');

    const joined = makeTask({
      status: 'COMPLETED',
      phase: 'TERMINAL',
      revision: 4,
      handoffStatus: 'JOINED',
      handoffRevision: 1,
    });
    expect(mergeTaskMonotonic(newer, joined).handoffStatus).toBe('JOINED');

    const delNew = makeDelegation({ state: 'ACCEPTED', revision: 2, researchTaskId: TASK_1 });
    const delStale = makeDelegation({ state: 'PROPOSED', revision: 1 });
    expect(mergeDelegationMonotonic(delNew, delStale).state).toBe('ACCEPTED');
    expect(mergeDelegationMonotonic(delNew, delStale).revision).toBe(2);
  });

  it('keeps the newest nested ResearchTask summary when delegation revisions are equal', () => {
    const current = makeDelegation({
      state: 'ACCEPTED',
      revision: 2,
      taskSummary: makeTaskSummary({ revision: 5, updatedAt: '2026-12-01T10:05:00.000Z', status: 'VERIFYING' }),
    });
    const stale = makeDelegation({
      state: 'ACCEPTED',
      revision: 2,
      taskSummary: makeTaskSummary({ revision: 3, updatedAt: '2026-12-01T10:03:00.000Z', status: 'COLLECTING' }),
    });

    expect(mergeDelegationMonotonic(current, stale).taskSummary).toMatchObject({ revision: 5, status: 'VERIFYING' });
  });

  it('keeps delegation payload expiration monotonic and redacts cached ResearchTask content', () => {
    const expired = makeDelegation({
      payloadExpired: true,
      brief: null,
      consentPreview: null,
      taskSummary: makeTaskSummary(),
    });
    const staleFresh = makeDelegation({
      taskSummary: makeTaskSummary({ displayTitle: 'Private research goal', reportAvailable: true }),
    });

    expect(mergeDelegationMonotonic(expired, staleFresh)).toMatchObject({
      payloadExpired: true,
      brief: null,
      consentPreview: null,
      taskSummary: { displayTitle: 'Nghiên cứu công nghệ', reportAvailable: false },
    });
  });

  it('removes expired delegation tasks from the shared activity cache', () => {
    const task = makeTask({ goal: 'Private cached research goal' });
    const unrelatedTask = makeTask({ id: '66666666-6666-4666-8666-666666666666' });
    const cached = new Map([[task.id, task], [unrelatedTask.id, unrelatedTask]]);
    const expiredDelegation = makeDelegation({
      payloadExpired: true,
      researchTaskId: task.id,
      taskSummary: makeTaskSummary({ id: task.id }),
    });

    const pruned = pruneExpiredDelegationTasks(cached, [expiredDelegation]);

    expect(pruned.taskIds.has(task.id)).toBe(true);
    expect(pruned.tasks.has(task.id)).toBe(false);
    expect(pruned.tasks.get(unrelatedTask.id)).toBe(unrelatedTask);
  });

  it('does not render a cached ResearchTask after its delegation payload expires', () => {
    const privateGoal = 'Private goal from an expired research report';
    const expiredDelegation = makeDelegation({
      state: 'ACCEPTED',
      researchTaskId: TASK_1,
      payloadExpired: true,
      brief: null,
      consentPreview: null,
      taskSummary: makeTaskSummary(),
    });
    const html = renderToStaticMarkup(
      <ResearchDelegationCard
        conversationId={CONV_A}
        delegation={expiredDelegation}
        task={makeTask({ goal: privateGoal })}
      />,
    );

    expect(html).not.toContain(privateGoal);
    expect(html).toContain('Kết quả nghiên cứu đã hết thời gian lưu trữ');
  });

  it('enforces eligible actor role gating and single visible activity surface on AI workspaces', () => {
    expect(isEligibleResearchActorRole('STUDENT')).toBe(true);
    expect(isEligibleResearchActorRole('ADMIN')).toBe(true);
    expect(isEligibleResearchActorRole(null)).toBe(false);
    expect(isEligibleResearchActorRole('GUEST')).toBe(false);

    // §14.4: hide floating indicator on Copilot and Research workspaces
    expect(isIndicatorRouteHidden('/my-roadmaps/operator')).toBe(true);
    expect(isIndicatorRouteHidden('/my-roadmaps/operator/detail')).toBe(true);
    expect(isIndicatorRouteHidden('/research')).toBe(true);
    expect(isIndicatorRouteHidden('/roadmaps')).toBe(false);
  });

  it('renders ResearchDelegationCard PROPOSED consent preview with unselected checkbox, disabled Accept, disclosure, and zero leaked internals', () => {
    const delegation = makeDelegation();
    const html = renderToStaticMarkup(
      <AiWorkspaceThemeProvider>
        <ResearchDelegationCard conversationId={CONV_A} delegation={delegation} />
      </AiWorkspaceThemeProvider>,
    );

    expect(html).toContain(`data-testid="research-delegation-card-${DEL_1}"`);
    expect(html).toContain('data-state="PROPOSED"');
    expect(html).toContain('Nghiên cứu kiến trúc backend cho nền tảng học TOEIC');
    expect(html).toContain('Lưu nội dung báo cáo 7 ngày');
    expect(html).not.toContain('Chính sách research-terms-v1');
    expect(html).not.toContain('research-terms-v1');
    expect(html).not.toContain('termsVersion');
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain('checked=""');
    expect(html).toContain('disabled=""');
    expect(html).toContain('Đồng ý nghiên cứu');
    expect(html).toContain('Bỏ qua');
    expect(html).not.toContain('DeepSeek');
    expect(html).not.toContain('Groq');
  });

  it('renders ResearchDelegationCard active WAIT_CAPACITY, CHECKING_OUTCOME, and DECLINED states accurately', () => {
    const waitingHtml = renderToStaticMarkup(
      <ResearchDelegationCard
        conversationId={CONV_A}
        delegation={makeDelegation({ state: 'ACCEPTED', researchTaskId: TASK_1 })}
        task={makeTask({ status: 'QUEUED', phase: 'QUEUED', executionState: 'WAIT_CAPACITY' })}
        onOpenActivity={vi.fn()}
        onRequestCancelTask={vi.fn()}
      />,
    );
    expect(waitingHtml).toContain('Nghiên cứu đang chờ đến lượt. Bạn có thể tiếp tục trò chuyện.');
    expect(waitingHtml).toContain('Dừng');
    expect(waitingHtml).toContain('Xem hoạt động');

    const checkingHtml = renderToStaticMarkup(
      <ResearchDelegationCard
        conversationId={CONV_A}
        delegation={makeDelegation({ state: 'ACCEPTED', researchTaskId: TASK_1 })}
        task={makeTask({ status: 'COLLECTING', displayState: 'CHECKING_OUTCOME' })}
        onRequestCancelTask={vi.fn()}
      />,
    );
    expect(checkingHtml).toContain('Đang kiểm tra trạng thái nghiên cứu. Bạn có thể tiếp tục trò chuyện.');
    // No cancel/auto-retry button during CHECKING_OUTCOME (§14.2)
    expect(checkingHtml).not.toContain('>Dừng<');

    const declinedHtml = renderToStaticMarkup(
      <ResearchDelegationCard
        conversationId={CONV_A}
        delegation={makeDelegation({ state: 'DECLINED' })}
      />,
    );
    expect(declinedHtml).toContain('Chưa bắt đầu nghiên cứu');
  });

  it('keeps UC1 completion concise and directs detailed report content to the report', () => {
    const artifact = {
      version: 1 as const,
      taskId: TASK_1,
      workflowEpoch: 1,
      representation: { kind: 'TEXT_REPORT' as const, contentVersion: 1 as const, reportTextHash: 'c'.repeat(64) },
      resultHash: 'd'.repeat(64),
      resultSchema: 'ResearchResultV1' as const,
      createdAt: '2026-12-01T10:05:00.000Z',
      payloadExpiresAt: '2026-12-08T10:05:00.000Z',
    };
    const presentation: Extract<CompanionTurnPresentationV1, { kind: 'RESEARCH_RESULT' }> = {
      kind: 'RESEARCH_RESULT',
      originTurnId: TURN_1,
      delegationId: DEL_1,
      status: 'PARTIAL',
      artifact,
      knowledgePacket: {
        version: 1,
        purpose: 'UC1_COMPLETION',
        artifact,
        content: {
          kind: 'TEXT_REPORT',
          summaryText: 'NestJS kết hợp PostgreSQL phù hợp MVP TOEIC [2].',
          excerpts: [
            {
              excerptId: 'excerpt-1',
              startUtf16: 0,
              endUtf16: 48,
              text: 'NestJS kết hợp PostgreSQL phù hợp MVP TOEIC [2].',
              citationNumbers: [2],
            },
          ],
          omittedContent: true,
        },
        sources: [
          {
            number: 2,
            source: {
              evidenceId: 'ev-2',
              publisherKey: 'nestjs-docs',
              title: 'NestJS Official Docs',
              url: 'https://docs.nestjs.com/',
              retrievedAt: '2026-12-01T10:04:00.000Z',
              rightsRef: 'mit',
            },
            contentHash: 'e'.repeat(64),
            rightsExpiry: null,
            stale: false,
          },
        ],
        provenanceMode: 'MODEL_ONLY_ADVISORY',
        limitations: ['Chưa đo tải âm thanh thời gian thực.'],
        asOf: '2026-12-01T10:04:00.000Z',
      },
    };

    const html = renderToStaticMarkup(
      <ResearchCompletionMessage presentation={presentation} onJumpToOrigin={vi.fn()} />,
    );

    expect(html).toContain(`data-testid="research-completion-message-${TASK_1}"`);
    expect(html).not.toContain('data-representation=');
    expect(html).toContain('Kết quả một phần');
    expect(html).toContain('Mở báo cáo');
    expect(html).toContain('Lưu ý: Nội dung này là tư vấn từ kiến thức mô hình; các nguồn bên dưới chưa xác nhận trực tiếp các nhận định.');
    expect(html).not.toContain('NestJS kết hợp PostgreSQL phù hợp MVP TOEIC');
    expect(html).not.toContain('NestJS Official Docs');
    expect(html).not.toContain('Chưa đo tải âm thanh thời gian thực.');
    expect(html).toContain(`href="/research?task=${TASK_1}"`);
    expect(html).toContain('Mở báo cáo');
    expect(html).toContain('Tới yêu cầu ban đầu');
    // Strictly NO UC3 report-to-chat button and NO text-profile PDF export (§14.2)
    expect(html).not.toContain('Tải PDF');
    expect(html).not.toContain('dùng báo cáo để hỏi');

    // Expired projection renders safe unavailable notice without fabricating content
    const expiredHtml = renderToStaticMarkup(
      <ResearchCompletionMessage
        presentation={{
          kind: 'RESEARCH_RESULT_EXPIRED',
          originTurnId: TURN_1,
          delegationId: DEL_1,
          taskId: TASK_1,
          status: 'COMPLETED',
        }}
        onJumpToOrigin={vi.fn()}
      />,
    );
    expect(expiredHtml).toContain('Nội dung báo cáo không còn khả dụng');
    expect(expiredHtml).toContain('Tới yêu cầu ban đầu');
  });

  it('defines scoped AI workspace theme key and localized light/dark/system labels without touching global CSS dark mode', () => {
    expect(AI_WORKSPACE_THEME_STORAGE_KEY).toBe('nexedu:ai-workspace:theme');
    expect(AI_WORKSPACE_THEME_LABELS).toEqual({
      light: 'Sáng',
      dark: 'Tối',
      system: 'Hệ thống',
    });
  });

  it('U1: computes incoming task diffs synchronously without React updater side-effects and deduplicates announcements', () => {
    const initial = makeTask({ status: 'COLLECTING', revision: 2, handoffStatus: 'PENDING', handoffRevision: 0 });
    const prevMap = new Map<string, ResearchViewV1>([[initial.id, initial]]);
    const announced = new Set<string>();

    const completedPending = makeTask({
      status: 'COMPLETED',
      phase: 'TERMINAL',
      revision: 3,
      handoffStatus: 'PENDING',
      handoffRevision: 0,
    });

    const first = computeIncomingTaskDiff(prevMap, [completedPending], announced);
    expect(first.changed).toBe(true);
    expect([...first.conversationsToNotify]).toEqual([CONV_A]);
    expect(first.nextAnnouncement).toContain('đã hoàn tất');
    expect(first.nextMap.get(initial.id)?.status).toBe('COMPLETED');

    // Re-applying same revision produces no duplicate announcement or listener churn
    const duplicate = computeIncomingTaskDiff(first.nextMap, [completedPending], announced);
    expect(duplicate.changed).toBe(false);
    expect(duplicate.conversationsToNotify.size).toBe(0);
    expect(duplicate.nextAnnouncement).toBeNull();

    // Handoff transition PENDING -> JOINED triggers conversation listener + joined announcement
    const joined = makeTask({
      status: 'COMPLETED',
      phase: 'TERMINAL',
      revision: 3,
      handoffStatus: 'JOINED',
      handoffRevision: 1,
    });
    const second = computeIncomingTaskDiff(first.nextMap, [joined], announced);
    expect(second.changed).toBe(true);
    expect([...second.conversationsToNotify]).toEqual([CONV_A]);
    expect(second.nextAnnouncement).toContain('sẵn sàng trong hội thoại');
  });

  it('U1: preserves every new status announcement in a batched task refresh', () => {
    const first = makeTask({ id: TASK_1, goal: 'First research', status: 'COLLECTING', revision: 2 });
    const second = makeTask({
      id: '66666666-6666-4666-8666-666666666666',
      goal: 'Second research',
      status: 'COLLECTING',
      revision: 5,
    });
    const completedFirst = makeTask({ ...first, status: 'COMPLETED', phase: 'TERMINAL', revision: 3 });
    const partialSecond = makeTask({ ...second, status: 'PARTIAL', phase: 'TERMINAL', revision: 6 });

    const result = computeIncomingTaskDiff(
      new Map([[first.id, first], [second.id, second]]),
      [completedFirst, partialSecond],
      new Set(),
    );

    expect(result.nextAnnouncement).toContain('First research');
    expect(result.nextAnnouncement).toContain('Second research');
  });

  it('U2: keeps shared polling active while COMPLETED or PARTIAL tasks still have handoffStatus PENDING', () => {
    expect(shouldPollResearchTask(makeTask({ status: 'QUEUED', handoffStatus: 'NONE' }))).toBe(true);
    expect(shouldPollResearchTask(makeTask({ status: 'COLLECTING', handoffStatus: 'PENDING' }))).toBe(true);
    expect(shouldPollResearchTask(makeTask({ status: 'COMPLETED', handoffStatus: 'PENDING' }))).toBe(true);
    expect(shouldPollResearchTask(makeTask({ status: 'PARTIAL', handoffStatus: 'PENDING' }))).toBe(true);

    expect(shouldPollResearchTask(makeTask({ status: 'COMPLETED', handoffStatus: 'JOINED' }))).toBe(false);
    expect(shouldPollResearchTask(makeTask({ status: 'COMPLETED', handoffStatus: 'NONE' }))).toBe(false);
    expect(shouldPollResearchTask(makeTask({ status: 'COMPLETED', handoffStatus: 'REJECTED' }))).toBe(false);
    expect(shouldPollResearchTask(makeTask({ status: 'PARTIAL', handoffStatus: 'REJECTED' }))).toBe(false);
    expect(shouldPollResearchTask(makeTask({ status: 'CANCELLED', handoffStatus: 'PENDING' }))).toBe(false);
    expect(shouldPollResearchTask(makeTask({ status: 'EXPIRED', handoffStatus: 'PENDING' }))).toBe(false);
    expect(shouldPollResearchTask(makeTask({ status: 'FAILED', handoffStatus: 'PENDING' }))).toBe(false);
  });

  it('U2: stops polling after the task payload retention window expires', () => {
    const now = Date.parse('2026-12-02T10:00:00.000Z');
    expect(shouldPollResearchTask(
      makeTask({ status: 'COMPLETED', handoffStatus: 'PENDING', payloadExpiresAt: '2026-12-02T10:00:00.001Z' }),
      now,
    )).toBe(true);
    expect(shouldPollResearchTask(
      makeTask({ status: 'COMPLETED', handoffStatus: 'PENDING', payloadExpiresAt: '2026-12-02T10:00:00.000Z' }),
      now,
    )).toBe(false);
  });

  it('U2: wakes at cached task expiry and does not keep polling after reevaluation', () => {
    const now = Date.parse('2026-12-02T10:00:00.000Z');
    const cached = makeTask({
      status: 'COMPLETED',
      handoffStatus: 'PENDING',
      payloadExpiresAt: '2026-12-02T10:00:00.050Z',
    });

    expect(getNextResearchPollDelay([cached], 2_000, now)).toBe(50);
    expect(getNextResearchPollDelay([cached], 2_000, now + 50)).toBeNull();
  });

  it('U3: renders accessible loading skeleton and Vietnamese retry banner instead of null while delegation hydrates or fails', () => {
    const loadingHtml = renderToStaticMarkup(
      <ResearchDelegationCard
        conversationId={CONV_A}
        delegationId={DEL_1}
        delegation={null}
        loading
      />,
    );
    expect(loadingHtml).toContain('data-testid="research-delegation-loading"');
    expect(loadingHtml).toContain('role="status"');
    expect(loadingHtml).toContain('Đang tải đề xuất nghiên cứu');

    const errorHtml = renderToStaticMarkup(
      <ResearchDelegationCard
        conversationId={CONV_A}
        delegationId={DEL_1}
        delegation={null}
        loadError="DeepSeek returned 503 from internal-gateway"
      />,
    );
    expect(errorHtml).toContain('data-testid="research-delegation-error"');
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Không thể tải thông tin đề xuất nghiên cứu. Vui lòng thử lại.');
    expect(errorHtml).toContain('Thử lại');
    expect(errorHtml).not.toContain('DeepSeek');
    expect(errorHtml).not.toContain('internal-gateway');
  });

  it('U6: synthesizes a schema-valid cancelable task stub from ResearchDelegationViewV1 on accept', () => {
    const acceptedDel = makeDelegation({
      state: 'ACCEPTED',
      revision: 2,
      researchTaskId: TASK_1,
      taskSummary: {
        id: TASK_1,
        conversationId: CONV_A,
        originTurnId: TURN_1,
        displayTitle: 'Nghiên cứu kiến trúc backend cho nền tảng học TOEIC',
        delegationId: DEL_1,
        revision: 1,
        workflowEpoch: 1,
        status: 'QUEUED',
        executionState: 'ACTIVE',
        displayState: 'QUEUED',
        deliveryState: 'PENDING',
        payloadExpiresAt: '2026-12-08T10:00:00.000Z',
        reportAvailable: false,
        acceptedAt: '2026-12-01T10:01:00.000Z',
        updatedAt: '2026-12-01T10:01:00.000Z',
        canCancel: true,
        safeMessageCode: 'RESEARCH_QUEUED',
      },
    });
    const stub = synthesizeTaskFromDelegation(acceptedDel, '55555555-5555-4555-8555-555555555555');
    expect(stub).not.toBeNull();
    expect(researchViewV1Schema.safeParse(stub).success).toBe(true);
    expect(stub?.id).toBe(TASK_1);
    expect(stub?.status).toBe('QUEUED');
    expect(stub?.canCancel).toBe(true);
    expect(stub?.delegationId).toBe(DEL_1);
  });

  it('U6: disables submit and shows Vietnamese expired notice live when Date.parse(expiresAt) <= nowMs', () => {
    const delegation = makeDelegation({ state: 'PROPOSED', expiresAt: '2026-12-01T10:30:00.000Z' });
    expect(isDelegationProposalExpired(delegation, Date.parse('2026-12-01T10:29:59.000Z'))).toBe(false);
    expect(isDelegationProposalExpired(delegation, Date.parse('2026-12-01T10:30:00.000Z'))).toBe(true);

    const expiredHtml = renderToStaticMarkup(
      <ResearchDelegationCard
        conversationId={CONV_A}
        delegation={delegation}
        nowMs={Date.parse('2026-12-01T10:30:01.000Z')}
      />,
    );
    expect(expiredHtml).toContain('data-state="EXPIRED"');
    expect(expiredHtml).toContain('Đề xuất nghiên cứu đã hết hiệu lực');
    expect(expiredHtml).not.toContain('Đồng ý nghiên cứu');
  });
});
