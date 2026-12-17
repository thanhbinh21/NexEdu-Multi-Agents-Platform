'use client';

import type { AiTurnAgentActivityItemV1, AiTurnAgentActivityV1 } from '@lms/types';
import { ArrowRight, BookOpen, BrainCircuit, CheckCircle2, GraduationCap, Loader2, Sparkles, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatCompanionDisplayText } from './companion-markdown';

const OVERALL_STATUS_META: Record<
  AiTurnAgentActivityV1['overallStatus'],
  { label: string; toneClass: string }
> = {
  RUNNING: {
    label: 'Đang xử lý',
    toneClass: 'border-primary/30 bg-primary/10 text-primary',
  },
  HANDING_OFF: {
    label: 'Đang chuyển giao',
    toneClass: 'border-primary/30 bg-primary/10 text-primary',
  },
  COMPLETED: {
    label: 'Hoàn tất',
    toneClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  },
  FAILED: {
    label: 'Chưa hoàn tất',
    toneClass: 'border-destructive/30 bg-destructive/10 text-destructive',
  },
  CANCELLED: {
    label: 'Đã dừng',
    toneClass: 'border-border bg-muted text-muted-foreground',
  },
};

function specialistLabel(kind: AiTurnAgentActivityItemV1['kind']): { name: string; role: string } {
  return kind === 'KNOWLEDGE_ANALYST'
    ? { name: 'Knowledge Analyst', role: 'Phân tích chuyên sâu' }
    : { name: 'Study Coach', role: 'Ôn tập chủ động' };
}

function specialistStatusLabel(agent: AiTurnAgentActivityItemV1): { label: string; spinning?: boolean; tone: 'active' | 'done' | 'error' | 'muted' } {
  switch (agent.status) {
    case 'QUEUED':
      return { label: 'Đang xếp hàng', spinning: true, tone: 'active' };
    case 'RUNNING':
      return { label: agent.kind === 'KNOWLEDGE_ANALYST' ? 'Đang phân tích' : 'Đang chuẩn bị', spinning: true, tone: 'active' };
    case 'ACTIVE':
      return { label: 'Sẵn sàng ôn tập', tone: 'done' };
    case 'COMPLETED':
      return { label: 'Hoàn thành', tone: 'done' };
    case 'CANCELLED':
      return { label: 'Đã hủy', tone: 'muted' };
    case 'EXPIRED':
      return { label: 'Đã hết hạn', tone: 'muted' };
    case 'FAILED':
    case 'UNKNOWN':
    case 'STALE':
    case 'REVOKED':
      return { label: 'Chưa hoàn tất', tone: 'error' };
  }
}

export function InlineAgentActivityCard({
  activity,
  onOpenArtifact,
  onOpenSession,
  onOpenTasks,
}: {
  activity: AiTurnAgentActivityV1;
  onOpenArtifact?: (artifactId: string) => void;
  onOpenSession?: (sessionId: string) => void;
  onOpenTasks?: () => void;
}) {
  const overall = OVERALL_STATUS_META[activity.overallStatus];
  const isBusy = activity.overallStatus === 'RUNNING' || activity.overallStatus === 'HANDING_OFF';

  return (
    <section
      aria-label="Hoạt động phối hợp Multi-Agent"
      data-testid="inline-agent-activity-card"
      className="mr-auto w-full max-w-2xl rounded-2xl border border-primary/25 bg-primary/[0.04] p-3.5 shadow-xs backdrop-blur-sm sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/15 pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold text-foreground">Điều phối Multi-Agent</p>
            <p className="text-[11px] text-muted-foreground">
              {activity.agents.length > 1 || activity.agents.some((agent) => agent.followUpPlanned)
                ? 'Phối hợp chuyên sâu nhiều Specialist'
                : 'Specialist được kích hoạt tự động từ yêu cầu của bạn'}
            </p>
          </div>
        </div>
        <span
          role="status"
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
            overall.toneClass,
          )}
        >
          {isBusy && <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {overall.label}
        </span>
      </div>

      <ol className="mt-3 space-y-2.5" aria-label="Các Specialist tham gia">
        {activity.agents.map((agent) => {
          const meta = specialistLabel(agent.kind);
          const status = specialistStatusLabel(agent);
          const Icon = agent.kind === 'KNOWLEDGE_ANALYST' ? BrainCircuit : GraduationCap;
          return (
            <li
              key={agent.taskId}
              className="rounded-xl border border-border/70 bg-background/85 p-3 text-xs shadow-2xs"
            >
              {agent.handoffFromTaskId && (
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                  <ArrowRight className="size-3" aria-hidden="true" />
                  <span>Đã chuyển giao kết quả từ Knowledge Analyst</span>
                </div>
              )}

              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-card text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-foreground">{meta.name}</span>
                      <span className="text-[11px] text-muted-foreground">· {meta.role}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 break-words text-muted-foreground">{agent.goal}</p>
                  </div>
                </div>

                <span
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
                    status.tone === 'active' && 'bg-primary/10 text-primary',
                    status.tone === 'done' && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
                    status.tone === 'error' && 'bg-destructive/10 text-destructive',
                    status.tone === 'muted' && 'bg-muted text-muted-foreground',
                  )}
                >
                  {status.spinning && <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                  {status.tone === 'done' && <CheckCircle2 className="size-3" aria-hidden="true" />}
                  {status.tone === 'error' && <XCircle className="size-3" aria-hidden="true" />}
                  {status.label}
                </span>
              </div>

              {isBusy && agent.followUpPlanned && agent.kind === 'KNOWLEDGE_ANALYST' && !activity.agents.some((a) => a.kind === 'STUDY_COACH') && (
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-primary">
                  <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
                  <span>Sau khi phân tích xong, ngữ cảnh sẽ tự động chuyển giao sang Study Coach để ôn tập.</span>
                </p>
              )}

              {agent.kind === 'KNOWLEDGE_ANALYST' && agent.artifactId && (
                <div className="mt-2.5 rounded-lg border border-border/60 bg-card/70 p-2.5">
                  {agent.followUpPlanned && activity.overallStatus === 'FAILED' && (
                    <p role="status" className="mb-2 text-xs text-foreground">
                      Chưa mở được phiên ôn tập. Bạn vẫn có thể xem kết quả phân tích bên dưới.
                    </p>
                  )}
                  {agent.artifactTitle && (
                    <p className="break-words font-semibold text-foreground">{agent.artifactTitle}</p>
                  )}
                  {agent.artifactSummary && (
                    <p className="mt-1 line-clamp-3 break-words text-muted-foreground">
                      {formatCompanionDisplayText(agent.artifactSummary)}
                    </p>
                  )}
                  {onOpenArtifact && (
                    <div className="mt-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1.5 px-2.5 text-[11px]"
                        onClick={() => onOpenArtifact(agent.artifactId!)}
                      >
                        <BookOpen className="size-3" aria-hidden="true" />
                        Xem kết quả phân tích
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {agent.kind === 'STUDY_COACH' && (agent.status === 'QUEUED' || agent.status === 'RUNNING') && (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Đang chuẩn bị câu hỏi ôn tập...
                </p>
              )}

              {agent.kind === 'STUDY_COACH' && agent.sessionId && (agent.status === 'ACTIVE' || agent.status === 'COMPLETED') && onOpenSession && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={agent.status === 'ACTIVE' ? 'default' : 'outline'}
                    className="h-7 gap-1.5 px-2.5 text-[11px]"
                    onClick={() => onOpenSession(agent.sessionId!)}
                  >
                    <GraduationCap className="size-3.5" aria-hidden="true" />
                    {agent.status === 'COMPLETED' ? 'Xem tổng kết ôn tập' : 'Mở phiên ôn tập'}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {isBusy && onOpenTasks && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>Bạn vẫn có thể tiếp tục trò chuyện trong lúc Specialist xử lý.</span>
          <button
            type="button"
            onClick={onOpenTasks}
            className="font-medium text-primary hover:underline"
          >
            Xem trong Quản lý tác vụ
          </button>
        </div>
      )}
    </section>
  );
}
