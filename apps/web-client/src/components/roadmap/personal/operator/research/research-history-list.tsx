'use client';

import { History } from 'lucide-react';
import type { ResearchViewV1 } from '@lms/types';
import { STATUS_LABELS } from './research-labels';
import { isActiveResearchStatus } from '@/components/research/research-background-bus';
import { cn } from '@/lib/utils';

export function ResearchHistoryItem({ task, selected, onSelect }: { task: Pick<ResearchViewV1, 'id' | 'goal' | 'status' | 'updatedAt'>; selected: boolean; onSelect: (id: string) => void }) {
  const running = isActiveResearchStatus(task.status);
  return <button type="button" aria-current={selected ? 'true' : undefined} onClick={() => onSelect(task.id)}
    className={cn('relative isolate w-full overflow-hidden rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring',
      selected ? 'border-primary/30 bg-primary/10 text-foreground' : 'border-transparent text-foreground/85 hover:border-border hover:bg-muted/60',
      running && 'research-session-running')}>
    <div className="flex items-center justify-between gap-2 text-[11px]">
      <span className="font-medium text-primary">{task.status === 'PARTIAL' ? 'Hoàn thành' : STATUS_LABELS[task.status]}</span>
      <span className="shrink-0 text-muted-foreground">{formatShortTime(task.updatedAt)}</span>
    </div>
    <p className="mt-1 line-clamp-2 break-words text-sm leading-5">{task.goal}</p>
  </button>;
}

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
        {tasks.map(item => (
          <div key={item.id} role="listitem" className="w-56 shrink-0">
            <ResearchHistoryItem task={item} selected={item.id === selectedTaskId} onSelect={onSelectTask} />
          </div>
        ))}
      </div>
    </div>
  );
}
