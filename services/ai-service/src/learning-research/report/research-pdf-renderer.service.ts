import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Injectable } from '@nestjs/common';
import type { Content, TDocumentDefinitions, TableCell } from 'pdfmake/interfaces';
import type {
  BlueprintStackLayerV1,
  ResearchInputSnapshotV1,
  ResearchModeV1,
  ResearchResultV1,
} from '@lms/types';
import { buildArchitectureDiagramContent } from './research-diagram-pdf.js';

const require = createRequire(import.meta.url);
const pdfPrinterMod = require('pdfmake/js/Printer.js') as {
  default?: new (
    fonts: Record<string, Record<string, string>>,
    virtualfs?: unknown,
    urlResolver?: unknown,
    localAccessPolicy?: (filePath: string) => boolean,
  ) => {
    createPdfKitDocument(docDefinition: TDocumentDefinitions): Promise<NodeJS.EventEmitter & { end(): void }>;
  };
};
const virtualFsMod = require('pdfmake/js/virtual-fs.js') as {
  default?: unknown;
  VirtualFileSystem: new (shared: unknown) => unknown;
};
const urlResolverMod = require('pdfmake/js/URLResolver.js') as {
  default?: new (docVfs: unknown, sharedVfs: unknown) => {
    setUrlAccessPolicy(cb: (url: string) => boolean): void;
  };
};
const PdfPrinter = pdfPrinterMod.default ?? (pdfPrinterMod as unknown as NonNullable<typeof pdfPrinterMod.default>);
const sharedVirtualFs = virtualFsMod.default;
const VirtualFileSystem = virtualFsMod.VirtualFileSystem;
const URLResolver = urlResolverMod.default ?? (urlResolverMod as unknown as NonNullable<typeof urlResolverMod.default>);

export type ResearchPdfSource = {
  id: string;
  goal: string;
  language: 'vi' | 'en';
  acceptedAt: Date | string;
  updatedAt: Date | string;
  inputSnapshot?: ResearchInputSnapshotV1;
  result: ResearchResultV1;
};

const MODE_LABELS: Record<'vi' | 'en', Record<ResearchModeV1, string>> = {
  vi: {
    APP_BLUEPRINT: 'Thiết kế kiến trúc ứng dụng',
    TECH_DECISION: 'So sánh & lựa chọn công nghệ',
    PROJECT_TO_SKILL: 'Phân tích kỹ năng theo dự án',
    GENERAL_RESEARCH: 'Nghiên cứu công nghệ tổng hợp',
  },
  en: {
    APP_BLUEPRINT: 'Application Architecture Blueprint',
    TECH_DECISION: 'Technology Decision & Comparison',
    PROJECT_TO_SKILL: 'Project-to-Skill Roadmap',
    GENERAL_RESEARCH: 'General Technology Research',
  },
};

const STATUS_LABELS: Record<'vi' | 'en', Record<ResearchResultV1['status'], string>> = {
  vi: {
    COMPLETE: 'Hoàn thành đầy đủ',
    PARTIAL: 'Hoàn thành một phần',
    INSUFFICIENT_EVIDENCE: 'Chưa đủ bằng chứng',
  },
  en: {
    COMPLETE: 'Complete',
    PARTIAL: 'Partial Result',
    INSUFFICIENT_EVIDENCE: 'Insufficient Evidence',
  },
};

const LAYER_LABELS: Record<'vi' | 'en', Record<BlueprintStackLayerV1, string>> = {
  vi: {
    FRONTEND: 'Giao diện (Frontend)',
    BACKEND: 'Xử lý nghiệp vụ (Backend)',
    DATABASE: 'Cơ sở dữ liệu',
    AUTH_SECURITY: 'Xác thực & Bảo mật',
    API_REALTIME: 'API & Thời gian thực',
    AI_INTEGRATION: 'Tích hợp AI',
    DEVOPS_HOSTING: 'Triển khai & Hạ tầng',
    TESTING_MONITORING: 'Kiểm thử & Giám sát',
  },
  en: {
    FRONTEND: 'Frontend',
    BACKEND: 'Backend',
    DATABASE: 'Database',
    AUTH_SECURITY: 'Auth & Security',
    API_REALTIME: 'API & Realtime',
    AI_INTEGRATION: 'AI Integration',
    DEVOPS_HOSTING: 'DevOps & Hosting',
    TESTING_MONITORING: 'Testing & Monitoring',
  },
};

const RATING_LABELS: Record<'vi' | 'en', Record<'STRONG' | 'MODERATE' | 'WEAK' | 'UNKNOWN', string>> = {
  vi: {
    STRONG: 'Mạnh / Rất phù hợp',
    MODERATE: 'Trung bình / Đạt yêu cầu',
    WEAK: 'Hạn chế',
    UNKNOWN: 'Chưa đủ dữ liệu',
  },
  en: {
    STRONG: 'Strong',
    MODERATE: 'Moderate',
    WEAK: 'Weak',
    UNKNOWN: 'Unknown',
  },
};

const FINDING_LABELS: Record<'vi' | 'en', Record<'SUPPORTED' | 'CONFLICTING' | 'INSUFFICIENT', string>> = {
  vi: {
    SUPPORTED: 'Đã xác minh',
    CONFLICTING: 'Có mâu thuẫn',
    INSUFFICIENT: 'Chưa đủ nguồn',
  },
  en: {
    SUPPORTED: 'Verified',
    CONFLICTING: 'Conflicting',
    INSUFFICIENT: 'Insufficient',
  },
};

const PRIORITY_LABELS: Record<'vi' | 'en', Record<'CORE' | 'RECOMMENDED' | 'OPTIONAL', string>> = {
  vi: {
    CORE: 'Cốt lõi',
    RECOMMENDED: 'Khuyến nghị',
    OPTIONAL: 'Tùy chọn',
  },
  en: {
    CORE: 'Core',
    RECOMMENDED: 'Recommended',
    OPTIONAL: 'Optional',
  },
};

const CATALOG_LABELS: Record<'vi' | 'en', Record<'SUPPORTED' | 'PREVIEW' | 'EXTERNAL_ONLY', string>> = {
  vi: {
    SUPPORTED: 'Có sẵn trên NexEdu',
    PREVIEW: 'Bản xem trước trên NexEdu',
    EXTERNAL_ONLY: 'Tài liệu tham khảo ngoài',
  },
  en: {
    SUPPORTED: 'Available on NexEdu',
    PREVIEW: 'NexEdu Preview',
    EXTERNAL_ONLY: 'External Reference',
  },
};

const PUBLISHER_LABELS: Record<string, string> = {
  'postgresql-docs': 'PostgreSQL Official Docs',
  'w3c-standards': 'W3C Standards',
  'nodejs-docs': 'Node.js Documentation',
  'react-docs': 'React Official Docs',
  'owasp-cheatsheets': 'OWASP Cheat Sheet Series',
  'ietf-rfc': 'IETF RFCs',
  'nexedu-public-catalog': 'NexEdu Public Catalog',
};

function resolveFontsDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, '../../../assets/fonts'),
    path.resolve(here, '../../../../assets/fonts'),
    path.resolve(process.cwd(), 'assets/fonts'),
    path.resolve(process.cwd(), 'services/ai-service/assets/fonts'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'NotoSans-Regular.ttf'))) {
      return dir;
    }
  }
  throw new Error('NotoSans font directory not found');
}

function formatDate(value: Date | string, language: 'vi' | 'en'): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatPublisher(key: string): string {
  return PUBLISHER_LABELS[key] ?? key.replace(/[-_]+/g, ' ');
}

function formatCitations(evidenceIds: string[], indexMap: Map<string, number>): string {
  const nums = evidenceIds
    .map((id) => indexMap.get(id))
    .filter((n): n is number => typeof n === 'number');
  if (nums.length === 0) return '—';
  return nums.map((n) => `[${n}]`).join(', ');
}

function isSafeHttpsUrl(url?: string): url is string {
  return typeof url === 'string' && url.startsWith('https://');
}

function tableLayout() {
  return {
    hLineWidth: (i: number) => (i === 0 || i === 1 ? 1 : 0.5),
    vLineWidth: () => 0.5,
    hLineColor: (i: number) => (i === 0 || i === 1 ? '#1d4ed8' : '#cbd5e1'),
    vLineColor: () => '#cbd5e1',
    paddingLeft: () => 6,
    paddingRight: () => 6,
    paddingTop: () => 5,
    paddingBottom: () => 5,
  };
}

@Injectable()
export class ResearchPdfRendererService {
  private readonly fontsDir = resolveFontsDir();

  async renderReportPdf(task: ResearchPdfSource): Promise<{ buffer: Buffer; filename: string }> {
    const lang = task.language === 'en' ? 'en' : 'vi';
    const res = task.result;
    const mode = res.reportMeta?.researchMode ?? task.inputSnapshot?.researchMode ?? 'APP_BLUEPRINT';
    const modeLabel = MODE_LABELS[lang][mode];
    const statusLabel = STATUS_LABELS[lang][res.status];
    const generatedAt = formatDate(res.reportMeta?.generatedAt ?? res.asOf ?? task.updatedAt, lang);

    const sourceIndexMap = new Map<string, number>();
    res.sources.forEach((src, idx) => sourceIndexMap.set(src.evidenceId, idx + 1));

    const shortId = task.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8) || 'report';
    const filename = `nexedu-research-${shortId}.pdf`;

    const content: Content[] = [];

    // Cover Page
    content.push(
      { text: 'NEXEDU · APP & TECHNOLOGY RESEARCH ADVISOR', style: 'brandKicker', margin: [0, 20, 0, 8] },
      { text: task.goal, style: 'coverTitle', margin: [0, 0, 0, 12] },
      {
        table: {
          widths: [140, '*'],
          body: [
            [
              { text: lang === 'vi' ? 'Chế độ nghiên cứu' : 'Research Mode', style: 'metaKey' },
              { text: modeLabel, style: 'metaVal' },
            ],
            [
              { text: lang === 'vi' ? 'Trạng thái báo cáo' : 'Report Status', style: 'metaKey' },
              { text: statusLabel, style: 'metaVal' },
            ],
            [
              { text: lang === 'vi' ? 'Ngày tạo báo cáo' : 'Generated At', style: 'metaKey' },
              { text: generatedAt, style: 'metaVal' },
            ],
            [
              { text: lang === 'vi' ? 'Số nguồn xác minh' : 'Verified Sources', style: 'metaKey' },
              { text: `${res.sources.length}`, style: 'metaVal' },
            ],
          ],
        },
        layout: tableLayout(),
        margin: [0, 0, 0, 14],
      },
    );

    const constraints = task.inputSnapshot?.constraints;
    const customFields = res.reportMeta?.customConstraintsApplied ?? constraints?.customFields ?? [];
    const constraintRows: TableCell[][] = [];
    if (constraints?.appType) {
      constraintRows.push([{ text: lang === 'vi' ? 'Loại ứng dụng' : 'App Type', style: 'metaKey' }, { text: constraints.appType, style: 'metaVal' }]);
    }
    if (constraints?.teamSize) {
      constraintRows.push([{ text: lang === 'vi' ? 'Quy mô đội ngũ' : 'Team Size', style: 'metaKey' }, { text: constraints.teamSize, style: 'metaVal' }]);
    }
    if (constraints?.timeline) {
      constraintRows.push([{ text: lang === 'vi' ? 'Thời gian dự kiến' : 'Timeline', style: 'metaKey' }, { text: constraints.timeline, style: 'metaVal' }]);
    }
    if (constraints?.budget) {
      constraintRows.push([{ text: lang === 'vi' ? 'Ngân sách' : 'Budget', style: 'metaKey' }, { text: constraints.budget, style: 'metaVal' }]);
    }
    if (constraints?.scaleOrCompliance) {
      constraintRows.push([{ text: lang === 'vi' ? 'Quy mô & Tuân thủ' : 'Scale & Compliance', style: 'metaKey' }, { text: constraints.scaleOrCompliance, style: 'metaVal' }]);
    }
    for (const cf of customFields) {
      constraintRows.push([{ text: cf.label, style: 'metaKey' }, { text: cf.value, style: 'metaVal' }]);
    }
    if (constraintRows.length > 0) {
      content.push(
        { text: lang === 'vi' ? 'Ràng buộc & Thông số đầu vào' : 'Input Constraints & Parameters', style: 'subHeading', margin: [0, 4, 0, 6] },
        {
          table: { widths: [140, '*'], body: constraintRows },
          layout: tableLayout(),
          margin: [0, 0, 0, 14],
        },
      );
    }

    if (res.status !== 'COMPLETE') {
      content.push({
        margin: [0, 6, 0, 12],
        table: {
          widths: ['*'],
          body: [
            [
              {
                fillColor: '#fffbeb',
                margin: [10, 8, 10, 8],
                stack: [
                  {
                    text:
                      lang === 'vi'
                        ? 'Cảnh báo: Báo cáo chưa hoàn thiện đầy đủ'
                        : 'Warning: Incomplete / Partial Research Report',
                    bold: true,
                    fontSize: 10.5,
                    color: '#92400e',
                  },
                  {
                    text:
                      lang === 'vi'
                        ? 'Kết quả chỉ bao gồm các thông tin đã được xác minh từ nguồn chính thức trong phạm vi thực thi. Vui lòng xem kỹ mục Giới hạn trước khi ra quyết định.'
                        : 'This report only includes evidence verified within the execution bounds. Review the Limitations section carefully.',
                    fontSize: 9.5,
                    color: '#78350f',
                    margin: [0, 3, 0, 0],
                  },
                ],
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 1,
          vLineWidth: () => 1,
          hLineColor: () => '#d97706',
          vLineColor: () => '#d97706',
        },
      });
    }

    // Automatic TOC page
    content.push({
      pageBreak: 'before',
      toc: {
        title: {
          text: lang === 'vi' ? 'Mục lục' : 'Table of Contents',
          style: 'sectionHeading',
          margin: [0, 0, 0, 10],
        },
      },
      pageBreakAfter: true,
    } as unknown as Content);

    let secNum = 1;
    const addSectionHeading = (viTitle: string, enTitle: string) => {
      const title = `${secNum++}. ${lang === 'vi' ? viTitle : enTitle}`;
      content.push({ text: title, style: 'sectionHeading', tocItem: true, margin: [0, 10, 0, 6] });
    };

    // 1. Executive Summary
    addSectionHeading('Tóm tắt điều hành', 'Executive Summary');
    content.push({ text: res.summary, style: 'bodyText', margin: [0, 0, 0, 8] });

    // 2. Problem Statement & Scope
    const bp = res.blueprint;
    if (bp?.projectFrame) {
      addSectionHeading('Bài toán, Phạm vi & Ràng buộc', 'Problem Statement & Scope');
      content.push({ text: bp.projectFrame.appGoal, style: 'bodyText', margin: [0, 0, 0, 6] });
      if (bp.projectFrame.functionalRequirements.length) {
        content.push(
          { text: lang === 'vi' ? 'Yêu cầu chức năng:' : 'Functional Requirements:', style: 'subHeading' },
          { ul: bp.projectFrame.functionalRequirements, style: 'bodyList' },
        );
      }
      if (bp.projectFrame.nonFunctionalPriorities.length) {
        content.push(
          { text: lang === 'vi' ? 'Ưu tiên phi chức năng:' : 'Non-Functional Priorities:', style: 'subHeading' },
          { ul: bp.projectFrame.nonFunctionalPriorities, style: 'bodyList' },
        );
      }
      if (bp.projectFrame.assumptionsAndConstraints.length) {
        content.push(
          { text: lang === 'vi' ? 'Giả định & Ràng buộc:' : 'Assumptions & Constraints:', style: 'subHeading' },
          { ul: bp.projectFrame.assumptionsAndConstraints, style: 'bodyList' },
        );
      }
    }

    // 3. Methodology & Source Coverage
    if (res.methodologySummary) {
      addSectionHeading('Phương pháp & Độ phủ nguồn', 'Research Methodology & Source Coverage');
      content.push({
        table: {
          widths: [150, '*'],
          body: [
            [
              { text: lang === 'vi' ? 'Cách tiếp cận' : 'Approach', style: 'metaKey' },
              { text: res.methodologySummary.approach, style: 'metaVal' },
            ],
            [
              { text: lang === 'vi' ? 'Nhóm nguồn đã tra cứu' : 'Publishers Queried', style: 'metaKey' },
              { text: res.methodologySummary.publishersQueried.map(formatPublisher).join(', ') || '—', style: 'metaVal' },
            ],
            [
              { text: lang === 'vi' ? 'Số nguồn xác minh' : 'Verified Sources', style: 'metaKey' },
              { text: `${res.methodologySummary.sourceCount}`, style: 'metaVal' },
            ],
            [
              { text: lang === 'vi' ? 'Đối chiếu thích ứng' : 'Adaptive Follow-Up', style: 'metaKey' },
              {
                text: res.methodologySummary.adaptiveFollowUpUsed
                  ? lang === 'vi' ? 'Có thực hiện truy vấn bổ sung' : 'Yes'
                  : lang === 'vi' ? 'Không cần bổ sung' : 'No',
                style: 'metaVal',
              },
            ],
          ],
        },
        layout: tableLayout(),
        margin: [0, 0, 0, 8],
      });
    }

    // 4. Technology Evaluation & Comparison Matrix
    if (res.comparisonMatrix?.length) {
      addSectionHeading('Đánh giá công nghệ & Ma trận so sánh', 'Technology Evaluation & Comparison Matrix');
      for (const option of res.comparisonMatrix) {
        content.push({
          text: `${option.optionName} (${formatCitations(option.evidenceIds, sourceIndexMap)})`,
          style: 'subHeading',
          margin: [0, 6, 0, 4],
        });
        const matrixBody: TableCell[][] = [
          [
            { text: lang === 'vi' ? 'Tiêu chí' : 'Criterion', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Mức độ' : 'Rating', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Đánh giá chi tiết' : 'Assessment', style: 'tableHeader' },
          ],
          ...option.criteria.map((c) => [
            { text: c.criterion, style: 'tableCellBold' },
            { text: RATING_LABELS[lang][c.rating], style: 'tableCell' },
            { text: c.assessment, style: 'tableCell' },
          ]),
        ];
        content.push({
          table: { headerRows: 1, dontBreakRows: true, widths: [120, 95, '*'], body: matrixBody },
          layout: tableLayout(),
          margin: [0, 0, 0, 4],
        });
        content.push({
          text: `${lang === 'vi' ? 'Phù hợp nhất cho' : 'Best for'}: ${option.bestFor} · ${lang === 'vi' ? 'Hạn chế' : 'Limitations'}: ${option.limitations}`,
          style: 'bodyText',
          margin: [0, 0, 0, 6],
        });
      }
    }

    // 5. Recommended Architecture & Tech Stack
    if (bp) {
      addSectionHeading('Kiến trúc đề xuất & Tech Stack', 'Recommended Architecture & Tech Stack');
      content.push(
        { text: bp.architectureOverview.patternName, style: 'subHeading' },
        { text: bp.architectureOverview.patternRationale, style: 'bodyText', margin: [0, 0, 0, 6] },
      );

      const diagramNode = buildArchitectureDiagramContent(bp, lang);
      if (diagramNode) {
        content.push(diagramNode);
      }

      if (bp.stackRecommendations.length > 0) {
        const stackBody: TableCell[][] = [
          [
            { text: lang === 'vi' ? 'Tầng' : 'Layer', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Khuyến nghị' : 'Recommended', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Thay thế' : 'Alternative', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Lý do & Đánh đổi' : 'Rationale & Trade-offs', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Nguồn' : 'Ref', style: 'tableHeader' },
          ],
          ...bp.stackRecommendations.map((item) => [
            { text: LAYER_LABELS[lang][item.layer] ?? item.layer, style: 'tableCellBold' },
            {
              text: `${item.recommendedChoice}${item.recommendedVersionOrTier ? ` (${item.recommendedVersionOrTier})` : ''}`,
              style: 'tableCell',
            },
            { text: item.alternativeChoice ?? '—', style: 'tableCell' },
            { text: `${item.fitRationale} ${lang === 'vi' ? 'Đánh đổi:' : 'Trade-offs:'} ${item.tradeoffs}`, style: 'tableCell' },
            { text: formatCitations(item.evidenceIds, sourceIndexMap), style: 'tableCell' },
          ]),
        ];
        content.push({
          table: { headerRows: 1, dontBreakRows: true, widths: [75, 95, 70, '*', 42], body: stackBody },
          layout: tableLayout(),
          margin: [0, 4, 0, 8],
        });
      }
    }

    // 6. Database, Security, Deployment & Conditional Costs
    if (bp && (bp.databaseAndDataModel || bp.deliveryAndOps)) {
      addSectionHeading('Cơ sở dữ liệu, Bảo mật, Triển khai & Chi phí', 'Database, Security, Deployment & Costs');
      if (bp.databaseAndDataModel) {
        content.push(
          { text: lang === 'vi' ? 'Cơ sở dữ liệu & Mô hình dữ liệu:' : 'Database & Data Model:', style: 'subHeading' },
          { text: `${bp.databaseAndDataModel.storageStrategy} (${formatCitations(bp.databaseAndDataModel.evidenceIds, sourceIndexMap)})`, style: 'bodyText' },
          ...(bp.databaseAndDataModel.keyEntitiesOrPatterns.length
            ? [{ text: `${lang === 'vi' ? 'Thực thể / Mẫu chính' : 'Key Entities/Patterns'}: ${bp.databaseAndDataModel.keyEntitiesOrPatterns.join(', ')}`, style: 'bodyText' } as Content]
            : []),
          { text: `${lang === 'vi' ? 'Sao lưu & Toàn vẹn' : 'Backup & Integrity'}: ${bp.databaseAndDataModel.backupAndIntegrity}`, style: 'bodyText', margin: [0, 0, 0, 6] },
        );
      }
      if (bp.deliveryAndOps) {
        content.push(
          { text: `${lang === 'vi' ? 'Triển khai & Mở rộng' : 'Deployment & Scaling'}: ${bp.deliveryAndOps.deploymentAndScaling}`, style: 'bodyText' },
          { text: `${lang === 'vi' ? 'Bảo mật & Kiểm thử' : 'Security & Testing'}: ${bp.deliveryAndOps.securityAndTestingBaseline}`, style: 'bodyText' },
          { text: `${lang === 'vi' ? 'Ước lượng chi phí có điều kiện' : 'Conditional Cost Estimate'}: ${bp.deliveryAndOps.conditionalCostEstimate}`, style: 'bodyText', margin: [0, 0, 0, 6] },
        );
      }
    }

    // 7. MVP Roadmap, Risks & Learning Skills
    if (bp && (bp.mvpRoadmap || bp.skillLinks.length > 0)) {
      addSectionHeading('Lộ trình MVP, Rủi ro & Kỹ năng cần học', 'MVP Roadmap, Risks & Learning Skills');
      if (bp.mvpRoadmap) {
        if (bp.mvpRoadmap.inScopeMvp.length) {
          content.push({ text: lang === 'vi' ? 'Trong phạm vi MVP:' : 'In-Scope MVP:', style: 'subHeading' }, { ul: bp.mvpRoadmap.inScopeMvp, style: 'bodyList' });
        }
        if (bp.mvpRoadmap.deferredPostMvp.length) {
          content.push({ text: lang === 'vi' ? 'Hoãn sau MVP:' : 'Deferred Post-MVP:', style: 'subHeading' }, { ul: bp.mvpRoadmap.deferredPostMvp, style: 'bodyList' });
        }
        if (bp.mvpRoadmap.milestones.length) {
          content.push({ text: lang === 'vi' ? 'Cột mốc triển khai:' : 'Milestones:', style: 'subHeading' }, { ul: bp.mvpRoadmap.milestones, style: 'bodyList' });
        }
        if (bp.mvpRoadmap.technicalRisks.length) {
          content.push({ text: lang === 'vi' ? 'Rủi ro kỹ thuật:' : 'Technical Risks:', style: 'subHeading' }, { ul: bp.mvpRoadmap.technicalRisks, style: 'bodyList' });
        }
      }
      if (bp.skillLinks.length > 0) {
        const skillBody: TableCell[][] = [
          [
            { text: lang === 'vi' ? 'Kỹ năng' : 'Skill', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Ưu tiên' : 'Priority', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Trạng thái NexEdu' : 'NexEdu Availability', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Lý do & Lộ trình' : 'Rationale & Roadmap', style: 'tableHeader' },
          ],
          ...bp.skillLinks.map((sk) => {
            const roadmapDisplay = sk.roadmapOrItemTitle ?? (sk.roadmapOrItemId && !sk.roadmapOrItemId.startsWith('/') ? sk.roadmapOrItemId : null);
            return [
              { text: sk.skillName, style: 'tableCellBold' },
              { text: PRIORITY_LABELS[lang][sk.priority], style: 'tableCell' },
              { text: CATALOG_LABELS[lang][sk.catalogStatus], style: 'tableCell' },
              { text: roadmapDisplay ? `${sk.whyNeeded} (${roadmapDisplay})` : sk.whyNeeded, style: 'tableCell' },
            ];
          }),
        ];
        content.push({
          table: { headerRows: 1, dontBreakRows: true, widths: [105, 65, 95, '*'], body: skillBody },
          layout: tableLayout(),
          margin: [0, 4, 0, 8],
        });
      }
    }

    // 8. Findings, Conflicts & Limitations
    if (res.findings.length > 0 || res.conflicts.length > 0 || res.limitations.length > 0 || res.nextCheck) {
      addSectionHeading('Bằng chứng, Mâu thuẫn & Giới hạn', 'Verified Findings, Conflicts & Limitations');
      if (res.findings.length > 0) {
        const findingsBody: TableCell[][] = [
          [
            { text: lang === 'vi' ? 'Trạng thái' : 'Status', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Phạm vi / Phiên bản' : 'Scope / Version', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Phát hiện' : 'Finding', style: 'tableHeader' },
            { text: lang === 'vi' ? 'Nguồn' : 'Ref', style: 'tableHeader' },
          ],
          ...res.findings.map((f) => [
            {
              text: FINDING_LABELS[lang][f.status],
              style: 'tableCellBold',
              color: f.status === 'SUPPORTED' ? '#15803d' : f.status === 'CONFLICTING' ? '#b45309' : '#b91c1c',
            },
            { text: f.scopeOrVersion, style: 'tableCell' },
            { text: f.claim, style: 'tableCell' },
            { text: formatCitations(f.evidenceIds, sourceIndexMap), style: 'tableCell' },
          ]),
        ];
        content.push({
          table: { headerRows: 1, dontBreakRows: true, widths: [75, 90, '*', 42], body: findingsBody },
          layout: tableLayout(),
          margin: [0, 0, 0, 8],
        });
      }
      if (res.conflicts.length > 0) {
        content.push({ text: lang === 'vi' ? 'Điểm mâu thuẫn giữa các nguồn:' : 'Source Conflicts:', style: 'subHeading' }, { ul: res.conflicts, style: 'bodyList' });
      }
      if (res.limitations.length > 0) {
        content.push({ text: lang === 'vi' ? 'Giới hạn nghiên cứu:' : 'Limitations:', style: 'subHeading' }, { ul: res.limitations, style: 'bodyList' });
      }
      if (res.nextCheck) {
        content.push({ text: `${lang === 'vi' ? 'Đề xuất kiểm tra tiếp theo' : 'Recommended Next Check'}: ${res.nextCheck}`, style: 'bodyText', margin: [0, 4, 0, 6] });
      }
    }

    // 9. Numbered References
    addSectionHeading('Tài liệu tham khảo', 'References');
    if (res.sources.length === 0) {
      content.push({ text: lang === 'vi' ? 'Không có nguồn tham khảo bên ngoài được đính kèm.' : 'No external references attached.', style: 'bodyText' });
    } else {
      const refBody: TableCell[][] = [
        [
          { text: '#', style: 'tableHeader' },
          { text: lang === 'vi' ? 'Tài liệu & Liên kết' : 'Title & Link', style: 'tableHeader' },
          { text: lang === 'vi' ? 'Nhà xuất bản' : 'Publisher', style: 'tableHeader' },
          { text: lang === 'vi' ? 'Phiên bản / Truy xuất' : 'Version / Retrieved', style: 'tableHeader' },
        ],
        ...res.sources.map((src, idx) => {
          const titleCell: TableCell = isSafeHttpsUrl(src.url)
            ? {
                stack: [
                  { text: src.title, link: src.url, color: '#1d4ed8', decoration: 'underline', fontSize: 9 },
                  { text: src.url, link: src.url, color: '#475569', fontSize: 7.5, margin: [0, 2, 0, 0] },
                ],
              }
            : { text: src.title, style: 'tableCell' };

          return [
            { text: `[${idx + 1}]`, style: 'tableCellBold' },
            titleCell,
            { text: formatPublisher(src.publisherKey), style: 'tableCell' },
            {
              text: `${src.publishedAtOrVersion ? `${src.publishedAtOrVersion} · ` : ''}${formatDate(src.retrievedAt, lang)}`,
              style: 'tableCell',
            },
          ];
        }),
      ];
      content.push({
        table: { headerRows: 1, dontBreakRows: true, widths: [28, '*', 105, 110], body: refBody },
        layout: tableLayout(),
      });
    }

    const docDefinition: TDocumentDefinitions = {
      pageSize: 'A4',
      pageMargins: [40, 52, 40, 48],
      info: {
        title: `NexEdu Research Report — ${task.goal.slice(0, 80)}`,
        author: 'NexEdu Research Advisor',
      },
      defaultStyle: {
        font: 'NotoSans',
        fontSize: 9.5,
        lineHeight: 1.3,
        color: '#1e293b',
      },
      styles: {
        brandKicker: { fontSize: 9, bold: true, color: '#1d4ed8', characterSpacing: 0.6 },
        coverTitle: { fontSize: 18, bold: true, color: '#0f172a', lineHeight: 1.2 },
        sectionHeading: { fontSize: 13, bold: true, color: '#1d4ed8' },
        subHeading: { fontSize: 10.5, bold: true, color: '#0f172a', margin: [0, 4, 0, 3] },
        diagramCaption: { fontSize: 9.5, bold: true, color: '#1e3a8a' },
        bodyText: { fontSize: 9.5, color: '#1e293b', margin: [0, 0, 0, 4] },
        bodyList: { fontSize: 9.5, color: '#1e293b', margin: [0, 0, 0, 6] },
        metaKey: { fontSize: 9, bold: true, color: '#334155', fillColor: '#f8fafc' },
        metaVal: { fontSize: 9, color: '#0f172a' },
        tableHeader: { fontSize: 8.5, bold: true, color: '#ffffff', fillColor: '#1d4ed8' },
        tableCell: { fontSize: 8.5, color: '#1e293b' },
        tableCellBold: { fontSize: 8.5, bold: true, color: '#0f172a' },
      },
      header: (currentPage) =>
        currentPage === 1
          ? null
          : {
              margin: [40, 18, 40, 0],
              columns: [
                { text: 'NexEdu · App & Technology Research Advisor', fontSize: 8, color: '#64748b' },
                { text: task.goal.slice(0, 55), fontSize: 8, color: '#64748b', alignment: 'right' },
              ],
            },
      footer: (currentPage, pageCount) => ({
        margin: [40, 10, 40, 0],
        columns: [
          { text: generatedAt, fontSize: 8, color: '#64748b' },
          {
            text: lang === 'vi' ? `Trang ${currentPage} / ${pageCount}` : `Page ${currentPage} / ${pageCount}`,
            fontSize: 8,
            color: '#64748b',
            alignment: 'right',
          },
        ],
      }),
      content,
    };

    const documentVirtualFs = new VirtualFileSystem(sharedVirtualFs);
    const urlResolver = new URLResolver(documentVirtualFs, sharedVirtualFs);
    urlResolver.setUrlAccessPolicy(() => false);
    const normalizedFontsDir = path.resolve(this.fontsDir);

    const printer = new PdfPrinter(
      {
        NotoSans: {
          normal: path.join(this.fontsDir, 'NotoSans-Regular.ttf'),
          bold: path.join(this.fontsDir, 'NotoSans-Bold.ttf'),
          italics: path.join(this.fontsDir, 'NotoSans-Italic.ttf'),
          bolditalics: path.join(this.fontsDir, 'NotoSans-BoldItalic.ttf'),
        },
      },
      documentVirtualFs,
      urlResolver,
      (filePath: string) => {
        const resolved = path.resolve(filePath);
        return resolved.startsWith(`${normalizedFontsDir}${path.sep}`);
      },
    );

    const pdfDoc = await printer.createPdfKitDocument(docDefinition);
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      pdfDoc.on('data', (chunk: Buffer | Uint8Array) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
      pdfDoc.on('error', reject);
      pdfDoc.end();
    });

    return { buffer, filename };
  }
}
