'use client';

import { Check, Copy, FileDown, MessageSquarePlus } from 'lucide-react';
import {
  buildResearchReportSections,
  formatResearchReportMarkdown,
  type ResearchCapabilityViewV1,
  type ResearchReportInput,
  type ResearchViewV1,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { CompanionMarkdown } from '@/components/roadmap/personal/operator/companion-markdown';
import { Agent2Avatar } from '@/components/ai/agent-identities';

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
  const fullReport = buildResearchReportSections(reportInput).kind === 'REPORT';
  const reportMarkdown = formatResearchReportMarkdown(reportInput);
  const displayMarkdown = fullReport ? reportMarkdown.replace(/^# [^\n]+\n+/u, '') : reportMarkdown;

  return (
    <section aria-label="Báo cáo nghiên cứu" className="overflow-hidden rounded-2xl border border-border/70 bg-card">
      <header className="space-y-4 border-b border-border/70 px-5 py-5 sm:px-8 sm:py-6">
        <div className="mx-auto max-w-[75ch] space-y-4">
        <div className="flex items-center gap-3">
          <Agent2Avatar className="size-9" />
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{fullReport ? 'Báo cáo nghiên cứu' : 'Tổng hợp nhanh'}</h2>
            <p className="mt-1 text-xs text-muted-foreground">Research Advisor · {fullReport ? 'Phân tích và đề xuất' : 'Kết quả và gợi ý cho yêu cầu của bạn'}</p>
          </div>
        </div>
      <div className="flex flex-wrap gap-2">
        {fullReport && onDownloadPdf && (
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
        <CompanionMarkdown text={displayMarkdown} />
      </div>
      </div>
    </section>
  );
}
