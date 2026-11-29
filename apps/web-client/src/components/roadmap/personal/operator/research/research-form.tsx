'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Link2, Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import { RESEARCH_BOUNDS, type ResearchCapabilityViewV1, type ProjectConstraintsV1 } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { isResearchStartEligible, type StartDeepResearchParams } from '../use-deep-research';
import { validateResearchFormDraft, type ResearchRetryDraft } from './research-labels';

export function ResearchForm({ capabilities, capabilitiesLoading, capabilitiesError, onReloadCapabilities, submitting,
  disabledByActiveTask, prefillDraft, onStart, actorId, preferredFormat = 'PDF', onPreferredFormatChange,
}: {
  capabilities: ResearchCapabilityViewV1 | null; capabilitiesLoading: boolean; capabilitiesError: string | null;
  onReloadCapabilities: () => void | Promise<void>; submitting: boolean; disabledByActiveTask: boolean;
  prefillDraft: ResearchRetryDraft | null; onStart: (params: StartDeepResearchParams) => Promise<unknown>;
  actorId?: string | null; preferredFormat?: 'PDF' | 'MARKDOWN'; onPreferredFormatChange?: (value: 'PDF' | 'MARKDOWN') => void;
}) {
  const [goal, setGoal] = useState(prefillDraft?.goal ?? '');
  const [additionalContext, setAdditionalContext] = useState(prefillDraft?.additionalContext ?? '');
  const [language, setLanguage] = useState<'vi' | 'en'>(prefillDraft?.language ?? 'vi');
  const [seeds, setSeeds] = useState(prefillDraft?.seeds ?? []);
  const [seedDraft, setSeedDraft] = useState('');
  const [sourceEntryOpen, setSourceEntryOpen] = useState(Boolean(prefillDraft?.seeds.length));
  const [optionsOpen, setOptionsOpen] = useState(Boolean(prefillDraft));
  const [customFields, setCustomFields] = useState(prefillDraft?.customFields ?? []);
  const [versionConstraint, setVersionConstraint] = useState(prefillDraft?.versionConstraint ?? '');
  const [error, setError] = useState<string | null>(null);
  const [errorTarget, setErrorTarget] = useState<string | null>(null);
  const [acceptedVersion, setAcceptedVersion] = useState<string | null>(null);
  const goalRef = useRef<HTMLTextAreaElement>(null);
  const sourceUrlRef = useRef<HTMLInputElement>(null);
  const eligible = isResearchStartEligible(capabilities);
  const version = capabilities && eligible ? JSON.stringify([actorId, capabilities.primary.profileVersion,
    capabilities.primary.termsVersion, 'research-public']) : null;
  const consentKey = actorId && version ? `nexedu.research.consent:${version}` : null;
  useEffect(() => {
    let accepted = false;
    try { accepted = Boolean(consentKey && localStorage.getItem(consentKey) === 'accepted'); } catch { /* Optional UI hint. */ }
    setAcceptedVersion(accepted ? version : null);
  }, [consentKey, version]);
  useEffect(() => {
    const textarea = goalRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [goal]);
  const consentAccepted = Boolean(version && acceptedVersion === version);
  const existingConstraints: ProjectConstraintsV1 = {
    ...(prefillDraft?.appType ? { appType: prefillDraft.appType } : {}),
    ...(prefillDraft?.teamSize ? { teamSize: prefillDraft.teamSize } : {}),
    ...(prefillDraft?.skillLevel ? { skillLevel: prefillDraft.skillLevel } : {}),
    ...(prefillDraft?.timeline ? { timeline: prefillDraft.timeline } : {}),
    ...(prefillDraft?.budget ? { budget: prefillDraft.budget } : {}),
    ...(prefillDraft?.scaleOrCompliance ? { scaleOrCompliance: prefillDraft.scaleOrCompliance } : {}),
  };
  const setConsent = (accepted: boolean) => {
    setAcceptedVersion(accepted ? version : null);
    try {
      if (consentKey) {
        if (accepted) localStorage.setItem(consentKey, 'accepted');
        else localStorage.removeItem(consentKey);
      }
    } catch { /* Submission still carries consent for server validation. */ }
  };
  const addSeed = () => {
    const url = seedDraft.trim();
    if (!url || seeds.length >= RESEARCH_BOUNDS.maxSeeds) return;
    const checked = validateResearchFormDraft({ goal: 'Kiểm tra nguồn', customFields: [], seeds: [url], consentAccepted: true });
    if (checked.seedErrors[0]) {
      setError(checked.seedErrors[0]);
      setErrorTarget('research-source-url');
      sourceUrlRef.current?.focus();
      return;
    }
    setError(null);
    setErrorTarget(null);
    setSeeds((items) => [...items, url]);
    setSeedDraft('');
  };
  const toggleSourceEntry = () => {
    const opening = !sourceEntryOpen;
    setSourceEntryOpen(opening);
    if (opening) requestAnimationFrame(() => sourceUrlRef.current?.focus());
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting || disabledByActiveTask || !eligible) return;
    const pendingUrl = seedDraft.trim();
    const submittedSeeds = pendingUrl && seeds.length < RESEARCH_BOUNDS.maxSeeds ? [...seeds, pendingUrl] : seeds;
    const checked = validateResearchFormDraft({ goal, customFields, seeds: submittedSeeds, consentAccepted });
    if (!checked.valid) {
      setError(checked.goalError ?? checked.seedsGlobalError ?? Object.values(checked.seedErrors)[0]
        ?? checked.customFieldsGlobalError ?? Object.values(checked.customFieldErrors)[0] ?? checked.consentError ?? 'Vui lòng kiểm tra thông tin.');
      const seedIndex = Object.keys(checked.seedErrors)[0];
      const fieldIndex = Object.keys(checked.customFieldErrors)[0];
      const target = checked.goalError ? 'research-goal-input'
        : seedIndex !== undefined && Number(seedIndex) < seeds.length ? `research-source-remove-${seedIndex}`
        : checked.seedsGlobalError || seedIndex !== undefined ? 'research-source-url'
        : fieldIndex !== undefined ? `research-field-${fieldIndex}` : 'research-consent';
      setErrorTarget(target);
      if (target.startsWith('research-source')) setSourceEntryOpen(true);
      if (target.startsWith('research-field')) setOptionsOpen(true);
      requestAnimationFrame(() => document.getElementById(target)?.focus());
      return;
    }
    setError(null);
    setErrorTarget(null);
    const constraints = { ...existingConstraints, ...(customFields.length ? { customFields } : {}) };
    const created = await onStart({ goal, additionalContext: additionalContext.trim() || undefined, language,
      seeds: submittedSeeds.map((url) => url.trim()), consentAccepted,
      ...(Object.keys(constraints).length ? { constraints } : {}),
      ...(versionConstraint.trim() ? { versionConstraint: versionConstraint.trim() } : {}),
    });
    if (created) {
      setGoal('');
      setAdditionalContext('');
      setSeeds([]);
      setSeedDraft('');
      setSourceEntryOpen(false);
      setOptionsOpen(false);
      setCustomFields([]);
      setVersionConstraint('');
    }
  };
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="mx-auto w-full max-w-3xl space-y-3">
      <div className="overflow-hidden rounded-2xl border border-border/70 bg-card/85 shadow-sm">
        <div className="px-4 pt-4">
          <label htmlFor="research-goal-input" className="sr-only">Bạn muốn nghiên cứu điều gì?</label>
          <Textarea id="research-goal-input" ref={goalRef} value={goal} onChange={(event) => setGoal(event.target.value)} rows={1}
            maxLength={RESEARCH_BOUNDS.maxGoalLength}
            className="mt-2 min-h-28 max-h-[50vh] resize-none overflow-y-auto border-0 bg-transparent px-0 text-base shadow-none focus-visible:ring-0"
            placeholder="Mô tả mục tiêu, điều cần phân tích hoặc quyết định cần đưa ra…"
            aria-invalid={errorTarget === 'research-goal-input' || undefined}
            aria-describedby={errorTarget === 'research-goal-input' ? 'research-goal-hint research-form-error' : 'research-goal-hint'} />
          <p id="research-goal-hint" className="pb-3 text-xs text-muted-foreground">Tự tìm tài liệu phù hợp; không bắt buộc thêm URL.</p>
        </div>
        {seeds.length > 0 && <ul aria-label="Nguồn tham khảo đã thêm" aria-live="polite" className="flex flex-wrap gap-2 px-4 pb-3">
          {seeds.map((url, index) => <li key={`${url}-${index}`} className="flex min-w-0 max-w-full items-center gap-1 rounded-full border border-border/70 bg-background px-2.5 py-1 text-xs">
            <span className="min-w-0 break-all">{url}</span>
            <Button id={`research-source-remove-${index}`} type="button" variant="ghost" size="icon-sm" aria-label={`Xóa nguồn tham khảo ${index + 1}`}
              aria-describedby={errorTarget === `research-source-remove-${index}` ? 'research-form-error' : undefined}
              className="size-6 shrink-0" onClick={() => setSeeds((items) => items.filter((_, i) => i !== index))}>
              <X className="size-3" aria-hidden="true" />
            </Button>
          </li>)}
        </ul>}
        <div id="research-source-entry" hidden={!sourceEntryOpen} className="flex flex-wrap items-center gap-2 px-4 pb-3">
          <label htmlFor="research-source-url" className="sr-only">URL tham khảo</label>
          <Input id="research-source-url" ref={sourceUrlRef} type="url" maxLength={2048} value={seedDraft}
            aria-invalid={errorTarget === 'research-source-url' || undefined}
            aria-describedby={errorTarget === 'research-source-url' ? 'research-source-count research-form-error' : 'research-source-count'} placeholder="Dán URL tham khảo (https://…)"
            disabled={seeds.length >= RESEARCH_BOUNDS.maxSeeds}
            onChange={(event) => setSeedDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addSeed();
              }
            }} className="min-w-0 flex-1" />
          <Button type="button" variant="outline" size="sm" disabled={!seedDraft.trim() || seeds.length >= RESEARCH_BOUNDS.maxSeeds}
            onClick={addSeed}>Thêm</Button>
          <span id="research-source-count" className="w-full text-xs text-muted-foreground">
            {seeds.length}/{RESEARCH_BOUNDS.maxSeeds} URL tham khảo
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 px-3 py-2">
          <Button type="button" variant="ghost" size="sm" disabled={seeds.length >= RESEARCH_BOUNDS.maxSeeds && !sourceEntryOpen}
            aria-expanded={sourceEntryOpen} aria-controls="research-source-entry"
            onClick={toggleSourceEntry}>
            <Link2 aria-hidden="true" />Thêm nguồn{seeds.length > 0 && <span className="text-muted-foreground">{seeds.length}/{RESEARCH_BOUNDS.maxSeeds}</span>}
          </Button>
          <Button type="button" variant="ghost" size="sm" aria-expanded={optionsOpen} aria-controls="research-options"
            onClick={() => setOptionsOpen((open) => !open)}>
            <SlidersHorizontal aria-hidden="true" />Tùy chọn
            <ChevronDown aria-hidden="true" className={`size-3 transition-transform motion-reduce:transition-none ${optionsOpen ? 'rotate-180' : ''}`} />
          </Button>
          <Button type="submit" size="sm" loading={submitting} disabled={!eligible || capabilitiesLoading || !consentAccepted || disabledByActiveTask}
            className="ml-auto w-full sm:w-auto">
            <Search aria-hidden="true" />Bắt đầu nghiên cứu
          </Button>
        </div>
        <div id="research-options" hidden={!optionsOpen} className="space-y-4 border-t border-border/60 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">Ngôn ngữ báo cáo
              <select aria-label="Ngôn ngữ báo cáo" value={language} onChange={(event) => setLanguage(event.target.value as 'vi' | 'en')}
                className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                <option value="vi">Tiếng Việt</option><option value="en">English</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">Định dạng ưu tiên
              <select aria-label="Định dạng ưu tiên" value={preferredFormat} onChange={(event) => onPreferredFormatChange?.(event.target.value as 'PDF' | 'MARKDOWN')}
                className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                <option value="PDF">PDF</option><option value="MARKDOWN">Markdown</option>
              </select>
            </label>
          </div>
          <div className="space-y-1">
            <label htmlFor="research-context" className="text-xs font-medium">Bối cảnh / Yêu cầu thêm</label>
            <Textarea id="research-context" value={additionalContext} onChange={(event) => setAdditionalContext(event.target.value)}
              maxLength={2000} rows={3} className="mt-1 resize-y" placeholder="Đội ngũ, thời gian, ngân sách, phiên bản hoặc yêu cầu đặc biệt…" />
            {Object.entries(existingConstraints).length > 0 && <p className="text-xs text-muted-foreground">Ràng buộc đã giữ: {Object.values(existingConstraints).join(' · ')}</p>}
          </div>
          <div>
            <label htmlFor="research-version" className="text-xs font-medium">Phiên bản cần đối chiếu (tùy chọn)</label>
            <Input id="research-version" value={versionConstraint} maxLength={120}
              onChange={(event) => setVersionConstraint(event.target.value)} className="mt-1" />
          </div>
          {customFields.length > 0 && <fieldset className="space-y-2">
            <legend className="text-xs font-medium">Tiêu chí đã lưu</legend>
            {customFields.map((field, index) => <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <Input id={`research-field-${index}`} aria-label={`Tên tiêu chí ${index + 1}`} value={field.label} maxLength={60}
                aria-invalid={errorTarget === `research-field-${index}` || undefined}
                aria-describedby={errorTarget === `research-field-${index}` ? 'research-form-error' : undefined}
                onChange={(event) => setCustomFields((items) => items.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} />
              <Input aria-label={`Giá trị tiêu chí ${index + 1}`} value={field.value} maxLength={240}
                onChange={(event) => setCustomFields((items) => items.map((item, i) => i === index ? { ...item, value: event.target.value } : item))} />
              <Button type="button" variant="ghost" aria-label={`Xóa tiêu chí ${index + 1}`}
                onClick={() => setCustomFields((items) => items.filter((_, i) => i !== index))}><X aria-hidden="true" /></Button>
            </div>)}
          </fieldset>}
        </div>
      </div>
      {capabilitiesLoading && <p role="status" className="text-xs text-muted-foreground"><Loader2 className="mr-1 inline size-3 animate-spin motion-reduce:animate-none" />Đang kiểm tra khả năng nghiên cứu…</p>}
      {!capabilitiesLoading && (!eligible || capabilitiesError) && <div role="alert" className="text-sm text-muted-foreground">
        <p>{capabilitiesError ?? 'Tính năng nghiên cứu tạm thời chưa sẵn sàng. Vui lòng thử lại sau.'}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void onReloadCapabilities()}>Kiểm tra lại</Button>
      </div>}
      {eligible && capabilities && <label className="flex items-start gap-2 text-xs text-muted-foreground">
        <input id="research-consent" type="checkbox" checked={consentAccepted} disabled={submitting} onChange={(event) => setConsent(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-primary" />
        <span>
          <span className="block">Cho phép gửi yêu cầu và nội dung công khai đến đối tác AI.</span>
          <span className="mt-0.5 block">{capabilities.primary.disclosure}</span>
        </span>
      </label>}
      {error && <p id="research-form-error" role="alert" className="text-sm text-destructive">{error}</p>}
      {disabledByActiveTask && <p role="status" className="text-xs text-muted-foreground">Nghiên cứu đang chạy. Bạn có thể xem lịch sử và chuẩn bị yêu cầu tiếp theo.</p>}
    </form>
  );
}
