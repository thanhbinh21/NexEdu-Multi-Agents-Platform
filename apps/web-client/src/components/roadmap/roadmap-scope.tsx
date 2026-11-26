import type { Roadmap } from '@lms/types';
import { CheckCircle2, Sparkles } from 'lucide-react';

export function RoadmapScopeNotice({ roadmap }: { roadmap: Roadmap }) {
  const { inScope, outcomes } = roadmap.scope;

  if (!inScope.length) return null;

  return (
    <section
      aria-label="Kỹ năng đạt được"
      className="rounded-3xl border border-white/80 bg-white/75 p-5 shadow-xs backdrop-blur-xl md:p-6"
    >
      <div className="flex items-center gap-2 mb-3">
        <div className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Sparkles className="size-4" aria-hidden="true" />
        </div>
        <h2 className="text-base font-bold text-foreground tracking-tight">
          Bạn sẽ học được gì trong lộ trình này?
        </h2>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {inScope.map((topic, idx) => (
          <span
            key={idx}
            className="inline-flex items-center gap-1.5 rounded-xl border border-primary/20 bg-primary/[0.04] px-3 py-1.5 text-xs font-semibold text-foreground shadow-2xs transition-colors hover:bg-primary/10 hover:border-primary/30"
          >
            <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>{topic}</span>
          </span>
        ))}
      </div>

      {outcomes.length > 0 && (
        <div className="mt-4 pt-3 border-t border-border/50">
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider block mb-2">
            Mục tiêu năng lực đầu ra:
          </span>
          <ul className="grid gap-2 sm:grid-cols-2 text-xs text-foreground/90 leading-relaxed">
            {outcomes.map((o) => (
              <li key={o.id} className="flex items-start gap-2">
                <span className="mt-1 size-1.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
                <span>{o.description}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
