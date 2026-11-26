'use client';

import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { comparePersonalDraft, type PersonalDraftState } from './personal-draft-state';

const sectionLabels: Record<string, string> = {
  title: 'Tên lộ trình',
  description: 'Mô tả lộ trình',
  placements: 'Mục học',
  privateItems: 'Mục học riêng',
  groups: 'Phần học',
  resourceSelections: 'Tài nguyên đã chọn',
  choiceSets: 'Lựa chọn tuyến học',
  branches: 'Nhánh học',
  relations: 'Quan hệ giữa các mục',
  planNote: 'Ghi chú lộ trình',
};

const fieldLabels: Record<string, string> = {
  title: 'Tên',
  order: 'Thứ tự',
  groupId: 'Phần học',
  branchId: 'Nhánh học',
  context: 'Ghi chú',
  importance: 'Mức độ',
  ref: 'Nội dung học',
};

function changeLabel(key: string, state: PersonalDraftState): string {
  const [sectionPath, itemPath] = key.split(':', 2);
  const field = sectionPath.replace(/^document\./, '').split('.')[0] ?? '';
  const document = state.draft?.document;
  const section = sectionLabels[field] ?? 'Nội dung lộ trình';
  const matchesItem = ({ id }: { id: string }) => itemPath === id || itemPath?.startsWith(`${id}.`);
  const name = field === 'groups' ? document?.groups.find(matchesItem)?.title
    : field === 'privateItems' ? document?.privateItems.find(matchesItem)?.title
      : field === 'choiceSets' ? document?.choiceSets.find(matchesItem)?.title
        : field === 'branches' ? document?.branches.find(matchesItem)?.title : undefined;
  const detail = fieldLabels[itemPath?.split('.').at(-1) ?? ''];
  return [section, name, detail].filter(Boolean).join(' · ');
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
    {state.remote && compare && <PersonalConflictRecovery key={`${state.remote.revision}:${state.remote.updatedAt}`} compare={compare} state={state} onReapply={onReapply} onDismiss={onDismiss} />}
  </Alert>;
}

function PersonalConflictRecovery({ compare, state, onReapply, onDismiss }: { compare: { changed: string[]; conflicts: string[] }; state: PersonalDraftState; onReapply: (keep: Set<string>) => void; onDismiss: () => void }) {
  const [keep, setKeep] = useState(() => new Set(compare.conflicts));
  return (
    <div className="space-y-3 pt-1">
      <p className="text-sm">
        Các phần bạn đã sửa: {Array.from(new Set(compare.changed.map((key) => changeLabel(key, state)))).join(', ') || 'không có thay đổi'}.
      </p>
      {compare.conflicts.length > 0 && (
        <fieldset className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
          <legend className="text-sm font-semibold text-foreground px-1">
            Xung đột nội dung — chọn phần bạn muốn giữ lại
          </legend>
          {compare.conflicts.map((key, index) => (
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
              <span className="font-medium text-foreground">{index + 1}. {changeLabel(key, state)}</span>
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
