'use client';

import { useReaderPanels } from './reader-panels';
import { useEffect, useState } from 'react';

export function ReaderContents({ sections }: { sections: { id: string; label: string }[] }) {
  const panels = useReaderPanels();
  const [active, setActive] = useState('');
  useEffect(() => {
    const targets = [...sections].reverse();
    const sync = () => {
      const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const anchor = document.getElementById(location.hash.slice(1));
      // Near the end a short section cannot reach the normal reading line.
      if (bottom && anchor && anchor.getBoundingClientRect().top >= 65 && targets.some(s => s.id === anchor.id)) {
        setActive(anchor.id);
        return;
      }
      // Hydration can replace the server-rendered sections after sign-in.
      const current = targets.find(({ id }) => {
        const el = document.getElementById(id);
        return el && el.getClientRects().length && (bottom || el.getBoundingClientRect().top <= 125);
      });
      setActive(current?.id ?? '');
    };
    const observer = new ResizeObserver(sync);
    observer.observe(document.body);
    window.addEventListener('scroll', sync, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', sync);
    };
  }, [sections]);

  return <nav aria-label="Mục lục bài học" className="space-y-2">
    <p className="text-sm font-bold">Trong bài này</p>
    <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
      {sections.map(({ id, label }) => <a key={id} href={`#${id}`}
        onClick={event => {
          if (!panels || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
          panels.visit(id);
        }}
        aria-current={id === active ? 'location' : undefined}
        className="rounded-lg px-2 py-2 text-sm lg:py-1.5 hover:bg-muted focus-visible:ring-2 aria-[current]:bg-primary/10 aria-[current]:font-semibold aria-[current]:text-blue-800">
        {label}
      </a>)}
    </div>
  </nav>;
}
