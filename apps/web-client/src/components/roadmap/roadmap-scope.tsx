import type { Roadmap } from '@lms/types';
import { CheckCircle2, AlertTriangle, Compass, Target } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function RoadmapScopeNotice({ roadmap }: { roadmap: Roadmap }) {
  const isSupported = roadmap.status === 'SUPPORTED';

  return (
    <section
      aria-label="Phạm vi hỗ trợ"
      className="flex flex-col gap-4 rounded-2xl border border-border/80 bg-card/90 p-5 md:p-6 shadow-xs backdrop-blur-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className={
              isSupported
                ? 'border-emerald-600/30 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200 text-xs font-semibold'
                : 'border-amber-600/30 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200 text-xs font-semibold'
            }
          >
            <span
              className={`mr-1.5 size-1.5 rounded-full ${isSupported ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-amber-600 dark:bg-amber-400'}`}
              aria-hidden="true"
            />
            {isSupported ? 'Đã hỗ trợ' : 'Bản xem trước'}
          </Badge>
          {!isSupported && (
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              Chưa cam kết đầy đủ phạm vi hỗ trợ.
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-start gap-2.5">
          <Compass className="size-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-semibold text-foreground leading-snug">{roadmap.scope.audience}</p>
        </div>

        <div className="ml-6.5 flex flex-col gap-1.5 text-sm leading-relaxed">
          <p className="text-foreground/90">
            <span className="font-medium text-muted-foreground">Trong phạm vi:</span>{' '}
            {roadmap.scope.inScope.join('; ')}
          </p>

          {roadmap.scope.entryAssumptions.length > 0 && (
            <p className="text-foreground/90">
              <span className="font-medium text-muted-foreground">Kiến thức đầu vào:</span>{' '}
              {roadmap.scope.entryAssumptions.join('; ')}
            </p>
          )}
        </div>
      </div>

      <details className="group text-sm border-t border-border/60 pt-3">
        <summary className="min-h-8 cursor-pointer font-medium text-primary hover:text-primary/80 transition-colors flex items-center gap-1.5 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
          <Target className="size-4" aria-hidden="true" />
          Mục tiêu và giới hạn
        </summary>
        <div className="mt-3 flex flex-col gap-3 rounded-xl bg-muted/40 p-4 leading-relaxed border border-border/50">
          {roadmap.scope.outcomes.length > 0 && (
            <div>
              <p className="font-semibold text-xs text-muted-foreground uppercase tracking-wider mb-2">Mục tiêu học tập</p>
              <ul className="space-y-1.5 pl-1">
                {roadmap.scope.outcomes.map(o => (
                  <li key={o.id} className="flex items-start gap-2 text-foreground/90">
                    <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{o.description}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-muted-foreground pt-2 border-t border-border/40 text-xs">
            <span className="font-semibold text-foreground/80">Ngoài phạm vi:</span> {roadmap.scope.outOfScope.join('; ')}
          </p>
        </div>
      </details>
    </section>
  );
}
