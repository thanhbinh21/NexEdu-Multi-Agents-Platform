'use client';

import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { comparePersonalDraft, type PersonalDraftState } from './personal-draft-state';

export function PersonalRecovery({ state, onRetry, onReapply, onDismiss }: { state: PersonalDraftState; onRetry: () => void; onReapply: (keep: Set<string>) => void; onDismiss: () => void }) {
  if (!state.message) return null;
  const compare = state.base && state.draft && state.remote ? comparePersonalDraft({ title: state.base.title, document: state.base.document }, state.draft, state.remote) : null;
  return <Alert role="status" className="space-y-3">
    <p>{state.message}</p>
    {state.pending && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={onRetry}>Thử lại đúng yêu cầu</Button><span className="self-center text-xs text-muted-foreground">Yêu cầu đang chờ dùng lại cùng mã lệnh.</span></div>}
    {state.remote && compare && <PersonalConflictRecovery key={`${state.remote.revision}:${state.remote.updatedAt}`} compare={compare} onReapply={onReapply} onDismiss={onDismiss} />}
  </Alert>;
}

function PersonalConflictRecovery({ compare, onReapply, onDismiss }: { compare: { changed: string[]; conflicts: string[] }; onReapply: (keep: Set<string>) => void; onDismiss: () => void }) {
  const [keep, setKeep] = useState(() => new Set(compare.conflicts));
  return <div className="space-y-2"><p className="text-sm">Các phần bạn đã sửa: {compare.changed.join(', ') || 'không có thay đổi'}.</p>{compare.conflicts.length > 0 && <fieldset className="space-y-1"><legend className="text-sm font-medium">Chọn phần giữ bản nháp của bạn</legend>{compare.conflicts.map((key) => <label key={key} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={keep.has(key)} onChange={(event) => setKeep((current) => { const selected = new Set(current); if (event.target.checked) selected.add(key); else selected.delete(key); return selected; })} />{key}</label>)}</fieldset>}<Button type="button" onClick={() => onReapply(keep)}>Dùng phiên bản mới và áp dụng phần đã chọn</Button><Button type="button" variant="outline" onClick={onDismiss}>Bỏ bản nháp</Button></div>;
}
