'use client';

import { History } from 'lucide-react';
import type { ResearchViewV1 } from '@lms/types';
import { RESEARCH_MODE_LABELS, STATUS_LABELS } from './research-labels';

function formatShortTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60_000));
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  return new Date(ms).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export function ResearchHistoryList({
  tasks,
  selectedTaskId,
  onSelectTask,
}: {
  tasks: ResearchViewV1[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
}) {
  if (tasks.length <= 1) return null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <History className="size-3.5" aria-hidden="true" />
        <span>Lịch sử nghiên cứu trong hội thoại ({tasks.length})</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1" role="list" aria-label="Lịch sử nghiên cứu">
        {tasks.map((item) => {
          const isSelected = item.id === selectedTaskId;
          const mode = item.inputSnapshot?.researchMode;
          const modeLabel = mode ? RESEARCH_MODE_LABELS[mode] : 'Nghiên cứu';
          return (
            <div key={item.id} role="listitem" className="shrink-0">
              <button
                type="button"
                aria-current={isSelected ? 'true' : undefined}
                onClick={() => onSelectTask(item.id)}
                className={`min-w-[180px] max-w-[230px] rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                  isSelected
                    ? 'border-primary/60 bg-primary/10 text-foreground shadow-xs'
                    : 'border-border/70 bg-background/80 text-muted-foreground hover:border-primary/30 hover:text-foreground'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 text-[10px]">
                  <span className="truncate font-semibold text-primary">{STATUS_LABELS[item.status]}</span>
                  <span className="shrink-0 text-muted-foreground">{formatShortTime(item.updatedAt)}</span>
                </div>
                <p className="mt-0.5 truncate text-xs font-medium text-foreground">{item.goal}</p>
                <p className="truncate text-[10px] text-muted-foreground">{modeLabel}</p>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
