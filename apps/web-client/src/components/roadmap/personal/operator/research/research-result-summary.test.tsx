import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ResearchResultV1, ResearchViewV1 } from '@lms/types';
import { buildBlueprintMarkdown, ResearchResultSummary } from './research-result-summary';

function makeTask(result: Partial<ResearchResultV1> = {}): ResearchViewV1 {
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
    goal: 'Chọn cơ sở dữ liệu cho lịch hẹn',
    language: 'vi',
    inputSnapshot: { language: 'vi', researchMode: 'GENERAL_RESEARCH' },
    canCancel: false,
    stale: false,
    limitations: [],
    result: {
      version: 1,
      status: 'PARTIAL',
      summary: 'PostgreSQL phù hợp với lịch hẹn cần giao dịch nhất quán.',
      reportMeta: {
        researchMode: 'GENERAL_RESEARCH',
        generatedAt: '2026-11-22T10:00:00.000Z',
        provenanceMode: 'PARTIAL_EVIDENCE',
      },
      findings: [{
        findingId: 'finding-1',
        questionId: 'database-choice',
        claim: 'PostgreSQL hỗ trợ ràng buộc dữ liệu cho lịch hẹn.',
        status: 'SUPPORTED',
        evidenceIds: ['source-used'],
        scopeOrVersion: 'Tài liệu PostgreSQL 16',
      }],
      sources: [
        {
          evidenceId: 'source-used',
          publisherKey: 'postgresql-docs',
          title: 'PostgreSQL 16 Documentation',
          url: 'https://www.postgresql.org/docs/16/',
          attribution: 'PostgreSQL Global Development Group',
          licenseUrl: 'https://www.postgresql.org/about/licence/',
          retrievedAt: '2026-11-22T10:00:00.000Z',
          rightsRef: 'internal-rights-id',
        },
        {
          evidenceId: 'source-not-cited',
          publisherKey: 'owasp-cheatsheets',
          title: 'OWASP Cheat Sheet Series',
          url: 'https://cheatsheetseries.owasp.org/',
          retrievedAt: '2026-11-22T10:00:00.000Z',
          rightsRef: 'another-internal-rights-id',
        },
      ],
      conflicts: [],
      limitations: ['Chưa có bằng chứng về tải đồng thời ở quy mô lớn.'],
      nextCheck: 'Đối chiếu thêm kế hoạch sao lưu theo tải dự kiến.',
      asOf: '2026-11-22T10:00:00.000Z',
      ...result,
    },
    handoff: null,
    acceptedAt: '2026-11-22T09:59:00.000Z',
    updatedAt: '2026-11-22T10:00:00.000Z',
    deadlineAt: '2026-11-22T10:02:00.000Z',
  };
}

describe('ResearchResultSummary report viewer', () => {
  it('renders the quality report text as the primary Web report with its backend references', () => {
    const task = makeTask();
    task.result!.reportText = '# TOEIC delivery plan\n\n## Goal\nBuild a phased MVP with clear scoring assumptions. [1]';
    task.result!.sources = [task.result!.sources[0]!];
    const html = renderToStaticMarkup(<ResearchResultSummary task={task} copied={false} onCopy={vi.fn()} onDownloadPdf={vi.fn()} />);
    expect(html).toContain('TOEIC delivery plan');
    expect(html).toContain('Build a phased MVP with clear scoring assumptions. [1]');
    expect(html).toContain('PostgreSQL 16 Documentation');
    expect(html).toContain('Tải báo cáo PDF');
    expect(html).not.toContain('Tài liệu tham khảo');
    expect(html.match(/PostgreSQL 16 Documentation/gu)).toHaveLength(1);
    expect(html).not.toContain('<table');
  });

  it('shows structural verification notice before decision for SSRC criterion-evidence-v2 reports', () => {
    const task = makeTask();
    task.result!.reportMeta = {
      ...task.result!.reportMeta!,
      finalizationVersion: 3,
      methodVersion: 'criterion-evidence-v2',
    };
    task.result!.reportText = '> **Lưu ý kiểm tra cấu trúc (SSRC — chưa xác minh ngữ nghĩa):** Kết quả này chỉ xác minh liên kết trích dẫn.\n\n## Kết luận kiểm tra cấu trúc\n\nĐề xuất **pg17**.';
    const html = renderToStaticMarkup(<ResearchResultSummary task={task} copied={false} onCopy={vi.fn()} onDownloadPdf={vi.fn()} />);
    expect(html).toContain('Kết quả kiểm tra cấu trúc (SSRC — chưa xác minh ngữ nghĩa)');
    expect(html).toContain('role="note"');
    expect(html.indexOf('role="note"')).toBeLessThan(html.indexOf('Kết luận kiểm tra cấu trúc'));
  });

  it('hides PDF download for INSUFFICIENT_EVIDENCE reportText results', () => {
    const task = makeTask({
      status: 'INSUFFICIENT_EVIDENCE',
      reportText: 'Chưa có phát hiện được xác thực để trình bày.',
      sources: [],
    });
    const html = renderToStaticMarkup(<ResearchResultSummary task={task} copied={false} onCopy={vi.fn()} onDownloadPdf={vi.fn()} />);
    expect(html).not.toContain('Tải báo cáo PDF');
  });

  it('shows the model-only caveat in the full text report and its Markdown copy', () => {
    const task = makeTask({
      status: 'PARTIAL',
      reportText: '# Kế hoạch triển khai\n\n## Kết luận\nBắt đầu bằng một MVP nhỏ.\n\n## So sánh\n\n## Khuyến nghị\nChạy thử với nhóm nhỏ.',
      reportMeta: {
        researchMode: 'GENERAL_RESEARCH',
        generatedAt: '2026-11-22T10:00:00.000Z',
        provenanceMode: 'MODEL_ONLY_ADVISORY',
        finalizationVersion: 2,
      },
      limitations: ['Chưa có kiểm thử tải thực tế.'],
      conflicts: ['Hai nguồn nêu khác nhau về phiên bản hỗ trợ.'],
    });
    task.reason = 'RESEARCH_OUTPUT_INVALID';
    const caveat = 'Tư vấn dựa trên kiến thức mô hình — chưa đối chiếu tài liệu nguồn ngoài.';
    const markdown = buildBlueprintMarkdown(task);
    const html = renderToStaticMarkup(<ResearchResultSummary task={task} copied={false} onCopy={vi.fn()} />);

    expect(markdown).toContain(caveat);
    expect(markdown).toContain('# Kế hoạch triển khai');
    expect(markdown).toContain('PostgreSQL 16 Documentation');
    expect(html).toContain(caveat);
    expect(html).toContain('Bắt đầu bằng một MVP nhỏ.');
    expect(html).toContain('Kết luận');
    expect(html).toContain('Khuyến nghị');
    expect(html).not.toContain('So sánh</h3>');
    expect(markdown).not.toContain('## So sánh');
    expect(html).not.toContain('RESEARCH_OUTPUT_INVALID');
    expect(html).not.toContain('evidenceRefs');
    expect(html).toContain('Chưa có kiểm thử tải thực tế.');
    expect(html).toContain('Hai nguồn nêu khác nhau về phiên bản hỗ trợ.');
    expect(html).not.toContain('Phân tích và đề xuất từ tài liệu đã xác minh');
  });

  it('localizes generated report dates and omits empty section headings', () => {
    const task = makeTask({
      status: 'PARTIAL',
      reportMeta: { researchMode: 'GENERAL_RESEARCH', generatedAt: '2026-11-22T10:00:00.000Z', disposition: 'REPORT' },
      findings: [], conflicts: [], limitations: [], summary: 'Có thể thử nghiệm theo từng bước.',
    });
    const markdown = buildBlueprintMarkdown(task);
    const html = renderToStaticMarkup(<ResearchResultSummary task={task} copied={false} onCopy={vi.fn()} />);

    expect(markdown).not.toContain(task.result!.asOf);
    expect(markdown).toContain('17:00');
    expect(markdown).not.toContain('## Phân tích phát hiện');
    expect(html).not.toContain(task.result!.asOf);
    expect(html).not.toContain('Phân tích phát hiện');
  });

  it('renders canonical report tables and all 24 references without exposing internal IDs', () => {
    const task = makeTask();
    const source = task.result!.sources[0]!;
    task.result!.sources = Array.from({ length: 24 }, (_, index) => ({ ...source, evidenceId: `internal-source-${index + 1}`, title: `Reference ${index + 1}` }));
    const assertionIds = task.result!.sources.map((_, index) => `internal-assertion-${index + 1}`);
    task.result!.reportDocument = { version: 1, language: 'vi', title: 'Kiến trúc MVP', summary: 'Cơ sở dữ liệu được đối chiếu theo tài liệu.',
      summaryAssertionIds: assertionIds, disposition: 'REPORT', assumptions: [], materialLimitations: [],
      assertions: task.result!.sources.map((item, index) => ({ kind: 'VERIFIED_FACT', assertionId: assertionIds[index]!, text: 'Thông tin PostgreSQL.', goalIds: ['database-choice'], scopeOrVersion: '16',
        evidenceAnchors: [{ evidenceId: item.evidenceId, locator: 'Transactions', quote: 'Transactions' }] })),
      sections: [{ sectionId: 'stack', title: 'Công nghệ đề xuất', goalIds: ['database-choice'], blocks: [{ kind: 'TABLE',
        headers: [{ text: 'Thành phần', assertionIds: [] }, { text: 'Công nghệ', assertionIds: [] }],
        rows: [[{ text: 'Dữ liệu', assertionIds: [assertionIds[0]!] }, { text: 'PostgreSQL', assertionIds: [assertionIds[0]!] }]] }] }],
    };
    const html = renderToStaticMarkup(<ResearchResultSummary task={task} copied={false} onCopy={vi.fn()} />);
    expect(html).toContain('Kiến trúc MVP');
    expect(html).toContain('<table');
    expect(html).toContain('Reference 24');
    expect(html).not.toContain('internal-source-');
    expect(html).not.toContain('internal-assertion-');
    expect(html).not.toContain('Tổng hợp nhanh');
  });
  it('gives the response a clear document title, reading surface and grouped content before its actions', () => {
    const html = renderToStaticMarkup(<ResearchResultSummary task={makeTask()} copied={false} onCopy={vi.fn()} />);
    expect(html).toContain('<h2');
    expect(html).toContain('Tổng hợp nhanh');
    expect(html).toContain('Kết quả tìm được');
    expect(html).toContain('Gợi ý tiếp theo');
    expect(html.indexOf('Tổng hợp nhanh')).toBeLessThan(html.indexOf('Tải Markdown'));
    expect(html).toContain('bg-card');
  });
  it('renders a concise quick response with source-linked claims and material caveats', () => {
    const html = renderToStaticMarkup(
      <ResearchResultSummary
        task={makeTask()}
        copied={false}
        onCopy={vi.fn()}
      />,
    );

    expect(html).not.toContain('Báo cáo nghiên cứu NexEdu');
    expect(html).not.toContain('Mục tiêu &amp; Phạm vi');
    expect(html).toContain('PostgreSQL phù hợp với lịch hẹn cần giao dịch nhất quán.');
    expect(html.match(/PostgreSQL phù hợp với lịch hẹn cần giao dịch nhất quán\./g)).toHaveLength(1);
    expect(html).toContain('Chưa có bằng chứng về tải đồng thời ở quy mô lớn.');
    expect(html).toContain('Đối chiếu thêm kế hoạch sao lưu theo tải dự kiến.');
    expect(html).toContain('[1]');
    expect(html).toContain('PostgreSQL 16 Documentation');
    expect(html).toContain('PostgreSQL Global Development Group');
    expect(html).toContain('https://www.postgresql.org/about/licence/');
    expect(html).not.toContain('[2]');
    expect(html).not.toContain('OWASP Cheat Sheet Series');
    expect(html).not.toContain('internal-rights-id');
    expect(html).not.toContain('source-not-cited');
    expect(html).not.toContain('Kết quả hoàn thành một phần');
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain('N/A');
    expect(html).not.toContain('Nguồn: —');
    expect(html).not.toContain('Tải báo cáo PDF');
  });

  it('qualifies model-only advice, keeps actions, and hides the thin PDF option', () => {
    const task = makeTask({
      status: 'PARTIAL',
      summary: 'Đây là gợi ý để bạn cân nhắc trước khi chọn.',
      reportMeta: {
        researchMode: 'GENERAL_RESEARCH',
        generatedAt: '2026-11-22T10:00:00.000Z',
        provenanceMode: 'MODEL_ONLY_ADVISORY',
      },
      findings: [{
        findingId: 'unverified-1',
        questionId: 'database-choice',
        provenance: 'MODEL_KNOWLEDGE_UNVERIFIED',
        claim: 'Cân nhắc phương án theo năng lực của nhóm.',
        status: 'INSUFFICIENT',
        evidenceIds: [],
        scopeOrVersion: 'Gợi ý cần kiểm tra thêm',
      }],
      sources: [],
      limitations: ['Chưa có nguồn để xác minh gợi ý này.'],
      nextCheck: 'Kiểm tra yêu cầu trong tài liệu chính thức trước khi quyết định.',
    });
    const html = renderToStaticMarkup(
      <ResearchResultSummary
        task={task}
        copied={false}
        preferredFormat="MARKDOWN"
        onCopy={vi.fn()}
        onDownloadPdf={vi.fn()}
        onAskFollowUp={vi.fn()}
      />,
    );

    expect(html.match(/chưa (?:được )?đối chiếu (?:với )?tài liệu nguồn ngoài/giu)).toHaveLength(1);
    expect(html).toContain('Cân nhắc phương án theo năng lực của nhóm.');
    expect(html.match(/Đây là gợi ý để bạn cân nhắc trước khi chọn\./g)).toHaveLength(1);
    expect(html).toContain('Kiểm tra yêu cầu trong tài liệu chính thức trước khi quyết định.');
    expect(html).toMatch(/chưa kiểm chứng/iu);
    expect(html).not.toContain('Đã xác minh');
    expect(html).not.toContain('Báo cáo nghiên cứu NexEdu');
    expect(html).not.toContain('Mục tiêu &amp; Phạm vi');
    expect(html).not.toContain('[1]');
    expect(html).not.toContain('Tài liệu tham khảo');
    expect(html).not.toContain('Tải báo cáo PDF');
    expect(html).toContain('Tải Markdown');
    expect(html).toContain('Sao chép Markdown');
    expect(html).toContain('Hỏi tiếp trong hội thoại');
  });

  it('offers PDF only for a substantive report', () => {
    const findings = Array.from({ length: 4 }, (_, index) => ({
      findingId: `finding-${index + 1}`,
      questionId: `question-${index + 1}`,
      claim: `Phân tích ${index + 1}: ${'cần kiểm tra tính nhất quán, khả năng mở rộng và phục hồi dữ liệu. '.repeat(16)}`,
      status: 'SUPPORTED' as const,
      evidenceIds: ['source-used'],
      scopeOrVersion: 'Tài liệu PostgreSQL 16',
    }));
    const html = renderToStaticMarkup(
      <ResearchResultSummary
        task={makeTask({ findings })}
        copied={false}
        onCopy={vi.fn()}
        onDownloadPdf={vi.fn()}
      />,
    );

    expect(html).toContain('Phân tích 4:');
    expect(html).toContain('Phân tích phát hiện');
    expect(html).toContain('Tải báo cáo PDF');
  });

  it('does not turn an unsafe evidence URL into a link or numbered citation', () => {
    const html = renderToStaticMarkup(
      <ResearchResultSummary
        task={makeTask({
          sources: [{
            evidenceId: 'source-used',
            publisherKey: 'postgresql-docs',
            title: 'Untrusted source',
            url: 'javascript:alert(1)',
            retrievedAt: '2026-11-22T10:00:00.000Z',
            rightsRef: 'internal-rights-id',
          }],
        })}
        copied={false}
        onCopy={vi.fn()}
      />,
    );

    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('Untrusted source');
    expect(html).not.toContain('[1]');
  });
});
