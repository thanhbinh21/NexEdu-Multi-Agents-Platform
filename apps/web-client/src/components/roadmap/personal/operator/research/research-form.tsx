'use client';

import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  RESEARCH_BOUNDS,
  type ProjectConstraintsV1,
  type ResearchCapabilityViewV1,
  type ResearchModeV1,
} from '@lms/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { isResearchStartEligible, type StartDeepResearchParams } from '../use-deep-research';
import {
  MODE_OPTIONS,
  validateResearchFormDraft,
  type ResearchCustomFieldDraft,
  type ResearchFormValidationResult,
  type ResearchRetryDraft,
} from './research-labels';

const QUICK_CUSTOM_FIELD_SUGGESTIONS: ReadonlyArray<{ label: string; placeholderValue: string }> = [
  { label: 'Ngôn ngữ lập trình', placeholderValue: 'TypeScript, Python...' },
  { label: 'Nền tảng', placeholderValue: 'Web, Mobile...' },
  { label: 'Yêu cầu đặc biệt', placeholderValue: 'Offline-first, WCAG 2.2...' },
];

function isHostApproved(rawUrl: string, capabilities: ResearchCapabilityViewV1 | null): boolean {
  if (!capabilities || capabilities.approvedPublishers.length === 0) return true;
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    return capabilities.approvedPublishers.some(
      (p) => host === p.host.toLowerCase() || host.endsWith(`.${p.host.toLowerCase()}`),
    );
  } catch {
    return true;
  }
}

export function ResearchForm({
  capabilities,
  capabilitiesLoading,
  capabilitiesError,
  onReloadCapabilities,
  submitting,
  disabledByActiveTask,
  prefillDraft,
  onStart,
}: {
  capabilities: ResearchCapabilityViewV1 | null;
  capabilitiesLoading: boolean;
  capabilitiesError: string | null;
  onReloadCapabilities: () => void | Promise<void>;
  submitting: boolean;
  disabledByActiveTask: boolean;
  prefillDraft: ResearchRetryDraft | null;
  onStart: (params: StartDeepResearchParams) => Promise<unknown>;
}) {
  const [researchMode, setResearchMode] = useState<Exclude<ResearchModeV1, 'GENERAL_RESEARCH'>>(
    prefillDraft?.researchMode ?? 'APP_BLUEPRINT',
  );
  const [goal, setGoal] = useState(prefillDraft?.goal ?? '');
  const [constraintsOpen, setConstraintsOpen] = useState(
    Boolean(
      prefillDraft &&
        (prefillDraft.appType ||
          prefillDraft.teamSize ||
          prefillDraft.skillLevel ||
          prefillDraft.timeline ||
          prefillDraft.budget ||
          prefillDraft.scaleOrCompliance),
    ),
  );
  const [appType, setAppType] = useState(prefillDraft?.appType ?? '');
  const [teamSize, setTeamSize] = useState(prefillDraft?.teamSize ?? '');
  const [skillLevel, setSkillLevel] = useState<'' | NonNullable<ProjectConstraintsV1['skillLevel']>>(
    prefillDraft?.skillLevel ?? '',
  );
  const [timeline, setTimeline] = useState(prefillDraft?.timeline ?? '');
  const [budget, setBudget] = useState(prefillDraft?.budget ?? '');
  const [scaleOrCompliance, setScaleOrCompliance] = useState(prefillDraft?.scaleOrCompliance ?? '');
  const [versionConstraint, setVersionConstraint] = useState(prefillDraft?.versionConstraint ?? '');
  const [customFields, setCustomFields] = useState<ResearchCustomFieldDraft[]>(prefillDraft?.customFields ?? []);
  const [seeds, setSeeds] = useState<string[]>(prefillDraft?.seeds ?? []);
  const [language, setLanguage] = useState<'vi' | 'en'>(prefillDraft?.language ?? 'vi');
  const [consentDialogOpen, setConsentDialogOpen] = useState(false);
  const [primaryConsentDraft, setPrimaryConsentDraft] = useState(false);
  const [backupConsentDraft, setBackupConsentDraft] = useState(false);
  const [acceptedPrimaryVersion, setAcceptedPrimaryVersion] = useState<string | null>(null);
  const [acceptedBackupVersion, setAcceptedBackupVersion] = useState<string | null>(null);
  const [consentDialogVersion, setConsentDialogVersion] = useState<{ primary: string | null; backup: string | null } | null>(null);
  const [validation, setValidation] = useState<ResearchFormValidationResult | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(
    Boolean(
      prefillDraft &&
        (prefillDraft.versionConstraint || prefillDraft.customFields.length > 0 || prefillDraft.seeds.length > 0),
    ),
  );

  const customFieldLabelRefs = useRef<Array<HTMLInputElement | null>>([]);
  const addCustomFieldBtnRef = useRef<HTMLButtonElement | null>(null);
  const seedInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const addSeedBtnRef = useRef<HTMLButtonElement | null>(null);

  const activeModeMeta = MODE_OPTIONS.find((m) => m.value === researchMode) ?? MODE_OPTIONS[0]!;
  const showConstraints = researchMode === 'APP_BLUEPRINT' || researchMode === 'PROJECT_TO_SKILL';
  const maxCustomFields = capabilities?.limits.maxCustomFields ?? RESEARCH_BOUNDS.maxCustomFields;
  const maxSeeds = capabilities?.limits.maxSeeds ?? RESEARCH_BOUNDS.maxSeeds;
  const researchEligible = isResearchStartEligible(capabilities);
  const primaryConsentVersion = capabilities && researchEligible
    ? JSON.stringify([capabilities.primary.termsVersion, capabilities.primary.profileVersion]) : null;
  const groqRoute = capabilities?.routes?.find((route) => route.provider === 'groq'
    && route.profileVersion !== capabilities.primary.profileVersion);
  const backupTermsVersion = capabilities?.backup.termsVersion ?? groqRoute?.termsVersion;
  const backupProfileVersion = capabilities?.backup.profileVersion ?? groqRoute?.profileVersion;
  const backupConsentVersion = (capabilities?.backup.available || groqRoute) && backupTermsVersion && backupProfileVersion
    ? JSON.stringify([backupTermsVersion, backupProfileVersion]) : null;
  const backupDisclosure = capabilities?.backup.disclosure ?? groqRoute?.disclosure;
  const consentAccepted = Boolean(primaryConsentVersion && acceptedPrimaryVersion === primaryConsentVersion);
  const backupConsentAccepted = Boolean(backupConsentVersion && acceptedBackupVersion === backupConsentVersion);
  const canSubmit = researchEligible && !capabilitiesLoading && !submitting && !disabledByActiveTask && consentAccepted;
  const consentDialogVersionChanged = !consentDialogVersion || consentDialogVersion.primary !== primaryConsentVersion
    || (backupConsentDraft && consentDialogVersion.backup !== backupConsentVersion);

  const openConsentDialog = () => {
    setPrimaryConsentDraft(consentAccepted);
    setBackupConsentDraft(backupConsentAccepted);
    setConsentDialogVersion({ primary: primaryConsentVersion, backup: backupConsentVersion });
    setConsentDialogOpen(true);
  };

  const saveConsentChoices = () => {
    if (consentDialogVersionChanged) return;
    setAcceptedPrimaryVersion(primaryConsentDraft ? primaryConsentVersion : null);
    setAcceptedBackupVersion(primaryConsentDraft && backupConsentDraft ? backupConsentVersion : null);
    setConsentDialogOpen(false);
  };

  const focusLater = (fn: () => void) => {
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(fn);
    }
  };

  const addCustomField = (presetLabel = '') => {
    if (customFields.length >= maxCustomFields) return;
    const nextIdx = customFields.length;
    setCustomFields((prev) => [...prev, { label: presetLabel, value: '' }]);
    setValidation(null);
    focusLater(() => customFieldLabelRefs.current[nextIdx]?.focus());
  };

  const updateCustomField = (idx: number, patch: Partial<ResearchCustomFieldDraft>) => {
    setCustomFields((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
    if (validation) setValidation(null);
  };

  const moveCustomField = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= customFields.length) return;
    setCustomFields((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      if (moved) next.splice(targetIdx, 0, moved);
      return next;
    });
    focusLater(() => customFieldLabelRefs.current[targetIdx]?.focus());
  };

  const removeCustomField = (idx: number) => {
    const nextLen = customFields.length - 1;
    setCustomFields((prev) => prev.filter((_, i) => i !== idx));
    setValidation(null);
    focusLater(() => {
      if (nextLen <= 0) {
        addCustomFieldBtnRef.current?.focus();
      } else {
        const focusIdx = Math.min(idx, nextLen - 1);
        customFieldLabelRefs.current[focusIdx]?.focus();
      }
    });
  };

  const addSeed = () => {
    if (seeds.length >= maxSeeds) return;
    const nextIdx = seeds.length;
    setSeeds((prev) => [...prev, '']);
    setValidation(null);
    focusLater(() => seedInputRefs.current[nextIdx]?.focus());
  };

  const updateSeed = (idx: number, value: string) => {
    setSeeds((prev) => prev.map((item, i) => (i === idx ? value : item)));
    if (validation) setValidation(null);
  };

  const moveSeed = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= seeds.length) return;
    setSeeds((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      if (moved !== undefined) next.splice(targetIdx, 0, moved);
      return next;
    });
    focusLater(() => seedInputRefs.current[targetIdx]?.focus());
  };

  const removeSeed = (idx: number) => {
    const nextLen = seeds.length - 1;
    setSeeds((prev) => prev.filter((_, i) => i !== idx));
    setValidation(null);
    focusLater(() => {
      if (nextLen <= 0) {
        addSeedBtnRef.current?.focus();
      } else {
        const focusIdx = Math.min(idx, nextLen - 1);
        seedInputRefs.current[focusIdx]?.focus();
      }
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!researchEligible || submitting || disabledByActiveTask) return;

    const check = validateResearchFormDraft({
      goal,
      customFields,
      seeds,
      consentAccepted,
    });
    setValidation(check);
    if (!check.valid) {
      if (
        check.customFieldsGlobalError ||
        check.seedsGlobalError ||
        Object.keys(check.customFieldErrors).length > 0 ||
        Object.keys(check.seedErrors).length > 0
      ) {
        setAdvancedOpen(true);
      }
      return;
    }

    const cleanedCustomFields = customFields
      .map((f) => ({ label: f.label.trim(), value: f.value.trim() }))
      .filter((f) => f.label && f.value);

    const constraints: ProjectConstraintsV1 = {
      ...(showConstraints && appType.trim() ? { appType: appType.trim() } : {}),
      ...(showConstraints && teamSize.trim() ? { teamSize: teamSize.trim() } : {}),
      ...(showConstraints && skillLevel ? { skillLevel } : {}),
      ...(showConstraints && timeline.trim() ? { timeline: timeline.trim() } : {}),
      ...(showConstraints && budget.trim() ? { budget: budget.trim() } : {}),
      ...(showConstraints && scaleOrCompliance.trim() ? { scaleOrCompliance: scaleOrCompliance.trim() } : {}),
      ...(cleanedCustomFields.length > 0 ? { customFields: cleanedCustomFields } : {}),
    };

    const created = await onStart({
      goal,
      seeds: seeds.map((s) => s.trim()).filter(Boolean),
      language,
      researchMode,
      ...(Object.keys(constraints).length > 0 ? { constraints } : {}),
      ...(versionConstraint.trim() ? { versionConstraint: versionConstraint.trim() } : {}),
      consentAccepted,
      backupConsentAccepted,
    });

    if (created) {
      setGoal('');
      setCustomFields([]);
      setSeeds([]);
      setVersionConstraint('');
      setValidation(null);
    }
  };

  const publisherHostsHint = capabilities?.approvedPublishers.length
    ? capabilities.approvedPublishers.map((p) => p.host).join(', ')
    : null;

  return (
    <form
      noValidate
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3 rounded-2xl border border-border/70 bg-card/85 p-3 shadow-xs"
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chế độ nghiên cứu">
        {MODE_OPTIONS.map((modeOpt) => {
          const selected = researchMode === modeOpt.value;
          return (
            <button
              key={modeOpt.value}
              type="button"
              aria-pressed={selected}
              onClick={() => setResearchMode(modeOpt.value)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                selected
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'border border-border bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              {modeOpt.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-1">
        <label htmlFor="research-goal-input" className="text-xs font-medium text-foreground">
          Mục tiêu nghiên cứu (tối đa {RESEARCH_BOUNDS.maxGoalLength.toLocaleString('vi-VN')} ký tự)
        </label>
        <Textarea
          id="research-goal-input"
          value={goal}
          onChange={(e) => {
            setGoal(e.target.value);
            if (validation?.goalError) setValidation(null);
          }}
          placeholder={activeModeMeta.placeholder}
          rows={2}
          maxLength={RESEARCH_BOUNDS.maxGoalLength}
          aria-invalid={Boolean(validation?.goalError)}
          aria-describedby={validation?.goalError ? 'research-goal-error' : undefined}
          className="resize-none text-sm"
        />
        {validation?.goalError && (
          <p id="research-goal-error" className="text-xs text-destructive" role="alert">
            {validation.goalError}
          </p>
        )}
      </div>

      {showConstraints && (
        <div className="rounded-xl border border-border/60 bg-background/60 px-2.5 py-2">
          <button
            type="button"
            aria-expanded={constraintsOpen}
            onClick={() => setConstraintsOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-left text-xs font-medium text-foreground"
          >
            <span>Ràng buộc dự án (tuỳ chọn)</span>
            {constraintsOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
          {constraintsOpen && (
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              <div>
                <label htmlFor="research-apptype-input" className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Loại ứng dụng
                </label>
                <Input
                  id="research-apptype-input"
                  value={appType}
                  onChange={(e) => setAppType(e.target.value)}
                  placeholder="Ví dụ: Web App, Mobile, SaaS"
                  maxLength={120}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <label htmlFor="research-team-input" className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Quy mô đội ngũ
                </label>
                <Input
                  id="research-team-input"
                  value={teamSize}
                  onChange={(e) => setTeamSize(e.target.value)}
                  placeholder="Ví dụ: 1 người, 2 dev"
                  maxLength={80}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <label htmlFor="research-skill-select" className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Trình độ
                </label>
                <select
                  id="research-skill-select"
                  value={skillLevel}
                  onChange={(e) => setSkillLevel(e.target.value as '' | NonNullable<ProjectConstraintsV1['skillLevel']>)}
                  className="h-8 w-full rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                >
                  <option value="">Tự suy luận theo mô tả</option>
                  <option value="BEGINNER">Mới bắt đầu</option>
                  <option value="INTERMEDIATE">Trung cấp</option>
                  <option value="ADVANCED">Chuyên sâu</option>
                  <option value="MIXED">Nhiều trình độ</option>
                </select>
              </div>
              <div>
                <label htmlFor="research-timeline-input" className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Thời gian MVP
                </label>
                <Input
                  id="research-timeline-input"
                  value={timeline}
                  onChange={(e) => setTimeline(e.target.value)}
                  placeholder="Ví dụ: 6 tuần"
                  maxLength={120}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <label htmlFor="research-budget-input" className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Ngân sách
                </label>
                <Input
                  id="research-budget-input"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="Ví dụ: 0đ / Free Tier"
                  maxLength={120}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <label htmlFor="research-scale-input" className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Quy mô / Tuân thủ
                </label>
                <Input
                  id="research-scale-input"
                  value={scaleOrCompliance}
                  onChange={(e) => setScaleOrCompliance(e.target.value)}
                  placeholder="Ví dụ: 500 người dùng, WCAG 2.2"
                  maxLength={200}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Advanced Options */}
      <div className="rounded-xl border border-border/60 bg-background/60 px-2.5 py-2">
        <button
          type="button"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((prev) => !prev)}
          className="flex w-full items-center justify-between text-left text-xs font-medium text-foreground"
        >
          <span>
            Tùy chọn nâng cao (phiên bản, tiêu chí riêng, URL nguồn)
            {(versionConstraint.trim() || customFields.length > 0 || seeds.length > 0) && (
              <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                Đã cấu hình
              </span>
            )}
          </span>
          {advancedOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </button>

        {advancedOpen && (
          <div className="mt-2.5 space-y-2.5">
            <div>
              <label htmlFor="research-version-input" className="mb-1 block text-[11px] font-medium text-muted-foreground">
                Ràng buộc phiên bản (tuỳ chọn)
              </label>
              <Input
                id="research-version-input"
                value={versionConstraint}
                onChange={(e) => setVersionConstraint(e.target.value)}
                placeholder="Ví dụ: PostgreSQL 16, WCAG 2.2, Node 22"
                maxLength={120}
                className="h-8 text-xs"
              />
            </div>

            {/* Dynamic Custom Fields */}
      <div className="space-y-2 rounded-xl border border-border/60 bg-background/60 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">
            Trường tùy chỉnh ({customFields.length}/{maxCustomFields})
          </span>
          <Button
            ref={addCustomFieldBtnRef}
            type="button"
            variant="outline"
            size="sm"
            disabled={customFields.length >= maxCustomFields}
            onClick={() => addCustomField()}
            className="h-7 gap-1 px-2 text-xs"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Thêm trường tùy chỉnh</span>
          </Button>
        </div>

        {customFields.length < maxCustomFields && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">Gợi ý nhanh:</span>
            {QUICK_CUSTOM_FIELD_SUGGESTIONS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => addCustomField(s.label)}
                className="rounded-full border border-border/70 bg-background px-2 py-0.5 text-[11px] text-muted-foreground hover:border-primary/40 hover:text-foreground"
              >
                + {s.label}
              </button>
            ))}
          </div>
        )}

        {validation?.customFieldsGlobalError && (
          <p className="text-xs text-destructive" role="alert">
            {validation.customFieldsGlobalError}
          </p>
        )}

        {customFields.map((field, idx) => {
          const rowError = validation?.customFieldErrors[idx];
          const errId = `custom-field-err-${idx}`;
          return (
            <div key={`cf-${idx}`} className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
                <Input
                  ref={(el) => {
                    customFieldLabelRefs.current[idx] = el;
                  }}
                  aria-label={`Tên trường tùy chỉnh ${idx + 1}`}
                  aria-invalid={Boolean(rowError)}
                  aria-describedby={rowError ? errId : undefined}
                  value={field.label}
                  onChange={(e) => updateCustomField(idx, { label: e.target.value })}
                  placeholder="Ngôn ngữ lập trình, Nền tảng, Yêu cầu"
                  maxLength={RESEARCH_BOUNDS.maxCustomFieldLabelLength}
                  className="h-8 flex-1 text-xs"
                />
                <Input
                  aria-label={`Giá trị trường tùy chỉnh ${idx + 1}`}
                  aria-invalid={Boolean(rowError)}
                  aria-describedby={rowError ? errId : undefined}
                  value={field.value}
                  onChange={(e) => updateCustomField(idx, { value: e.target.value })}
                  placeholder="Python, Mobile, Offline"
                  maxLength={RESEARCH_BOUNDS.maxCustomFieldValueLength}
                  className="h-8 flex-[1.4] text-xs"
                />
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={idx === 0}
                    aria-label={`Di chuyển trường tùy chỉnh ${idx + 1} lên`}
                    onClick={() => moveCustomField(idx, -1)}
                    className="size-7"
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={idx === customFields.length - 1}
                    aria-label={`Di chuyển trường tùy chỉnh ${idx + 1} xuống`}
                    onClick={() => moveCustomField(idx, 1)}
                    className="size-7"
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Xóa trường tùy chỉnh ${idx + 1}`}
                    onClick={() => removeCustomField(idx)}
                    className="size-7 text-destructive hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
              {rowError && (
                <p id={errId} className="text-[11px] text-destructive" role="alert">
                  {rowError}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Dynamic Reference URLs */}
      <div className="space-y-2 rounded-xl border border-border/60 bg-background/60 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">
            URL tham khảo ({seeds.length}/{maxSeeds})
          </span>
          <Button
            ref={addSeedBtnRef}
            type="button"
            variant="outline"
            size="sm"
            disabled={seeds.length >= maxSeeds}
            onClick={addSeed}
            className="h-7 gap-1 px-2 text-xs"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Thêm URL tham khảo</span>
          </Button>
        </div>

        {publisherHostsHint && (
          <p className="text-[11px] text-muted-foreground">
            Nguồn hỗ trợ chính thức: {publisherHostsHint}
          </p>
        )}

        {validation?.seedsGlobalError && (
          <p className="text-xs text-destructive" role="alert">
            {validation.seedsGlobalError}
          </p>
        )}

        {seeds.map((url, idx) => {
          const rowError = validation?.seedErrors[idx];
          const errId = `seed-url-err-${idx}`;
          const warnId = `seed-url-warn-${idx}`;
          const unapprovedHostWarning =
            !rowError && url.trim().startsWith('https://') && !isHostApproved(url, capabilities);
          const describedBy = rowError ? errId : unapprovedHostWarning ? warnId : undefined;
          return (
            <div key={`seed-${idx}`} className="space-y-1">
              <div className="flex items-center gap-1.5">
                <Input
                  ref={(el) => {
                    seedInputRefs.current[idx] = el;
                  }}
                  type="url"
                  aria-label={`URL tham khảo ${idx + 1}`}
                  aria-invalid={Boolean(rowError)}
                  aria-describedby={describedBy}
                  value={url}
                  onChange={(e) => updateSeed(idx, e.target.value)}
                  placeholder="https://www.postgresql.org/docs/16/..."
                  className="h-8 flex-1 text-xs"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={idx === 0}
                  aria-label={`Di chuyển URL tham khảo ${idx + 1} lên`}
                  onClick={() => moveSeed(idx, -1)}
                  className="size-7"
                >
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={idx === seeds.length - 1}
                  aria-label={`Di chuyển URL tham khảo ${idx + 1} xuống`}
                  onClick={() => moveSeed(idx, 1)}
                  className="size-7"
                >
                  <ArrowDown className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Xóa URL tham khảo ${idx + 1}`}
                  onClick={() => removeSeed(idx)}
                  className="size-7 text-destructive hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              {rowError && (
                <p id={errId} className="text-[11px] text-destructive" role="alert">
                  {rowError}
                </p>
              )}
              {unapprovedHostWarning && (
                <p id={warnId} className="text-[11px] text-amber-700">
                  Tên miền này chưa nằm trong danh sách nguồn chính thức được duyệt; hệ thống có thể bỏ qua khi đọc trực tiếp.
                </p>
              )}
            </div>
          );
        })}
            </div>
          </div>
        )}
      </div>

      {/* Capabilities / Consent */}
      {capabilitiesLoading && (
        <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
          <span>Đang tải cấu hình &amp; điều khoản nghiên cứu...</span>
        </div>
      )}

      {!capabilitiesLoading && (capabilitiesError || !researchEligible) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              {capabilitiesError ??
                'Tính năng nghiên cứu công nghệ tạm thời chưa sẵn sàng. Hãy kiểm tra lại sau ít phút.'}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void onReloadCapabilities()}
            className="h-7 gap-1 bg-background px-2.5 text-xs"
          >
            <RefreshCw className="size-3" aria-hidden="true" />
            <span>Kiểm tra lại</span>
          </Button>
        </div>
      )}

      {researchEligible && capabilities && (
        <div className="space-y-1.5 rounded-xl border border-border/60 bg-background/70 p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted-foreground">
              {consentAccepted ? 'Bạn đã đồng ý xử lý mục tiêu nghiên cứu theo điều khoản hiện tại.' : 'Cần xem điều khoản và chọn đồng ý trước khi bắt đầu.'}
            </p>
            <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={openConsentDialog}>
              {consentAccepted ? 'Xem hoặc đổi lựa chọn' : 'Xem điều khoản và chọn đồng ý'}
            </Button>
          </div>
          {validation?.consentError && (
            <p className="text-[11px] text-destructive" role="alert">
              {validation.consentError}
            </p>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={consentDialogOpen}
        onClose={() => setConsentDialogOpen(false)}
        title="Đồng ý xử lý dữ liệu nghiên cứu?"
        message="Mục tiêu, yêu cầu và nguồn bạn nhập có thể được gửi đến dịch vụ AI bên ngoài để nghiên cứu. Chỉ dùng tài liệu công khai mà bạn có quyền chia sẻ."
        cancelLabel="Hủy"
        confirmLabel={primaryConsentDraft ? 'Lưu lựa chọn' : 'Rút lại đồng ý'}
        confirmDisabled={(!primaryConsentDraft && !consentAccepted) || consentDialogVersionChanged}
        onConfirm={saveConsentChoices}
      >
        {capabilities && researchEligible && (
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-border/70 p-3 text-sm">
            <input
              type="checkbox"
              checked={primaryConsentDraft}
              onChange={(event) => {
                setPrimaryConsentDraft(event.target.checked);
                if (validation?.consentError) setValidation(null);
              }}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>
              <span className="block font-medium text-foreground">Đồng ý xử lý mục tiêu nghiên cứu</span>
              <span className="mt-1 block text-muted-foreground">{capabilities.primary.disclosure} Mục tiêu và bản tóm tắt kết quả sẽ được lưu vào hội thoại AI hiện tại trên NexEdu.</span>
            </span>
          </label>
        )}
        {backupConsentVersion && backupDisclosure && (
          <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-lg border border-border/70 p-3 text-sm">
            <input
              type="checkbox"
              checked={backupConsentDraft}
              onChange={(event) => setBackupConsentDraft(event.target.checked)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>
              <span className="block font-medium text-foreground">Cho phép dịch vụ dự phòng (tùy chọn)</span>
              <span className="mt-1 block text-muted-foreground">{backupDisclosure}</span>
            </span>
          </label>
        )}
        {consentDialogVersionChanged && <p role="alert" className="mt-2 text-xs text-destructive">Điều khoản đã thay đổi. Hãy đóng hộp thoại và xem lại nội dung mới.</p>}
      </ConfirmDialog>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <label htmlFor="research-language-select" className="text-xs text-muted-foreground">
            Ngôn ngữ báo cáo:
          </label>
          <select
            id="research-language-select"
            aria-label="Ngôn ngữ báo cáo"
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'vi' | 'en')}
            className="h-8 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
          >
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </div>
        <Button type="submit" size="sm" loading={submitting} disabled={!canSubmit}>
          <Search className="mr-1.5 size-3.5" aria-hidden="true" />
          Bắt đầu nghiên cứu
        </Button>
      </div>
    </form>
  );
}
