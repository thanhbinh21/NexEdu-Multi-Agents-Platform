'use client';

import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { comparePersonalDraft, type PersonalDraftState } from './personal-draft-state';

function humanFriendlyKeyLabel(key: string): string {
  if (key === 'title') return 'Tiêu đề lộ trình';
  if (key.startsWith('document.placements:')) {
    const id = key.replace('document.placements:', '');
    return `Vị trí chủ đề (${id})`;
  }
  if (key.startsWith('document.privateItems:')) {
    const id = key.replace('document.privateItems:', '');
    return `Chủ đề riêng (${id})`;
  }
  if (key.startsWith('document.groups:')) {
    const id = key.replace('document.groups:', '');
    return `Nhóm chủ đề (${id})`;
  }
  if (key.startsWith('document.resourceSelections:')) {
    const id = key.replace('document.resourceSelections:', '');
    return `Tài nguyên đã chọn (${id})`;
  }
  if (key.startsWith('document.choices:')) {
    const id = key.replace('document.choices:', '');
    return `Lựa chọn nhánh học (${id})`;
  }
  if (key.startsWith('document.customNotes:')) return 'Ghi chú cá nhân';
  if (key.startsWith('document.customLinks:')) return 'Liên kết đính kèm';
  if (key === 'document.description') return 'Mô tả lộ trình';
  return key;
}

export function PersonalRecovery({ state, onRetry, onReapply, onDismiss }: { state: PersonalDraftState; onRetry: () => void; onReapply: (keep: Set<string>) => void; onDismiss: () => void }) {
  if (!state.message) return null;
  const compare = state.base && state.draft && state.remote ? comparePersonalDraft({ title: state.base.title, document: state.base.document }, state.draft, state.remote) : null;
  return <Alert role="status" className="space-y-3">
    <p>{state.message}</p>
    {state.base && state.remote && (
      <p className="text-xs text-muted-foreground font-medium">
        Phiên bản máy chủ: v{state.remote.revision} (bản nháp của bạn dựa trên v{state.base.revision}).
      </p>
    )}
    {state.pending && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={onRetry}>Thử lại đúng yêu cầu</Button><span className="self-center text-xs text-muted-foreground">Yêu cầu đang chờ dùng lại cùng mã lệnh.</span></div>}
    {state.remote && compare && <PersonalConflictRecovery key={`${state.remote.revision}:${state.remote.updatedAt}`} compare={compare} onReapply={onReapply} onDismiss={onDismiss} />}
  </Alert>;
}

function PersonalConflictRecovery({ compare, onReapply, onDismiss }: { compare: { changed: string[]; conflicts: string[] }; onReapply: (keep: Set<string>) => void; onDismiss: () => void }) {
  const [keep, setKeep] = useState(() => new Set(compare.conflicts));
  return (
    <div className="space-y-3 pt-1">
      <p className="text-sm">
        Các phần bạn đã sửa: {compare.changed.map(humanFriendlyKeyLabel).join(', ') || 'không có thay đổi'}.
      </p>
      {compare.conflicts.length > 0 && (
        <fieldset className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
          <legend className="text-sm font-semibold text-foreground px-1">
            Xung đột nội dung — chọn phần bạn muốn giữ lại
          </legend>
          {compare.conflicts.map((key) => (
            <label key={key} className="flex min-h-11 items-center gap-2.5 text-sm cursor-pointer select-none">
              <input
                type="checkbox"
                checked={keep.has(key)}
                onChange={(event) => setKeep((current) => {
                  const selected = new Set(current);
                  if (event.target.checked) selected.add(key);
                  else selected.delete(key);
                  return selected;
                })}
                className="size-4 rounded border-border"
              />
              <span className="font-medium text-foreground">{humanFriendlyKeyLabel(key)}</span>
              <span className="text-xs text-muted-foreground font-mono">({key})</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="button" onClick={() => onReapply(keep)}>
          Dùng phiên bản mới và áp dụng phần đã chọn
        </Button>
        <Button type="button" variant="outline" onClick={onDismiss}>
          Bỏ bản nháp
        </Button>
      </div>
    </div>
  );
}
