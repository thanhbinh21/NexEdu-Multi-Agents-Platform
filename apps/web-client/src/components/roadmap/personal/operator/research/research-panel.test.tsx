import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ResearchCapabilityViewV1, ResearchViewV1 } from '@lms/types';
import {
  buildStartResearchPayload,
  sanitizeConstraints,
  mergeResearchHistory,
} from '../use-deep-research';
import { ResearchForm } from './research-form';
import { ResearchProgress } from './research-progress';
import { formatTerminalReasonMessage, validateResearchFormDraft } from './research-labels';
import { buildBlueprintMarkdown, ResearchResultSummary } from './research-result-summary';

const SAMPLE_CAPABILITIES: ResearchCapabilityViewV1 = {
  primary: {
    available: true,
    profileVersion: 'research-hydrogen-primary-v1',
    termsVersion: 'research-hydrogen-20261126-v1',
    disclosure: 'Dữ liệu nghiên cứu được xử lý qua mô hình AI chính theo chính sách NexEdu.',
  },
  backup: {
    available: true,
    profileVersion: 'research-groq-qualified-backup-v1',
    termsVersion: 'research-groq-zdr-20261126-v1',
    disclosure: 'Khi mô hình chính không khả dụng, nội dung được phép chuyển tới mô hình dự phòng Groq theo chính sách zero data retention của NexEdu.',
  },
  limits: {
    maxGoalLength: 2_000,
    maxSeeds: 5,
    maxCustomFields: 8,
    hardDeadlineMs: 180_000,
  },
  approvedPublishers: [
    { publisherKey: 'postgresql-docs', label: 'PostgreSQL Docs', host: 'www.postgresql.org' },
    { publisherKey: 'owasp-cheatsheets', label: 'OWASP Cheat Sheet Series', host: 'cheatsheetseries.owasp.org' },
  ],
};

function makeSampleTask(overrides: Partial<ResearchViewV1> = {}): ResearchViewV1 {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    requestId: '22222222-2222-4222-8222-222222222222',
    conversationId: '33333333-3333-4333-8333-333333333333',
    status: 'COMPLETED',
    phase: 'TERMINAL',
    revision: 2,
    workflowEpoch: 1,
    handoffStatus: 'JOINED',
    handoffRevision: 1,
    goal: 'Xây dựng ứng dụng đặt lịch phòng khám bằng Next.js và PostgreSQL',
    language: 'vi',
    inputSnapshot: {
      researchMode: 'APP_BLUEPRINT',
      constraints: {
        appType: 'Web App',
        teamSize: '2 dev',
        customFields: [{ label: 'Triển khai', value: 'Docker Compose' }],
      },
      seeds: ['https://www.postgresql.org/docs/16/'],
    },
    canCancel: false,
    stale: false,
    limitations: [],
    result: {
      version: 1,
      status: 'COMPLETE',
      summary: 'Khuyến nghị sử dụng Next.js kết hợp PostgreSQL 16 để đảm bảo tính toàn vẹn lịch hẹn.',
      reportMeta: {
        researchMode: 'APP_BLUEPRINT',
        generatedAt: '2026-11-22T10:00:00.000Z',
        customConstraintsApplied: [{ label: 'Triển khai', value: 'Docker Compose' }],
      },
      methodologySummary: {
        approach: 'Tổng hợp tài liệu kỹ thuật chính thức và Catalog NexEdu.',
        publishersQueried: ['postgresql-docs', 'owasp-cheatsheets'],
        sourceCount: 2,
        adaptiveFollowUpUsed: true,
      },
      blueprint: {
        researchMode: 'APP_BLUEPRINT',
        projectFrame: {
          appGoal: 'Đặt lịch phòng khám',
          functionalRequirements: ['Đặt lịch', 'Quản lý bác sĩ'],
          nonFunctionalPriorities: ['Bảo mật OWASP'],
          assumptionsAndConstraints: ['Ngân sách 0đ'],
        },
        architectureOverview: {
          patternName: 'Modular Monolith',
          patternRationale: 'Phù hợp đội ngũ nhỏ, dễ bảo trì.',
          componentFlow: ['Web Client', 'API Gateway', 'PostgreSQL'],
        },
        stackRecommendations: [
          {
            layer: 'FRONTEND',
            recommendedChoice: 'Next.js 16',
            recommendedVersionOrTier: 'App Router',
            alternativeChoice: 'Remix',
            fitRationale: 'Hỗ trợ SSR tốt.',
            tradeoffs: 'Cần quản lý cache cẩn thận.',
            evidenceIds: ['ev-1'],
          },
        ],
        databaseAndDataModel: {
          storageStrategy: 'PostgreSQL 16 với ràng buộc khóa ngoại.',
          keyEntitiesOrPatterns: ['Appointment', 'Doctor'],
          backupAndIntegrity: 'Sao lưu hằng ngày bằng pg_dump.',
          evidenceIds: ['ev-1'],
        },
        deliveryAndOps: {
          deploymentAndScaling: 'Docker Compose trên VPS.',
          securityAndTestingBaseline: 'Áp dụng OWASP ASVS mức 1.',
          conditionalCostEstimate: '0đ với gói miễn phí.',
        },
        mvpRoadmap: {
          inScopeMvp: ['Đặt lịch cơ bản'],
          deferredPostMvp: ['Thanh toán trực tuyến'],
          milestones: ['Tuần 1-2: Thiết kế DB'],
          technicalRisks: ['Xung đột lịch hẹn đồng thời'],
        },
        skillLinks: [
          {
            skillName: 'PostgreSQL Indexing',
            priority: 'CORE',
            whyNeeded: 'Tối ưu truy vấn lịch hẹn.',
            catalogStatus: 'SUPPORTED',
            roadmapOrItemTitle: 'Lộ trình PostgreSQL',
            evidenceId: 'ev-2',
          },
        ],
      },
      comparisonMatrix: [
        {
          optionName: 'PostgreSQL 16',
          criteria: [
            { criterion: 'Toàn vẹn dữ liệu', assessment: 'ACID đầy đủ', rating: 'STRONG' },
          ],
          bestFor: 'Hệ thống đặt lịch cần transaction chặt chẽ.',
          limitations: 'Cần cấu hình connection pool.',
          evidenceIds: ['ev-1'],
        },
      ],
      findings: [
        {
          findingId: 'f-1',
          questionId: 'q-1',
          claim: 'PostgreSQL 16 hỗ trợ exclusion constraint chống trùng lịch.',
          status: 'SUPPORTED',
          evidenceIds: ['ev-1'],
          scopeOrVersion: 'PostgreSQL 16',
        },
      ],
      sources: [
        {
          evidenceId: 'ev-1',
          publisherKey: 'postgresql-docs',
          title: 'PostgreSQL 16 Documentation',
          url: 'https://www.postgresql.org/docs/16/',
          retrievedAt: '2026-11-22T10:00:00.000Z',
          publishedAtOrVersion: '16',
          rightsRef: 'postgresql-license-public',
        },
        {
          evidenceId: 'ev-2',
          publisherKey: 'nexedu-catalog',
          title: 'Lộ trình PostgreSQL NexEdu',
          url: '/roadmaps/postgresql',
          retrievedAt: '2026-11-22T10:00:00.000Z',
          rightsRef: 'nexedu-catalog-public',
        },
      ],
      conflicts: [],
      limitations: [],
      nextCheck: 'Kiểm thử tải cho truy vấn đặt lịch.',
      asOf: '2026-11-22T10:00:00.000Z',
    },
    handoff: null,
    acceptedAt: '2026-11-22T09:59:00.000Z',
    updatedAt: '2026-11-22T10:00:00.000Z',
    deadlineAt: '2026-11-22T10:02:00.000Z',
    ...overrides,
  };
}

const FORBIDDEN_INTERNAL_TOKENS = [
  'Agent 2',
  'Agent 1',
  'G4',
  'G5',
  'APP_BLUEPRINT',
  'TECH_DECISION',
  'PROJECT_TO_SKILL',
  'FRONTEND',
  'EXTERNAL_ONLY',
  'SUPPORTED',
  'PREVIEW',
  'rightsRef',
  'postgresql-license-public',
  'nexedu-catalog-public',
  'ev-1',
  'ev-2',
];

describe('Research Advisor WP-F3 & WP-F4', () => {
  it('preserves loaded history while accepting newer revisions from polling', () => {
    const older = makeSampleTask({ id: 'older', revision: 2, acceptedAt: '2026-11-20T00:00:00Z' });
    const newer = makeSampleTask({ id: 'newer', revision: 3, status: 'COMPLETED', acceptedAt: '2026-11-29T00:00:00Z' });
    const rows = mergeResearchHistory([older, { ...newer, revision: 1, status: 'PLANNING' }], [newer]);
    expect(rows.map((row) => row.id)).toEqual(['newer', 'older']);
    expect(rows[0]!.status).toBe('COMPLETED');
    expect(mergeResearchHistory(rows, [{ ...newer, revision: 1, status: 'PLANNING' }])[0]!.status).toBe('COMPLETED');
  });
  it.each([false, true])('explains uncertain execution without encouraging duplicates, expired=%s', (expired) => {
    const task = makeSampleTask({ status: expired ? 'EXPIRED' : 'PLANNING', phase: expired ? 'TERMINAL' : 'PLANNING',
      executionState: expired ? 'TERMINAL' : 'RECOVERING', reason: 'PROVIDER_OUTCOME_UNCERTAIN', canCancel: !expired });
    const html = renderToStaticMarkup(<ResearchProgress task={task} isRunning={!expired} cancelling={false} onCancel={vi.fn()} onRetryWithConfig={vi.fn()} />);
    expect(html).toContain('Cần xác minh kết quả');
    expect(html).toContain('không gửi lại yêu cầu');
    expect(html).not.toContain('animate-spin');
    expect(html).not.toContain('Thử lại');
  });
  it('offers one natural research input and keeps additional context without choosing a mode', () => {
    const html = renderToStaticMarkup(<ResearchForm capabilities={SAMPLE_CAPABILITIES} capabilitiesLoading={false}
      capabilitiesError={null} onReloadCapabilities={vi.fn()} submitting={false} disabledByActiveTask={false}
      prefillDraft={null} onStart={vi.fn()} />);
    expect(html).not.toContain('aria-label="Chế độ nghiên cứu"');
    expect(html).toContain('Bối cảnh / Yêu cầu thêm');
    expect(html).toContain('Tùy chọn');
    expect(html).toContain('aria-controls="research-options"');
    const built = buildStartResearchPayload({ requestId: '11111111-1111-4111-8111-111111111111', capabilities: SAMPLE_CAPABILITIES,
      params: { goal: 'So sánh và thiết kế ứng dụng', additionalContext: 'Nhóm hai người', seeds: [], language: 'vi', consentAccepted: true } });
    expect(built.ok && built.payload.additionalContext).toBe('Nhóm hai người');
    expect(built.ok && built.payload.researchMode).toBeUndefined();
  });

  it('shows model-only provenance in both the report and Markdown export', () => {
    const task = makeSampleTask();
    task.result!.reportMeta = { researchMode: 'GENERAL_RESEARCH', generatedAt: task.result!.asOf, provenanceMode: 'MODEL_ONLY_ADVISORY' };
    task.result!.sources = [];
    const md = buildBlueprintMarkdown(task);
    const html = renderToStaticMarkup(<ResearchResultSummary task={task} copied={false} onCopy={vi.fn()} />);
    expect(md).toMatch(/chưa (?:được )?đối chiếu (?:với )?tài liệu nguồn ngoài/);
    expect(html).toMatch(/chưa (?:được )?đối chiếu (?:với )?tài liệu nguồn ngoài/);
    expect(html).toContain('Tải Markdown');
  });
  it('buildBlueprintMarkdown and ResearchResultSummary omit raw enums, internal jargon, and raw evidence/rights IDs', () => {
    const task = makeSampleTask();
    const md = buildBlueprintMarkdown(task);
    const html = renderToStaticMarkup(
      <ResearchResultSummary
        task={task}
        capabilities={SAMPLE_CAPABILITIES}
        copied={false}
        onCopy={vi.fn()}
        onAskFollowUp={vi.fn()}
        onDownloadPdf={vi.fn()}
      />,
    );

    for (const token of FORBIDDEN_INTERNAL_TOKENS) {
      expect(md).not.toContain(token);
      expect(html).not.toContain(token);
    }

    expect(md).toContain('[1]');
    expect(md).toContain('[2]');
    expect(md).toContain('Tài liệu PostgreSQL');
    expect(html).not.toContain('Tải báo cáo PDF');
    expect(html).toContain('Sao chép Markdown');
    expect(html).toContain('Hỏi tiếp trong hội thoại');
    expect(html).toContain('PostgreSQL 16 với ràng buộc khóa ngoại.');
    expect(html).toContain('ACID đầy đủ');
  });

  it('sanitizeConstraints preserves customFields and buildStartResearchPayload fails closed without capabilities', () => {
    const cleaned = sanitizeConstraints({
      appType: '  Web App  ',
      teamSize: '   ',
      customFields: [
        { label: '  Ngôn ngữ  ', value: '  TypeScript  ' },
        { label: '   ', value: 'ignored' },
      ],
    });
    expect(cleaned).toEqual({
      appType: 'Web App',
      customFields: [{ label: 'Ngôn ngữ', value: 'TypeScript' }],
    });

    const missingCaps = buildStartResearchPayload({
      requestId: '44444444-4444-4444-8444-444444444444',
      capabilities: null,
      params: {
        goal: 'Xây dựng API quản lý đơn hàng',
        seeds: [],
        language: 'vi',
        consentAccepted: true,
      },
    });
    expect(missingCaps.ok).toBe(false);

    const unavailableCaps = buildStartResearchPayload({
      requestId: '44444444-4444-4444-8444-444444444444',
      capabilities: {
        ...SAMPLE_CAPABILITIES,
        primary: { ...SAMPLE_CAPABILITIES.primary, available: false },
        backup: { available: false, profileVersion: null, termsVersion: null, disclosure: null },
      },
      params: {
        goal: 'Xây dựng API quản lý đơn hàng',
        seeds: [],
        language: 'vi',
        consentAccepted: true,
      },
    });
    expect(unavailableCaps.ok).toBe(false);

    // Primary cooling down while backup/adaptive routing is eligible -> start succeeds!
    const backupReadyCaps = buildStartResearchPayload({
      requestId: '44444444-4444-4444-8444-444444444444',
      capabilities: {
        ...SAMPLE_CAPABILITIES,
        primary: { ...SAMPLE_CAPABILITIES.primary, available: false },
        availabilityState: 'READY',
      },
      params: {
        goal: 'Xây dựng API quản lý đơn hàng',
        seeds: [],
        language: 'vi',
        consentAccepted: true,
        backupConsentAccepted: true,
      },
    });
    expect(backupReadyCaps.ok).toBe(true);

    const withBackup = buildStartResearchPayload({
      requestId: '44444444-4444-4444-8444-444444444444',
      capabilities: SAMPLE_CAPABILITIES,
      params: {
        goal: 'Xây dựng API quản lý đơn hàng',
        seeds: ['https://www.postgresql.org/docs/16/'],
        language: 'vi',
        researchMode: 'APP_BLUEPRINT',
        constraints: {
          customFields: [{ label: 'Nền tảng', value: 'Web' }],
        },
        consentAccepted: true,
        backupConsentAccepted: true,
      },
    });
    expect(withBackup.ok).toBe(true);
    if (withBackup.ok) {
      expect(withBackup.payload.consent).toEqual({
        termsVersion: SAMPLE_CAPABILITIES.primary.termsVersion,
        profileVersion: SAMPLE_CAPABILITIES.primary.profileVersion,
        accepted: true,
      });
      expect(withBackup.payload.backupConsent).toEqual({
        termsVersion: SAMPLE_CAPABILITIES.backup.termsVersion,
        profileVersion: SAMPLE_CAPABILITIES.backup.profileVersion,
        accepted: true,
      });
      expect(withBackup.payload.constraints?.customFields).toEqual([
        { label: 'Nền tảng', value: 'Web' },
      ]);
    }
  });

  it('validateResearchFormDraft enforces 0-8 customFields, 0-5 https:// seeds, and rejects invalid inputs', () => {
    const valid = validateResearchFormDraft({
      goal: 'So sánh PostgreSQL 16 và 17 cho hệ thống học tập',
      customFields: Array.from({ length: 8 }, (_, i) => ({
        label: `Tiêu chí ${i + 1}`,
        value: `Giá trị ${i + 1}`,
      })),
      seeds: Array.from({ length: 5 }, (_, i) => `https://www.postgresql.org/docs/${13 + i}/`),
      consentAccepted: true,
    });
    expect(valid.valid).toBe(true);

    const invalidUrl = validateResearchFormDraft({
      goal: 'So sánh PostgreSQL 16 và 17',
      customFields: [],
      seeds: ['http://www.postgresql.org/docs/16/'],
      consentAccepted: true,
    });
    expect(invalidUrl.valid).toBe(false);
    expect(invalidUrl.seedErrors[0]).toBeTruthy();

    const tooManySeeds = validateResearchFormDraft({
      goal: 'So sánh PostgreSQL 16 và 17',
      customFields: [],
      seeds: Array.from({ length: 6 }, (_, i) => `https://www.postgresql.org/docs/${i}/`),
      consentAccepted: true,
    });
    expect(tooManySeeds.valid).toBe(false);

    const tooManyFields = validateResearchFormDraft({
      goal: 'So sánh PostgreSQL 16 và 17',
      customFields: Array.from({ length: 9 }, (_, i) => ({
        label: `F${i}`,
        value: `V${i}`,
      })),
      seeds: [],
      consentAccepted: true,
    });
    expect(tooManyFields.valid).toBe(false);

    const duplicateField = validateResearchFormDraft({
      goal: 'So sánh PostgreSQL 16 và 17',
      customFields: [
        { label: 'Ngôn ngữ', value: 'TypeScript' },
        { label: 'ngôn ngữ', value: 'Python' },
      ],
      seeds: [],
      consentAccepted: true,
    });
    expect(duplicateField.valid).toBe(false);
    expect(duplicateField.customFieldErrors[1]).toBeTruthy();
  });

  it('report and natural form use product language without internal jargon', () => {
    const html = renderToStaticMarkup(<>
      <ResearchForm capabilities={SAMPLE_CAPABILITIES} capabilitiesLoading={false} capabilitiesError={null}
        onReloadCapabilities={vi.fn()} submitting={false} disabledByActiveTask={false} prefillDraft={null} onStart={vi.fn()} />
      <ResearchResultSummary task={makeSampleTask()} capabilities={SAMPLE_CAPABILITIES} copied={false} onCopy={vi.fn()} />
    </>);
    expect(html).toContain('Bạn muốn nghiên cứu điều gì?');
    expect(html).toContain('PostgreSQL');
    expect(html).not.toContain('Agent 2');
    expect(html).not.toContain('Agent 1');
  });

  it('renders compact capacity waiting without technical progress counts and retains cancellation', () => {
    const waitingTask = makeSampleTask({
      status: 'SYNTHESIZING',
      phase: 'SYNTHESIZING',
      executionState: 'WAIT_CAPACITY',
      nextCheckAt: '2026-11-26T10:15:00.000Z',
      progress: {
        completedSteps: 3,
        totalSteps: 5,
        verifiedSources: 4,
        verifiedSections: 2,
      },
      canCancel: true,
      handoffStatus: 'PENDING',
      result: null,
    });
    const html = renderToStaticMarkup(
      <ResearchProgress task={waitingTask} isRunning cancelling={false} onCancel={vi.fn()} />,
    );

    expect(html).toContain('Đang chờ để tiếp tục nghiên cứu');
    expect(html).not.toContain('3/5 bước');
    expect(html).not.toContain('4 nguồn');
    expect(html).not.toContain('Tiến trình nghiên cứu');
    expect(html).toContain('Dừng nghiên cứu');
    expect(html).not.toContain('tạm thời chưa sẵn sàng');
    expect(html).not.toContain('WAIT_CAPACITY');
    expect(html).not.toContain('Groq');
  });

  it.each([
    ['PLANNING', 'Chuẩn bị câu hỏi'],
    ['COLLECTING', 'Đọc tài liệu'],
    ['VERIFYING', 'Đọc tài liệu'],
    ['SYNTHESIZING', 'Viết kết quả'],
  ] as const)('uses the actual %s activity without duplicated request text', (phase, activity) => {
    const task = makeSampleTask({ phase, status: phase, result: null, canCancel: true });
    const html = renderToStaticMarkup(<ResearchProgress task={task} isRunning cancelling={false} onCancel={vi.fn()} />);
    expect(html).toContain(activity);
    expect(html).not.toContain(task.goal);
  });

  it('shows the phase timeline and source count from the task without inventing progress', () => {
    const task = makeSampleTask({
      status: 'COLLECTING',
      phase: 'COLLECTING',
      progress: { completedSteps: 2, totalSteps: 4, verifiedSources: 3, verifiedSections: 0 },
    });
    const html = renderToStaticMarkup(<ResearchProgress task={task} isRunning cancelling={false} onCancel={vi.fn()} />);

    for (const label of ['Đang chờ', 'Chuẩn bị câu hỏi', 'Đọc tài liệu', 'Viết kết quả']) expect(html).toContain(label);
    expect(html).toContain('3 tài liệu đã đọc');
    expect(html).toContain('aria-current="step"');
    expect(html).not.toContain('50%');
    expect(html).not.toContain('ETA');
  });

  it('labels a useful partial result clearly without a system error banner', () => {
    const task = makeSampleTask({ status: 'PARTIAL', reason: 'PARTIAL_EVIDENCE' });
    const html = renderToStaticMarkup(<ResearchProgress task={task} isRunning={false} cancelling={false} onCancel={vi.fn()} />);
    expect(html).toContain('Kết quả một phần');
    expect(html).not.toContain('role="alert"');
  });

  it('lets terminal task status win over stale running and phase presentation', () => {
    const task = makeSampleTask({ status: 'PARTIAL', phase: 'PLANNING', canCancel: false });
    const html = renderToStaticMarkup(<ResearchProgress task={task} isRunning cancelling={false} onCancel={vi.fn()} />);
    expect(html).toContain('Kết quả một phần');
    expect(html).not.toContain('Đang phân tích yêu cầu');
    expect(html).not.toContain('animate-spin');
  });

  it('keeps a real execution failure actionable even when a draft result exists', () => {
    const task = makeSampleTask({ status: 'FAILED', reason: 'PROVIDER_TEMPORARILY_UNAVAILABLE' });
    const html = renderToStaticMarkup(<ResearchProgress task={task} isRunning={false} cancelling={false} onCancel={vi.fn()} onRetryWithConfig={vi.fn()} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('Thử lại');
  });

  it('does not describe a rejected research output as a provider outage', () => {
    const task = makeSampleTask({ status: 'FAILED', reason: 'RESEARCH_OUTPUT_INVALID' });
    expect(formatTerminalReasonMessage(task)).toBe('Chưa thể tạo báo cáo nghiên cứu hoàn chỉnh. Bạn có thể thử lại hoặc điều chỉnh yêu cầu.');
  });
});
