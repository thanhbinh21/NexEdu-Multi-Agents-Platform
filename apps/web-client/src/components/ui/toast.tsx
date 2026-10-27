'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useHydrated } from '@/hooks/use-hydrated';

export type ToastType = 'success' | 'error' | 'info';
export type AuthToastType = ToastType | 'warning';
type ToastScope = 'app' | 'auth';

export interface ToastItem {
  id: string;
  scope: ToastScope;
  type: AuthToastType;
  title: string;
  message?: string;
}

let toastListeners: ((item: ToastItem) => void)[] = [];

function emitToast(scope: ToastScope, type: AuthToastType, title: string, message?: string) {
  const item = { id: crypto.randomUUID(), scope, type, title, message };
  toastListeners.forEach((listener) => listener(item));
}

export function toast(type: ToastType, title: string, message?: string) {
  emitToast('app', type, title, message);
}

export function authToast(type: AuthToastType, title: string, message?: string) {
  emitToast('auth', type, title, message);
}

function useToastFeed(scope: ToastScope) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  useEffect(() => {
    const listener = (item: ToastItem) => {
      if (item.scope !== scope) return;
      setToasts((previous) => {
        if (scope === 'auth' && previous.some((current) => current.type === item.type && current.title === item.title && current.message === item.message)) return previous;
        return [...previous.slice(scope === 'auth' ? -2 : -4), item];
      });
    };
    toastListeners.push(listener);
    return () => { toastListeners = toastListeners.filter((current) => current !== listener); };
  }, [scope]);

  const removeToast = useCallback((id: string) => {
    setToasts((previous) => previous.filter((item) => item.id !== id));
  }, []);
  return { toasts, removeToast };
}

function ToastIcon({ type, auth = false }: { type: AuthToastType; auth?: boolean }) {
  if (auth) {
    switch (type) {
      case 'success': return <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" />;
      case 'error': return <XCircle className="size-5 shrink-0 text-destructive" aria-hidden="true" />;
      case 'warning': return <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden="true" />;
      case 'info': return <Info className="size-5 shrink-0 text-info" aria-hidden="true" />;
    }
  }
  switch (type) {
    case 'success': return <CheckCircle2 className="size-5 shrink-0 text-emerald-500" aria-hidden="true" />;
    case 'error': return <XCircle className="size-5 shrink-0 text-red-500" aria-hidden="true" />;
    default: return <Info className="size-5 shrink-0 text-blue-500" aria-hidden="true" />;
  }
}

function ToastContent({ item, onRemove, auth = false }: { item: ToastItem; onRemove: (id: string) => void; auth?: boolean }) {
  const duration = auth && (item.type === 'error' || item.type === 'warning') ? 6000 : 4000;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAt = useRef(0);
  const remaining = useRef(duration);

  const resume = useCallback(() => {
    if (!auth || timer.current) return;
    startedAt.current = Date.now();
    timer.current = setTimeout(() => onRemove(item.id), remaining.current);
  }, [auth, item.id, onRemove]);
  const pause = useCallback(() => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
  }, []);

  useEffect(() => {
    remaining.current = duration;
    if (auth) resume();
    else timer.current = setTimeout(() => onRemove(item.id), duration);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [auth, duration, item.id, onRemove, resume]);

  const variantClass = auth
    ? item.type === 'success' ? 'border-success/30 bg-white/95 backdrop-blur-xl'
      : item.type === 'error' ? 'border-destructive/30 bg-white/95 backdrop-blur-xl'
        : item.type === 'warning' ? 'border-warning/40 bg-white/95 backdrop-blur-xl'
          : 'border-info/30 bg-white/95 backdrop-blur-xl'
    : item.type === 'success' ? 'border-emerald-200 bg-emerald-50'
      : item.type === 'error' ? 'border-red-200 bg-red-50'
        : 'border-blue-200 bg-blue-50';

  return (
    <div
      className={`flex items-start gap-3 rounded-xl border p-4 shadow-lg ${auth ? 'animate-in slide-in-from-bottom-2 fade-in duration-200 motion-reduce:animate-none' : 'animate-in slide-in-from-top-2 fade-in duration-300'} ${variantClass}`}
      onPointerEnter={auth ? pause : undefined}
      onPointerLeave={auth ? resume : undefined}
      onFocusCapture={auth ? pause : undefined}
      onBlurCapture={auth ? (event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) resume(); } : undefined}
    >
      <ToastIcon type={item.type} auth={auth} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{item.title}</p>
        {item.message && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.message}</p>}
      </div>
      <button
        type="button"
        onClick={() => onRemove(item.id)}
        className="shrink-0 rounded-lg p-1 text-muted-foreground transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Đóng thông báo"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastContainer() {
  const { toasts, removeToast } = useToastFeed('app');
  const mounted = useHydrated();
  if (!mounted) return null;
  return createPortal(
    <div role="status" aria-live="polite" aria-label="Thông báo" className="pointer-events-none fixed right-4 top-4 z-[100] flex w-full max-w-sm flex-col gap-2">
      {toasts.map((item) => <div key={item.id} className="pointer-events-auto"><ToastContent item={item} onRemove={removeToast} /></div>)}
    </div>,
    document.body,
  );
}

export function AuthToastContainer() {
  const { toasts, removeToast } = useToastFeed('auth');
  const mounted = useHydrated();
  if (!mounted) return null;
  return createPortal(
    <div role="status" aria-live="polite" aria-label="Thông báo xác thực" className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-[110] flex w-[calc(100vw-2rem)] max-w-[340px] flex-col gap-2">
      {toasts.map((item) => <div key={item.id} className="pointer-events-auto"><ToastContent item={item} onRemove={removeToast} auth /></div>)}
    </div>,
    document.body,
  );
}
