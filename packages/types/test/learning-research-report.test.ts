import { describe, expect, it } from 'vitest';
import type { ResearchReportInput } from '../src/learning-research-report.js';
import {
  buildResearchQuickSummary,
  buildResearchReportSections,
  formatResearchReportMarkdown,
} from '../src/learning-research-report.js';

const generatedAt = '2026-11-30T10:00:00.000Z';

function makeInput(overrides: Partial<ResearchReportInput['result']> = {}): ResearchReportInput {
  return {
    goal: 'Đánh giá phương án lưu trữ cho ứng dụng học tập',
    language: 'vi',
    inputSnapshot: { researchMode: 'GENERAL_RESEARCH', constraints: { teamSize: '2 kỹ sư' } },
    result: {
      version: 1,
      status: 'PARTIAL',
      summary: 'PostgreSQL phù hợp với yêu cầu hiện tại; cần kiểm thử tải trước khi mở rộng.',
      findings: [
        {
          findingId: 'finding-storage',
          questionId: 'question-storage',
          claim: 'PostgreSQL hỗ trợ giao dịch ACID cho thao tác ghi. '.repeat(24),
          status: 'SUPPORTED',
          evidenceIds: ['evidence-postgres'],
          scopeOrVersion: 'PostgreSQL 16',
        },
      ],
      sources: [
        {
          evidenceId: 'evidence-postgres',
          publisherKey: 'postgresql-docs',
          title: 'PostgreSQL 16 — Transactions',
          url: 'https://www.postgresql.org/docs/16/tutorial-transactions.html',
          attribution: 'Copyright PostgreSQL Global Development Group',
          licenseUrl: 'https://www.postgresql.org/about/licence/',
          retrievedAt: generatedAt,
          publishedAtOrVersion: 'PostgreSQL 16',
          rightsRef: 'POSTGRESQL_DOC_LICENSE',
        },
      ],
      conflicts: [],
      limitations: ['Chưa có kết quả kiểm thử tải thực tế.'],
      asOf: generatedAt,
      reportMeta: {
        researchMode: 'GENERAL_RESEARCH',
        generatedAt,
        provenanceMode: 'PARTIAL_EVIDENCE',
      },
      ...overrides,
    },
  };
}

describe('learning research report format', () => {
  it('turns source IDs embedded in the generated conclusion into numbered references', () => {
    const input = makeInput({ summary: 'Giao dịch được mô tả trong tài liệu (evidence-postgres).', findings: [] });
    const markdown = formatResearchReportMarkdown(input);
    expect(markdown).not.toContain('evidence-postgres');
    expect(markdown).toContain('([1])');
    expect(markdown).toContain('tutorial-transactions.html');
  });
  it('keeps source links intact when URLs and titles contain Markdown delimiters', () => {
    const input = makeInput();
    input.result.sources[0]!.title = 'Guide [v2]';
    input.result.sources[0]!.url = 'https://www.postgresql.org/guide_(v2)';
    const markdown = formatResearchReportMarkdown(input);
    expect(markdown).toContain('Guide [v2]');
    expect(markdown).toContain('[Xem nguồn](https://www.postgresql.org/guide_%28v2%29)');
    expect(markdown).not.toContain('](https://www.postgresql.org/guide_(v2))');
  });
  it('builds five shared sections and keeps evidence, attribution, and license details', () => {
    const input = makeInput({
      conflicts: ['Điều kiện tải cao chưa được kiểm chứng thực tế. '.repeat(10)],
      limitations: ['Chưa có kết quả kiểm thử tải thực tế. '.repeat(12)],
      nextCheck: 'Đo lưu lượng tải dự kiến trên môi trường thử nghiệm trước khi mở rộng. '.repeat(40),
    });
    const report = buildResearchReportSections(input);
    const markdown = formatResearchReportMarkdown(input);

    expect(report.kind).toBe('REPORT');
    expect(report.sections.map(({ id }) => id)).toEqual([
      'objectiveScope',
      'findingsAnalysis',
      'recommendations',
      'conclusion',
      'references',
    ]);
    expect(markdown.match(/^## /gmu)).toHaveLength(5);
    expect(markdown).toContain('PostgreSQL phù hợp với yêu cầu hiện tại');
    expect(markdown).not.toContain('Đã xác minh');
    expect(markdown).toContain('[1]');
    expect(markdown).toContain('https://www.postgresql.org/docs/16/tutorial-transactions.html');
    expect(markdown).toContain('Copyright PostgreSQL Global Development Group');
    expect(markdown).toContain('https://www.postgresql.org/about/licence/');
    expect(markdown).toContain('Tài liệu PostgreSQL');
    expect(markdown).toContain('Chưa có kết quả kiểm thử tải thực tế.');
    expect(markdown).not.toContain('POSTGRESQL_DOC_LICENSE');
    expect(markdown).not.toContain('Hoàn thành một phần');
  });

  it('keeps a brief finding and its reference as a quick summary', () => {
    const input = makeInput({ summary: 'PostgreSQL có thể phù hợp.', findings: [
      {
        findingId: 'finding-storage',
        questionId: 'question-storage',
        claim: 'PostgreSQL hỗ trợ giao dịch ACID.',
        status: 'SUPPORTED',
        evidenceIds: ['evidence-postgres'],
        scopeOrVersion: 'PostgreSQL 16',
      },
    ], limitations: [] });

    expect(buildResearchReportSections(input).kind).toBe('QUICK_SUMMARY');
    const markdown = formatResearchReportMarkdown(input);
    expect(markdown).toContain('PostgreSQL hỗ trợ giao dịch ACID.');
    expect(markdown).toContain('[1]');
    expect(markdown).toContain('gửi thêm nguồn');
    expect(markdown).not.toContain('## Mục tiêu & Phạm vi');
  });

  it('keeps every present recommendation in a quick summary with clear scope and citations', () => {
    const input = makeInput({
      summary: 'Phương án này phù hợp với MVP nhỏ.',
      findings: [{
        findingId: 'finding-storage', questionId: 'question-storage', claim: 'Giao dịch giúp giữ dữ liệu nhất quán.',
        status: 'SUPPORTED', evidenceIds: ['evidence-postgres'], scopeOrVersion: 'PostgreSQL 16',
      }],
      blueprint: {
        researchMode: 'APP_BLUEPRINT',
        projectFrame: {
          appGoal: 'Ứng dụng học tập đơn giản.', functionalRequirements: [],
          nonFunctionalPriorities: [], assumptionsAndConstraints: [],
        },
        architectureOverview: { patternName: 'Modular monolith', patternRationale: 'Dễ vận hành cho nhóm nhỏ.', componentFlow: ['Web gọi API.'] },
        stackRecommendations: [{
          layer: 'DATABASE', recommendedChoice: 'PostgreSQL 16', alternativeChoice: 'SQLite',
          fitRationale: 'Hỗ trợ giao dịch.', tradeoffs: 'Cần quản lý kết nối.', evidenceIds: ['evidence-postgres'],
        }],
        databaseAndDataModel: {
          storageStrategy: 'Bảng quan hệ.', keyEntitiesOrPatterns: ['Student'], backupAndIntegrity: 'Sao lưu hằng ngày.', evidenceIds: ['evidence-postgres'],
        },
        deliveryAndOps: {
          deploymentAndScaling: 'Triển khai một vùng.', securityAndTestingBaseline: 'Kiểm tra quyền truy cập.', conditionalCostEstimate: 'Chi phí tùy nhà cung cấp.',
        },
        mvpRoadmap: {
          inScopeMvp: ['Đăng nhập'], deferredPostMvp: ['Phân tích nâng cao'], milestones: ['Bản thử nghiệm'], technicalRisks: ['Tải cao'],
        },
        skillLinks: [{
          skillName: 'Thiết kế cơ sở dữ liệu', priority: 'CORE', whyNeeded: 'Thiết kế bảng.', catalogStatus: 'SUPPORTED',
          roadmapOrItemTitle: 'Cơ sở dữ liệu căn bản', evidenceId: 'evidence-postgres',
        }],
      },
      conflicts: ['Chưa thống nhất yêu cầu tải cao.'],
      limitations: ['Chưa đo tải thực tế.'],
    });
    const markdown = formatResearchReportMarkdown(input);

    expect(buildResearchReportSections(input).kind).toBe('QUICK_SUMMARY');
    for (const detail of ['Modular monolith', 'SQLite', 'Cần quản lý kết nối', 'Bảng quan hệ', 'Sao lưu hằng ngày',
      'Chi phí tùy nhà cung cấp', 'Trong phạm vi MVP: Đăng nhập', 'Để sau MVP: Phân tích nâng cao',
      'Cột mốc: Bản thử nghiệm', 'Rủi ro kỹ thuật: Tải cao', 'Cốt lõi', 'Cơ sở dữ liệu căn bản',
      'Chưa thống nhất yêu cầu tải cao.', '[1]', 'gửi thêm nguồn']) expect(markdown).toContain(detail);
  });

  it('classifies rich findings as a report while long user context and references stay non-substantive', () => {
    const input = makeInput({
      summary: 'Kết luận hiện có.',
      findings: [
        {
          findingId: 'finding-storage', questionId: 'question-storage',
          claim: 'PostgreSQL hỗ trợ giao dịch ACID và nhất quán dữ liệu cho thao tác ghi. '.repeat(18),
          status: 'SUPPORTED', evidenceIds: ['evidence-postgres'], scopeOrVersion: 'PostgreSQL 16',
        },
        {
          findingId: 'finding-isolation', questionId: 'question-isolation',
          claim: 'Cơ chế cô lập giao dịch giúp tránh xung đột khi nhiều thao tác cùng chạy. '.repeat(18),
          status: 'SUPPORTED', evidenceIds: ['evidence-postgres'], scopeOrVersion: 'PostgreSQL 16',
        },
      ],
      limitations: ['Chưa có kết quả kiểm thử tải thực tế. '.repeat(12)],
      conflicts: ['Điều kiện tải cao chưa được kiểm chứng thực tế. '.repeat(10)],
    });
    const references = Array.from({ length: 12 }, (_, index) => ({
      evidenceId: `evidence-${index}`,
      publisherKey: 'postgresql-docs',
      title: 'PostgreSQL reference title '.repeat(10),
      url: `https://www.postgresql.org/docs/16/reference-${index}`,
      attribution: 'Copyright and license attribution details. '.repeat(12),
      retrievedAt: generatedAt,
      rightsRef: 'POSTGRESQL_DOC_LICENSE',
    }));
    const longInputOnly = makeInput({
      summary: 'Một câu trả lời ngắn.',
      findings: references.map((source, index) => ({
        findingId: `finding-${index}`, questionId: `question-${index}`, claim: `Fact ${index + 1}.`,
        status: 'SUPPORTED' as const, evidenceIds: [source.evidenceId], scopeOrVersion: 'PostgreSQL 16',
      })),
      sources: references,
      conflicts: [], limitations: [],
    });
    longInputOnly.inputSnapshot = { additionalContext: 'Mục tiêu đầu vào dài. '.repeat(80) };

    expect(buildResearchReportSections(input).kind).toBe('REPORT');
    expect(buildResearchReportSections(longInputOnly).kind).toBe('QUICK_SUMMARY');
    expect(buildResearchReportSections(longInputOnly).sections[4].sources).toHaveLength(12);
  });

  it('classifies a long substantive summary without using a rigid output mode', () => {
    const input = makeInput({
      summary: 'Kết quả tổng hợp nêu rõ điều kiện, hệ quả và cách áp dụng cho trường hợp này. '.repeat(50),
      findings: [],
      sources: [],
    });

    expect(buildResearchReportSections(input).kind).toBe('REPORT');
    expect(buildResearchQuickSummary(input)).toContain(input.result.summary);
    expect(buildResearchQuickSummary(input)).toContain('gửi thêm nguồn');
  });

  it('uses only referenced safe source URLs for citations and reference links', () => {
    const input = makeInput({
      findings: [{
        findingId: 'finding-storage', questionId: 'question-storage', claim: 'PostgreSQL hỗ trợ giao dịch ACID.',
        status: 'SUPPORTED', evidenceIds: ['evidence-postgres'], scopeOrVersion: 'PostgreSQL 16',
      }],
      sources: [{
        evidenceId: 'evidence-postgres', publisherKey: 'postgresql-docs', title: 'Unsafe URL',
        url: 'javascript:alert(1)', retrievedAt: generatedAt, rightsRef: 'POSTGRESQL_DOC_LICENSE',
      }],
      limitations: [],
    });
    const markdown = formatResearchReportMarkdown(input);

    expect(buildResearchReportSections(input).sections[4].sources).toEqual([]);
    expect(markdown).not.toContain('javascript:');
    expect(markdown).not.toContain('[1]');
  });

  it('renders comparison uncertainty in plain language and links only its referenced source', () => {
    const input = makeInput({
      comparisonMatrix: [{
        optionName: 'PostgreSQL 16',
        criteria: [{ criterion: 'Khả năng mở rộng', assessment: 'Chưa có số liệu tải thực tế.', rating: 'UNKNOWN' }],
        bestFor: 'Ứng dụng giao dịch cần kiểm soát tính nhất quán.',
        limitations: 'Cần đo hiệu năng trên tải thực tế.',
        evidenceIds: ['evidence-postgres'],
      }],
      findings: [],
      limitations: [],
    });
    const markdown = formatResearchReportMarkdown(input);

    expect(markdown).toMatch(/cần đối chiếu thêm/iu);
    expect(markdown).not.toContain('UNKNOWN');
    expect(markdown).toContain('[1]');
    expect(markdown).toContain('Tài liệu PostgreSQL');
  });

  it('keeps the model-only advisory caveat and does not create citations or sources', () => {
    const input = makeInput({
      status: 'INSUFFICIENT_EVIDENCE',
      summary: 'Kiểm tra thêm yêu cầu tải trước khi chọn giải pháp.',
      findings: [],
      sources: [],
      reportMeta: {
        researchMode: 'GENERAL_RESEARCH',
        generatedAt,
        provenanceMode: 'MODEL_ONLY_ADVISORY',
      },
    });
    const markdown = formatResearchReportMarkdown(input);

    expect(buildResearchQuickSummary(input)).toContain(input.result.summary);
    expect(markdown).not.toContain('Chưa đủ bằng chứng');
    expect(markdown).toContain('chưa được đối chiếu với tài liệu nguồn ngoài');
    expect(markdown).not.toContain('## Tài liệu tham khảo');
    expect(markdown).not.toContain('[1]');
    expect(markdown.match(/chưa được đối chiếu với tài liệu nguồn ngoài/gmu)).toHaveLength(1);
    expect(markdown).toContain('gửi thêm nguồn');
  });
});
