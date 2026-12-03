'use client';

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Clock, FileText, Sparkles } from 'lucide-react';
import type { CompanionTurnPresentationV1 } from '@lms/types';
import { Agent2Avatar } from '@/components/ai/agent-identities';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ResearchCompletionMessageProps {
  presentation: Extract<
    CompanionTurnPresentationV1,
    { kind: 'RESEARCH_RESULT' | 'RESEARCH_RESULT_EXPIRED' }
  >;
  onJumpToOrigin?: (originTurnId: string) => void;
}

/**
 * Keeps the Copilot handoff short; full content, limitations, and citations stay in the linked report.
 * Never renders UC3 "ask AI about report" or mandatory text-profile PDF export.
 */
export function ResearchCompletionMessage({
  presentation,
  onJumpToOrigin,
}: ResearchCompletionMessageProps) {
  if (presentation.kind === 'RESEARCH_RESULT_EXPIRED') {
    return (
      <article
        aria-label="Kết quả nghiên cứu đã hết hạn lưu trữ"
        data-testid={`research-completion-expired-${presentation.taskId}`}
        className="rounded-2xl border border-border/80 bg-card/90 p-4 text-card-foreground shadow-xs"
      >
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <Clock className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs font-semibold text-foreground">
              Research Advisor · Nội dung báo cáo không còn khả dụng
            </p>
            <p className="text-sm text-muted-foreground">
              Nội dung chi tiết của nghiên cứu này đã hết thời hạn lưu trữ theo chính sách bảo mật. Bạn có thể xem lịch sử hoặc bắt đầu yêu cầu mới nếu cần.
            </p>
            {onJumpToOrigin && (
              <div className="pt-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onJumpToOrigin(presentation.originTurnId)}
                  className="min-h-11 rounded-xl text-xs"
                >
                  Tới yêu cầu ban đầu
                </Button>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  }

  const { artifact, knowledgePacket, status, originTurnId } = presentation;
  const isPartial = status === 'PARTIAL';
  const reportHref = `/research?task=${encodeURIComponent(artifact.taskId)}`;

  return (
    <article
      aria-label="Kết quả nghiên cứu từ Research Advisor"
      data-testid={`research-completion-message-${artifact.taskId}`}
      className={cn(
        'rounded-2xl border bg-card/95 p-4 text-card-foreground shadow-sm',
        isPartial ? 'border-warning/45' : 'border-primary/25',
      )}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-border/60 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 ring-1 ring-info/25">
            <Agent2Avatar className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
              <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
              Research Advisor → Learning Copilot
            </p>
            <h4 className="mt-0.5 text-sm font-semibold text-foreground">
              {isPartial ? 'Đã có kết quả nghiên cứu một phần' : 'Đã có kết quả nghiên cứu công nghệ'}
            </h4>
          </div>
        </div>

        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium',
            isPartial ? 'bg-warning/15 text-warning' : 'bg-success/15 text-success',
          )}
        >
          {isPartial ? (
            <AlertTriangle className="size-3.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
          )}
          {isPartial ? 'Kết quả một phần' : 'Hoàn thành'}
        </span>
      </div>

      {knowledgePacket.provenanceMode === 'MODEL_ONLY_ADVISORY' && (
        <p role="note" className="mt-3 flex items-start gap-2 rounded-xl border border-warning/35 bg-warning/10 p-3 text-xs text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <span>Lưu ý: Nội dung này là tư vấn từ kiến thức mô hình; các nguồn bên dưới chưa xác nhận trực tiếp các nhận định.</span>
        </p>
      )}

      <p className="mt-3 text-sm text-muted-foreground">
        {isPartial
          ? 'Đã có kết quả một phần. Mở báo cáo để xem nội dung đã xác minh và giới hạn.'
          : 'Báo cáo đã sẵn sàng. Mở báo cáo để xem kết luận, nguồn và giới hạn.'}
      </p>

      {/* Actions: Open full web report + jump to origin turn. No UC3 ask-AI button, no text-profile PDF export */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
        <Link
          href={reportHref}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FileText className="size-3.5" aria-hidden="true" />
          <span>Mở báo cáo</span>
        </Link>

        {onJumpToOrigin && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onJumpToOrigin(originTurnId)}
            className="min-h-11 rounded-xl px-3.5 text-xs"
          >
            Tới yêu cầu ban đầu
          </Button>
        )}
      </div>
    </article>
  );
}
