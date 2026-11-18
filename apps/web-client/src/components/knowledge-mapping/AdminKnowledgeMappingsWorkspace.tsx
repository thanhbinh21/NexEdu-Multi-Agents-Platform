'use client';

import { useState, useTransition } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import type { ApiResponse, KnowledgeResourceCoverage, KnowledgeResourceMappingDto, KnowledgeResourceMappingStatus } from '@lms/types';
import { getAdminKnowledgeMappings, replaceAdminKnowledgeMapping, reviewAdminKnowledgeMapping, withdrawAdminKnowledgeMapping } from '@/app/actions/knowledge/knowledge-resource-mapping';
import type { AdminKnowledgeNodeRow } from '@/components/knowledge/knowledge-ui-types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Select } from '@/components/ui/select';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusMessage } from '@/components/ui/status-message';
import { knowledgeResourceCoverageLabel } from '@/components/knowledge/knowledge-resource-presentation';

type MappingResult = ApiResponse<KnowledgeResourceMappingDto[]>;
const statuses: KnowledgeResourceMappingStatus[] = ['PROPOSED', 'APPROVED', 'REJECTED', 'WITHDRAWN'];
const coverageOptions: Array<{ value: KnowledgeResourceCoverage; label: string }> = [
  { value: 'FULL', label: 'Bao phủ đầy đủ' },
  { value: 'PARTIAL', label: 'Bao phủ một phần' },
  { value: 'CONTEXT', label: 'Bổ sung ngữ cảnh' },
];

function sourceDescription(mapping: KnowledgeResourceMappingDto) {
  const { source } = mapping;
  if (source.kind === 'COURSE') return `Course version ${source.courseVersionId}`;
  if (source.kind === 'SECTION') return `Section version ${source.sectionVersionId} · Course version ${source.courseVersionId}`;
  if (source.kind === 'LESSON') return `Lesson version ${source.lessonVersionId} · Course version ${source.courseVersionId}`;
  return `Resource ${source.resourceKey} · Course version ${source.courseVersionId}`;
}

function coverageValue(mapping: KnowledgeResourceMappingDto): KnowledgeResourceCoverage {
  return mapping.coverage === 'COMPREHENSIVE' ? 'FULL' : mapping.coverage;
}

export function AdminKnowledgeMappingsWorkspace({
  initialResult,
  nodes = [],
  showPageHeader = true,
}: {
  initialResult: MappingResult;
  nodes?: AdminKnowledgeNodeRow[];
  showPageHeader?: boolean;
}) {
  const [mappings, setMappings] = useState(initialResult.success ? initialResult.data ?? [] : []);
  const [filter, setFilter] = useState<KnowledgeResourceMappingStatus | ''>('PROPOSED');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState('');
  const [correction, setCorrection] = useState<{ targetNodeId: string; coverage: KnowledgeResourceCoverage; context: string } | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(initialResult.success ? null : { type: 'error', text: initialResult.message });
  const [pending, startTransition] = useTransition();
  const publishedNodes = nodes.filter(node => node.status === 'PUBLISHED' && node.published);

  async function reload(nextFilter = filter) {
    const result = await getAdminKnowledgeMappings(nextFilter || undefined);
    if (!result.success || !result.data) { setMessage({ type: 'error', text: result.message }); return false; }
    setMappings(result.data); return true;
  }
  function changeFilter(next: KnowledgeResourceMappingStatus | '') {
    setFilter(next);
    startTransition(async () => { await reload(next); });
  }
  function review(mapping: KnowledgeResourceMappingDto, decision: 'APPROVE' | 'REJECT') {
    const reason = reasons[mapping.id]?.trim() ?? '';
    if (decision === 'REJECT' && (reason.length < 5 || reason.length > 1000)) {
      setMessage({ type: 'error', text: 'Ghi rõ lý do từ chối trong khoảng 5 đến 1000 ký tự.' });
      return;
    }
    startTransition(async () => {
      const result = await reviewAdminKnowledgeMapping(mapping.id, { expectedRevision: mapping.revision, decision, ...(reason ? { reason } : {}) });
      if (!result.success) { setMessage({ type: 'error', text: result.message }); return; }
      const refreshed = await reload();
      if (refreshed) setMessage({ type: 'success', text: decision === 'APPROVE' ? 'Đã duyệt mapping. Chỉ metadata nguồn đã kiểm duyệt được công khai.' : 'Đã từ chối mapping và lưu lý do.' });
    });
  }
  function beginCorrection(mapping: KnowledgeResourceMappingDto) {
    setEditingId(mapping.id);
    setCorrection({ targetNodeId: mapping.targetNodeId, coverage: coverageValue(mapping), context: mapping.context });
    setMessage(null);
  }
  function saveCorrection(mapping: KnowledgeResourceMappingDto) {
    if (!correction) return;
    const target = publishedNodes.find(node => node.id === correction.targetNodeId);
    if (!target || target.kind !== 'MODULE' && target.kind !== 'UNIT' || !correction.context.trim()) {
      setMessage({ type: 'error', text: 'Chọn Knowledge Node đã publish và nhập ngữ cảnh mapping.' });
      return;
    }
    const targetNodeId = target.id;
    const targetKind = target.kind;
    startTransition(async () => {
      const result = await replaceAdminKnowledgeMapping(mapping.id, {
        expectedRevision: mapping.revision,
        source: mapping.source,
        targetNodeId,
        targetKind,
        coverage: correction.coverage,
        context: correction.context.trim(),
      });
      if (!result.success) { setMessage({ type: 'error', text: result.message }); return; }
      setEditingId('');
      setCorrection(null);
      setFilter('PROPOSED');
      const refreshed = await reload('PROPOSED');
      if (refreshed) setMessage({ type: 'success', text: 'Đã lưu chỉnh sửa; mapping trở lại trạng thái PROPOSED để đánh giá lại.' });
    });
  }
  function withdraw(mapping: KnowledgeResourceMappingDto) {
    startTransition(async () => {
      const result = await withdrawAdminKnowledgeMapping(mapping.id, mapping.revision);
      if (!result.success) { setMessage({ type: 'error', text: result.message }); return; }
      const refreshed = await reload();
      if (refreshed) setMessage({ type: 'success', text: 'Đã rút mapping khỏi nội dung công khai.' });
    });
  }

  return <div className="space-y-4">
    {showPageHeader ? <PageHeader title="Duyệt Creator Content Mapping" description="Kiểm tra nguồn chính xác và liên kết với Knowledge Module hoặc Unit. Chấp nhận chỉ công khai metadata đã làm sạch; entitlement vẫn theo Course." actions={<Button variant="outline" onClick={() => startTransition(() => { void reload(); })} disabled={pending}><RefreshCw className="mr-2 size-4" />Tải lại</Button>} /> : <div className="flex justify-end"><Button variant="outline" onClick={() => startTransition(() => { void reload(); })} disabled={pending}><RefreshCw className="mr-2 size-4" />Tải lại mapping</Button></div>}
    {message ? <StatusMessage type={message.type} message={message.text} /> : null}
    <Card><CardHeader><CardTitle>Mapping đề xuất</CardTitle></CardHeader><CardContent className="space-y-4">
      <label className="block space-y-1 text-sm font-medium"><span>Trạng thái</span><SoftSelect aria-label="Lọc trạng thái mapping" size="sm" value={filter} onValueChange={value => changeFilter(value as KnowledgeResourceMappingStatus | '')} disabled={pending} className="sm:max-w-xs" options={[{ value: '', label: 'Tất cả' }, ...statuses.map(status => ({ value: status, label: status }))]} /></label>
      {mappings.length ? mappings.map(mapping => {
        const target = nodes.find(node => node.id === mapping.targetNodeId);
        const isEditing = editingId === mapping.id && correction !== null;
        return <article key={mapping.id} className="space-y-3 rounded-lg border p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-semibold">{target?.document.title ?? mapping.targetKind} · {mapping.targetNodeId}</h2><p className="text-xs text-muted-foreground">Mapping {mapping.id} · Creator {mapping.creatorId} · Course {mapping.courseId}</p></div><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{mapping.status} · r{mapping.revision}</span></div>
          <div className="rounded-md bg-muted/40 p-3 text-sm"><p className="font-medium">Nguồn chính xác: {sourceDescription(mapping)}</p><p className="mt-1 text-xs text-muted-foreground">{knowledgeResourceCoverageLabel(mapping.coverage)} · {mapping.source.kind}</p><p className="mt-2 leading-relaxed">{mapping.context}</p></div>
          {mapping.reviewReason ? <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">Review gần nhất: {mapping.reviewReason}{mapping.reviewedBy ? ` · ${mapping.reviewedBy}` : ''}</p> : null}
          {isEditing && correction ? <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
            <p className="text-sm text-muted-foreground">Nguồn chính xác được giữ nguyên. Khi lưu, metadata cũ sẽ được đưa về PROPOSED để Admin đánh giá lại.</p>
            <label className="block space-y-1 text-sm font-medium"><span>Knowledge Node đích</span><Select aria-label="Target Knowledge Node" value={correction.targetNodeId} onChange={event => setCorrection(current => current ? { ...current, targetNodeId: event.target.value } : current)} disabled={pending} className="h-10 w-full rounded-md border bg-background px-3"><option value="">Chọn Module hoặc Unit đã publish</option>{publishedNodes.filter(node => node.kind === 'MODULE' || node.kind === 'UNIT').map(node => <option key={node.id} value={node.id}>{node.document.title} · {node.kind} · {node.id}</option>)}</Select></label>
            <label className="block space-y-1 text-sm font-medium"><span>Coverage</span><Select aria-label={`Coverage mapping ${mapping.id}`} value={correction.coverage} onChange={event => setCorrection(current => current ? { ...current, coverage: event.target.value as KnowledgeResourceCoverage } : current)} disabled={pending} className="h-10 w-full rounded-md border bg-background px-3">{coverageOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</Select></label>
            <label className="block space-y-1 text-sm font-medium"><span>Ngữ cảnh mapping</span><textarea aria-label={`Mapping context ${mapping.id}`} value={correction.context} onChange={event => setCorrection(current => current ? { ...current, context: event.target.value } : current)} maxLength={2000} rows={3} disabled={pending} className="w-full rounded-md border bg-background p-3" /></label>
            <div className="flex flex-wrap gap-2"><Button onClick={() => saveCorrection(mapping)} disabled={pending || !correction.context.trim()}>Lưu chỉnh sửa</Button><Button variant="outline" onClick={() => { setEditingId(''); setCorrection(null); }} disabled={pending}>Hủy chỉnh sửa</Button></div>
          </div> : null}
          {mapping.status === 'PROPOSED' ? <>
            <label className="block space-y-1 text-sm font-medium"><span>Ghi chú review (bắt buộc khi từ chối)</span><textarea aria-label={`Ghi chú đánh giá mapping ${mapping.id}`} value={reasons[mapping.id] ?? ''} onChange={event => setReasons(current => ({ ...current, [mapping.id]: event.target.value }))} maxLength={1000} rows={2} disabled={pending} className="w-full rounded-md border bg-background p-3" /></label>
            <div className="flex flex-wrap gap-2"><Button onClick={() => review(mapping, 'APPROVE')} disabled={pending}><ShieldCheck className="mr-2 size-4" />Duyệt mapping</Button><Button variant="outline" onClick={() => review(mapping, 'REJECT')} disabled={pending || (reasons[mapping.id]?.trim().length ?? 0) < 5}>Từ chối</Button></div>
          </> : null}
          {mapping.status !== 'WITHDRAWN' && !isEditing ? <Button variant="outline" onClick={() => beginCorrection(mapping)} disabled={pending || publishedNodes.length === 0}>Chỉnh sửa mapping</Button> : null}
          {mapping.status === 'APPROVED' ? <Button variant="outline" onClick={() => withdraw(mapping)} disabled={pending}>Rút khỏi nội dung công khai</Button> : null}
        </article>;
      }) : <p className="rounded-lg border border-dashed p-7 text-sm text-muted-foreground">Không có mapping ở trạng thái này.</p>}
    </CardContent></Card>
  </div>;
}
