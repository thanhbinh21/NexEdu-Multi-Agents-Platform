'use client';

import { createContext, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { IconButton } from '@/components/ui/button';
import { useHydrated } from '@/hooks/use-hydrated';
import { useRequiredLearner } from '../learner/roadmap-learner-provider';

type Choices = Record<string, boolean>;
type Panels = {
  open: Choices;
  change: (ids: string[], expanded: boolean) => void;
  visit: (id: string) => void;
  review: string;
  setReview: (label: string) => void;
};
const Context = createContext<Panels | null>(null);
export const useReaderPanels = () => useContext(Context);

function readChoices(key: string, ids: string[]): Choices {
  if (typeof window === 'undefined') return {};
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    return Object.fromEntries(ids.filter(id => typeof saved?.[id] === 'boolean').map(id => [id, saved[id]]));
  } catch {
    return {};
  }
}

export function ReaderPanels({ itemId, placementIds, ids, children }: {
  itemId: string; placementIds: string[]; ids: string[]; children: ReactNode;
}) {
  const learner = useRequiredLearner();
  const key = `nexedu:reader:v1:${learner.sessionKey}:${itemId}`;
  const hydrated = useHydrated();
  const [choices, setChoices] = useState(() => readChoices(key, ids));
  const [review, setReview] = useState('');
  const hasNote = placementIds.some(id =>
    learner.drafts.get(id)?.note.trim() || learner.progress?.notes[id]?.trim());
  const open = Object.fromEntries(ids.map(id => {
    const initial = id === 'ghi-chu-ca-nhan' ? hasNote : !['tang-2-tai-lieu', 'bai-tap-thuc-hanh', 'pham-vi'].includes(id);
    return [id, hydrated ? choices[id] ?? initial : initial];
  }));

  function change(targets: string[], expanded: boolean) {
    const next = { ...choices };
    for (const id of targets) next[id] = expanded;
    setChoices(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage may be disabled. Keep the in-page choice.
    }
    if (!expanded && targets.includes(location.hash.slice(1))) {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  }

  function visit(id: string) {
    if (!ids.includes(id)) return;
    change([id], true);
    requestAnimationFrame(() => {
      const target = document.getElementById(id);
      target?.querySelector('button')?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }

  useEffect(() => {
    const reveal = () => {
      const id = location.hash.slice(1);
      if (!ids.includes(id)) return;
      setChoices(previous => previous[id] ? previous : { ...previous, [id]: true });
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' }));
    };
    const frame = requestAnimationFrame(reveal);
    window.addEventListener('hashchange', reveal);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', reveal);
    };
  }, [ids]);

  return <Context.Provider value={{ open, change, visit, review, setReview }}>{children}</Context.Provider>;
}

function ReaderPanelControls() {
  const panels = useReaderPanels();
  const tooltip = useId();
  if (!panels) return null;
  const ids = Object.keys(panels.open);
  return <div role="group" aria-label="Hiển thị các phần" className="flex justify-end gap-1">
    {[true, false].map(expand => {
      const label = expand ? 'Mở rộng tất cả' : 'Thu gọn tất cả';
      const Icon = expand ? ChevronsUpDown : ChevronsDownUp;
      const tipId = tooltip + String(expand);
      return <span key={label} className="group/tool relative">
        <IconButton type="button" aria-label={label} aria-describedby={tipId}
          aria-controls={ids.map(id => id + '-panel').join(' ')}
          className="size-11 rounded-lg text-foreground/80 hover:bg-primary/10 hover:text-blue-800 disabled:opacity-40"
          disabled={ids.every(id => panels.open[id] === expand)}
          onClick={() => panels.change(ids, expand)}>
          <Icon className="size-5" aria-hidden="true" />
        </IconButton>
        <span id={tipId} role="tooltip" className="pointer-events-none absolute right-0 bottom-full z-20 hidden w-max rounded-lg bg-foreground px-3 py-1.5 text-sm text-background group-hover/tool:block group-focus-within/tool:block">{label}</span>
      </span>;
    })}
  </div>;
}

export function ReaderSection({ id, title, label = title, summary, children }: {
  id: string; title: string; label?: string; summary?: string; children: ReactNode;
}) {
  const panels = useReaderPanels();
  if (!panels && id === 'pham-vi') {
    return <details id={id} className="scroll-mt-24">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">{title}</summary>
      {children}
    </details>;
  }
  const expanded = panels?.open[id] ?? true;
  const info = id === 'tang-3-on-tap' && panels?.review ? panels.review : summary;
  const description = !expanded && info ? id + '-summary' : undefined;
  return <section id={id} aria-label={label} className="scroll-mt-24 min-w-0">
    <div className="flex items-center gap-2">
      <h2 className="min-w-0 flex-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
        {panels ? <button type="button" aria-expanded={expanded} aria-controls={id + '-panel'} aria-describedby={description}
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg py-2 text-left hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() => panels.change([id], !expanded)}>
          <span className="flex flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
            {title}
            {info && !expanded && <span id={description} aria-hidden="true" className="text-sm font-medium tracking-normal text-foreground/75 tabular-nums">{info}</span>}
          </span>
          <ChevronDown aria-hidden="true" className={`size-5 shrink-0 text-primary motion-safe:transition-transform motion-safe:duration-150 ${expanded ? 'rotate-180' : ''}`} />
        </button> : title}
      </h2>
      {panels && Object.keys(panels.open)[0] === id && <ReaderPanelControls />}
    </div>
    <div id={id + '-panel'} hidden={!expanded} className="min-w-0 space-y-4 pt-3 motion-safe:transition-opacity motion-safe:duration-150 motion-safe:starting:opacity-0">{children}</div>
  </section>;
}
