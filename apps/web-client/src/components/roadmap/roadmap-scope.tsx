import type { Roadmap } from '@lms/types';
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  ChevronDown,
  Sparkles,
  Layers,
  GraduationCap,
} from 'lucide-react';

export function RoadmapScopeNotice({ roadmap }: { roadmap: Roadmap }) {
  const { inScope, outOfScope, entryAssumptions, outcomes } = roadmap.scope;

  return (
    <div className="flex flex-col gap-4">
      {/* Block 1: "Bạn sẽ học được gì?" — Visual Skill Highlights */}
      {inScope.length > 0 && (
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
      )}

      {/* Block 2: "Phạm vi lộ trình & Điều kiện tiên quyết" — Collapsible Card */}
      {(outOfScope.length > 0 || entryAssumptions.length > 0) && (
        <details className="group rounded-2xl border border-border/70 bg-card/80 shadow-2xs backdrop-blur-sm transition-all overflow-hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between p-4 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl">
            <div className="flex items-center gap-2">
              <Layers className="size-4 text-primary" aria-hidden="true" />
              <span>Phạm vi lộ trình, giới hạn & điều kiện đầu vào</span>
            </div>
            <ChevronDown className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
          </summary>

          <div className="grid gap-4 border-t border-border/60 bg-muted/20 p-4 md:grid-cols-2 text-xs leading-relaxed">
            {/* Entry prerequisites */}
            {entryAssumptions.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl border border-border/60 bg-background/80 p-3.5 shadow-2xs">
                <div className="flex items-center gap-1.5 font-bold text-foreground">
                  <GraduationCap className="size-4 text-blue-600" aria-hidden="true" />
                  <span>Điều kiện tiên quyết đầu vào:</span>
                </div>
                <ul className="space-y-1.5 text-muted-foreground pl-1">
                  {entryAssumptions.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <HelpCircle className="size-3.5 text-blue-500 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Out of scope */}
            {outOfScope.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl border border-border/60 bg-background/80 p-3.5 shadow-2xs">
                <div className="flex items-center gap-1.5 font-bold text-foreground">
                  <XCircle className="size-4 text-slate-500" aria-hidden="true" />
                  <span>Không nằm trong phạm vi lộ trình:</span>
                </div>
                <ul className="space-y-1.5 text-muted-foreground pl-1">
                  {outOfScope.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1 size-1.5 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
