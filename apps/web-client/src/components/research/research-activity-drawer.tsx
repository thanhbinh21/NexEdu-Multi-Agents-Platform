'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { FocusTrap } from 'focus-trap-react';
import { X } from 'lucide-react';
import { Agent1Avatar } from '@/components/ai/agent-identities';
import { Button } from '@/components/ui/button';
import { DialogPortal } from '@/components/ui/dialog';
import { useAiWorkspaceTheme } from './ai-workspace-theme';

export interface ResearchActivityDrawerProps {
  open: boolean;
  onClose: () => void;
  unifiedTaskList?: ReactNode;
}

export function ResearchActivityDrawer({
  open,
  onClose,
  unifiedTaskList,
}: ResearchActivityDrawerProps) {
  const { resolvedTheme } = useAiWorkspaceTheme();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <DialogPortal>
      <FocusTrap
        focusTrapOptions={{
          escapeDeactivates: false,
          returnFocusOnDeactivate: true,
          fallbackFocus: () => panelRef.current ?? document.body,
        }}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          data-ai-workspace-theme={resolvedTheme}
          data-testid="research-activity-drawer"
          className="fixed inset-0 z-50 flex justify-end"
        >
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-[1px]"
            onClick={onClose}
          />
          <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-background text-foreground shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-info/15">
                  <Agent1Avatar className="size-5" />
                </div>
                <div className="min-w-0">
                  <h2 id={titleId} className="truncate text-sm font-bold text-foreground">
                    Tác vụ AI
                  </h2>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Đóng bảng tác vụ"
                onClick={onClose}
                className="min-h-11 min-w-11 rounded-xl text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              {unifiedTaskList ?? (
                <p className="rounded-xl border border-dashed border-border/80 bg-muted/30 p-3.5 text-xs text-muted-foreground">
                  Chưa có tác vụ AI nào đang mở.
                </p>
              )}
            </div>
          </div>
        </div>
      </FocusTrap>
    </DialogPortal>
  );
}
