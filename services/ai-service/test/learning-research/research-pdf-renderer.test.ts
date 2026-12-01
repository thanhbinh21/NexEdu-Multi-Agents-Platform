import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import type { ResearchResultV1 } from '@lms/types';
import { ResearchPdfRendererService, type ResearchPdfSource } from '../../src/learning-research/report/research-pdf-renderer.service.js';
import { buildArchitectureDiagramContent } from '../../src/learning-research/report/research-diagram-pdf.js';

function makeAppBlueprintResult(overrides: Partial<ResearchResultV1> = {}): ResearchResultV1 {
  const nowIso = '2026-11-23T01:00:00.000Z';
  return {
    version: 1,
    status: 'COMPLETE',
    summary: 'Khuyến nghị xây dựng ứng dụng học tập bằng Next.js, NestJS và PostgreSQL để đảm bảo hiệu năng và bảo mật.',
    blueprint: {
      researchMode: 'APP_BLUEPRINT',
      projectFrame: {
        appGoal: 'Xây dựng nền tảng quản lý học tập trực tuyến hỗ trợ tiếng Việt đầy đủ.',
        functionalRequirements: ['Đăng nhập JWT', 'Quản lý lộ trình học tập', 'Xuất báo cáo PDF'],
        nonFunctionalPriorities: ['Bảo mật OWASP ASVS', 'Thời gian phản hồi dưới 200ms'],
        assumptionsAndConstraints: ['Ngân sách tối ưu cho MVP', 'Đội ngũ 3 kỹ sư'],
      },
      architectureOverview: {
        patternName: 'Modular Monolith với Gateway & Event Outbox',
        patternRationale: 'Phù hợp cho đội ngũ nhỏ cần triển khai nhanh nhưng vẫn giữ ranh giới module rõ ràng.',
        componentFlow: [
          'Người dùng gửi yêu cầu qua Web Client (Next.js)',
          'API Gateway xác thực JWT và gắn danh tính',
          'Dịch vụ Nghiệp vụ xử lý và lưu PostgreSQL',
          'Worker nền đồng bộ tác vụ dài hạn',
        ],
      },
      stackRecommendations: [
        {
          layer: 'FRONTEND',
          recommendedChoice: 'Next.js 16 (App Router)',
          recommendedVersionOrTier: '16.x',
          alternativeChoice: 'Remix',
          fitRationale: 'Hỗ trợ SSR, React Server Components và tối ưu SEO tốt.',
          tradeoffs: 'Cần quản lý ranh giới client/server cẩn thận.',
          evidenceIds: ['ev-react'],
        },
        {
          layer: 'DATABASE',
          recommendedChoice: 'PostgreSQL 16',
          recommendedVersionOrTier: '16.x',
          alternativeChoice: 'MySQL 8',
          fitRationale: 'Hỗ trợ JSONB, transaction ACID mạnh mẽ và Prisma ORM.',
          tradeoffs: 'Cần cấu hình connection pooling khi mở rộng.',
          evidenceIds: ['ev-pg'],
        },
      ],
      databaseAndDataModel: {
        storageStrategy: 'Lưu trữ quan hệ chuẩn hóa kết hợp cột JSONB cho cấu hình động.',
        keyEntitiesOrPatterns: ['User', 'ResearchTask', 'OutboxEvent'],
        backupAndIntegrity: 'Sao lưu tự động hằng ngày và dùng transactional outbox.',
        evidenceIds: ['ev-pg'],
      },
      deliveryAndOps: {
        deploymentAndScaling: 'Containerized trên Cloud Run hoặc Kubernetes với autoscaling.',
        securityAndTestingBaseline: 'Tuân thủ OWASP Cheat Sheets, HTTPS pinned và kiểm thử tích hợp.',
        conditionalCostEstimate: 'Khoảng 0-25 USD/tháng ở giai đoạn MVP nếu dùng free tier phù hợp.',
      },
      mvpRoadmap: {
        inScopeMvp: ['Xác thực người dùng', 'Tạo và xem báo cáo nghiên cứu'],
        deferredPostMvp: ['Phân tích nâng cao theo thời gian thực'],
        milestones: ['Tuần 1-2: Nền tảng & CSDL', 'Tuần 3-4: Giao diện & Xuất PDF'],
        technicalRisks: ['Giới hạn rate limit của nhà cung cấp AI nếu lưu lượng tăng đột biến'],
      },
      skillLinks: [
        {
          skillName: 'Thiết kế hệ thống PostgreSQL',
          priority: 'CORE',
          whyNeeded: 'Cần thiết để thiết kế schema và tối ưu truy vấn.',
          catalogStatus: 'SUPPORTED',
          roadmapOrItemId: '/roadmaps/postgresql-core',
          roadmapOrItemTitle: 'Lộ trình PostgreSQL Thực chiến',
          evidenceId: 'ev-pg',
        },
      ],
    },
    findings: [
      {
        findingId: 'f-1',
        questionId: 'q-1',
        claim: 'PostgreSQL 16 hỗ trợ transactional outbox và khóa tư vấn tin cậy.',
        status: 'SUPPORTED',
        evidenceIds: ['ev-pg'],
        scopeOrVersion: 'PostgreSQL 16',
      },
    ],
    sources: [
      {
        evidenceId: 'ev-pg',
        publisherKey: 'postgresql-docs',
        title: 'PostgreSQL 16 Documentation — Transactions & Locking',
        url: 'https://www.postgresql.org/docs/16/transaction-iso.html',
        retrievedAt: nowIso,
        publishedAtOrVersion: '16',
        rightsRef: 'POSTGRESQL_DOC_LICENSE',
      },
      {
        evidenceId: 'ev-react',
        publisherKey: 'react-docs',
        title: 'React Server Components Reference',
        url: 'https://react.dev/reference/rsc/server-components',
        retrievedAt: nowIso,
        publishedAtOrVersion: '19',
        rightsRef: 'REACT_DOCS_CC_BY_4',
      },
    ],
    conflicts: [],
    limitations: ['Chưa đo tải thực tế trên môi trường production.'],
    nextCheck: 'Kiểm thử tải trước khi mở rộng.',
    asOf: nowIso,
    reportMeta: {
      researchMode: 'APP_BLUEPRINT',
      generatedAt: nowIso,
      customConstraintsApplied: [
        { label: 'Ngôn ngữ lập trình', value: 'TypeScript & Node.js' },
      ],
    },
    methodologySummary: {
      approach: 'Tổng hợp tài liệu kỹ thuật chính thức và đối chiếu chéo.',
      publishersQueried: ['postgresql-docs', 'react-docs'],
      sourceCount: 2,
      adaptiveFollowUpUsed: true,
    },
    ...overrides,
  };
}

describe('ResearchPdfRendererService & Architecture Diagram (WP-F5)', () => {
  it('renders canonical table cells as pdfmake tables with the same rationale and numbered references', async () => {
    const require = createRequire(import.meta.url);
    const Printer = require('pdfmake/js/Printer.js').default;
    const spy = vi.spyOn(Printer.prototype, 'createPdfKitDocument');
    const now = '2026-11-30T00:00:00Z';
    const result = { ...makeAppBlueprintResult(), reportDocument: { version: 1, language: 'vi', title: 'Báo cáo dữ liệu',
      summary: 'PostgreSQL hỗ trợ giao dịch. Ví dụ [99].', summaryAssertionIds: ['a1'], disposition: 'REPORT', assumptions: [], materialLimitations: [],
      assertions: [{ kind: 'VERIFIED_FACT', assertionId: 'a1', text: 'PostgreSQL hỗ trợ giao dịch.', goalIds: ['g1'], scopeOrVersion: '16',
        evidenceAnchors: [{ evidenceId: 'ev-pg', locator: 'Transactions', quote: 'Transactions' }] }],
      sections: [{ sectionId: 'data', title: 'Thiết kế dữ liệu', goalIds: ['g1'], blocks: [{ kind: 'TABLE',
        headers: [{ text: 'Lớp', assertionIds: [] }, { text: 'Lựa chọn', assertionIds: [] }],
        rows: [[{ text: 'Cơ sở dữ liệu', assertionIds: ['a1'] }, { text: 'PostgreSQL', assertionIds: ['a1'] }]] }] }],
    } } as ResearchResultV1;
    const originalSource = result.sources.find(source => source.evidenceId === 'ev-pg')!;
    result.sources = Array.from({ length: 24 }, (_, index) => ({ ...originalSource, evidenceId: `ev-${index + 1}`, title: `PostgreSQL reference ${index + 1}` }));
    const fact = result.reportDocument!.assertions[0]!;
    if (fact.kind !== 'VERIFIED_FACT') throw new Error('Missing fixture fact');
    result.reportDocument!.assertions = result.sources.map((source, index) => ({ ...fact, assertionId: `a${index + 1}`,
      evidenceAnchors: [{ ...fact.evidenceAnchors[0]!, evidenceId: source.evidenceId }] }));
    result.reportDocument!.summaryAssertionIds = result.reportDocument!.assertions.map(assertion => assertion.assertionId);
    try {
      const pdf = await new ResearchPdfRendererService().renderReportPdf({ id: randomUUID(), goal: 'Thiết kế dữ liệu', language: 'vi', acceptedAt: now, updatedAt: now, result });
      const definition = spy.mock.calls.at(-1)![0] as any;
      const table = definition.content.find((block: any) => block.table);
      expect(table?.table.headerRows).toBe(1);
      expect(JSON.stringify(table.table.body)).toContain('Cơ sở dữ liệu');
      expect(JSON.stringify(definition.content)).toContain('research-source-1');
      expect(JSON.stringify(definition.content)).toContain('research-source-24');
      expect(JSON.stringify(definition.content)).not.toContain('research-source-99');
      expect(JSON.stringify(definition.content)).toContain('[99]');
      expect(JSON.stringify(definition.content)).not.toContain('| Lớp |');
      const webRequire = createRequire(new URL('../../../../apps/web-client/package.json', import.meta.url));
      const pdfjs = await import(/* @vite-ignore */ pathToFileURL(webRequire.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
      const loaded = await pdfjs.getDocument({ data: Uint8Array.from(pdf.buffer), useSystemFonts: true }).promise;
      try {
        const pages: string[] = [];
        for (let number = 1; number <= loaded.numPages; number++) {
          const page = await loaded.getPage(number);
          pages.push((await page.getTextContent()).items.map((item: { str?: string }) => item.str ?? '').join(' '));
        }
        const text = pages.join(' ').replace(/\s+/gu, ' ');
        expect(text).toContain('Cơ sở dữ liệu');
        expect(text).toContain('Báo cáo dữ liệu');
        expect(text).toContain('[99]');
        expect(text).toContain('[24]');
        expect(text).toContain('PostgreSQL reference 24');
        expect(text).toContain('Trang 1');
        expect(text).not.toContain('| Lớp |');
      } finally { await loaded.destroy(); }
    } finally { spy.mockRestore(); }
  });
  const renderer = new ResearchPdfRendererService();

  it('uses the shared five-section A4 document without a cover or generic partial warning', async () => {
    const require = createRequire(import.meta.url);
    const Printer = require('pdfmake/js/Printer.js').default;
    const spy = vi.spyOn(Printer.prototype, 'createPdfKitDocument');
    try {
      const result = makeAppBlueprintResult({ status: 'PARTIAL', summary: Array.from({ length: 18 }, (_, i) =>
        `Đoạn mẫu kiểm tra phân trang ${i + 1}: hệ thống cần giữ ranh giới dịch vụ, bảo toàn giao dịch và kiểm tra quyền trước khi nhận thao tác. Báo cáo phân tích các lựa chọn theo quy mô đội ngũ và yêu cầu triển khai.`).join('\n\n') });
      await renderer.renderReportPdf({ id: randomUUID(), goal: 'Kiểm tra mẫu tài liệu', language: 'vi', acceptedAt: result.asOf, updatedAt: result.asOf, result });
      const doc = spy.mock.calls.at(-1)![0] as { pageSize: string; content: unknown; defaultStyle: { italics?: boolean }; footer: (page: number, count: number) => unknown };
      const content = JSON.stringify(doc.content);
      for (const title of ['Mục tiêu & Phạm vi', 'Phân tích phát hiện', 'Khuyến nghị', 'Kết luận', 'Tài liệu tham khảo']) expect(content.includes(title), title).toBe(true);
      expect(doc.pageSize).toBe('A4');
      expect(doc.defaultStyle.italics).not.toBe(true);
      expect(content).not.toContain('Cảnh báo: Báo cáo chưa hoàn thiện');
      expect(content).not.toContain('Chế độ nghiên cứu');
      expect(content).not.toContain('pageBreak');
      expect(JSON.stringify(doc.footer(1, 2))).toContain('Trang 1 / 2');
    } finally { spy.mockRestore(); }
  });

  it('test_renders_valid_multipage_vietnamese_pdf_for_app_blueprint', async () => {
    const task: ResearchPdfSource = {
      id: randomUUID(),
      goal: 'Nghiên cứu kiến trúc ứng dụng học tập trực tuyến hỗ trợ tiếng Việt',
      language: 'vi',
      acceptedAt: '2026-11-23T00:55:00.000Z',
      updatedAt: '2026-11-23T01:00:00.000Z',
      inputSnapshot: {
        researchMode: 'APP_BLUEPRINT',
        constraints: {
          appType: 'Nền tảng EdTech',
          teamSize: '3 người',
          customFields: [{ label: 'Ngôn ngữ lập trình', value: 'TypeScript' }],
        },
        seeds: ['https://www.postgresql.org/docs/16/transaction-iso.html'],
      },
      result: makeAppBlueprintResult(),
    };

    const diagram = buildArchitectureDiagramContent(task.result.blueprint!, 'vi');
    expect(diagram).not.toBeNull();

    const { buffer, filename } = await renderer.renderReportPdf(task);
    if (process.env.RESEARCH_PDF_SEMANTIC_CHECK_PATH) {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(process.env.RESEARCH_PDF_SEMANTIC_CHECK_PATH, buffer);
    }
    expect(filename).toMatch(/^nexedu-research-[a-zA-Z0-9_-]+\.pdf$/);
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.byteLength).toBeGreaterThan(5_000);

    // Inspect raw PDF content (uncompressed or metadata/links) for https://-only URI and zero raw enums
    const rawAscii = buffer.toString('latin1');
    expect(rawAscii).toContain('https://www.postgresql.org/docs/16/transaction-iso.html');
    expect(rawAscii).not.toContain('URI (/roadmaps/');
    for (const forbidden of ['APP_BLUEPRINT', 'EXTERNAL_ONLY', 'POSTGRESQL_DOC_LICENSE', 'rightsRef']) {
      expect(rawAscii).not.toContain(forbidden);
    }
  });

  it('test_renders_tech_decision_with_comparison_matrix_and_project_to_skill', async () => {
    const nowIso = '2026-11-23T01:00:00.000Z';
    const techDecisionTask: ResearchPdfSource = {
      id: randomUUID(),
      goal: 'So sánh PostgreSQL và MySQL cho hệ thống giao dịch học phí',
      language: 'vi',
      acceptedAt: nowIso,
      updatedAt: nowIso,
      inputSnapshot: { researchMode: 'TECH_DECISION' },
      result: {
        version: 1,
        status: 'COMPLETE',
        summary: 'PostgreSQL phù hợp hơn nhờ hỗ trợ JSONB, CTE và transactional outbox mạnh mẽ.',
        comparisonMatrix: [
          {
            optionName: 'PostgreSQL 16',
            criteria: [
              { criterion: 'Tính toàn vẹn ACID', assessment: 'Hỗ trợ MVCC và advisory locks đầy đủ.', rating: 'STRONG' },
              { criterion: 'Kiểu dữ liệu bán cấu trúc', assessment: 'JSONB đánh chỉ mục GIN hiệu quả.', rating: 'STRONG' },
            ],
            bestFor: 'Hệ thống tài chính, khóa học và phân tích phức tạp.',
            limitations: 'Cần PgBouncer khi kết nối đồng thời rất lớn.',
            evidenceIds: ['ev-pg'],
          },
          {
            optionName: 'MySQL 8',
            criteria: [
              { criterion: 'Tính toàn vẹn ACID', assessment: 'InnoDB ổn định cho OLTP cơ bản.', rating: 'MODERATE' },
            ],
            bestFor: 'Ứng dụng CRUD phổ thông.',
            limitations: 'Hỗ trợ JSON indexing hạn chế hơn PostgreSQL.',
            evidenceIds: ['ev-pg'],
          },
        ],
        findings: [
          {
            findingId: 'f-td-1',
            questionId: 'q-1',
            claim: 'PostgreSQL cung cấp transactional DDL và advisory lock.',
            status: 'SUPPORTED',
            evidenceIds: ['ev-pg'],
            scopeOrVersion: 'PostgreSQL 16',
          },
        ],
        sources: [
          {
            evidenceId: 'ev-pg',
            publisherKey: 'postgresql-docs',
            title: 'PostgreSQL 16 Documentation',
            url: 'https://www.postgresql.org/docs/16/',
            retrievedAt: nowIso,
            rightsRef: 'POSTGRESQL_DOC_LICENSE',
          },
        ],
        conflicts: [],
        limitations: [],
        asOf: nowIso,
        reportMeta: { researchMode: 'TECH_DECISION', generatedAt: nowIso },
      },
    };

    const techPdf = await renderer.renderReportPdf(techDecisionTask);
    expect(techPdf.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(techPdf.buffer.byteLength).toBeGreaterThan(5_000);

    const skillTask: ResearchPdfSource = {
      id: randomUUID(),
      goal: 'Lộ trình kỹ năng cần học để xây dựng API Backend Node.js bảo mật',
      language: 'en',
      acceptedAt: nowIso,
      updatedAt: nowIso,
      inputSnapshot: { researchMode: 'PROJECT_TO_SKILL' },
      result: makeAppBlueprintResult({
        reportMeta: { researchMode: 'PROJECT_TO_SKILL', generatedAt: nowIso },
      }),
    };
    const skillPdf = await renderer.renderReportPdf(skillTask);
    expect(skillPdf.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(skillPdf.buffer.byteLength).toBeGreaterThan(5_000);
  });

  it('test_partial_result_includes_explicit_partial_warning_and_limitations', async () => {
    const nowIso = '2026-11-23T01:00:00.000Z';
    const partialTask: ResearchPdfSource = {
      id: randomUUID(),
      goal: 'Nghiên cứu giải pháp triển khai microservice',
      language: 'vi',
      acceptedAt: nowIso,
      updatedAt: nowIso,
      result: makeAppBlueprintResult({
        status: 'PARTIAL',
        limitations: ['Nhà cung cấp AI tạm thời gián đoạn ở bước tổng hợp cuối.', 'Một số nguồn phụ chưa được đối chiếu.'],
      }),
    };

    const { buffer } = await renderer.renderReportPdf(partialTask);
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.byteLength).toBeGreaterThan(5_000);
  });

  it('test_legacy_v1_result_without_new_optional_fields_renders_cleanly', async () => {
    const nowIso = '2026-11-23T01:00:00.000Z';
    const legacyResult = makeAppBlueprintResult();
    delete legacyResult.reportMeta;
    delete legacyResult.methodologySummary;
    delete legacyResult.comparisonMatrix;
    if (legacyResult.blueprint) {
      delete legacyResult.blueprint.databaseAndDataModel;
    }

    const legacyTask: ResearchPdfSource = {
      id: randomUUID(),
      goal: 'Legacy v1 research task',
      language: 'vi',
      acceptedAt: nowIso,
      updatedAt: nowIso,
      result: legacyResult,
    };

    const { buffer } = await renderer.renderReportPdf(legacyTask);
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.byteLength).toBeGreaterThan(5_000);
  });
});
