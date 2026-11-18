'use client';

import { useState, useTransition } from 'react';
import type { KnowledgeLearningPathExpansion } from '@lms/types';
import { expandKnowledgeLearningPath } from '@/app/actions/knowledge/knowledge-learning';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { SoftSelect } from '@/components/ui/soft-select';

export interface KnowledgeCompositionEntry {
  id: string;
  title: string;
  kind: 'MODULE' | 'UNIT';
}

export function KnowledgeUnitComposer({
  entries,
  graphRevision,
  technology,
  includeOptional,
  currentUnitIds,
  onAdd,
  onRemove,
  disabled = false,
}: {
  entries: KnowledgeCompositionEntry[];
  graphRevision: number;
  technology: string | null;
  includeOptional: boolean;
  currentUnitIds: string[];
  onAdd: (unitIds: string[]) => void;
  onRemove?: (unitIds: string[]) => void;
  disabled?: boolean;
}) {
  const [selectedEntryId, setSelectedEntryId] = useState('');
  const [expansion, setExpansion] = useState<KnowledgeLearningPathExpansion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const expansionIsCurrent = expansion?.graphRevision === graphRevision
    && expansion.technology === technology
    && expansion.includeOptional === includeOptional;
  const unresolvedChoice = Boolean(expansion?.choices.some(choice => choice.required && !choice.selectedNodeId));
  const existingIds = new Set(currentUnitIds);
  const newUnitIds = [...new Set(expansion?.units.map(unit => unit.nodeId) ?? [])].filter(id => !existingIds.has(id));
  const removableUnitIds = [...new Set(expansion?.units.map(unit => unit.nodeId) ?? [])].filter(id => existingIds.has(id));
  const selectedEntry = entries.find(entry => entry.id === selectedEntryId);
  const missingPrerequisites = expansion?.missingPrerequisites.filter(item =>
    !existingIds.has(item.nodeId) && !expansion.units.some(unit => unit.nodeId === item.nodeId),
  ) ?? [];

  function preview(choices?: Record<string, string>) {
    if (!selectedEntryId) {
      setError('Chọn một Module hoặc Unit trước khi xem trước.');
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await expandKnowledgeLearningPath({
        graphRevision,
        entryNodeId: selectedEntryId,
        technology,
        includeOptional,
        selectedChoices: choices ?? expansion?.selectedChoices ?? {},
      });
      if (!result.success || !result.data) {
        setExpansion(null);
        setError(result.message || 'Chưa tải được cấu phần kiến thức.');
        return;
      }
      setExpansion(result.data);
    });
  }

  function addExpandedUnits() {
    if (!expansion || !expansionIsCurrent || unresolvedChoice || newUnitIds.length === 0) return;
    onAdd(newUnitIds);
    setSelectedEntryId('');
    setExpansion(null);
    setError(null);
  }

  function removeExpandedUnits() {
    if (!onRemove || !expansion || !expansionIsCurrent || unresolvedChoice || removableUnitIds.length === 0) return;
    onRemove(removableUnitIds);
    setSelectedEntryId('');
    setExpansion(null);
    setError(null);
  }

  return <section className="space-y-3 rounded-md border p-3" aria-label="Thêm Module hoặc Unit">
    <div>
      <h4 className="text-sm font-semibold">Thêm Module hoặc Unit</h4>
      <p className="mt-1 text-xs text-muted-foreground">Module được mở rộng thành các Unit chuẩn trong graph đã ghim. Unit chung chỉ xuất hiện một lần trong lộ trình.</p>
      {onRemove ? <p className="text-xs text-muted-foreground">Bỏ Module sẽ bỏ các Unit trong bản xem trước khỏi lộ trình này, kể cả Unit đang được Module khác dùng chung. Thay đổi chờ bạn lưu; lộ trình khác và lịch sử review vẫn giữ nguyên.</p> : null}
    </div>
    <div className="flex flex-col gap-2 sm:flex-row">
      <SoftSelect
        aria-label="Chọn Module hoặc Unit"
        size="sm"
        className="min-w-0 flex-1"
        value={selectedEntryId}
        onValueChange={value => { setSelectedEntryId(value); setExpansion(null); setError(null); }}
        disabled={disabled || pending || entries.length === 0}
        placeholder="Chọn Module hoặc Unit"
        options={[
          { value: '', label: 'Chọn Module hoặc Unit' },
          ...entries.filter(entry => entry.kind === 'MODULE').map(entry => ({ value: entry.id, label: entry.title, group: 'Module' })),
          ...entries.filter(entry => entry.kind === 'UNIT').map(entry => ({ value: entry.id, label: entry.title, group: 'Unit' })),
        ]}
      />
      <Button type="button" variant="outline" onClick={() => preview()} disabled={disabled || pending || !selectedEntryId}>
        {pending ? 'Đang xem trước…' : 'Xem trước'}
      </Button>
    </div>
    {entries.length === 0 ? <p className="text-xs text-muted-foreground">Graph đã ghim chưa có Module hoặc Unit khả dụng.</p> : null}
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    {expansion ? <div className="space-y-3 rounded-md bg-muted/30 p-3" aria-label="Kết quả xem trước Module hoặc Unit">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h5 className="font-semibold">Sẽ thêm {newUnitIds.length} Unit</h5><p className="text-xs text-muted-foreground">Đã có {removableUnitIds.length} Unit trong lộ trình</p></div><span className="text-xs text-muted-foreground">Graph r{expansion.graphRevision}</span></div>
      {!expansionIsCurrent ? <p role="status" className="text-sm text-amber-800">Track hoặc revision đã đổi. Xem trước lại trước khi thêm.</p> : null}
      {expansion.units.length ? <ol className="list-decimal space-y-1 pl-5 text-sm">{expansion.units.map(unit => <li key={unit.nodeId}>{unit.title}{existingIds.has(unit.nodeId) ? <span className="text-xs text-muted-foreground"> · đã có, giữ nguyên vị trí</span> : null}</li>)}</ol> : <p className="text-sm text-muted-foreground">Module chưa có Unit trong graph này.</p>}
      {missingPrerequisites.length ? <div role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm"><p className="font-semibold">Prerequisite cần chọn riêng</p><ul className="mt-1 list-disc pl-5">{missingPrerequisites.map(item => <li key={item.nodeId}>{item.title}</li>)}</ul><p className="mt-1 text-xs">NexEdu không tự thêm hoặc đánh dấu đã nắm prerequisite.</p></div> : null}
      {expansion.choices.map(choice => <label key={`${choice.parentId}:${choice.group}`} className="block space-y-1 text-sm font-medium">
        <span>{choice.required ? 'Lựa chọn bắt buộc' : 'Lựa chọn tùy chọn'} · {choice.group}</span>
        <Select
          aria-label={`${choice.required ? 'Lựa chọn bắt buộc' : 'Lựa chọn tùy chọn'} ${choice.group}`}
          value={choice.selectedNodeId ?? ''}
          disabled={disabled || pending}
          onChange={event => preview({ ...expansion.selectedChoices, [`${choice.parentId}:${choice.group}`]: event.target.value })}
          className="h-10 w-full rounded-md border px-3"
        >
          <option value="">Chưa chọn</option>
          {choice.options.map(option => <option key={option.nodeId} value={option.nodeId}>{option.title}{option.technologies.length ? ` · ${option.technologies.join(', ')}` : ''}</option>)}
        </Select>
        {choice.required && !choice.selectedNodeId ? <span className="block text-xs font-normal text-amber-800">Chọn một phương án trước khi thêm Module.</span> : null}
      </label>)}
      <div className="flex flex-wrap gap-2"><Button type="button" onClick={addExpandedUnits} disabled={disabled || pending || !expansionIsCurrent || unresolvedChoice || newUnitIds.length === 0}>
        Thêm Unit đã xem trước
      </Button>{onRemove && selectedEntry?.kind === 'MODULE' ? <Button type="button" variant="outline" onClick={removeExpandedUnits} disabled={disabled || pending || !expansionIsCurrent || unresolvedChoice || removableUnitIds.length === 0}>Bỏ {removableUnitIds.length} Unit trong Module</Button> : null}</div>
    </div> : null}
  </section>;
}
