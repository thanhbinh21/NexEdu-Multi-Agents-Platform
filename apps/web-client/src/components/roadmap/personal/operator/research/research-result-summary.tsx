'use client';

import { Check, Copy, FileDown, MessageSquarePlus } from 'lucide-react';
import {
  buildResearchReportSections,
  formatResearchReportMarkdown,
  projectCanonicalResearchReport,
  type ResearchCapabilityViewV1,
  type ResearchReportInput,
  type ResearchViewV1,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CompanionMarkdown } from '@/components/roadmap/personal/operator/companion-markdown';

export function buildBlueprintMarkdown(
  task: ResearchViewV1,
  capabilities?: ResearchCapabilityViewV1 | null,
): string {
  if (!task.result) return `# ${task.goal}`;
  return formatResearchReportMarkdown({
    goal: task.goal,
    language: task.language,
    inputSnapshot: task.inputSnapshot,
    capabilities,
    result: task.result,
  });
}

export function ResearchResultSummary({
  task,
  capabilities,
  copied,
  downloadingPdf = false,
  onCopy,
  onDownloadPdf,
  onAskFollowUp,
  preferredFormat = 'PDF',
}: {
  task: ResearchViewV1;
  preferredFormat?: 'PDF' | 'MARKDOWN';
  capabilities?: ResearchCapabilityViewV1 | null;
  copied: boolean;
  downloadingPdf?: boolean;
  onCopy: (task: ResearchViewV1) => Promise<void>;
  onDownloadPdf?: (task: ResearchViewV1) => Promise<void>;
  onAskFollowUp?: (task: ResearchViewV1) => void;
}) {
  const result = task.result;
  if (!result) return null;
  const reportInput: ResearchReportInput = {
    goal: task.goal,
    language: task.language,
    inputSnapshot: task.inputSnapshot,
    capabilities,
    result,
  };
  const fullReport = Boolean(result.reportText) || buildResearchReportSections(reportInput).kind === 'REPORT';
  const canonical = projectCanonicalResearchReport(reportInput);
  const readingCell = (cell: { text: string; citationNumbers: number[] }) => <>{cell.text}{cell.citationNumbers.map(number => (
    <a key={number} href={`#research-${task.id}-source-${number}`} aria-label={`${task.language === 'vi' ? 'Nguồn' : 'Source'} ${number}`} className="ml-1 text-primary underline">[{number}]</a>
  ))}</>;
  const reportMarkdown = formatResearchReportMarkdown(reportInput);
  const displayMarkdown = fullReport ? reportMarkdown.replace(/^# [^\n]+\n+/u, '') : reportMarkdown;
  const textTitle = result.reportText?.match(/^#\s+(.+)$/mu)?.[1]?.trim();
  const isCriterionEvidenceV2 = result.reportMeta?.methodVersion === 'criterion-evidence-v2';
  const reportTextBodyMarkdown = result.reportText
    ? formatResearchReportMarkdown({ ...reportInput, result: { ...result, sources: [] } }).replace(/^# [^\n]+\n+/u, '')
    : '';

  return (
    <section aria-label="Báo cáo nghiên cứu" className="overflow-hidden rounded-2xl border border-border/70 bg-card">
      <header className="space-y-4 border-b border-border/70 px-5 py-5 sm:px-8 sm:py-6">
        <div className="mx-auto max-w-[75ch] space-y-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{textTitle ?? canonical?.title ?? (fullReport ? 'Báo cáo nghiên cứu' : 'Tổng hợp nhanh')}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{isCriterionEvidenceV2 ? 'Kết quả kiểm tra cấu trúc (SSRC — chưa xác minh ngữ nghĩa)' : result.reportText ? 'Báo cáo nghiên cứu và khuyến nghị' : fullReport ? 'Phân tích và đề xuất từ tài liệu đã xác minh' : 'Kết quả và gợi ý cho yêu cầu của bạn'}</p>
        </div>
      <div className="flex flex-wrap gap-2">
        {fullReport && result.status !== 'INSUFFICIENT_EVIDENCE' && onDownloadPdf && (
          <Button
            type="button"
            variant={preferredFormat === 'PDF' ? 'default' : 'outline'}
            size="sm"
            loading={downloadingPdf}
            onClick={() => void onDownloadPdf(task)}
            className="h-8 gap-1.5 px-3 text-xs"
          >
            <FileDown className="size-3.5" aria-hidden="true" />
            <span>Tải báo cáo PDF</span>
          </Button>
        )}
        <Button
          type="button"
          variant={preferredFormat === 'MARKDOWN' || !fullReport ? 'default' : 'outline'}
          size="sm"
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob([reportMarkdown], { type: 'text/markdown;charset=utf-8' }),
            );
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = 'nexedu-research-' + task.id.slice(0, 8) + '.md';
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 0);
          }}
          className="h-8 gap-1.5 px-3 text-xs"
        >
          <FileDown className="size-3.5" aria-hidden="true" />
          <span>Tải Markdown</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void onCopy(task)}
          className="h-8 gap-1.5 px-3 text-xs"
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-emerald-700" aria-hidden="true" />
              <span>Đã sao chép</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5" aria-hidden="true" />
              <span>Sao chép Markdown</span>
            </>
          )}
        </Button>
        {onAskFollowUp && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onAskFollowUp(task)}
            className="h-8 gap-1.5 px-3 text-xs"
          >
            <MessageSquarePlus className="size-3.5" aria-hidden="true" />
            <span>Hỏi tiếp trong hội thoại</span>
          </Button>
        )}
      </div>
        </div>
      </header>

      <div className="px-5 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto min-w-0 max-w-[75ch] break-words [&_p]:text-[15px] [&_p]:leading-7 [&_li]:text-[15px] [&_li]:leading-7 [&_ul]:space-y-3 [&_ol]:space-y-3 [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-lg [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-base">
        {isCriterionEvidenceV2 && (
          <div role="note" className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs leading-5 text-foreground">
            <strong>Kiểm tra cấu trúc (SSRC — chưa xác minh ngữ nghĩa):</strong> Hệ thống chỉ kiểm tra liên kết trích dẫn, phạm vi phiên bản/nền tảng và quyền nguồn; không thay thế đánh giá ngữ nghĩa (semantic entailment).
          </div>
        )}
        {result.reportText ? <div className="space-y-5">
          <CompanionMarkdown text={reportTextBodyMarkdown} />
          {result.sources.length > 0 && <section>
            <h3 className="font-semibold">{task.language === 'vi' ? 'Nguồn tham khảo' : 'References'}</h3>
            <ol className="list-none space-y-3">{result.sources.map((source, index) => <li key={source.evidenceId} id={`research-${task.id}-source-${index + 1}`}>
              <span>[{index + 1}] </span>{source.url
                ? <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{source.title}</a>
                : <span>{source.title}</span>}
              {source.publishedAtOrVersion && <span> ({source.publishedAtOrVersion})</span>}
              {source.attribution && <p>{source.attribution}</p>}
              {source.licenseUrl && <a href={source.licenseUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">{task.language === 'vi' ? 'Điều khoản sử dụng' : 'License'}</a>}
            </li>)}</ol>
          </section>}
        </div> : canonical ? <div className="space-y-5">
          <p>{readingCell({ text: canonical.summary, citationNumbers: canonical.summaryCitations })}</p>
          {canonical.sections.map((section, sectionIndex) => <section key={sectionIndex}>
            <h3 className="font-semibold">{section.title}</h3>
            <div className="space-y-4">{section.blocks.map((block, blockIndex) => block.kind === 'PARAGRAPH'
              ? <p key={blockIndex}>{readingCell(block)}</p>
              : block.kind === 'LIST'
                ? <ul key={blockIndex} className="list-disc pl-5">{block.items.map((item, index) => <li key={index}>{readingCell(item)}</li>)}</ul>
                : <Table key={blockIndex} aria-label={section.title}>
                    <TableHeader><TableRow>{block.headers.map((cell, index) => <TableHead key={index} scope="col">{readingCell(cell)}</TableHead>)}</TableRow></TableHeader>
                    <TableBody>{block.rows.map((row, rowIndex) => <TableRow key={rowIndex}>{row.map((cell, index) => <TableCell key={index}>{readingCell(cell)}</TableCell>)}</TableRow>)}</TableBody>
                  </Table>)}</div>
          </section>)}
          {canonical.sources.length > 0 && <section>
            <h3 className="font-semibold">{task.language === 'vi' ? 'Nguồn tham khảo' : 'References'}</h3>
            <ol className="list-none space-y-3">{canonical.sources.map((source, index) => <li key={source.evidenceId} id={`research-${task.id}-source-${index + 1}`}>
              <span>[{index + 1}] </span><a href={source.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{source.title}</a>
              {source.publishedAtOrVersion && <span> ({source.publishedAtOrVersion})</span>}
              {source.attribution && <p>{source.attribution}</p>}
              {source.licenseUrl && <a href={source.licenseUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">{task.language === 'vi' ? 'Điều khoản sử dụng' : 'License'}</a>}
            </li>)}</ol>
          </section>}
        </div> : <CompanionMarkdown text={displayMarkdown} />}
      </div>
      </div>
    </section>
  );
}
