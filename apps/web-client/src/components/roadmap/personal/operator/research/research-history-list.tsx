'use client';

import type { ResearchViewV1 } from '@lms/types';
import { getResearchStatusLabel } from './research-labels';
import { isActiveResearchStatus } from '@/components/research/research-background-bus';
import { cn } from '@/lib/utils';

export function ResearchHistoryItem({ task, selected, onSelect }: { task: Pick<ResearchViewV1, 'id' | 'goal' | 'status' | 'updatedAt'> & { result?: ResearchViewV1['result'] }; selected: boolean; onSelect: (id: string) => void }) {
  const running = isActiveResearchStatus(task.status);
  return <button type="button" aria-current={selected ? 'true' : undefined} onClick={() => onSelect(task.id)}
    className={cn('relative isolate w-full overflow-hidden rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring',
      selected ? 'border-primary/30 bg-primary/10 text-foreground' : 'border-transparent text-foreground/85 hover:border-border hover:bg-muted/60',
      running && 'research-session-running')}>
    <div className="flex items-center justify-between gap-2 text-[11px]">
      <span className="font-medium text-primary">{getResearchStatusLabel({ status: task.status, result: task.result ?? null })}</span>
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
