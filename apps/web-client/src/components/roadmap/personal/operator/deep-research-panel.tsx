'use client';

import { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import type { ResearchCapabilityViewV1, ResearchViewV1 } from '@lms/types';
import { Agent2Avatar } from '@/components/ai/agent-identities';
import { Button } from '@/components/ui/button';
import type { StartDeepResearchParams } from './use-deep-research';
import { ResearchForm } from './research/research-form';
import { ResearchHistoryList } from './research/research-history-list';
import { buildRetryDraftFromTask, type ResearchRetryDraft } from './research/research-labels';
import { ResearchProgress } from './research/research-progress';
import { ResearchResultSummary, buildBlueprintMarkdown } from './research/research-result-summary';

export { buildBlueprintMarkdown };

export function DeepResearchPanel({
  open,
  onClose,
  tasks,
  activeTask,
  displayedTask,
  selectedTaskId,
  onSelectTask,
  capabilities,
  capabilitiesLoading,
  capabilitiesError,
  onReloadCapabilities,
  submitting,
  cancelling,
  error,
  onStart,
  onCancel,
  onDownloadPdf,
  downloadingPdf = false,
  onAskFollowUp,
}: {
  open: boolean;
  onClose: () => void;
  tasks: ResearchViewV1[];
  activeTask: ResearchViewV1 | null;
  displayedTask: ResearchViewV1 | null;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  capabilities: ResearchCapabilityViewV1 | null;
  capabilitiesLoading: boolean;
  capabilitiesError: string | null;
  onReloadCapabilities: () => void | Promise<void>;
  submitting: boolean;
  cancelling: boolean;
  error: string | null;
  onStart: (params: StartDeepResearchParams) => Promise<unknown>;
  onCancel: (task: ResearchViewV1) => Promise<void>;
  onDownloadPdf?: (task: ResearchViewV1) => Promise<void>;
  downloadingPdf?: boolean;
  onAskFollowUp: (task: ResearchViewV1) => void;
}) {
  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null);
  const [prefillDraft, setPrefillDraft] = useState<ResearchRetryDraft | null>(null);

  if (!open && !activeTask) return null;

  const handleCopyMarkdown = async (task: ResearchViewV1) => {
    try {
      await navigator.clipboard.writeText(buildBlueprintMarkdown(task, capabilities));
      setCopiedTaskId(task.id);
      setTimeout(() => setCopiedTaskId((curr) => (curr === task.id ? null : curr)), 2_500);
    } catch {
      // Clipboard API may be denied in non-focused frames; fail quietly without leaking error.
    }
  };

  const handleRetryWithConfig = (task: ResearchViewV1) => {
    setPrefillDraft(buildRetryDraftFromTask(task, Date.now()));
  };

  return (
    <section
      aria-label="Tư vấn Nghiên cứu Ứng dụng & Công nghệ"
      className="max-h-[65vh] overflow-y-auto border-b border-border/70 bg-background/80 px-4 py-3 backdrop-blur-sm md:px-6"
    >
      <div className="mx-auto max-w-4xl space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Agent2Avatar className="size-5" />
            <h2 className="text-sm font-semibold text-foreground">
              Tư vấn Nghiên cứu Ứng dụng &amp; Công nghệ
            </h2>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
              Tài liệu kỹ thuật chính thức &amp; Catalog NexEdu
            </span>
          </div>
          {!activeTask && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Đóng bảng nghiên cứu công nghệ"
              onClick={onClose}
            >
              <X className="size-4" />
            </Button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          >
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {open && !activeTask && (
          <ResearchForm
            key={prefillDraft ? `retry-${prefillDraft.key}` : 'default'}
            capabilities={capabilities}
            capabilitiesLoading={capabilitiesLoading}
            capabilitiesError={capabilitiesError}
            onReloadCapabilities={onReloadCapabilities}
            submitting={submitting}
            disabledByActiveTask={Boolean(activeTask)}
            prefillDraft={prefillDraft}
            onStart={onStart}
          />
        )}

        <ResearchHistoryList
          tasks={tasks}
          selectedTaskId={displayedTask?.id ?? selectedTaskId}
          onSelectTask={onSelectTask}
        />

        {displayedTask && (
          <div className="space-y-3 rounded-2xl border border-border/70 bg-card/90 p-3.5 shadow-xs">
            <ResearchProgress
              task={displayedTask}
              isRunning={Boolean(activeTask && activeTask.id === displayedTask.id)}
              cancelling={cancelling}
              onCancel={onCancel}
              onRetryWithConfig={handleRetryWithConfig}
            />

            {displayedTask.result && (
              <ResearchResultSummary
                task={displayedTask}
                capabilities={capabilities}
                copied={copiedTaskId === displayedTask.id}
                downloadingPdf={downloadingPdf}
                onCopy={handleCopyMarkdown}
                onDownloadPdf={onDownloadPdf}
                onAskFollowUp={onAskFollowUp}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
