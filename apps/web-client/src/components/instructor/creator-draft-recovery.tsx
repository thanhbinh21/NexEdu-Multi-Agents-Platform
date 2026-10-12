'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface DraftRecoveryState {
  isDirty: boolean;
  isSaving: boolean;
  lastSavedAt?: Date | null;
  serverRevision: number;
  localRevision: number;
  conflict?: {
    serverRevision: number;
    message: string;
  } | null;
  errorMessage?: string | null;
}

interface CreatorDraftRecoveryBarProps {
  state: DraftRecoveryState;
  onSave?: () => void;
  onResolveConflict?: () => void;
  className?: string;
}

export function CreatorDraftRecoveryBar({
  state,
  onSave,
  onResolveConflict,
  className = '',
}: CreatorDraftRecoveryBarProps) {
  const { isDirty, isSaving, lastSavedAt, serverRevision, conflict, errorMessage } = state;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/95 px-4 py-2.5 text-xs shadow-xs backdrop-blur-xs transition-all ${className}`}
    >
      <div className="flex items-center gap-2.5">
        {conflict ? (
          <div className="flex items-center gap-1.5 font-medium text-destructive">
            <AlertCircle className="size-4 shrink-0 text-destructive" />
            <span>Xung đột phiên bản: Máy chủ ở bản r{conflict.serverRevision}.</span>
          </div>
        ) : errorMessage ? (
          <div className="flex items-center gap-1.5 font-medium text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>Lỗi lưu: {errorMessage}</span>
          </div>
        ) : isSaving ? (
          <div className="flex items-center gap-1.5 text-primary">
            <Loader2 className="size-4 animate-spin" />
            <span>Đang lưu bản nháp vào hệ thống…</span>
          </div>
        ) : isDirty ? (
          <div className="flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
            <Clock className="size-4" />
            <span>Có thay đổi chưa lưu (bản nháp r{serverRevision})</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
            <span>Đã lưu (r{serverRevision})</span>
            {lastSavedAt && (
              <span className="text-[11px] opacity-80">
                · {lastSavedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        {conflict && onResolveConflict && (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            className="h-7 text-xs font-semibold"
            onClick={onResolveConflict}
          >
            <RefreshCw className="mr-1.5 size-3.5" />
            Đồng bộ bản mới nhất
          </Button>
        )}
        {isDirty && !conflict && onSave && (
          <Button
            type="button"
            size="sm"
            variant="default"
            className="h-7 text-xs font-semibold"
            disabled={isSaving}
            onClick={onSave}
          >
            {isSaving ? <Loader2 className="mr-1.5 size-3 animate-spin" /> : null}
            Lưu ngay
          </Button>
        )}
      </div>
    </div>
  );
}
