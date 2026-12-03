import type {
  AppTechBlueprintV1,
  ResearchFinding,
  ResearchCapabilityViewV1,
  ResearchInputSnapshotV1,
  ResearchResultV1,
} from './learning-research.js';
import { projectResearchReportEvidenceIds, researchReportDocumentV1Schema,
  type ResearchReportDocumentV1 } from './research-report-document.js';

type ResearchSourceSummary = ResearchResultV1['sources'][number];

export type ResearchReportInput = {
  goal: string;
  language: 'vi' | 'en';
  inputSnapshot?: ResearchInputSnapshotV1;
  capabilities?: ResearchCapabilityViewV1 | null;
  result: ResearchResultV1 & { reportDocument?: ResearchReportDocumentV1 };
};

type ReportSection<Id extends string, Data extends object> = Data & { id: Id; title: string };

const APPROX_A4_SUBSTANTIVE_CHARS = 2_800;

export type ResearchReportSections = {
  kind: 'REPORT' | 'QUICK_SUMMARY';
  document?: ResearchReportDocumentV1;
  sections: [
    ReportSection<'objectiveScope', {
      objective: string;
      inputSnapshot?: ResearchInputSnapshotV1;
      projectFrame?: AppTechBlueprintV1['projectFrame'];
    }>,
    ReportSection<'findingsAnalysis', {
      methodologySummary?: ResearchResultV1['methodologySummary'];
      findings: ResearchFinding[];
      comparisonMatrix?: ResearchResultV1['comparisonMatrix'];
      conflicts: string[];
      limitations: string[];
    }>,
    ReportSection<'recommendations', {
      blueprint?: AppTechBlueprintV1;
      nextCheck?: string;
    }>,
    ReportSection<'conclusion', {
      summary: string;
      provenanceMode?: NonNullable<ResearchResultV1['reportMeta']>['provenanceMode'];
      asOf: string;
    }>,
    ReportSection<'references', { sources: ResearchSourceSummary[] }>,
  ];
};

const SECTION_TITLES = {
  vi: ['Mục tiêu & Phạm vi', 'Phân tích phát hiện', 'Khuyến nghị', 'Kết luận', 'Tài liệu tham khảo'],
  en: ['Objective & Scope', 'Findings Analysis', 'Recommendations', 'Conclusion', 'References'],
} as const;

const PUBLISHER_LABELS: Record<string, string> = {
  'postgresql-docs': 'Tài liệu PostgreSQL',
  'w3c-standards': 'Tiêu chuẩn W3C',
  'nodejs-docs': 'Tài liệu Node.js',
  'react-docs': 'Tài liệu React',
  'owasp-cheatsheets': 'OWASP Cheat Sheet Series',
  'ietf-rfc': 'Chuẩn kỹ thuật IETF RFC',
  'nexedu-public-catalog': 'Catalog lộ trình NexEdu',
  'github-oss': 'Tài liệu mã nguồn mở GitHub',
  'python-docs': 'Tài liệu Python',
  'fastapi-docs': 'Tài liệu FastAPI',
  'sqlite-docs': 'Tài liệu SQLite',
  'docker-docs': 'Tài liệu Docker',
  'kubernetes-docs': 'Tài liệu Kubernetes',
  'mdn-docs': 'MDN Web Docs',
  'nextjs-docs': 'Tài liệu Next.js',
  'nestjs-docs': 'Tài liệu NestJS',
  'nexedu-catalog': 'Catalog lộ trình NexEdu',
};

const STACK_LAYER_LABELS = {
  vi: {
    FRONTEND: 'Frontend / UI', BACKEND: 'Backend / API', DATABASE: 'Cơ sở dữ liệu',
    AUTH_SECURITY: 'Xác thực & Bảo mật', API_REALTIME: 'API / Realtime', AI_INTEGRATION: 'Tích hợp AI',
    DEVOPS_HOSTING: 'Triển khai & Hosting', TESTING_MONITORING: 'Kiểm thử & Giám sát',
  },
  en: {
    FRONTEND: 'Frontend / UI', BACKEND: 'Backend / API', DATABASE: 'Database',
    AUTH_SECURITY: 'Auth & Security', API_REALTIME: 'API / Realtime', AI_INTEGRATION: 'AI Integration',
    DEVOPS_HOSTING: 'DevOps & Hosting', TESTING_MONITORING: 'Testing & Monitoring',
  },
} as const;

const CATALOG_STATUS_LABELS = {
  vi: { SUPPORTED: 'Có trên NexEdu', PREVIEW: 'NexEdu Preview', EXTERNAL_ONLY: 'Tài liệu ngoài' },
  en: { SUPPORTED: 'Available on NexEdu', PREVIEW: 'NexEdu preview', EXTERNAL_ONLY: 'External resource' },
} as const;

const SKILL_PRIORITY_LABELS = {
  vi: { CORE: 'Cốt lõi', RECOMMENDED: 'Khuyến nghị', OPTIONAL: 'Tùy chọn' },
  en: { CORE: 'Core', RECOMMENDED: 'Recommended', OPTIONAL: 'Optional' },
} as const;

function referencedEvidenceIds(result: ResearchResultV1): Set<string> {
  const blueprint = result.blueprint;
  return new Set([
    ...result.findings.flatMap((finding) => finding.evidenceIds),
    ...result.sources.filter(source => result.summary.includes(source.evidenceId)).map(source => source.evidenceId),
    ...(result.comparisonMatrix?.flatMap((option) => option.evidenceIds) ?? []),
    ...(blueprint?.stackRecommendations.flatMap((item) => item.evidenceIds) ?? []),
    ...(blueprint?.databaseAndDataModel?.evidenceIds ?? []),
    ...(blueprint?.skillLinks.flatMap((skill) => skill.evidenceId ? [skill.evidenceId] : []) ?? []),
  ]);
}

function hasSafeReferenceUrl(value: string | undefined, publisherKey?: string): boolean {
  if (!value) return false;
  if (value.startsWith('/') && !value.startsWith('//')) {
    return publisherKey === 'nexedu-catalog' || publisherKey === 'nexedu-public-catalog';
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function markdownReferenceUrl(url: string): string {
  return url.replace(/ /gu, '%20').replace(/\(/gu, '%28').replace(/\)/gu, '%29');
}

function markdownSourceLink(title: string, url: string | undefined, language: 'vi' | 'en', publisherKey?: string): string {
  if (!hasSafeReferenceUrl(url, publisherKey)) return title;
  const markdownUrl = markdownReferenceUrl(url!);
  if (/[\[\]]/u.test(title)) return `${title} — [${language === 'vi' ? 'Xem nguồn' : 'Open source'}](${markdownUrl})`;
  return `[${title}](${markdownUrl})`;
}

function removeEmptyMarkdownHeadings(text: string): string {
  const lines = text.split(/\r?\n/u);
  return lines.filter((line, index) => {
    if (!/^#{1,6}\s+\S/u.test(line)) return true;
    if (/^#\s/u.test(line)) return true;
    let next = index + 1;
    while (next < lines.length && !lines[next]!.trim()) next += 1;
    return next < lines.length && !/^#{1,6}\s+\S/u.test(lines[next]!);
  }).join('\n');
}

function formatReportTimestamp(value: string, language: 'vi' | 'en'): string {
  return new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: language === 'vi' ? 'Asia/Ho_Chi_Minh' : 'UTC',
  }).format(new Date(value));
}

function substantiveReportChars(result: ResearchResultV1): number {
  const blueprint = result.blueprint;
  const paragraphs = [
    result.summary,
    blueprint?.projectFrame.appGoal,
    ...blueprint?.projectFrame.functionalRequirements ?? [],
    ...blueprint?.projectFrame.nonFunctionalPriorities ?? [],
    ...blueprint?.projectFrame.assumptionsAndConstraints ?? [],
    ...result.findings.map((finding) => finding.claim),
    ...result.comparisonMatrix?.flatMap((option) => [
      option.optionName,
      option.bestFor,
      option.limitations,
      ...option.criteria.flatMap((criterion) => [criterion.criterion, criterion.assessment]),
    ]) ?? [],
    ...result.conflicts,
    ...result.limitations,
    blueprint?.architectureOverview.patternRationale,
    blueprint?.architectureOverview.patternName,
    ...blueprint?.architectureOverview.componentFlow ?? [],
    ...blueprint?.stackRecommendations.flatMap((item) => [item.recommendedChoice, item.alternativeChoice ?? '', item.fitRationale, item.tradeoffs]) ?? [],
    blueprint?.databaseAndDataModel?.storageStrategy,
    ...blueprint?.databaseAndDataModel?.keyEntitiesOrPatterns ?? [],
    blueprint?.databaseAndDataModel?.backupAndIntegrity,
    blueprint?.deliveryAndOps?.deploymentAndScaling,
    blueprint?.deliveryAndOps?.securityAndTestingBaseline,
    blueprint?.deliveryAndOps?.conditionalCostEstimate,
    ...blueprint?.mvpRoadmap?.inScopeMvp ?? [],
    ...blueprint?.mvpRoadmap?.deferredPostMvp ?? [],
    ...blueprint?.mvpRoadmap?.milestones ?? [],
    ...blueprint?.mvpRoadmap?.technicalRisks ?? [],
    ...blueprint?.skillLinks.flatMap((skill) => [skill.skillName, skill.whyNeeded]) ?? [],
    result.nextCheck,
  ].filter((value): value is string => Boolean(value?.trim()));
  const distinct = new Map(paragraphs.map((value) => [value.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('vi-VN'), value.trim()]));
  return [...distinct.values()].reduce((total, value) => total + value.replace(/\s/gu, '').length, 0);
}

export function buildResearchReportSections(input: ResearchReportInput): ResearchReportSections {
  const { result } = input;
  const document = result.reportDocument ? researchReportDocumentV1Schema.parse(result.reportDocument) : undefined;
  const usedEvidenceIds = document ? new Set(projectResearchReportEvidenceIds(document)) : referencedEvidenceIds(result);
  const sources = result.sources.filter((source) => usedEvidenceIds.has(source.evidenceId) && hasSafeReferenceUrl(source.url, source.publisherKey));
  const projectFrame = result.blueprint?.projectFrame;
  const titles = SECTION_TITLES[input.language];

  return {
    // shortcut: 2,800 distinct generated-content characters approximate an A4 page; revisit if measured PDF pagination becomes available.
    kind: document?.disposition ?? result.reportMeta?.disposition ?? (substantiveReportChars(result) >= APPROX_A4_SUBSTANTIVE_CHARS ? 'REPORT' : 'QUICK_SUMMARY'),
    ...(document ? { document } : {}),
    sections: [
      { id: 'objectiveScope', title: titles[0], objective: input.goal, inputSnapshot: input.inputSnapshot, projectFrame },
      {
        id: 'findingsAnalysis',
        title: titles[1],
        methodologySummary: result.methodologySummary,
        findings: result.findings,
        comparisonMatrix: result.comparisonMatrix,
        conflicts: result.conflicts,
        limitations: result.limitations,
      },
      { id: 'recommendations', title: titles[2], blueprint: result.blueprint, nextCheck: result.nextCheck },
      {
        id: 'conclusion',
        title: titles[3],
        summary: result.summary,
        provenanceMode: result.reportMeta?.provenanceMode,
        asOf: result.asOf,
      },
      { id: 'references', title: titles[4], sources },
    ],
  };
}

function citations(evidenceIds: string[], sourceNumbers: ReadonlyMap<string, number>): string {
  const numbers = [...new Set(evidenceIds)].map((id) => sourceNumbers.get(id)).filter((n): n is number => n !== undefined);
  return numbers.length ? numbers.map((number) => `[${number}]`).join(', ') : '';
}

function summaryWithReferences(summary: string, sourceNumbers: ReadonlyMap<string, number>): string {
  let text = summary;
  for (const [id, number] of sourceNumbers) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    text = text.replace(new RegExp(`(?<![\\w-])${escaped}(?![\\w-])`, 'gu'), `[${number}]`);
  }
  return text;
}

type ResearchReadingCell = { text: string; assertionIds: string[]; citationNumbers: number[] };
export type ResearchReadingBlock =
  | (ResearchReadingCell & { kind: 'PARAGRAPH' })
  | { kind: 'LIST'; items: ResearchReadingCell[] }
  | { kind: 'TABLE'; headers: ResearchReadingCell[]; rows: ResearchReadingCell[][] };

/** One reading projection for Web, Markdown and typed PDF blocks. */
export function projectCanonicalResearchReport(input: ResearchReportInput): {
  title: string; summary: string; summaryCitations: number[]; sections: Array<{ title: string; blocks: ResearchReadingBlock[] }>;
  sources: ResearchSourceSummary[];
} | undefined {
  const report = buildResearchReportSections(input);
  const document = report.document;
  if (!document) return undefined;
  const vi = document.language === 'vi';
  const sources = report.sections[4].sources.map(source => ({ ...source,
    ...(source.licenseUrl && !hasSafeReferenceUrl(source.licenseUrl) ? { licenseUrl: undefined } : {}),
  }));
  const numbers = new Map(sources.map((source, index) => [source.evidenceId, index + 1]));
  const assertions = new Map(document.assertions.map(assertion => [assertion.assertionId, assertion]));
  const evidenceFor = (ids: string[], seen = new Set<string>()): string[] => ids.flatMap(id => {
    if (seen.has(id)) return [];
    seen.add(id);
    const assertion = assertions.get(id);
    return assertion?.kind === 'VERIFIED_FACT' ? assertion.evidenceAnchors.map(anchor => anchor.evidenceId)
      : assertion?.kind === 'INFORMED_RECOMMENDATION' ? evidenceFor(assertion.basisAssertionIds, seen) : [];
  });
  const readingText = (text: string, ids: string[]) => {
    const citationNumbers = [...new Set(evidenceFor(ids))].flatMap(id => numbers.has(id) ? [numbers.get(id)!] : []);
    const kinds = ids.map(id => assertions.get(id)?.kind);
    const qualifier = kinds.includes('INFORMED_RECOMMENDATION') ? (vi ? 'Đề xuất' : 'Recommendation')
      : kinds.includes('ASSUMPTION') ? (vi ? 'Giả định' : 'Assumption') : '';
    return { text: `${text.replace(/\r?\n/gu, ' ')}${qualifier ? ` (${qualifier})` : ''}`, citationNumbers };
  };
  const sections = document.sections.map(section => ({ title: section.title, blocks: section.blocks.map(block => {
    if (block.kind === 'PARAGRAPH') return { ...block, ...readingText(block.text, block.assertionIds) };
    if (block.kind === 'LIST') return { ...block, items: block.items.map(item => ({ ...item, ...readingText(item.text, item.assertionIds) })) };
    return { ...block, headers: block.headers.map(cell => ({ ...cell, ...readingText(cell.text, cell.assertionIds) })),
      rows: block.rows.map(row => row.map(cell => ({ ...cell, ...readingText(cell.text, cell.assertionIds) }))) };
  }) }));
  const recommendations = document.assertions.filter(assertion => assertion.kind === 'INFORMED_RECOMMENDATION');
  if (recommendations.length) sections.push({ title: vi ? 'Cơ sở và đánh đổi của đề xuất' : 'Recommendation rationale and tradeoffs',
    blocks: recommendations.map(assertion => ({ kind: 'PARAGRAPH' as const, assertionIds: [assertion.assertionId],
      ...readingText(`${assertion.text} ${assertion.rationale} ${assertion.tradeoffs.join(' ')}${assertion.basisType === 'MODEL_KNOWLEDGE'
        ? vi ? ' Cơ sở là kiến thức mô hình, chưa được kiểm chứng bằng nguồn ngoài.' : ' Based on model knowledge, not externally verified.' : ''}`, [assertion.assertionId]) })) });
  const assumptions = document.assertions.filter(assertion => assertion.kind === 'ASSUMPTION');
  if (assumptions.length) sections.push({ title: vi ? 'Giả định' : 'Assumptions', blocks: [{ kind: 'LIST', items: assumptions.map(assertion => ({
    ...readingText(`${assertion.text} (${assertion.basis === 'USER' ? vi ? 'Theo yêu cầu' : 'User supplied' : vi ? 'Suy luận để nghiên cứu' : 'Inferred for research'})`, [assertion.assertionId]),
    assertionIds: [assertion.assertionId],
  })) }] });
  if (document.materialLimitations.length) sections.push({ title: vi ? 'Giới hạn cần cân nhắc' : 'Material limitations', blocks: [{ kind: 'LIST',
    items: document.materialLimitations.map(item => ({ ...item, ...readingText(item.text, item.assertionIds) })) }] });
  const summary = readingText(document.summary, document.summaryAssertionIds);
  return { title: document.title.replace(/\r?\n/gu, ' '), summary: summary.text, summaryCitations: summary.citationNumbers, sections, sources };
}

function canonicalResearchMarkdown(input: ResearchReportInput): string | undefined {
  const report = projectCanonicalResearchReport(input);
  if (!report) return undefined;
  const escapeText = (value: string) => value.replace(/\r?\n/gu, ' ').replace(/[\\`*_{}\[\]()#+.!|>~<>-]/gu, '\\$&');
  const cell = (value: { text: string; citationNumbers: number[] }) => `${escapeText(value.text)}${value.citationNumbers.length ? ` ${value.citationNumbers.map(number => `[${number}]`).join(', ')}` : ''}`;
  const lines = [`# ${escapeText(report.title)}`, '', cell({ text: report.summary, citationNumbers: report.summaryCitations })];
  for (const section of report.sections) {
    lines.push('', `## ${escapeText(section.title)}`, '');
    for (const block of section.blocks) {
      if (block.kind === 'PARAGRAPH') lines.push(cell(block), '');
      else if (block.kind === 'LIST') lines.push(...block.items.map(item => `- ${cell(item)}`), '');
      else lines.push(`| ${block.headers.map(cell).join(' | ')} |`,
        `| ${block.headers.map(() => '---').join(' | ')} |`, ...block.rows.map(row => `| ${row.map(cell).join(' | ')} |`), '');
    }
  }
  if (report.sources.length) lines.push('', `## ${input.language === 'vi' ? 'Nguồn tham khảo' : 'References'}`, '',
    ...report.sources.flatMap((source, index) => [
      `[${index + 1}] ${markdownSourceLink(source.title, source.url, input.language, source.publisherKey)}${source.publishedAtOrVersion ? ` (${source.publishedAtOrVersion})` : ''}`,
      ...(source.attribution ? [source.attribution] : []),
      ...(hasSafeReferenceUrl(source.licenseUrl) ? [`[${input.language === 'vi' ? 'Điều khoản sử dụng' : 'License'}](${markdownReferenceUrl(source.licenseUrl!)})`] : []),
    ]));
  return lines.join('\n').trim();
}

export function buildResearchQuickSummary(input: ResearchReportInput): string {
  const canonical = canonicalResearchMarkdown(input);
  if (canonical) return canonical;
  const report = buildResearchReportSections(input);
  const [scope, analysis, recommendations, , references] = report.sections;
  const sourceNumbers = new Map(references.sources.map((source, index) => [source.evidenceId, index + 1]));
  const modelOnly = input.result.reportMeta?.provenanceMode === 'MODEL_ONLY_ADVISORY';
  const vi = input.language === 'vi';
  const lines = [vi
    ? 'Dưới đây là một số kết quả và đề xuất nhanh cho yêu cầu của bạn.'
    : 'Here is a quick summary of findings and recommendations for your request.', '', summaryWithReferences(input.result.summary, sourceNumbers)];

  if (modelOnly) lines.push('', vi
    ? 'Lưu ý: đây là tư vấn từ kiến thức mô hình, chưa được đối chiếu với tài liệu nguồn ngoài.'
    : 'Note: this is model knowledge advice and has not been checked against external sources.');
  if (scope.projectFrame) {
    const frame = scope.projectFrame;
    lines.push('', `- ${vi ? 'Mục tiêu dự án' : 'Project objective'}: ${frame.appGoal}`);
    for (const [label, items] of [
      [vi ? 'Yêu cầu chức năng' : 'Functional requirements', frame.functionalRequirements],
      [vi ? 'Ưu tiên phi chức năng' : 'Non-functional priorities', frame.nonFunctionalPriorities],
      [vi ? 'Giả định & ràng buộc' : 'Assumptions & constraints', frame.assumptionsAndConstraints],
    ] as const) for (const item of items) lines.push(`- ${label}: ${item}`);
  }
  if (analysis.findings.length || analysis.comparisonMatrix?.length) lines.push('', `## ${vi ? 'Kết quả tìm được' : 'Findings'}`, '');
  for (const finding of analysis.findings) {
    const refs = citations(finding.evidenceIds, sourceNumbers);
    const qualifier = finding.provenance === 'MODEL_KNOWLEDGE_UNVERIFIED' || modelOnly
      ? vi ? 'chưa kiểm chứng ngoài' : 'not externally verified'
      : finding.status === 'CONFLICTING'
        ? vi ? 'có nguồn mâu thuẫn' : 'conflicting sources'
        : finding.status === 'INSUFFICIENT'
          ? vi ? 'cần thêm nguồn đối chiếu' : 'needs further evidence'
        : !refs
          ? vi ? 'chưa có nguồn tham chiếu hợp lệ' : 'no valid source reference'
          : '';
    const scope = /^(?:n\/?a|unknown|chưa xác định)$/iu.test(finding.scopeOrVersion) ? '' : ` (${finding.scopeOrVersion})`;
    lines.push(`- ${finding.claim}${scope}${qualifier ? ` — ${qualifier}` : ''}${refs ? ` (${refs})` : ''}`);
  }
  for (const option of analysis.comparisonMatrix ?? []) {
    const refs = citations(option.evidenceIds, sourceNumbers);
    const ratings = vi
      ? { STRONG: 'phù hợp', MODERATE: 'đáp ứng một phần', WEAK: 'hạn chế', UNKNOWN: 'cần đối chiếu thêm' }
      : { STRONG: 'suitable', MODERATE: 'partially suitable', WEAK: 'limited', UNKNOWN: 'needs further verification' };
    lines.push(`- **${option.optionName}:** ${option.criteria.map((item) => `${item.criterion}: ${item.assessment} (${ratings[item.rating]})`).join('; ')}; ${vi ? 'phù hợp nhất' : 'best for'}: ${option.bestFor}; ${vi ? 'hạn chế' : 'limitations'}: ${option.limitations}${refs ? ` (${refs})` : ''}`);
  }
  const blueprint = recommendations.blueprint;
  if (blueprint || recommendations.nextCheck) lines.push('', `## ${vi ? 'Gợi ý tiếp theo' : 'Suggested next steps'}`, '');
  if (blueprint) {
    lines.push('', `- ${vi ? 'Kiến trúc' : 'Architecture'}: ${blueprint.architectureOverview.patternName}. ${blueprint.architectureOverview.patternRationale}`);
    for (const step of blueprint.architectureOverview.componentFlow) lines.push(`  - ${step}`);
  }
  for (const item of blueprint?.stackRecommendations ?? []) {
    const refs = citations(item.evidenceIds, sourceNumbers);
    lines.push(`- ${STACK_LAYER_LABELS[input.language][item.layer]}: ${item.recommendedChoice}${item.recommendedVersionOrTier ? ` (${item.recommendedVersionOrTier})` : ''}${item.alternativeChoice ? `; ${vi ? 'phương án khác' : 'alternative'}: ${item.alternativeChoice}` : ''}. ${item.fitRationale} ${vi ? 'Đánh đổi' : 'Trade-offs'}: ${item.tradeoffs}${refs ? ` (${refs})` : ''}`);
  }
  if (blueprint?.databaseAndDataModel) {
    const database = blueprint.databaseAndDataModel;
    const refs = citations(database.evidenceIds, sourceNumbers);
    lines.push(`- ${vi ? 'Dữ liệu' : 'Data'}: ${database.storageStrategy}; ${database.keyEntitiesOrPatterns.join(', ')}; ${database.backupAndIntegrity}${refs ? ` (${refs})` : ''}`);
  }
  if (blueprint?.deliveryAndOps) lines.push(`- ${vi ? 'Vận hành' : 'Operations'}: ${blueprint.deliveryAndOps.deploymentAndScaling}; ${blueprint.deliveryAndOps.securityAndTestingBaseline}; ${blueprint.deliveryAndOps.conditionalCostEstimate}`);
  if (blueprint?.mvpRoadmap) {
    const roadmap = blueprint.mvpRoadmap;
    for (const [label, items] of [
      [vi ? 'Trong phạm vi MVP' : 'In MVP', roadmap.inScopeMvp],
      [vi ? 'Để sau MVP' : 'Deferred', roadmap.deferredPostMvp],
      [vi ? 'Cột mốc' : 'Milestones', roadmap.milestones],
      [vi ? 'Rủi ro kỹ thuật' : 'Technical risks', roadmap.technicalRisks],
    ] as const) for (const item of items) lines.push(`- ${label}: ${item}`);
  }
  for (const skill of blueprint?.skillLinks ?? []) {
    const refs = citations(skill.evidenceId ? [skill.evidenceId] : [], sourceNumbers);
    lines.push(`- ${skill.skillName} (${SKILL_PRIORITY_LABELS[input.language][skill.priority]}; ${CATALOG_STATUS_LABELS[input.language][skill.catalogStatus]})${skill.roadmapOrItemTitle ? ` — NexEdu: ${skill.roadmapOrItemTitle}` : ''}: ${skill.whyNeeded}${refs ? ` (${refs})` : ''}`);
  }
  if (recommendations.nextCheck) lines.push('', recommendations.nextCheck);
  if (analysis.conflicts.length || analysis.limitations.length) lines.push('', `## ${vi ? 'Điểm cần làm rõ' : 'Open questions'}`, '');
  if (analysis.conflicts.length) lines.push('', ...analysis.conflicts.map((conflict) => `- ${vi ? 'Mâu thuẫn' : 'Conflict'}: ${conflict}`));
  if (analysis.limitations.length) lines.push('', ...analysis.limitations.map((limitation) => `- ${limitation}`));
  if (references.sources.length) lines.push('', `## ${vi ? 'Nguồn tham khảo' : 'References'}`, '');
  for (const [index, source] of references.sources.entries()) {
    const publisher = input.capabilities?.approvedPublishers.find((item) => item.publisherKey === source.publisherKey)?.label
      ?? PUBLISHER_LABELS[source.publisherKey]
      ?? (vi ? 'Tài liệu kỹ thuật chính thức' : 'Official technical documentation');
    lines.push('', `[${index + 1}] ${markdownSourceLink(source.title, source.url, input.language, source.publisherKey)} (${publisher}${source.publishedAtOrVersion ? ` · ${source.publishedAtOrVersion}` : ''})`);
    if (source.attribution) lines.push(`  ${source.attribution}`);
    if (hasSafeReferenceUrl(source.licenseUrl)) lines.push(`  [${vi ? 'Điều khoản sử dụng' : 'License'}](${markdownReferenceUrl(source.licenseUrl!)})`);
  }
  lines.push('', vi
    ? 'Bạn có thể gửi thêm nguồn hoặc phiên bản cụ thể để đối chiếu sâu hơn.'
    : 'You can share a specific source or version for a closer comparison.');
  return lines.join('\n');
}

export function formatResearchReportMarkdown(input: ResearchReportInput): string {
  if (input.result.reportText) {
    const modelOnly = input.result.reportMeta?.provenanceMode === 'MODEL_ONLY_ADVISORY';
    const notice = input.language === 'vi'
      ? 'Tư vấn dựa trên kiến thức mô hình — chưa đối chiếu tài liệu nguồn ngoài.'
      : 'Model-only advisory — not verified against external sources.';
    const vi = input.language === 'vi';
    const lines = modelOnly ? [`> ${notice}`, '', removeEmptyMarkdownHeadings(input.result.reportText)] : [removeEmptyMarkdownHeadings(input.result.reportText)];
    const conflicts = input.result.conflicts.map((value) => value.trim()).filter(Boolean);
    const limitations = input.result.limitations
      .map((value) => value.trim())
      .filter((value) => value && !conflicts.some((conflict) => value.includes(conflict)));
    const inertMarkdownText = (value: string) => value.replace(/[\r\n]+/gu, ' ').replace(/\]\(/gu, '] (');
    if (conflicts.length || limitations.length) {
      lines.push('', `## ${vi ? 'Giới hạn và điểm cần làm rõ' : 'Limitations and conflicts'}`, '');
      for (const value of limitations) lines.push(`- ${inertMarkdownText(value)}`);
      for (const value of conflicts) lines.push(`- ${vi ? 'Mâu thuẫn' : 'Conflict'}: ${inertMarkdownText(value)}`);
    }
    const sources = input.result.sources;
    if (sources.length) lines.push('', `## ${vi ? 'Tài liệu tham khảo' : 'References'}`, '');
    for (const [index, source] of sources.entries()) {
      lines.push('', `[${index + 1}] ${markdownSourceLink(source.title, source.url, input.language, source.publisherKey)}${source.publishedAtOrVersion ? ` (${source.publishedAtOrVersion})` : ''}`);
      if (source.attribution) lines.push(`  ${source.attribution}`);
      if (hasSafeReferenceUrl(source.licenseUrl)) lines.push(`  [${vi ? 'Điều khoản sử dụng' : 'License'}](${markdownReferenceUrl(source.licenseUrl!)})`);
    }
    return lines.join('\n');
  }
  const canonical = canonicalResearchMarkdown(input);
  if (canonical) return canonical;
  const report = buildResearchReportSections(input);
  if (report.kind === 'QUICK_SUMMARY') return buildResearchQuickSummary(input);
  const [scope, analysis, recommendations, conclusion, references] = report.sections;
  const { result } = input;
  const modelOnly = conclusion.provenanceMode === 'MODEL_ONLY_ADVISORY';
  const sourceNumbers = new Map(references.sources.map((source, index) => [source.evidenceId, index + 1]));
  const lines = [
    `# ${input.language === 'vi' ? 'Báo cáo nghiên cứu NexEdu' : 'NexEdu Research Report'}`,
    '',
    `- **${input.language === 'vi' ? 'Cập nhật' : 'Updated'}:** ${formatReportTimestamp(conclusion.asOf, input.language)}`,
  ];

  if (modelOnly) lines.push('', input.language === 'vi'
    ? '> Tư vấn dựa trên kiến thức mô hình — chưa đối chiếu tài liệu nguồn ngoài.'
    : '> Model knowledge advisory — not verified against external sources.');

  lines.push('', `## ${scope.title}`, scope.objective);
  const constraints = scope.inputSnapshot?.constraints;
  const constraintValues = [
    constraints?.appType && (input.language === 'vi' ? `Loại ứng dụng: ${constraints.appType}` : `Application type: ${constraints.appType}`),
    constraints?.teamSize && (input.language === 'vi' ? `Quy mô đội ngũ: ${constraints.teamSize}` : `Team size: ${constraints.teamSize}`),
    constraints?.timeline && (input.language === 'vi' ? `Thời gian: ${constraints.timeline}` : `Timeline: ${constraints.timeline}`),
    constraints?.budget && (input.language === 'vi' ? `Ngân sách: ${constraints.budget}` : `Budget: ${constraints.budget}`),
    constraints?.scaleOrCompliance && (input.language === 'vi' ? `Quy mô & tuân thủ: ${constraints.scaleOrCompliance}` : `Scale & compliance: ${constraints.scaleOrCompliance}`),
    ...(constraints?.customFields ?? []).map((field) => `${field.label}: ${field.value}`),
    ...(result.reportMeta?.customConstraintsApplied ?? []).map((field) => `${field.label}: ${field.value}`),
  ].filter((value): value is string => Boolean(value));
  const uniqueConstraints = [...new Set(constraintValues)];
  if (scope.inputSnapshot?.additionalContext) uniqueConstraints.push(scope.inputSnapshot.additionalContext);
  if (uniqueConstraints.length) lines.push('', ...uniqueConstraints.map((item) => `- ${item}`));
  if (scope.projectFrame) {
    const frame = scope.projectFrame;
    lines.push('', `**${input.language === 'vi' ? 'Mục tiêu dự án' : 'Project objective'}:** ${frame.appGoal}`);
    for (const [label, items] of [
      [input.language === 'vi' ? 'Yêu cầu chức năng' : 'Functional requirements', frame.functionalRequirements],
      [input.language === 'vi' ? 'Ưu tiên phi chức năng' : 'Non-functional priorities', frame.nonFunctionalPriorities],
      [input.language === 'vi' ? 'Giả định & ràng buộc' : 'Assumptions & constraints', frame.assumptionsAndConstraints],
    ] as const) {
      if (items.length) lines.push('', `**${label}:**`, ...items.map((item) => `- ${item}`));
    }
  }

  const hasAnalysis = Boolean(analysis.methodologySummary || analysis.findings.length || analysis.comparisonMatrix?.length || analysis.conflicts.length || analysis.limitations.length);
  if (hasAnalysis) lines.push('', `## ${analysis.title}`);
  if (analysis.methodologySummary) {
    const method = analysis.methodologySummary;
    lines.push('', `**${input.language === 'vi' ? 'Phương pháp' : 'Method'}:** ${method.approach}`);
  }
  for (const option of analysis.comparisonMatrix ?? []) {
    const refs = citations(option.evidenceIds, sourceNumbers);
    const ratingLabels = input.language === 'vi'
      ? { STRONG: 'Phù hợp', MODERATE: 'Đáp ứng một phần', WEAK: 'Hạn chế', UNKNOWN: 'Cần đối chiếu thêm' }
      : { STRONG: 'Suitable', MODERATE: 'Partially suitable', WEAK: 'Limited', UNKNOWN: 'Needs further verification' };
    lines.push('', `### ${option.optionName}`, ...option.criteria.map((item) => `- **${item.criterion}:** ${item.assessment} (${ratingLabels[item.rating]})`),
      `- **${input.language === 'vi' ? 'Phù hợp nhất cho' : 'Best for'}:** ${option.bestFor}`,
      `- **${input.language === 'vi' ? 'Hạn chế' : 'Limitations'}:** ${option.limitations}${refs ? ` (${refs})` : ''}`);
  }
  for (const finding of analysis.findings) {
    const refs = citations(finding.evidenceIds, sourceNumbers);
    const qualifier = finding.provenance === 'MODEL_KNOWLEDGE_UNVERIFIED' || modelOnly
      ? input.language === 'vi' ? 'Chưa kiểm chứng ngoài' : 'Not externally verified'
      : finding.status === 'CONFLICTING'
        ? input.language === 'vi' ? 'Có nguồn mâu thuẫn' : 'Conflicting sources'
        : finding.status === 'INSUFFICIENT'
          ? input.language === 'vi' ? 'Cần thêm nguồn đối chiếu' : 'Needs further evidence'
          : !refs
            ? input.language === 'vi' ? 'Chưa có nguồn tham chiếu hợp lệ' : 'No valid source reference'
          : null;
    const scopeLabel = /^(?:n\/?a|unknown|chưa xác định)$/iu.test(finding.scopeOrVersion) ? '' : ` (${finding.scopeOrVersion})`;
    lines.push(`- ${finding.claim}${scopeLabel}${qualifier ? ` — ${qualifier}` : ''}${refs ? ` (${refs})` : ''}`);
  }
  for (const conflict of analysis.conflicts) lines.push(`- ${input.language === 'vi' ? 'Mâu thuẫn' : 'Conflict'}: ${conflict}`);
  for (const limitation of analysis.limitations) lines.push(`- ${limitation}`);

  const hasRecommendations = Boolean(recommendations.blueprint || recommendations.nextCheck);
  if (hasRecommendations) lines.push('', `## ${recommendations.title}`);
  const blueprint = recommendations.blueprint;
  if (blueprint) {
    const architecture = blueprint.architectureOverview;
    lines.push('', `### ${input.language === 'vi' ? 'Kiến trúc đề xuất' : 'Recommended architecture'}: ${architecture.patternName}`, architecture.patternRationale);
    if (architecture.componentFlow.length) lines.push('', ...architecture.componentFlow.map((step, index) => `${index + 1}. ${step}`));
    if (blueprint.stackRecommendations.length) {
      lines.push('', `### ${input.language === 'vi' ? 'Công nghệ khuyến nghị' : 'Recommended technologies'}`);
      for (const item of blueprint.stackRecommendations) {
        const refs = citations(item.evidenceIds, sourceNumbers);
        lines.push(`- **${STACK_LAYER_LABELS[input.language][item.layer]}: ${item.recommendedChoice}${item.recommendedVersionOrTier ? ` (${item.recommendedVersionOrTier})` : ''}**${item.alternativeChoice ? `; ${input.language === 'vi' ? 'phương án khác' : 'alternative'}: ${item.alternativeChoice}` : ''}. ${item.fitRationale} ${input.language === 'vi' ? 'Đánh đổi' : 'Trade-offs'}: ${item.tradeoffs}${refs ? ` (${refs})` : ''}`);
      }
    }
    if (blueprint.databaseAndDataModel) {
      const database = blueprint.databaseAndDataModel;
      const refs = citations(database.evidenceIds, sourceNumbers);
      lines.push('', `### ${input.language === 'vi' ? 'Dữ liệu & lưu trữ' : 'Data & storage'}`, `- ${database.storageStrategy}`, ...database.keyEntitiesOrPatterns.map((item) => `- ${item}`), `- ${database.backupAndIntegrity}${refs ? ` (${refs})` : ''}`);
    }
    if (blueprint.deliveryAndOps) {
      const ops = blueprint.deliveryAndOps;
      lines.push('', `### ${input.language === 'vi' ? 'Triển khai & vận hành' : 'Delivery & operations'}`, `- ${ops.deploymentAndScaling}`, `- ${ops.securityAndTestingBaseline}`, `- ${input.language === 'vi' ? 'Ước lượng chi phí có điều kiện' : 'Conditional cost estimate'}: ${ops.conditionalCostEstimate}`);
    }
    if (blueprint.mvpRoadmap) {
      const roadmap = blueprint.mvpRoadmap;
      lines.push('', `### ${input.language === 'vi' ? 'Lộ trình & rủi ro' : 'Roadmap & risks'}`);
      for (const [label, items] of [
        [input.language === 'vi' ? 'Trong MVP' : 'In MVP', roadmap.inScopeMvp],
        [input.language === 'vi' ? 'Hoãn lại' : 'Deferred', roadmap.deferredPostMvp],
        [input.language === 'vi' ? 'Cột mốc' : 'Milestones', roadmap.milestones],
        [input.language === 'vi' ? 'Rủi ro kỹ thuật' : 'Technical risks', roadmap.technicalRisks],
      ] as const) if (items.length) lines.push(`**${label}:**`, ...items.map((item) => `- ${item}`));
    }
    if (blueprint.skillLinks.length) {
      lines.push('', `### ${input.language === 'vi' ? 'Kỹ năng cần học' : 'Skills to learn'}`);
      for (const skill of blueprint.skillLinks) {
        const refs = citations(skill.evidenceId ? [skill.evidenceId] : [], sourceNumbers);
        lines.push(`- [${SKILL_PRIORITY_LABELS[input.language][skill.priority]}] **${skill.skillName}** (${CATALOG_STATUS_LABELS[input.language][skill.catalogStatus]})${skill.roadmapOrItemTitle ? ` — NexEdu: ${skill.roadmapOrItemTitle}` : ''}: ${skill.whyNeeded}${refs ? ` (${refs})` : ''}`);
      }
    }
  }
  if (recommendations.nextCheck) lines.push('', `**${input.language === 'vi' ? 'Đề xuất tiếp theo' : 'Next check'}:** ${recommendations.nextCheck}`);

  lines.push('', `## ${conclusion.title}`, summaryWithReferences(conclusion.summary, sourceNumbers));

  if (references.sources.length) lines.push('', `## ${references.title}`);
  for (const [index, source] of references.sources.entries()) {
    const title = markdownSourceLink(source.title, source.url, input.language, source.publisherKey);
    const publisher = input.capabilities?.approvedPublishers.find((item) => item.publisherKey === source.publisherKey)?.label
      ?? PUBLISHER_LABELS[source.publisherKey]
      ?? (input.language === 'vi' ? 'Tài liệu kỹ thuật chính thức' : 'Official technical documentation');
    lines.push('', `[${index + 1}] ${title} (${publisher}${source.publishedAtOrVersion ? ` · ${source.publishedAtOrVersion}` : ''})`);
    if (source.attribution) lines.push(`  ${source.attribution}`);
    if (hasSafeReferenceUrl(source.licenseUrl)) lines.push(`  [${input.language === 'vi' ? 'Điều khoản sử dụng' : 'License'}](${markdownReferenceUrl(source.licenseUrl!)})`);
  }

  return lines.join('\n');
}
