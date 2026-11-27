'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import {
  createTechnologyOpportunityAction,
  listTechnologyAuthoringOptionsAction,
  publishTechnologyOpportunityAction,
  type TechnologyAuthoringOption,
  type TechnologyOpportunityDto,
  updateTechnologyOpportunityAction,
} from '@/app/actions/technology';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SoftSelect } from '@/components/ui/soft-select';
import { Textarea } from '@/components/ui/textarea';

const defaults = {
  slug: '', title: '', summary: '', sourceName: '', sourceUrl: '',
  impactSummary: '', affectedAudience: '', learningNeed: '', actionLabel: 'Đọc nguồn', actionUrl: '', editorialLabel: 'Biên tập chọn',
  technologyKeys: '', packVersionId: '', unitId: '',
};

type FormState = typeof defaults;

export function TechnologyOpportunityForm({ audience, drafts = [] }: { audience: 'creator' | 'admin'; drafts?: TechnologyOpportunityDto[] }) {
  const [selectedId, setSelectedId] = useState('new');
  // `null` means no local mutation has happened yet, so refreshed props remain
  // authoritative without a state-sync effect (and without cascading renders).
  const [localDraftList, setLocalDraftList] = useState<TechnologyOpportunityDto[] | null>(null);
  const [form, setForm] = useState<FormState>(defaults);
  const [options, setOptions] = useState<TechnologyAuthoringOption[]>([]);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listTechnologyAuthoringOptionsAction()
      .then((result) => {
        if (result.success && result.data) setOptions(result.data);
        else setStatus(result.message || 'Chưa tải được tham chiếu kiến thức tùy chọn. Bạn vẫn có thể publish Tech News không gắn Unit.');
      })
      .catch(() => setStatus('Không thể tải tham chiếu kiến thức tùy chọn. Bạn vẫn có thể publish Tech News không gắn Unit.'));
  }, []);

  const draftList = localDraftList ?? drafts;
  const selectedDraft = useMemo(() => draftList.find((draft) => draft.id === selectedId), [draftList, selectedId]);
  const selectedOption = options.find((option) => form.packVersionId
    ? option.versionId === form.packVersionId
    : Boolean(form.unitId) && option.units.some((unit) => unit.id === form.unitId));
  const selectedUnit = selectedOption?.units.find((unit) => unit.id === form.unitId);
  const set = (key: keyof FormState, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const chooseDraft = (id: string) => {
    setSelectedId(id);
    const draft = draftList.find((item) => item.id === id);
    if (!draft) { setForm(defaults); return; }
    const option = options.find((item) => item.units.some((unit) => draft.learningUnitIds.includes(unit.id)));
    setForm({
      ...defaults,
      slug: draft.slug,
      title: draft.title,
      summary: draft.summary,
      sourceName: draft.sourceName,
      sourceUrl: draft.sourceUrl,
      impactSummary: draft.impactSummary || '',
      affectedAudience: draft.affectedAudience || '',
      learningNeed: draft.learningNeed || '',
      actionLabel: draft.actionLabel || defaults.actionLabel,
      actionUrl: draft.actionUrl || '',
      editorialLabel: draft.editorialLabel || defaults.editorialLabel,
      technologyKeys: draft.technologyKeys.join(', '),
      packVersionId: option?.versionId || '',
      unitId: draft.learningUnitIds[0] || '',
    });
  };

  const submit = async (publish: boolean) => {
    if (form.unitId && !selectedUnit) {
      setStatus('Chưa xác minh được Unit tham khảo. Chọn lại tham chiếu hoặc bấm “Bỏ tham chiếu kiến thức” trước khi lưu; bản nháp vẫn được giữ.');
      return;
    }
    setSaving(true);
    setStatus('');
    try {
      const payload = {
        slug: form.slug,
        title: form.title,
        summary: form.summary,
        sourceName: form.sourceName,
        sourceUrl: form.sourceUrl,
        publishedAt: selectedDraft?.publishedAt || new Date().toISOString(),
        technologyKeys: split(form.technologyKeys),
        goalKeys: selectedUnit && selectedOption ? [selectedOption.goalKey] : [],
        conceptKeys: selectedUnit ? [selectedUnit.conceptKey] : [],
        learningUnitIds: selectedUnit ? [selectedUnit.id] : [],
        impactSummary: form.impactSummary,
        affectedAudience: form.affectedAudience,
        learningNeed: form.learningNeed,
        actionLabel: form.actionLabel || undefined,
        actionUrl: form.actionUrl || undefined,
        editorialLabel: form.editorialLabel || undefined,
      };
      const result = selectedDraft
        ? await updateTechnologyOpportunityAction(selectedDraft.id, payload)
        : await createTechnologyOpportunityAction(payload);
      if (!result.success || !result.data) {
        setStatus(result.message || 'Không thể lưu opportunity.');
        return;
      }
      setSelectedId(result.data.id);
      setLocalDraftList((current) => {
        const base = current ?? drafts;
        const withoutCurrent = base.filter((draft) => draft.id !== result.data!.id);
        return [result.data!, ...withoutCurrent];
      });
      if (!publish) {
        setStatus(selectedDraft?.status === 'PUBLISHED'
          ? 'Đã cập nhật opportunity đang public.'
          : 'Đã lưu bản nháp. Bạn có thể sửa và publish sau khi sẵn sàng.');
        return;
      }
      const published = await publishTechnologyOpportunityAction(result.data.id);
      setStatus(published.success ? 'Đã publish nguồn tham khảo Tech News.' : published.message || 'Đã lưu bản nháp; chưa publish được.');
      if (published.success) {
        setLocalDraftList((current) => (current ?? drafts).filter((draft) => draft.id !== result.data!.id));
        setForm(defaults);
        setSelectedId('new');
      }
    } catch {
      setStatus('Không thể kết nối lúc này. Bản nháp hiện tại vẫn được giữ để thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 rounded-3xl border border-border/70 bg-card/80 p-6 shadow-sm">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{audience === 'admin' ? 'Biên tập discovery' : 'Creator discovery'}</p><h2 className="mt-2 text-xl font-bold">Chia sẻ nguồn công nghệ đáng khám phá</h2><p className="mt-1 text-sm text-muted-foreground">Cần nguồn thật và tác động rõ. Tham chiếu kiến thức là tùy chọn; Tech News không phải Foundation, không tự vào Goal hoặc thay đổi evidence.</p></div>
      {draftList.length > 0 ? <label className="space-y-2"><span className="block text-sm font-semibold">Bản nháp của bạn</span><SoftSelect size="sm" className="w-full" value={selectedId} onValueChange={chooseDraft} options={[{ value: 'new', label: 'Tạo đề xuất mới' }, ...draftList.map((draft) => ({ value: draft.id, label: `${draft.title} · ${draft.status === 'PUBLISHED' ? 'Đã xuất bản' : draft.status === 'ARCHIVED' ? 'Đã lưu trữ' : 'Bản nháp'}` }))]} /></label> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Slug" value={form.slug} onChange={(value) => set('slug', value)} placeholder="retry-idempotency-update" />
        <Field label="Tiêu đề" value={form.title} onChange={(value) => set('title', value)} />
        <Field label="Tên nguồn" value={form.sourceName} onChange={(value) => set('sourceName', value)} />
        <Field label="URL nguồn" value={form.sourceUrl} onChange={(value) => set('sourceUrl', value)} placeholder="https://..." />
        <Field label="Technology keys (phân tách bằng dấu phẩy)" value={form.technologyKeys} onChange={(value) => set('technologyKeys', value)} className="md:col-span-2" />
        <label className="space-y-2"><span className="block text-sm font-semibold">Pack tham khảo (tùy chọn)</span><Select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={selectedOption?.versionId || form.packVersionId} onChange={(event) => { set('packVersionId', event.target.value); set('unitId', ''); setStatus(''); }}><option value="">Không gắn Pack</option>{options.map((option) => <option key={option.versionId} value={option.versionId}>{option.packTitle} · v{option.version}</option>)}</Select></label>
        <label className="space-y-2"><span className="block text-sm font-semibold">Unit tham khảo (tùy chọn)</span><Select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.unitId} onChange={(event) => set('unitId', event.target.value)} disabled={!selectedOption}><option value="">Không gắn Unit</option>{selectedOption?.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.title} · {unit.conceptKey}</option>)}</Select></label>
        {form.unitId || form.packVersionId ? <Button type="button" variant="ghost" className="justify-self-start" onClick={() => { setForm((current) => ({ ...current, packVersionId: '', unitId: '' })); setStatus('Đã bỏ tham chiếu kiến thức; nguồn Tech News vẫn độc lập.'); }}>Bỏ tham chiếu kiến thức</Button> : null}
        <TextField label="Tóm tắt" value={form.summary} onChange={(value) => set('summary', value)} />
        <TextField label="Tác động" value={form.impactSummary} onChange={(value) => set('impactSummary', value)} />
        <TextField label="Đối tượng bị ảnh hưởng" value={form.affectedAudience} onChange={(value) => set('affectedAudience', value)} />
        <TextField label="Chủ đề để tự khám phá thêm" value={form.learningNeed} onChange={(value) => set('learningNeed', value)} />
        <Field label="Action URL" value={form.actionUrl} onChange={(value) => set('actionUrl', value)} placeholder="https://..." />
        <Field label="Nhãn biên tập" value={form.editorialLabel} onChange={(value) => set('editorialLabel', value)} />
      </div>
      {status ? <p role="status" className="rounded-xl bg-primary/10 px-3 py-2 text-sm font-semibold text-primary">{status}</p> : null}
      <div className="flex flex-wrap gap-3"><Button type="button" variant="outline" disabled={saving} onClick={() => submit(false)}>{saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}Lưu bản nháp</Button><Button type="button" disabled={saving} onClick={() => submit(true)} className="gap-2">{saving ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Lưu và publish</Button></div>
      <p className="text-xs text-muted-foreground">Nếu validation publish thất bại, bản nháp này vẫn được giữ để sửa và gửi lại; không tạo bản ghi mới khi retry.</p>
    </div>
  );
}

function split(value: string) { return value.split(',').map((item) => item.trim()).filter(Boolean); }
function Field({ label, value, onChange, placeholder, className = '' }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; className?: string }) {
  return <label className={`space-y-2 ${className}`}><span className="block text-sm font-semibold">{label}</span><Input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>;
}
function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="space-y-2"><span className="block text-sm font-semibold">{label}</span><Textarea value={value} onChange={(event) => onChange(event.target.value)} rows={4} /></label>;
}
