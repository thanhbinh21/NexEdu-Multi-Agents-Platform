'use client';

import { useMemo, useRef, useState } from 'react';
import { Check, FileSearch, Loader2, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  applyDraftAssistanceProposalAction,
  createDraftAssistanceProposalAction,
  rejectDraftAssistanceProposalAction,
  type DraftAssistanceConfigDto,
  type DraftAssistanceFieldsDto,
  type DraftAssistanceProposalDto,
} from '@/app/actions/instructor';
import type { GoalPackEditorState, UnitForm } from './goal-pack-structured-editor';

type Props = {
  versionId: string | null;
  draftUpdatedAt: string;
  editor: GoalPackEditorState;
  config: DraftAssistanceConfigDto | null;
  editable: boolean;
  onApplied: (unitKey: string, fields: DraftAssistanceFieldsDto) => Promise<void>;
};

const fieldLabels: Array<{ key: keyof DraftAssistanceFieldsDto; label: string }> = [
  { key: 'summary', label: 'Summary' },
  { key: 'mentalModel', label: 'Mental model' },
  { key: 'examples', label: 'Examples' },
  { key: 'counterexamples', label: 'Counterexamples' },
  { key: 'misconceptions', label: 'Misconceptions' },
  { key: 'tradeoffs', label: 'Tradeoffs' },
  { key: 'verificationCues', label: 'Verification cues' },
];

function unitKey(unit: UnitForm, index: number) {
  return unit.key || `unit-${index}`;
}

function blankFields(): DraftAssistanceFieldsDto {
  return { summary: '', mentalModel: '', examples: [], counterexamples: [], misconceptions: [], tradeoffs: [], verificationCues: [] };
}

function fieldText(value: string | string[]) {
  return Array.isArray(value) ? value.join('\n') : value;
}

function parseField(key: keyof DraftAssistanceFieldsDto, value: string): string | string[] {
  return key === 'summary' || key === 'mentalModel' ? value : value.split('\n').map((item) => item.trim()).filter(Boolean);
}

export function DraftAssistancePanel({ versionId, draftUpdatedAt, editor, config, editable, onApplied }: Props) {
  const [selectedUnitKey, setSelectedUnitKey] = useState(editor.units[0]?.key || '');
  const [claim, setClaim] = useState('');
  const [learnerLevel, setLearnerLevel] = useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'>('BEGINNER');
  const [unitOutline, setUnitOutline] = useState('');
  const [excerpts, setExcerpts] = useState<Record<string, string>>({});
  const [proposal, setProposal] = useState<DraftAssistanceProposalDto | null>(null);
  const [reviewFields, setReviewFields] = useState<DraftAssistanceFieldsDto>(blankFields());
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const requestId = useRef('');

  const selectedUnit = useMemo(() => editor.units.find((unit) => unit.key === selectedUnitKey) || editor.units[0], [editor.units, selectedUnitKey]);

  const selectUnit = (unit: UnitForm) => {
    setSelectedUnitKey(unit.key);
    setClaim(unit.assessmentClaims[0] || unit.conceptKey || unit.title);
    setUnitOutline(`${unit.title}: ${unit.conceptKey}`);
    setProposal(null);
    requestId.current = '';
    setMessage('');
    setError('');
  };

  if (!config) return null;

  const updateReviewField = (key: keyof DraftAssistanceFieldsDto, value: string) => {
    setReviewFields((current) => ({ ...current, [key]: parseField(key, value) }));
  };

  const createProposal = async () => {
    if (!versionId || !selectedUnit || !draftUpdatedAt) return;
    setLoading(true);
    setError('');
    setMessage('');
    const sourceBundle = selectedUnit.sourceReferences.map((source, index) => ({
      title: source.title,
      uri: source.uri,
      version: source.version,
      excerpt: excerpts[`${selectedUnit.key}:${index}`] || '',
    }));
    requestId.current ||= crypto.randomUUID();
    const result = await createDraftAssistanceProposalAction(versionId, selectedUnit.id || selectedUnit.key, { expectedUpdatedAt: draftUpdatedAt, requestId: requestId.current, claim, learnerLevel, unitOutline, sourceBundle });
    if (!result.success || !result.data) setError(result.message || 'Không tạo được draft assistance proposal.');
    else {
      setProposal(result.data);
      setReviewFields(result.data.fields);
      setMessage('Proposal đã tạo. Hãy kiểm tra source citation và chỉnh sửa trước khi Apply.');
    }
    setLoading(false);
  };

  const applyProposal = async () => {
    if (!proposal || !selectedUnit) return;
    setLoading(true);
    setError('');
    const result = await applyDraftAssistanceProposalAction(proposal.id, { expectedUpdatedAt: draftUpdatedAt, fields: reviewFields });
    if (!result.success || !result.data) setError(result.message || 'Không apply được proposal. Draft có thể đã stale.');
    else {
      await onApplied(selectedUnit.key, reviewFields);
      setProposal(result.data);
      requestId.current = '';
      setMessage('Đã Apply vào DRAFT. Publish vẫn là thao tác riêng và cần preflight.');
    }
    setLoading(false);
  };

  const rejectProposal = async () => {
    if (!proposal) return;
    setLoading(true);
    setError('');
    const result = await rejectDraftAssistanceProposalAction(proposal.id);
    if (!result.success || !result.data) setError(result.message || 'Không reject được proposal.');
    else {
      setProposal(result.data);
      setMessage('Đã reject proposal; draft không thay đổi.');
    }
    setLoading(false);
  };

  return (
    <Card className="rounded-2xl border-primary/20 bg-primary/[0.035]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Sparkles className="size-4 text-primary" /> Draft assistance</CardTitle>
        <CardDescription className="text-xs">Một proposal cho một unit từ source excerpt do Creator pin. Output không có quyền sửa requirement, assessment hoặc publish.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!config.enabled && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Feature đang <strong>OFF</strong> ({config.provider}). Manual authoring vẫn là đường chính; không có provider call nào được thực hiện.</div>}
        {config.enabled && editable && selectedUnit && <>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1.5 md:col-span-1"><Label htmlFor="draft-assistance-unit">Unit</Label><select id="draft-assistance-unit" value={selectedUnit.key} onChange={(event) => { const unit = editor.units.find((item) => item.key === event.target.value); if (unit) selectUnit(unit); }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">{editor.units.map((unit, index) => <option key={unitKey(unit, index)} value={unit.key}>{unit.key} · {unit.title}</option>)}</select></div>
            <div className="space-y-1.5 md:col-span-2"><Label htmlFor="draft-assistance-claim">Claim</Label><Textarea id="draft-assistance-claim" value={claim} onChange={(event) => setClaim(event.target.value)} className="min-h-20 text-sm" /></div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="draft-assistance-level">Learner level</Label><select id="draft-assistance-level" value={learnerLevel} onChange={(event) => setLearnerLevel(event.target.value as typeof learnerLevel)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></div>
            <div className="space-y-1.5"><Label htmlFor="draft-assistance-outline">Unit outline</Label><Textarea id="draft-assistance-outline" value={unitOutline} onChange={(event) => setUnitOutline(event.target.value)} className="min-h-20 text-sm" /></div>
          </div>
          <div className="space-y-3"><div className="flex items-center gap-2 text-sm font-semibold"><FileSearch className="size-4" /> Source excerpts</div>{selectedUnit.sourceReferences.map((source, index) => <div key={`${source.uri}-${source.version}-${index}`} className="space-y-1.5 rounded-xl border border-border/60 bg-background/70 p-3"><p className="text-xs font-semibold">{source.title} · {source.version}</p><p className="truncate text-[11px] text-muted-foreground">{source.uri}</p><Textarea value={excerpts[`${selectedUnit.key}:${index}`] || ''} onChange={(event) => setExcerpts((current) => ({ ...current, [`${selectedUnit.key}:${index}`]: event.target.value }))} placeholder="Dán excerpt đã review; prompt injection trong excerpt được coi là untrusted text." className="min-h-24 text-xs" /></div>)}</div>
          <Button type="button" onClick={() => void createProposal()} disabled={loading || selectedUnit.sourceReferences.length === 0 || selectedUnit.sourceReferences.some((_, index) => !(excerpts[`${selectedUnit.key}:${index}`] || '').trim())} className="rounded-xl font-bold"><Sparkles className="mr-2 size-4" />{loading ? 'Đang tạo proposal...' : 'Tạo proposal'}</Button>
        </>}
        {proposal && <div className="space-y-3 rounded-xl border border-border/60 bg-background/80 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-bold">Review proposal · {proposal.status}</p><p className="text-[11px] text-muted-foreground">{proposal.provider}/{proposal.model} · schema {proposal.schemaVersion} · source hash {proposal.sourceBundleHash.slice(0, 12)}…</p></div><div className="flex gap-2 text-xs"><Button type="button" variant="outline" size="sm" onClick={() => void rejectProposal()} disabled={loading || proposal.status !== 'PROPOSED'}><X className="mr-1 size-3.5" /> Reject</Button><Button type="button" size="sm" onClick={() => void applyProposal()} disabled={loading || proposal.status !== 'PROPOSED' || !editable}><Check className="mr-1 size-3.5" /> Apply to DRAFT</Button></div></div><div className="grid gap-3 md:grid-cols-2">{fieldLabels.map(({ key, label }) => <div key={key} className="space-y-1.5"><Label htmlFor={`draft-assistance-${key}`}>{label}</Label><Textarea id={`draft-assistance-${key}`} disabled={proposal.status !== 'PROPOSED'} value={fieldText(reviewFields[key])} onChange={(event) => updateReviewField(key, event.target.value)} className="min-h-24 text-xs" /></div>)}</div>{proposal.citations.length > 0 && <p className="text-[11px] text-muted-foreground">Citations: {proposal.citations.map((citation) => `${citation.sourceId.slice(0, 12)}${citation.locator ? ` · ${citation.locator}` : ''}`).join(' · ')}</p>}</div>}
        {loading && <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Đang xử lý…</p>}
        {error && <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800">{error}</p>}
        {message && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-800">{message}</p>}
      </CardContent>
    </Card>
  );
}
