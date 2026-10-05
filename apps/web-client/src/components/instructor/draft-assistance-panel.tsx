'use client';

import { useMemo, useRef, useState } from 'react';
import { Check, FileSearch, Loader2, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  applyDraftAssistanceProposalAction,
  createDraftAssistanceProposalAction,
  rejectDraftAssistanceProposalAction,
  type DraftAssistanceConfigDto,
  type DraftAssistanceEditIntent,
  type DraftAssistanceFieldName,
  type DraftAssistanceFieldsDto,
  type DraftAssistanceOperation,
  type DraftAssistanceProposalDto,
} from '@/app/actions/instructor';
import { getAiSourceReviewsAction, grantAiSourceAction, type ReviewedAiSource } from '@/app/actions/instructor/goal-packs';
import { parseSourceDigestAbstention, resolveCreatorCitationSource, resolveUncoveredCreatorSources, shouldRotateDraftAssistanceRequestId, type DraftAssistanceAbstentionDto, type DraftAssistanceAbstentionSupportDto } from '@/lib/draft-assistance-presentation';
import type { GoalPackEditorState, UnitForm } from './goal-pack-structured-editor';

type Props = {
  versionId: string | null;
  draftUpdatedAt: string;
  editor: GoalPackEditorState;
  baselineEditor: GoalPackEditorState;
  config: DraftAssistanceConfigDto | null;
  editable: boolean;
  onApplied: (unitKey: string, fields: DraftAssistanceFieldsDto) => Promise<void>;
};

const fieldLabels: Array<{ key: DraftAssistanceFieldName; label: string }> = [
  { key: 'summary', label: 'Summary' },
  { key: 'mentalModel', label: 'Mental model' },
  { key: 'examples', label: 'Examples' },
  { key: 'counterexamples', label: 'Counterexamples' },
  { key: 'misconceptions', label: 'Misconceptions' },
  { key: 'tradeoffs', label: 'Tradeoffs' },
  { key: 'verificationCues', label: 'Verification cues' },
];

const operationOptions: Array<{ value: DraftAssistanceOperation; label: string; description: string }> = [
  { value: 'draft', label: 'Tạo nháp 7 trường', description: 'Đề xuất nội dung cho cả bảy trường để Creator rà soát.' },
  { value: 'rewrite', label: 'Viết lại một trường', description: 'Chỉ đề xuất trường đã chọn; các trường còn lại giữ theo version hiện tại.' },
  { value: 'summary', label: 'Tóm tắt nguồn đã duyệt', description: 'Tạo summary ngắn hơn chỉ từ excerpt đã duyệt; không gửi summary hiện có trong DRAFT.' },
  { value: 'source_digest', label: 'Kiểm tra độ bao phủ nguồn', description: 'Tóm lược các ý có nguồn hỗ trợ; hệ thống sẽ abstain khi thiếu hoặc xung đột.' },
];

const editIntents: Array<{ value: DraftAssistanceEditIntent; label: string }> = [
  { value: 'CLARIFY', label: 'Làm rõ' },
  { value: 'SHORTEN', label: 'Rút gọn' },
  { value: 'BEGINNER_FRIENDLY', label: 'Dễ hiểu cho người mới' },
];

function unitKey(unit: UnitForm, index: number) {
  return unit.key || `unit-${index}`;
}

function unitFields(unit: UnitForm): DraftAssistanceFieldsDto {
  return {
    summary: unit.summary,
    mentalModel: unit.mentalModel,
    examples: [...unit.examples],
    counterexamples: [...unit.counterexamples],
    misconceptions: [...unit.misconceptions],
    tradeoffs: [...unit.tradeoffs],
    verificationCues: [...unit.verificationCues],
  };
}

function fieldText(value: string | string[]) {
  return Array.isArray(value) ? value.join('\n') : value;
}

function parseField(key: DraftAssistanceFieldName, value: string): string | string[] {
  return key === 'summary' || key === 'mentalModel' ? value : value.split('\n').map((item) => item.trim()).filter(Boolean);
}

function fieldsForOperation(operation: DraftAssistanceOperation, selectedField: DraftAssistanceFieldName): DraftAssistanceFieldName[] {
  if (operation === 'draft') return fieldLabels.map(({ key }) => key);
  return [operation === 'rewrite' ? selectedField : 'summary'];
}

function sameFields(left: DraftAssistanceFieldsDto, right: DraftAssistanceFieldsDto) {
  return fieldLabels.every(({ key }) => JSON.stringify(left[key]) === JSON.stringify(right[key]));
}

function isDraftAssistanceProposal(value: unknown): value is DraftAssistanceProposalDto {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proposal = value as Record<string, unknown>;
  return typeof proposal.id === 'string'
    && ['PROPOSED', 'APPLIED', 'REJECTED'].includes(String(proposal.status))
    && Array.isArray(proposal.sourceBundle)
    && Array.isArray(proposal.citations)
    && Boolean(proposal.fields && typeof proposal.fields === 'object' && !Array.isArray(proposal.fields));
}

function resolveDigestSupport(support: DraftAssistanceAbstentionSupportDto, sources: ReviewedAiSource[]) {
  const source = resolveCreatorCitationSource({
    sourceId: support.sourceId,
    version: support.version,
    locator: support.locator,
  }, sources.map(({ referenceId, title, uri, version, locator }) => ({
    sourceId: referenceId,
    title,
    uri,
    version,
    ...(locator ? { locator } : {}),
  })));
  return source;
}

export function DraftAssistancePanel({ versionId, draftUpdatedAt, editor, baselineEditor, config, editable, onApplied }: Props) {
  const [selectedUnitKey, setSelectedUnitKey] = useState(editor.units[0]?.key || '');
  const [operation, setOperation] = useState<DraftAssistanceOperation>('draft');
  const [selectedField, setSelectedField] = useState<DraftAssistanceFieldName>('summary');
  const [editIntent, setEditIntent] = useState<DraftAssistanceEditIntent>('CLARIFY');
  const [allowSelectedFieldProcessing, setAllowSelectedFieldProcessing] = useState(false);
  const learnerLevel = 'BEGINNER' as const;
  const [sources, setSources] = useState<ReviewedAiSource[]>([]);
  const [serverRevision, setServerRevision] = useState('');
  const [proposal, setProposal] = useState<DraftAssistanceProposalDto | null>(null);
  const [beforeFields, setBeforeFields] = useState<DraftAssistanceFieldsDto | null>(null);
  const [reviewFields, setReviewFields] = useState<DraftAssistanceFieldsDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [digestAbstention, setDigestAbstention] = useState<DraftAssistanceAbstentionDto | null>(null);
  const requestId = useRef('');

  const selectedUnit = useMemo(() => editor.units.find((unit) => unit.key === selectedUnitKey) || editor.units[0], [editor.units, selectedUnitKey]);
  const activeOperation = operationOptions.find((item) => item.value === operation) ?? operationOptions[0];
  const visibleFields = fieldsForOperation(operation, selectedField);
  const eligibleRewriteSources = useMemo(
    () => sources.filter((source) => source.allowed && source.reviewedFields.includes(selectedField)),
    [sources, selectedField],
  );
  const allowedSources = useMemo(() => sources.filter((source) => source.allowed), [sources]);
  const uncoveredDigestSources = resolveUncoveredCreatorSources(proposal?.usage.s2?.uncoveredSourceIds ?? [], sources);

  const selectUnit = (unit: UnitForm) => {
    setSelectedUnitKey(unit.key);
    setSources([]);
    setAllowSelectedFieldProcessing(false);
    setServerRevision('');
    setProposal(null);
    setBeforeFields(null);
    setReviewFields(null);
    requestId.current = '';
    setMessage('');
    setError('');
    setDigestAbstention(null);
  };

  if (!config) return null;

  const updateReviewField = (key: DraftAssistanceFieldName, value: string) => {
    setReviewFields((current) => current ? { ...current, [key]: parseField(key, value) } : current);
  };

  const loadSources = async () => {
    if (!versionId || !selectedUnit) return;
    setLoading(true);
    setError('');
    setMessage('');
    setDigestAbstention(null);
    try {
      const result = await getAiSourceReviewsAction(versionId, selectedUnit.id || selectedUnit.key);
      if (!result.success || !result.data) {
        setError(result.message || 'Không tải được nguồn đã duyệt.');
        return;
      }
      setSources(result.data.sources);
      setAllowSelectedFieldProcessing(false);
      setServerRevision(result.data.updatedAt);
      requestId.current = '';
      setProposal(null);
      setBeforeFields(null);
      setReviewFields(null);
    } catch {
      setError('Chưa kết nối được dịch vụ nguồn đã duyệt. Hãy thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const grantSource = async (source: ReviewedAiSource) => {
    if (!versionId || !selectedUnit) return;
    setLoading(true);
    setError('');
    setMessage('');
    setDigestAbstention(null);
    try {
      const result = await grantAiSourceAction(versionId, selectedUnit.id || selectedUnit.key, {
        expectedUpdatedAt: serverRevision || draftUpdatedAt,
        referenceId: source.referenceId,
        expectedExcerptHash: source.excerptHash,
        allow: !source.allowed,
      });
      if (!result.success || !result.data) {
        setError(result.message || 'Không cập nhật được quyền dùng nguồn.');
        return;
      }
      setSources((current) => current.map((item) => item.referenceId === source.referenceId ? { ...item, allowed: result.data!.allowed } : item));
      setAllowSelectedFieldProcessing(false);
      setServerRevision(result.data.updatedAt);
      requestId.current = '';
      setProposal(null);
      setBeforeFields(null);
      setReviewFields(null);
    } catch {
      setError('Chưa xác nhận được quyền dùng nguồn. Hãy tải lại nguồn trước khi thử tiếp.');
    } finally {
      setLoading(false);
    }
  };

  const createProposal = async () => {
    if (!versionId || !selectedUnit || !draftUpdatedAt) return;
    const savedUnit = baselineEditor.units.find((unit) => unit.key === selectedUnit.key);
    if (!savedUnit || !sameFields(unitFields(selectedUnit), unitFields(savedUnit))) {
      setError('Lưu thay đổi của Unit trước khi tạo proposal. Proposal dùng nội dung của version đã lưu để tránh lệch khi Apply.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');
    setDigestAbstention(null);
    const selectedSources = operation === 'rewrite' ? eligibleRewriteSources : allowedSources;
    const sourceBundle = selectedSources
      .map(({ title, uri, version, locator, excerpt }) => ({ title, uri, version, ...(locator ? { locator } : {}), excerpt }));
    requestId.current ||= crypto.randomUUID();
    try {
      const baseInput = {
        expectedUpdatedAt: serverRevision || draftUpdatedAt,
        requestId: requestId.current,
        claim: 'Source-grounded Creator proposal',
        learnerLevel,
        unitOutline: 'Reviewed source excerpts',
        sourceBundle,
      };
      const result = await createDraftAssistanceProposalAction(versionId, selectedUnit.id || selectedUnit.key, operation === 'rewrite'
        ? { ...baseInput, operation, selectedField, editIntent, allowSelectedFieldProcessing: true }
        : { ...baseInput, operation });
      if (!result.success || !result.data) {
        if (shouldRotateDraftAssistanceRequestId(result)) requestId.current = '';
        const abstention = operation === 'source_digest' && result.code === 422
          ? parseSourceDigestAbstention(result.data)
          : null;
        if (abstention) {
          setDigestAbstention(abstention);
          setError('');
        } else {
          setError(result.message || 'Không tạo được đề xuất từ nguồn đã duyệt.');
        }
        return;
      }
      if (!isDraftAssistanceProposal(result.data)) {
        setError('Phản hồi đề xuất không hợp lệ. DRAFT vẫn giữ nguyên; bạn có thể tiếp tục biên soạn thủ công.');
        return;
      }
      setProposal(result.data);
      setBeforeFields(unitFields(selectedUnit));
      setReviewFields({ ...result.data.fields });
      setMessage('Đề xuất AI đã tạo. So sánh từng trường, chỉnh nội dung nếu cần, rồi mới Apply vào DRAFT.');
    } catch {
      setError('Chưa nhận được kết quả đề xuất. Hãy kiểm tra trạng thái draft trước khi gửi lại.');
    } finally {
      setLoading(false);
    }
  };

  const applyProposal = async () => {
    if (!proposal || !selectedUnit || !reviewFields || !beforeFields) return;
    if (!sameFields(unitFields(selectedUnit), beforeFields)) {
      setError('Unit đã được chỉnh sửa khi proposal đang mở. Hãy lưu bản nháp rồi tạo proposal mới để tránh ghi đè nội dung chưa lưu.');
      return;
    }
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const result = await applyDraftAssistanceProposalAction(proposal.id, {
        expectedUpdatedAt: serverRevision || draftUpdatedAt,
        fields: reviewFields,
      });
      if (!result.success || !result.data) {
        setError(result.message || 'Không Apply được proposal. Draft có thể đã thay đổi; hãy tải lại trước khi thử tiếp.');
        return;
      }
      await onApplied(selectedUnit.key, reviewFields);
      setProposal(result.data);
      setServerRevision(result.data.appliedUpdatedAt || serverRevision);
      requestId.current = '';
      setMessage('Đã Apply vào DRAFT. Publish vẫn là thao tác riêng và cần preflight.');
    } catch {
      setError('Chưa xác nhận được kết quả Apply. Tải lại draft để kiểm tra trước khi tiếp tục.');
    } finally {
      setLoading(false);
    }
  };

  const rejectProposal = async () => {
    if (!proposal) return;
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const result = await rejectDraftAssistanceProposalAction(proposal.id);
      if (!result.success || !result.data) {
        setError(result.message || 'Không reject được proposal.');
        return;
      }
      setProposal(result.data);
      requestId.current = '';
      setMessage('Đã reject proposal; nội dung DRAFT chưa thay đổi.');
    } catch {
      setError('Chưa xác nhận được kết quả reject. Tải lại draft để kiểm tra.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="rounded-2xl border-primary/20 bg-primary/[0.035]">
      <CardHeader>
        <h2 className="flex items-center gap-2 text-base font-bold"><Sparkles className="size-4 text-primary" /> Hỗ trợ biên soạn từ nguồn đã duyệt</h2>
        <CardDescription className="text-xs">AI tạo bản đề xuất để Creator đối chiếu nguồn, sửa hoặc reject. Nội dung chỉ vào DRAFT sau thao tác Apply rõ ràng; Publish luôn là bước riêng.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!config.enabled && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Tính năng hỗ trợ đang tắt ({config.provider}). Creator vẫn có thể biên soạn thủ công; không có provider request nào được gửi.</div>}
        {config.enabled && editable && selectedUnit && <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="draft-assistance-unit">Unit</Label>
            <select id="draft-assistance-unit" value={selectedUnit.key} disabled={loading || proposal?.status === 'PROPOSED'} onChange={(event) => { const unit = editor.units.find((item) => item.key === event.target.value); if (unit) selectUnit(unit); }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              {editor.units.map((unit, index) => <option key={unitKey(unit, index)} value={unit.key}>{unit.key} · {unit.title}</option>)}
            </select>
          </div>

          <section aria-labelledby="draft-assistance-sources-title" className="flex flex-col gap-3">
            <h3 id="draft-assistance-sources-title" className="flex items-center gap-2 text-sm font-semibold"><FileSearch className="size-4" /> Nguồn được duyệt</h3>
            <Button type="button" variant="outline" disabled={loading || proposal?.status === 'PROPOSED'} onClick={() => void loadSources()}>{loading ? 'Đang tải…' : 'Tải excerpt đã duyệt'}</Button>
            {sources.length === 0 && <p className="text-xs text-muted-foreground">Cần editorial review và excerpt được cho phép trước khi gửi nội dung nguồn đến provider. Nội dung khác trong draft không nằm trong source bundle.</p>}
            {sources.map((source) => <div key={source.referenceId} className="flex flex-col gap-2 rounded-xl border border-border bg-background/70 p-3">
              <p className="text-sm font-semibold">{source.title} · {source.version}</p>
              <p className="whitespace-pre-wrap text-xs leading-5">{source.excerpt}</p>
              <p className="text-xs text-muted-foreground">{source.dataClass}</p>
              <p className="text-xs text-muted-foreground">Trường đã được Admin review: {source.reviewedFields.length ? source.reviewedFields.map((field) => fieldLabels.find((item) => item.key === field)?.label ?? field).join(', ') : 'chưa có trường nào'}</p>
              <Button type="button" variant="outline" size="sm" className="self-start" disabled={loading || proposal?.status === 'PROPOSED'} onClick={() => void grantSource(source)}>{source.allowed ? 'Thu hồi quyền xử lý excerpt' : 'Cho phép xử lý excerpt đã duyệt'}</Button>
            </div>)}
          </section>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="draft-assistance-operation">Thao tác</Label>
            <select id="draft-assistance-operation" value={operation} disabled={loading || proposal?.status === 'PROPOSED'} onChange={(event) => { setOperation(event.target.value as DraftAssistanceOperation); setAllowSelectedFieldProcessing(false); setProposal(null); setBeforeFields(null); setReviewFields(null); setMessage(''); setError(''); setDigestAbstention(null); requestId.current = ''; }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              {operationOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">{activeOperation.description}</p>
          </div>

          {operation === 'rewrite' && <div className="grid gap-3 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="draft-assistance-field">Trường cần viết lại</Label>
              <select id="draft-assistance-field" value={selectedField} disabled={loading || proposal?.status === 'PROPOSED'} onChange={(event) => { setSelectedField(event.target.value as DraftAssistanceFieldName); setAllowSelectedFieldProcessing(false); requestId.current = ''; }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                {fieldLabels.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="draft-assistance-intent">Ý định chỉnh sửa</Label>
              <select id="draft-assistance-intent" value={editIntent} disabled={loading || proposal?.status === 'PROPOSED'} onChange={(event) => { setEditIntent(event.target.value as DraftAssistanceEditIntent); requestId.current = ''; }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                {editIntents.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>}

          {operation === 'rewrite' && <div className="flex flex-col gap-2 rounded-xl border border-border bg-background/70 p-3">
            {eligibleRewriteSources.length === 0
              ? <p role="status" className="text-xs text-muted-foreground">Không có nguồn vừa được cho phép xử lý, vừa có Admin review chính xác trường {fieldLabels.find((item) => item.key === selectedField)?.label}. Hãy chọn trường đã review hoặc tiếp tục sửa thủ công.</p>
              : <p className="text-xs text-muted-foreground">Chỉ gửi {eligibleRewriteSources.length} excerpt đã được cho phép xử lý và Admin review trường {fieldLabels.find((item) => item.key === selectedField)?.label}.</p>}
            <Checkbox
              id="draft-assistance-selected-field-consent"
              checked={allowSelectedFieldProcessing}
              disabled={loading || eligibleRewriteSources.length === 0}
              onChange={(event) => setAllowSelectedFieldProcessing(event.target.checked)}
              label={`Đồng ý gửi riêng nội dung trường đã chọn (${fieldLabels.find((item) => item.key === selectedField)?.label}) đến provider.`}
              description="Có thể bỏ chọn trước khi tạo proposal. Việc áp dụng proposal vào DRAFT vẫn là thao tác riêng."
            />
          </div>}

          <Button type="button" onClick={() => void createProposal()} disabled={loading || (operation === 'rewrite' ? !eligibleRewriteSources.length || !allowSelectedFieldProcessing : !allowedSources.length)}>
            <Sparkles data-icon="inline-start" />
            {loading ? 'Đang tạo đề xuất…' : operation === 'rewrite' ? 'Tạo đề xuất viết lại' : operation === 'summary' ? 'Tóm tắt nguồn đã duyệt' : operation === 'source_digest' ? 'Kiểm tra và tóm lược nguồn' : 'Tạo nháp 7 trường'}
          </Button>
        </>}

        {digestAbstention && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-semibold">Không có proposal để Apply.</p>
          <p className="mt-1 text-xs leading-5">{digestAbstention.status === 'INSUFFICIENT_SOURCE' ? 'Nguồn đã ghim chưa bao phủ chủ đề cần kiểm tra.' : 'Nguồn đã ghim có nội dung xung đột.'} DRAFT chưa thay đổi; bạn có thể tiếp tục biên soạn thủ công.</p>
          {digestAbstention.missingTopics.length > 0 && <div className="mt-3">
            <p className="text-xs font-semibold">Chủ đề còn thiếu</p>
            <ul className="mt-1 list-disc pl-5 text-xs leading-5">{digestAbstention.missingTopics.map((topic, index) => <li key={`${index}-${topic}`}>{topic}</li>)}</ul>
          </div>}
          {digestAbstention.conflicts.map((conflict, conflictIndex) => <section key={`${conflictIndex}-${conflict.topic}`} className="mt-3 border-t border-amber-300/70 pt-2">
            <p className="text-xs font-semibold">Xung đột · {conflict.topic}</p>
            <ul className="mt-2 flex flex-col gap-2">{conflict.supports.map((support, supportIndex) => {
              const source = resolveDigestSupport(support, sources);
              return <li key={`${conflictIndex}-${supportIndex}`} className="rounded-lg bg-background/70 p-2 text-xs leading-5">
                <p className="font-medium">{source?.title ?? 'Nguồn đã ghim'} · {source?.version ?? support.version}{(source?.locator ?? support.locator) ? ` · ${source?.locator ?? support.locator}` : ''}</p>
                {source && <a href={source.uri} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-primary underline-offset-4 hover:underline">{source.uri}</a>}
                <blockquote className="mt-1 border-l-2 border-primary/40 pl-2 text-muted-foreground">“{support.quote}”</blockquote>
              </li>;
            })}</ul>
          </section>)}
        </div>}

        {proposal && operation === 'source_digest' && uncoveredDigestSources.length > 0 && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-semibold">Digest chưa bao phủ mọi nguồn đã chọn.</p>
          <p className="mt-1 text-xs leading-5">Đây là kết quả một phần, không xác nhận độ bao phủ toàn bộ. Rà soát các nguồn còn thiếu trước khi dựa vào digest cho quyết định tiếp theo.</p>
          <ul className="mt-2 list-disc pl-5 text-xs leading-5">{uncoveredDigestSources.map(({ id, label }) => <li key={id}>{label}</li>)}</ul>
        </div>}

        {proposal && beforeFields && reviewFields && <section aria-labelledby="draft-assistance-review-title" className="flex flex-col gap-3 rounded-xl border border-border/60 bg-background/80 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 id="draft-assistance-review-title" className="text-sm font-bold">So sánh và rà soát proposal · {proposal.status}</h3>
              <p className="mt-1 text-xs text-muted-foreground">Proposal cần Creator rà soát trước khi áp dụng vào DRAFT.</p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void rejectProposal()} disabled={loading || proposal.status !== 'PROPOSED'}><X data-icon="inline-start" /> Reject</Button>
              <Button type="button" size="sm" onClick={() => void applyProposal()} disabled={loading || proposal.status !== 'PROPOSED' || !editable}><Check data-icon="inline-start" /> Apply to DRAFT</Button>
            </div>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">Cột bên trái ghi lại nội dung đang có trước proposal. Hãy kiểm tra khác biệt và có thể chỉnh sửa cột proposal trước khi Apply.</p>
          <div className="flex flex-col gap-4">
            {visibleFields.map((key) => {
              const label = fieldLabels.find((entry) => entry.key === key)?.label ?? key;
              return <div key={key} className="grid gap-3 md:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <p id={`draft-assistance-${key}-before-label`} className="text-xs font-semibold text-muted-foreground">Trước · {label}</p>
                  <pre aria-labelledby={`draft-assistance-${key}-before-label`} className="min-h-24 whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 p-3 text-xs leading-5">{fieldText(beforeFields[key]) || 'Chưa có nội dung.'}</pre>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`draft-assistance-${key}-after`}>Proposal · {label}</Label>
                  <Textarea id={`draft-assistance-${key}-after`} disabled={proposal.status !== 'PROPOSED' || loading} value={fieldText(reviewFields[key])} onChange={(event) => updateReviewField(key, event.target.value)} className="min-h-24 text-xs" />
                </div>
              </div>;
            })}
          </div>
          {proposal.citations.length > 0 && <div className="flex flex-col gap-2 border-t border-border/70 pt-3">
            <p className="text-xs font-semibold">Claim và source locator để Creator đối chiếu</p>
            <ul className="flex flex-col gap-2">
              {proposal.citations.map((citation) => {
                const source = resolveCreatorCitationSource(citation, proposal.sourceBundle);
                const field = citation.field ? fieldLabels.find((entry) => entry.key === citation.field)?.label ?? citation.field : null;
                return <li key={`${citation.claimId ?? citation.sourceId}-${citation.sourceId}-${citation.locator ?? ''}`} className="rounded-lg bg-muted/40 p-2 text-xs leading-5">
                {citation.claim && <p className="font-medium">{citation.claim}</p>}
                {source ? <>
                  <p className="font-semibold">{source.title}</p>
                  <a href={source.uri} target="_blank" rel="noopener noreferrer" className="block break-all text-primary underline-offset-4 hover:underline">{source.uri}</a>
                  <p className="text-muted-foreground">{source.version}{source.locator ? ` · ${source.locator}` : ''}{field ? ` · ${field}` : ''}</p>
                </> : <p className="text-muted-foreground">Không có metadata nguồn an toàn để hiển thị{field ? ` · ${field}` : ''}.</p>}
                {citation.quote && <blockquote className="mt-1 border-l-2 border-primary/40 pl-2 text-muted-foreground">“{citation.quote}”</blockquote>}
              </li>;
              })}
            </ul>
            <p className="text-[11px] text-muted-foreground">Quote cho biết vị trí bằng chứng cần kiểm tra; citation không tự chứng minh claim chính xác.</p>
          </div>}
        </section>}

        {loading && <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Đang xử lý…</p>}
        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">{error}</p>}
        {message && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-800">{message}</p>}
      </CardContent>
    </Card>
  );
}
