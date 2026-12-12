'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useAppSelector } from '@/lib/redux/hooks';
import { getCreatorWorkInboxAction } from '@/app/actions/creator-work';
import type { CreatorWorkSnapshot } from '@/lib/creator/work-inbox';

const WorkContext = createContext<{ data: CreatorWorkSnapshot | null; loading: boolean; error: boolean; refresh: () => Promise<void> } | null>(null);
export function CreatorWorkProvider({ children }: { children: ReactNode }) {
  const ownerId = useAppSelector(state => state.auth.user?.id);
  return <OwnerWorkProvider key={ownerId || 'anonymous'}>{children}</OwnerWorkProvider>;
}
function OwnerWorkProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [data, setData] = useState<CreatorWorkSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);
  const active = useRef(true);
  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const result = await getCreatorWorkInboxAction();
      if (!active.current) return;
      if (result.success && result.data) { setData(result.data); setError(false); }
      else setError(true);
    } catch { if (active.current) setError(true); }
    finally { inFlight.current = false; if (active.current) setLoading(false); }
  }, []);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(initial);
  }, [pathname, refresh]);
  useEffect(() => {
    const update = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(update, 30_000);
    window.addEventListener('focus', update);
    window.addEventListener('creator:work-updated', update);
    document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); window.removeEventListener('creator:work-updated', update); document.removeEventListener('visibilitychange', update); };
  }, [refresh]);
  return <WorkContext.Provider value={{ data, loading, error, refresh }}>{children}</WorkContext.Provider>;
}
export function useCreatorWork() {
  const context = useContext(WorkContext);
  if (!context) throw new Error('Creator work context required');
  return context;
}
export function CreatorWorkBadge() {
  const { data, error } = useCreatorWork();
  if (!data) return null;
  const total = data.sources.filter(source => source.ok).reduce((sum, source) => sum + source.total, 0);
  const partial = error || data.sources.some(source => !source.ok || source.truncated);
  if (!total && !partial) return null;
  return <span className="ml-auto shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-primary" aria-label={`${total}${partial ? '+' : ''} công việc tồn đọng`}>{total || '—'}{partial ? '+' : ''}</span>;
}
