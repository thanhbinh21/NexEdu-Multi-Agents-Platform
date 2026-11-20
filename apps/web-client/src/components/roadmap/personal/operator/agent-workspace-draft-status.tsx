'use client';

import { Button } from '@/components/ui/button';
import type { WorkspaceDraftContent } from './use-agent-workspace-draft';

export function AgentWorkspaceDraftStatus<T extends WorkspaceDraftContent>({ status, content, remoteView, onRetry, onUseRemote, onOverwrite, onClear }:
  { status: 'loading' | 'saved' | 'saving' | 'unsaved' | 'conflict' | 'error'; content: T; remoteView: { content: WorkspaceDraftContent | null } | null;
    onRetry: () => void; onUseRemote: () => void; onOverwrite: () => void; onClear: () => void }) {
  return <div className="flex flex-wrap items-center gap-2 text-xs" aria-live="polite">
    <span role="status" className={status === 'error' || status === 'conflict' ? 'text-destructive' : 'text-muted-foreground'}>
      {status === 'loading' ? 'Đang tải bản nháp…' : status === 'saving' ? 'Đang lưu bản nháp…'
        : status === 'saved' ? 'Đã lưu bản nháp trong NexEdu' : status === 'conflict'
          ? 'Bản nháp đã thay đổi ở cửa sổ khác.' : status === 'error' ? 'Chưa lưu được. Hãy giữ trang mở và thử lại.' : 'Bản nháp chưa được lưu.'}
    </span>
    {status === 'error' && <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onRetry}>Thử lưu lại</Button>}
    {status === 'conflict' && <>
      {remoteView && <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onUseRemote}>Tải bản mới</Button>}
      <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onOverwrite}>Lưu nội dung này lên bản mới</Button>
    </>}
    {(status === 'saved' || status === 'unsaved') && (content.text || remoteView?.content) &&
      <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onClear}>Xóa bản nháp</Button>}
  </div>;
}
