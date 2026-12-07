import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ResearchViewV1 } from '@lms/types';
import {
  FloatingResearchIndicatorCard,
  isIndicatorRouteHidden,
  isLearnerRole,
  selectFloatingResearchTask,
} from './floating-research-indicator';

function makeTask(overrides: Partial<ResearchViewV1> = {}): ResearchViewV1 {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    requestId: '22222222-2222-4222-8222-222222222222',
    conversationId: null,
    status: 'COLLECTING',
    phase: 'COLLECTING',
    revision: 2,
    workflowEpoch: 1,
    handoffStatus: 'NONE',
    handoffRevision: 0,
    goal: 'So sánh PostgreSQL 16 UNION ALL và subquery ORDER BY',
    language: 'vi',
    inputSnapshot: {
      researchMode: 'TECH_DECISION',
      seeds: [],
    },
    canCancel: true,
    stale: false,
    limitations: [],
    progress: {
      completedSteps: 2,
      totalSteps: 5,
      verifiedSources: 3,
      verifiedSections: 1,
    },
    result: null,
    handoff: null,
    acceptedAt: '2026-11-26T10:00:00.000Z',
    updatedAt: '2026-11-26T10:01:00.000Z',
    deadlineAt: '2026-11-26T10:05:00.000Z',
    ...overrides,
  };
}

const FORBIDDEN_TECHNICAL_COPY = [
  'Groq',
  'Vibi',
  'DeepSeek',
  'Gemini',
  'token',
  'quota',
  'WAIT_CAPACITY',
  'COLLECTING',
  'Agent 2',
  'Agent 1',
];

describe('WP2 FloatingResearchIndicator', () => {
  it('renders active floating indicator with animation cue, Vietnamese phase, source count, and zero internal technical jargon', () => {
    const activeTask = makeTask();
    const html = renderToStaticMarkup(
      <FloatingResearchIndicatorCard
        task={activeTask}
        downloadingPdf={false}
        downloadError={null}
        onOpenTask={vi.fn()}
        onDownloadPdf={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(html).toContain('data-testid="floating-research-indicator"');
    expect(html).toContain('animate-ping');
    expect(html).toContain('motion-reduce:animate-none');
    expect(html).toContain('Đang nghiên cứu công nghệ');
    expect(html).toContain('Đang đọc nguồn chính thức &amp; Catalog');
    expect(html).toContain('3 nguồn xác minh');
    expect(html).toContain(activeTask.goal);
    for (const token of FORBIDDEN_TECHNICAL_COPY) {
      expect(html).not.toContain(token);
    }
  });

  it('renders COMPLETED card with "Xem báo cáo", "Tải PDF", and dismiss controls', () => {
    const completedTask = makeTask({
      status: 'COMPLETED',
      phase: 'TERMINAL',
      canCancel: false,
      result: {
        version: 1,
        status: 'COMPLETE',
        summary: 'PostgreSQL 16 hỗ trợ ORDER BY với dấu ngoặc trong UNION.',
        findings: [
          {
            findingId: 'f1',
            questionId: 'q1',
            claim: 'Cần dùng ngoặc đơn khi ORDER BY áp dụng trên từng nhánh UNION.',
            status: 'SUPPORTED',
            evidenceIds: ['ev1'],
            scopeOrVersion: '16',
          },
        ],
        sources: [
          {
            evidenceId: 'ev1',
            publisherKey: 'postgresql-docs',
            title: 'PostgreSQL SELECT UNION Docs',
            url: 'https://www.postgresql.org/docs/16/queries-union.html',
            retrievedAt: '2026-11-26T10:02:00.000Z',
            rightsRef: 'POSTGRESQL_LICENSE',
          },
        ],
        conflicts: [],
        limitations: [],
        asOf: '2026-11-26T10:02:00.000Z',
      },
    });

    const html = renderToStaticMarkup(
      <FloatingResearchIndicatorCard
        task={completedTask}
        downloadingPdf={false}
        downloadError={null}
        onOpenTask={vi.fn()}
        onDownloadPdf={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(html).toContain('Nghiên cứu công nghệ đã hoàn tất');
    expect(html).toContain('Xem báo cáo');
    expect(html).toContain('Tải PDF');
    expect(html).toContain('aria-label="Đóng thông báo nghiên cứu"');
    for (const token of FORBIDDEN_TECHNICAL_COPY) {
      expect(html).not.toContain(token);
    }
  });

  it('offers PDF for PARTIAL reportText tasks and hides PDF for INSUFFICIENT_EVIDENCE', () => {
    const partialReportTextTask = makeTask({
      status: 'PARTIAL',
      phase: 'TERMINAL',
      canCancel: false,
      result: {
        version: 1,
        status: 'PARTIAL',
        summary: 'Phân tích từ tài liệu Node.js.',
        reportText: '## Dữ kiện được trích dẫn\n\n- AsyncLocalStorage [1]',
        findings: [],
        sources: [
          {
            evidenceId: 'ev1',
            publisherKey: 'nodejs-docs',
            title: 'Node.js Async Context',
            url: 'https://nodejs.org/api/async_context.html',
            retrievedAt: '2026-12-02T10:00:00.000Z',
            rightsRef: 'NODEJS_MIT',
          },
        ],
        conflicts: [],
        limitations: [],
        asOf: '2026-12-02T10:00:00.000Z',
      },
    });
    const partialHtml = renderToStaticMarkup(
      <FloatingResearchIndicatorCard
        task={partialReportTextTask}
        downloadingPdf={false}
        downloadError={null}
        onOpenTask={vi.fn()}
        onDownloadPdf={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    expect(partialHtml).toContain('Tải PDF');

    const insufficientTask = makeTask({
      status: 'PARTIAL',
      phase: 'TERMINAL',
      canCancel: false,
      result: {
        ...partialReportTextTask.result!,
        status: 'INSUFFICIENT_EVIDENCE',
        sources: [],
      },
    });
    const insufficientHtml = renderToStaticMarkup(
      <FloatingResearchIndicatorCard
        task={insufficientTask}
        downloadingPdf={false}
        downloadError={null}
        onOpenTask={vi.fn()}
        onDownloadPdf={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    expect(insufficientHtml).not.toContain('Tải PDF');
  });

  it('hides duplicate workspace and auth indicators while allowing all authorized roles', () => {
    expect(isIndicatorRouteHidden('/research')).toBe(true);
    expect(isIndicatorRouteHidden('/research/history')).toBe(true);
    expect(isIndicatorRouteHidden('/ai')).toBe(true);
    // Admin shell routes suppress the student/research floating indicator and background polling (LNK-01).
    expect(isIndicatorRouteHidden('/admin')).toBe(true);
    expect(isIndicatorRouteHidden('/admin/users')).toBe(true);
    expect(isIndicatorRouteHidden('/instructor/courses')).toBe(false);
    expect(isIndicatorRouteHidden('/login')).toBe(true);
    expect(isIndicatorRouteHidden('/register')).toBe(true);
    expect(isIndicatorRouteHidden('/roadmaps')).toBe(false);
    expect(isIndicatorRouteHidden('/my-roadmaps/operator')).toBe(true);

    expect(isLearnerRole('STUDENT')).toBe(true);
    expect(isLearnerRole('learner')).toBe(true);
    expect(isLearnerRole('ADMIN')).toBe(true);
    expect(isLearnerRole('CREATOR')).toBe(true);
    expect(isLearnerRole('INSTRUCTOR')).toBe(true);
    expect(isLearnerRole('UNKNOWN')).toBe(false);
    expect(isLearnerRole(null)).toBe(false);
  });

  it('selectFloatingResearchTask restores active task even if an earlier terminal task was dismissed, and suppresses stale or dismissed terminal tasks', () => {
    const now = Date.parse('2026-11-26T12:00:00.000Z');
    const active = makeTask({ id: 'active-1', status: 'PLANNING', phase: 'PLANNING' });
    const recentDone = makeTask({
      id: 'done-1',
      status: 'COMPLETED',
      phase: 'TERMINAL',
      updatedAt: '2026-11-26T11:30:00.000Z',
    });
    const oldDone = makeTask({
      id: 'done-old',
      status: 'COMPLETED',
      phase: 'TERMINAL',
      updatedAt: '2026-11-25T10:00:00.000Z',
    });

    expect(selectFloatingResearchTask([recentDone, active], recentDone.id, undefined, now)?.id).toBe('active-1');
    expect(selectFloatingResearchTask([recentDone], recentDone.id, undefined, now)).toBeNull();
    expect(selectFloatingResearchTask([recentDone], undefined, undefined, now)?.id).toBe('done-1');
    expect(selectFloatingResearchTask([oldDone], undefined, undefined, now)).toBeNull();
    expect(selectFloatingResearchTask([oldDone], undefined, oldDone.id, now)?.id).toBe('done-old');
  });
});
