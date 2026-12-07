'use client';

import { Button } from '@/components/ui/button';
import type { WorkspaceDraftContent } from './use-agent-workspace-draft';

export function AgentWorkspaceDraftStatus<T extends WorkspaceDraftContent>({ status, remoteView, onRetry, onUseRemote, onOverwrite }:
  { status: 'loading' | 'saved' | 'saving' | 'unsaved' | 'conflict' | 'error'; content: T; remoteView: { content: WorkspaceDraftContent | null } | null;
    onRetry: () => void; onUseRemote: () => void; onOverwrite: () => void; onClear: () => void }) {
  if (status !== 'conflict' && status !== 'error') return null;
  return <div className="flex flex-wrap items-center gap-2 text-xs" aria-live="polite">
    <span role="status" className="text-destructive">
      {status === 'conflict'
        ? 'Bản nháp đã thay đổi ở cửa sổ khác.'
        : 'Chưa lưu được. Hãy giữ trang mở và thử lại.'}
    </span>
    {status === 'error' && <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onRetry}>Thử lưu lại</Button>}
    {status === 'conflict' && <>
      {remoteView && <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onUseRemote}>Tải bản mới</Button>}
      <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onOverwrite}>Lưu nội dung này lên bản mới</Button>
    </>}
  </div>;
}
